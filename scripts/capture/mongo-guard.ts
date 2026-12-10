import { appendFileSync, existsSync } from "node:fs";
import path from "node:path";
import http from "node:http";
import Module, { createRequire } from "node:module";

const READ_COMMANDS = new Set([
  "find",
  "getMore",
  "killCursors",
  "count",
  "distinct",
  "listCollections",
  "listIndexes",
  "hello",
  "isMaster",
  "ismaster",
  "ping",
  "buildInfo",
  "saslStart",
  "saslContinue",
  "endSessions",
]);
const SESSION_COLLECTION = "sessions";

type Command = {
  pipeline?: object[];
  remove?: boolean;
  upsert?: boolean;
  multi?: boolean;
  query?: object;
  update?: { $set?: object };
  updates?: { q?: object; u?: { $set?: object } }[];
  findAndModify?: string;
  [name: string]: unknown;
};
type ResponseType = { make: (bson: Uint8Array) => unknown };
type Recorder = (event: object) => void;
type Reply = { cursor?: { firstBatch?: object[] } };
type Original = (
  ns: unknown,
  command: Command,
  options: unknown,
  responseType?: ResponseType,
) => Promise<unknown>;
type Helpers = { serialize: (document: object) => Uint8Array };

function classify(command: Command) {
  const name = Object.keys(command)[0]!;
  const collection = typeof command[name] === "string" ? command[name] : "";
  if (READ_COMMANDS.has(name)) return { name, collection, action: "read" };
  if (name === "aggregate") {
    const hasWrites = (command.pipeline ?? []).some(
      (stage: object) => "$out" in stage || "$merge" in stage,
    );
    return { name, collection, action: hasWrites ? "reject" : "read" };
  }
  if (
    collection === SESSION_COLLECTION &&
    (name === "findAndModify" || name === "update") &&
    !command.remove &&
    !command.upsert &&
    !command.multi
  ) {
    return { name, collection, action: "refresh" };
  }
  return { name, collection, action: "reject" };
}

function rejection(name: string, collection: string) {
  const error: Error & { code?: number } = new Error(
    `capture guard rejected MongoDB command "${name}" on "${collection}"`,
  );
  error.name = "MongoServerError";
  error.code = 8000;
  return error;
}

function install(
  prototype: { command: Original },
  record: Recorder,
  helpers: Helpers,
) {
  const original = prototype.command;
  prototype.command = async function guardedCommand(
    this: unknown,
    ns: unknown,
    command: Command,
    options: unknown,
    responseType?: ResponseType,
  ) {
    const { name, collection, action } = classify(command);
    if (action === "read") {
      record({ kind: "mongo-read", name });
      return original.call(this, ns, command, options, responseType);
    }
    if (action === "refresh") {
      record({ kind: "mongo-refresh", name, collection });
      return answerRefresh.call(
        this,
        original,
        helpers,
        ns,
        command,
        options,
        responseType,
      );
    }
    record({ kind: "mongo-rejected", name, collection });
    throw rejection(name, collection);
  };
}

async function answerRefresh(
  this: unknown,
  original: Original,
  { serialize }: Helpers,
  ns: unknown,
  command: Command,
  options: unknown,
  responseType?: ResponseType,
) {
  const lookup = {
    find: command.findAndModify ?? command.update,
    filter: command.query ?? command.updates?.[0]?.q ?? {},
    limit: 1,
    singleBatch: true,
  };
  const reply = (await original.call(this, ns, lookup, options)) as Reply;
  const found = reply.cursor?.firstBatch?.[0] ?? null;
  const set = command.update?.$set ?? command.updates?.[0]?.u?.$set ?? {};
  const value = found ? { ...found, ...set } : null;
  const answer =
    command.findAndModify === undefined
      ? { ok: 1, n: value ? 1 : 0, nModified: value ? 1 : 0 }
      : {
          ok: 1,
          value,
          lastErrorObject: { n: value ? 1 : 0, updatedExisting: !!value },
        };
  return responseType ? responseType.make(serialize(answer)) : answer;
}

type Loader = (request: string, parent: unknown, isMain: boolean) => unknown;
type DriverModule = { Connection?: { prototype?: { command: Original } } };

function driverRoot(file: string): string {
  let directory = path.dirname(file);
  while (!existsSync(path.join(directory, "package.json"))) {
    const parent = path.dirname(directory);
    if (parent === directory)
      throw new Error("capture guard: driver root not found");
    directory = parent;
  }
  return directory;
}

function guardEveryDriverCopy(record: Recorder) {
  const loader = Module as unknown as { _load: Loader };
  const resolver = Module as unknown as {
    _resolveFilename: (request: string, parent: unknown) => string;
  };
  const guarded = new WeakSet<object>();
  const load = loader._load;
  loader._load = function guardedLoad(request, parent, isMain) {
    const exports = load.call(this, request, parent, isMain) as DriverModule;
    const prototype =
      exports && typeof exports === "object" && "Connection" in exports
        ? exports.Connection?.prototype
        : undefined;
    if (prototype && "exhaustCommand" in prototype && !guarded.has(prototype)) {
      guarded.add(prototype);
      const file = resolver._resolveFilename(request, parent);
      const driver = createRequire(file)(driverRoot(file)) as {
        BSON: { serialize: (document: object) => Uint8Array };
      };
      install(prototype, record, {
        serialize: (document) => driver.BSON.serialize(document),
      });
      record({ kind: "guard-patched" });
    }
    return exports;
  };
}

function start() {
  const logFile = process.env.CAPTURE_GUARD_LOG;
  if (!logFile) throw new Error("capture guard: CAPTURE_GUARD_LOG is not set");
  const record = (event: object) =>
    appendFileSync(logFile, `${JSON.stringify(event)}\n`);

  guardEveryDriverCopy(record);

  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function emitRequest(
    this: http.Server,
    event: string,
    request: http.IncomingMessage,
    ...rest: unknown[]
  ) {
    if (event === "request" && request.method !== "GET") {
      record({ kind: "http-non-get", method: request.method });
    }
    return emit.call(this, event, request, ...rest);
  };
  record({ kind: "guard-ready" });
}

start();
