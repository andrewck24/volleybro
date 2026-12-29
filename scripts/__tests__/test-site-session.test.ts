import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test, { after, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

import { evaluateActionsExpression } from "./support/actions-expression.ts";

const script = fileURLToPath(
  new URL("../test-site-session.ts", import.meta.url),
);
const keys = mkdtempSync(join(tmpdir(), "test-site-session-keys-"));
after(() => rmSync(keys, { recursive: true, force: true }));

const openssl = (...args: string[]) =>
  execFileSync("openssl", args, { stdio: ["ignore", "pipe", "pipe"] });
const realOpenssl = execFileSync("sh", ["-c", "command -v openssl"], {
  encoding: "utf8",
}).trim();

function createRecipient(name: string, ...newkey: string[]) {
  const key = join(keys, `${name}.key`);
  const certificate = join(keys, `${name}.pem`);
  openssl(
    "req",
    "-x509",
    "-nodes",
    "-days",
    "1",
    "-subj",
    `/CN=${name}`,
    "-newkey",
    ...newkey,
    "-keyout",
    key,
    "-out",
    certificate,
  );
  return { key, certificate, pem: readFileSync(certificate, "utf8") };
}

const recipient = createRecipient("strong", "rsa:3072");
const comment = (text: string) => `/test-site-session\n${text}`;

const BARE_TOKEN = "made-up-bare-token";
const SIGNATURE = "made-up+signature=";
const TOKEN = `${BARE_TOKEN}.${encodeURIComponent(SIGNATURE)}`;
const EMAIL = "test-account@example.com";
const OTHER_EMAIL = "real-person@example.com";
const SECRETS = [TOKEN, BARE_TOKEN, SIGNATURE, EMAIL, OTHER_EMAIL];

const sessionOf = (email: string) =>
  JSON.stringify({ session: { token: BARE_TOKEN }, user: { email } });
const answer = (body: string) => (response: ServerResponse) => {
  response.writeHead(200, { "content-type": "application/json" });
  response.end(body);
};

type Run = {
  comment?: string;
  token?: string;
  email?: string;
  respond?: (response: ServerResponse) => void;
  clockOffsetDays?: number;
  opensslShim?: string;
};

function filesUnder(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .map((name) => join(directory, name))
    .filter((path) => statSync(path).isFile());
}

async function handOver(t: TestContext, options: Run = {}) {
  const sandbox = mkdtempSync(join(tmpdir(), "test-site-session-run-"));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  for (const name of ["work", "tmp", "bin"]) mkdirSync(join(sandbox, name));
  const output = join(sandbox, "work", "session.der");
  const opensslCalls = join(sandbox, "openssl-calls");
  writeFileSync(
    join(sandbox, "bin", "openssl"),
    `#!/bin/sh
{ echo "$@"; env; } >> '${opensslCalls}'
${options.opensslShim ?? ""}
exec '${realOpenssl}' "$@"
`,
    { mode: 0o755 },
  );

  const requests: { url?: string; cookie?: string }[] = [];
  const server = createServer((request, response) => {
    requests.push({ url: request.url, cookie: request.headers.cookie });
    (options.respond ?? answer(sessionOf(EMAIL)))(response);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;

  const preload = join(sandbox, "preload.mjs");
  writeFileSync(
    preload,
    `const site = "https://volleybro-test.vercel.app/";
const realFetch = fetch;
globalThis.fetch = (url, init) => {
  if (!String(url).startsWith(site)) throw new Error("unexpected origin");
  return realFetch(String(url).replace(site, "http://127.0.0.1:${port}/"), init);
};
const realNow = Date.now;
Date.now = () => realNow() + ${(options.clockOffsetDays ?? 0) * 86_400_000};
`,
  );

  const child = spawn(process.execPath, ["--import", preload, script], {
    cwd: join(sandbox, "work"),
    env: {
      PATH: `${join(sandbox, "bin")}${delimiter}${process.env.PATH}`,
      TMPDIR: join(sandbox, "tmp"),
      COMMENT_BODY: options.comment ?? comment(recipient.pem),
      TEST_SITE_SESSION_TOKEN: options.token ?? TOKEN,
      TEST_SITE_USER_EMAIL: options.email ?? EMAIL,
      OUTPUT: output,
    },
  });
  let log = "";
  child.stdout.on("data", (chunk) => (log += chunk));
  child.stderr.on("data", (chunk) => (log += chunk));
  const status = await new Promise((resolve) => child.on("close", resolve));

  const written = [
    log,
    ...filesUnder(join(sandbox, "work")).map((path) =>
      readFileSync(path, "latin1"),
    ),
    ...filesUnder(join(sandbox, "tmp")).map((path) =>
      readFileSync(path, "latin1"),
    ),
    existsSync(opensslCalls) ? readFileSync(opensslCalls, "utf8") : "",
  ].join("\n");
  for (const secret of SECRETS) {
    assert.ok(!written.includes(secret), `leaked ${secret}`);
  }
  return { status, log, output, requests };
}

async function assertRefused(
  t: TestContext,
  options: Run,
  message: RegExp,
  requestCount: number,
) {
  const result = await handOver(t, options);
  assert.equal(result.status, 1, result.log);
  assert.match(result.log, message);
  assert.equal(result.requests.length, requestCount);
  assert.ok(!existsSync(result.output));
}

test("the test account's cookie can be opened only with the recipient's key", async (t) => {
  const fromTheWebEditor = `/test-site-session \r\n${recipient.pem.replace(/\n/g, "\r\n")}`;
  const result = await handOver(t, { comment: fromTheWebEditor });
  assert.equal(result.status, 0, result.log);
  assert.deepEqual(result.requests, [
    {
      url: "/api/auth/get-session",
      cookie: `__Secure-better-auth.session_token=${TOKEN}`,
    },
  ]);
  assert.match(
    openssl("asn1parse", "-inform", "DER", "-in", result.output).toString(),
    /id-smime-ct-authEnvelopedData[\s\S]*aes-256-gcm/,
  );
  const opened = openssl(
    "cms",
    "-decrypt",
    "-binary",
    "-inform",
    "DER",
    "-in",
    result.output,
    "-inkey",
    recipient.key,
    "-recip",
    recipient.certificate,
  );
  assert.equal(
    opened.toString(),
    `__Secure-better-auth.session_token=${TOKEN}`,
  );
});

test("anything but one in-date RSA certificate of 3072 bits is refused before the secret is used", async (t) => {
  const weak = createRecipient("weak", "rsa:3071");
  const pss = createRecipient(
    "pss",
    "rsa-pss",
    "-pkeyopt",
    "rsa_keygen_bits:3072",
  );
  const curve = createRecipient(
    "curve",
    "ec",
    "-pkeyopt",
    "ec_paramgen_curve:prime256v1",
  );
  const der = (pem: string) =>
    Buffer.from(pem.replace(/-----[A-Z ]+-----/g, ""), "base64");
  const joinedInOneBlock = `-----BEGIN CERTIFICATE-----\n${Buffer.concat([
    der(recipient.pem),
    der(weak.pem),
  ]).toString("base64")}\n-----END CERTIFICATE-----\n`;
  const cases: [string, Run, RegExp][] = [
    ["weak key", { comment: comment(weak.pem) }, /RSA key/],
    ["RSA-PSS key", { comment: comment(pss.pem) }, /RSA key/],
    ["EC key", { comment: comment(curve.pem) }, /RSA key/],
    ["expired", { clockOffsetDays: 2 }, /validity dates/],
    ["not yet valid", { clockOffsetDays: -2 }, /validity dates/],
    [
      "two certificates",
      { comment: comment(recipient.pem + weak.pem) },
      /exactly one/,
    ],
    [
      "two certificates in one block",
      { comment: comment(joinedInOneBlock) },
      /cannot be read/,
    ],
    [
      "a certificate with its key",
      { comment: comment(recipient.pem + readFileSync(weak.key, "utf8")) },
      /exactly one/,
    ],
    ["plain text", { comment: comment("hello") }, /exactly one/],
    [
      "a broken certificate",
      {
        comment: comment(
          "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n",
        ),
      },
      /cannot be read/,
    ],
    ["no certificate", { comment: "/test-site-session" }, /first line/],
    ["no command", { comment: recipient.pem }, /first line/],
    [
      "a longer command",
      { comment: `/test-site-sessions\n${recipient.pem}` },
      /first line/,
    ],
    [
      "text before the command",
      { comment: `please\n${comment(recipient.pem)}` },
      /first line/,
    ],
    [
      "an overlong comment",
      { comment: comment(recipient.pem + " ".repeat(8192)) },
      /too long/,
    ],
  ];
  for (const [name, options, message] of cases) {
    await t.test(name, (t) => assertRefused(t, options, message, 0));
  }
});

test("a missing or malformed secret is refused before any request", async (t) => {
  for (const token of ["", `${TOKEN};other=1`, `${TOKEN}\n`, `${TOKEN} é`]) {
    await assertRefused(t, { token }, /not a cookie value/, 0);
  }
  await assertRefused(t, { email: "" }, /TEST_SITE_USER_EMAIL is missing/, 0);
});

test("only the test account's live session is encrypted", async (t) => {
  const cases: [string, string, RegExp][] = [
    ["no session", "null", /test account/],
    ["no email", JSON.stringify({ user: {} }), /test account/],
    ["another account", sessionOf(OTHER_EMAIL), /test account/],
    ["not JSON", `<p>${BARE_TOKEN} ${EMAIL}</p>`, /did not answer/],
  ];
  for (const [name, body, message] of cases) {
    await t.test(name, (t) =>
      assertRefused(t, { respond: answer(body) }, message, 1),
    );
  }
});

test("an error status, a redirect or a dropped connection fails the handover", async (t) => {
  const cases: [string, (response: ServerResponse) => void][] = [
    [
      "error status",
      (response) => response.writeHead(500).end(sessionOf(EMAIL)),
    ],
    [
      "redirect",
      (response) => {
        if (response.req.url === "/elsewhere") {
          answer(sessionOf(EMAIL))(response);
        } else {
          response.writeHead(307, { location: "/elsewhere" }).end();
        }
      },
    ],
    ["dropped connection", (response) => response.destroy()],
  ];
  for (const [name, respond] of cases) {
    await t.test(name, (t) =>
      assertRefused(t, { respond }, /did not answer/, 1),
    );
  }
});

test("an OpenSSL that cannot seal an authenticated envelope writes nothing", async (t) => {
  await assertRefused(
    t,
    {
      opensslShim: `[ "$1" = version ] && { echo "LibreSSL 3.3.6"; exit 0; }`,
    },
    /OpenSSL 3 or later/,
    1,
  );
  await assertRefused(
    t,
    { opensslShim: `[ "$1" = cms ] && { cat >&2; exit 1; }` },
    /Session handover failed/,
    1,
  );
});

type Step = {
  uses?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
};

const workflow = parse(
  readFileSync(".github/workflows/test-site-session.yml", "utf8"),
);
const { handover } = workflow.jobs;
const steps: Step[] = handover.steps;
const uploads = steps.filter((step) =>
  step.uses?.startsWith("actions/upload-artifact"),
);

const ownerComment = {
  ref: "refs/heads/main",
  repository_owner: "owner",
  actor: "owner",
  triggering_actor: "owner",
  event: {
    issue: { number: 1377 },
    comment: { body: "/test-site-session\n", user: { login: "owner" } },
  },
};

function startsHandover(github: object) {
  return evaluateActionsExpression(handover.if, {
    github,
    startsWith: (text: string, prefix: string) =>
      text.toLowerCase().startsWith(prefix.toLowerCase()),
  });
}

test("only the owner's command comment on the handover issue starts it", () => {
  assert.deepEqual(workflow.on, { issue_comment: { types: ["created"] } });
  assert.equal(startsHandover(ownerComment), true);
  const { event } = ownerComment;
  const changes = {
    "another branch": { ref: "refs/heads/feature" },
    "another actor": { actor: "outsider" },
    "a rerun by someone else": { triggering_actor: "outsider" },
    "another author": {
      event: {
        ...event,
        comment: { ...event.comment, user: { login: "outsider" } },
      },
    },
    "another issue": { event: { ...event, issue: { number: 1 } } },
    "a pull request": {
      event: { ...event, issue: { number: 1377, pull_request: {} } },
    },
    "another comment": {
      event: {
        ...event,
        comment: { ...event.comment, body: "see /test-site-session" },
      },
    },
  };
  for (const [name, change] of Object.entries(changes)) {
    assert.equal(startsHandover({ ...ownerComment, ...change }), false, name);
  }
});

test("each comment gets its own findable run that no other comment cancels", () => {
  const id = "${{ github.event.comment.id }}";
  assert.ok(workflow["run-name"].includes(id));
  assert.ok(String(uploads[0]?.with?.name).includes(id));
  assert.equal(workflow.concurrency, undefined);
  assert.equal(handover.concurrency, undefined);
});

test("the job hands out only the encrypted file and exposes the secrets to one step", () => {
  assert.deepEqual(Object.keys(workflow.jobs), ["handover"]);
  assert.equal(handover.environment, "test-site-session");
  assert.deepEqual(workflow.permissions, {});
  assert.deepEqual(handover.permissions, { contents: "read" });
  assert.equal(handover.env, undefined);
  assert.equal(workflow.env, undefined);
  for (const step of steps) {
    assert.ok(!step.run?.includes("${{"), step.run);
  }
  const holders = steps.filter((step) =>
    /\bsecrets\b/.test(JSON.stringify(step)),
  );
  assert.equal(holders.length, 1);
  assert.equal(holders[0]!.run, "node scripts/test-site-session.ts");
  assert.deepEqual(holders[0]!.env, {
    COMMENT_BODY: "${{ github.event.comment.body }}",
    TEST_SITE_SESSION_TOKEN: "${{ secrets.TEST_SITE_SESSION_TOKEN }}",
    TEST_SITE_USER_EMAIL: "${{ secrets.TEST_SITE_USER_EMAIL }}",
    OUTPUT: "${{ runner.temp }}/test-site-session.der",
  });
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0]!.with!.path, holders[0]!.env!.OUTPUT);
  assert.equal(uploads[0]!.with!["retention-days"], 1);
});
