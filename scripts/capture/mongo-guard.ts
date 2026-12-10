import { appendFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";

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
    const writes = (command.pipeline ?? []).some(
      (stage: object) => "$out" in stage || "$merge" in stage,
    );
    return { name, collection, action: writes ? "reject" : "read" };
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

export function install(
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

function mongodbFrom(directory: string) {
  const require = createRequire(path.join(directory, "package.json"));
  const pkg = require.resolve("mongodb/package.json");
  const root = path.dirname(pkg);
  return {
    Connection: require(path.join(root, "lib", "cmap", "connection.js"))
      .Connection,
    BSON: require(root).BSON,
  };
}

function start() {
  const logFile = process.env.CAPTURE_GUARD_LOG;
  if (!logFile) throw new Error("capture guard: CAPTURE_GUARD_LOG is not set");
  const record = (event: object) =>
    appendFileSync(logFile, `${JSON.stringify(event)}\n`);

  const { Connection, BSON } = mongodbFrom(process.cwd());
  install(Connection.prototype, record, {
    serialize: (document: object) => BSON.serialize(document),
  });

  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function emitRequest(
    this: http.Server,
    event: string,
    request: http.IncomingMessage,
    ...rest: unknown[]
  ) {
    if (
      event === "request" &&
      !["GET", "HEAD"].includes(request.method ?? "")
    ) {
      record({ kind: "http-non-get", method: request.method });
    }
    return emit.call(this, event, request, ...rest);
  };
  record({ kind: "guard-ready" });
}

if (process.env.CAPTURE_GUARD_LOG) start();
