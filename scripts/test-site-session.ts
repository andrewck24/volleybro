#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SESSION_URL = "https://volleybro-test.vercel.app/api/auth/get-session";
const COOKIE_NAME = "__Secure-better-auth.session_token";
const MINIMUM_RSA_BITS = 3072;
const REQUEST_TIMEOUT_MS = 30_000;
const MAXIMUM_COMMENT_LENGTH = 8192;
const COMMAND_LINE = /^\/test-site-session[ \t]*\r?\n/;
const ONE_PEM_CERTIFICATE =
  /^\s*-----BEGIN CERTIFICATE-----\r?\n[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----\s*$/;
const COOKIE_VALUE = /^[A-Za-z0-9%._~+/=-]+$/;
const OPENSSL_WITH_GCM_ENVELOPES = /^OpenSSL (?:[3-9]|\d{2,})\./;

class Refusal extends Error {}

function parseOneCertificate(pem: string): X509Certificate {
  if (!ONE_PEM_CERTIFICATE.test(pem)) {
    throw new Refusal("Expected exactly one PEM certificate");
  }
  try {
    return new X509Certificate(pem);
  } catch {
    throw new Refusal("The certificate cannot be read");
  }
}

function readRecipient(comment: string): X509Certificate {
  if (comment.length > MAXIMUM_COMMENT_LENGTH) {
    throw new Refusal("The comment is too long");
  }
  if (!COMMAND_LINE.test(comment)) {
    throw new Refusal("The first line of the comment must be the command");
  }
  const certificate = parseOneCertificate(comment.replace(COMMAND_LINE, ""));
  const { asymmetricKeyType, asymmetricKeyDetails } = certificate.publicKey;
  const bits = asymmetricKeyDetails?.modulusLength ?? 0;
  if (asymmetricKeyType !== "rsa" || bits < MINIMUM_RSA_BITS) {
    throw new Refusal(
      `The certificate needs an RSA key of at least ${MINIMUM_RSA_BITS} bits`,
    );
  }
  const now = Date.now();
  if (
    now < Date.parse(certificate.validFrom) ||
    now > Date.parse(certificate.validTo)
  ) {
    throw new Refusal("The certificate is outside its validity dates");
  }
  return certificate;
}

async function readSessionEmail(cookie: string): Promise<unknown> {
  try {
    const response = await fetch(SESSION_URL, {
      headers: { cookie },
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error();
    const session = (await response.json()) as {
      user?: { email?: unknown };
    } | null;
    return session?.user?.email;
  } catch {
    throw new Refusal("get-session did not answer with a session");
  }
}

function openssl(args: string[], input?: string): Buffer {
  return execFileSync("openssl", args, {
    input,
    env: { PATH: process.env.PATH },
    stdio: ["pipe", "pipe", "ignore"],
  });
}

function encrypt(cookie: string, certificate: X509Certificate): Buffer {
  if (!OPENSSL_WITH_GCM_ENVELOPES.test(openssl(["version"]).toString())) {
    throw new Refusal("OpenSSL 3 or later is required");
  }
  const directory = mkdtempSync(join(tmpdir(), "test-site-session-"));
  try {
    const recipient = join(directory, "recipient.pem");
    writeFileSync(recipient, certificate.toString());
    return openssl(
      [
        "cms",
        "-encrypt",
        "-binary",
        "-aes-256-gcm",
        "-outform",
        "DER",
        recipient,
      ],
      cookie,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const {
    COMMENT_BODY = "",
    TEST_SITE_SESSION_TOKEN: token = "",
    TEST_SITE_USER_EMAIL: expectedEmail = "",
    OUTPUT = "",
  } = process.env;
  const certificate = readRecipient(COMMENT_BODY);
  if (!COOKIE_VALUE.test(token)) {
    throw new Refusal(
      "TEST_SITE_SESSION_TOKEN is missing or is not a cookie value",
    );
  }
  if (!expectedEmail) throw new Refusal("TEST_SITE_USER_EMAIL is missing");
  const cookie = `${COOKIE_NAME}=${token}`;
  if ((await readSessionEmail(cookie)) !== expectedEmail) {
    throw new Refusal(
      "get-session did not return the test account; sign in again (docs/release-runbook.md)",
    );
  }
  writeFileSync(OUTPUT, encrypt(cookie, certificate), { flag: "wx" });
  console.log("Encrypted the test session for the certificate in the comment");
}

try {
  await main();
} catch (error) {
  const reason =
    error instanceof Refusal ? error.message : "Session handover failed";
  console.error(`::error::${reason}`);
  process.exitCode = 1;
}
