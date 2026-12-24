import { execFileSync } from "node:child_process";

type Verdict = { ok: true } | { ok: false; message: string };
type NullableMessage = string | null | undefined;
type ParsedCommit = { raw?: NullableMessage };

function parseTrailers(rawMessage: NullableMessage) {
  const stdout = execFileSync("git", ["interpret-trailers", "--parse"], {
    input: rawMessage ?? "",
    encoding: "utf8",
  });
  const trailers = new Map<string, string[]>();
  for (const line of stdout.split("\n")) {
    const separator = line.indexOf(": ");
    if (separator === -1) continue;
    const key = line.slice(0, separator).toLowerCase();
    const value = line.slice(separator + 2);
    const values = trailers.get(key) ?? [];
    values.push(value);
    trailers.set(key, values);
  }
  return trailers;
}

const ISSUE_REF = /^([\w.-]+\/[\w.-]+)?#[1-9]\d*$/;

export function evaluateRefsTrailer(message: NullableMessage): Verdict {
  const trailers = parseTrailers(message);
  const refs = trailers.get("refs") ?? [];
  const malformed = refs.find((ref) => !ISSUE_REF.test(ref));
  if (malformed !== undefined) {
    return {
      ok: false,
      message: `commit carries "Refs: ${malformed}"; write it as "Refs: #<N>".`,
    };
  }
  return trailers.has("implements") && refs.length === 0
    ? {
        ok: false,
        message:
          'a commit with an "Implements" trailer needs a "Refs: #<N>" trailer.',
      }
    : { ok: true };
}

const AI_NAMES = [
  "claude",
  "anthropic",
  "chatgpt",
  "copilot",
  "codex",
  "gemini",
];

function namesAiAssistant(text: string) {
  const lower = text.toLowerCase();
  return AI_NAMES.some((name) => lower.includes(name));
}

const SCISSORS = /^# -+ >8 -+$/m;

function stripDiffAndComments(rawMessage: string) {
  const scissors = SCISSORS.exec(rawMessage);
  const aboveScissors = scissors
    ? rawMessage.slice(0, scissors.index)
    : rawMessage;
  return execFileSync("git", ["stripspace", "--strip-comments"], {
    input: aboveScissors,
    encoding: "utf8",
  });
}

const ATTRIBUTION_TRAILERS = new Set(["co-authored-by", "generated-by"]);
const GENERATED_LINE = /^\W*generated[\s-](with|by)\b/i;

export function evaluateAiAttribution(message: NullableMessage): Verdict {
  const raw = message ?? "";

  for (const [key, values] of parseTrailers(raw)) {
    if (!ATTRIBUTION_TRAILERS.has(key)) continue;
    const named = values.find(namesAiAssistant);
    if (named) {
      return {
        ok: false,
        message: `commit carries a "${key}" trailer naming an AI assistant ("${named}"); AI attribution is not allowed in commit messages.`,
      };
    }
  }

  const generatedLine = stripDiffAndComments(raw)
    .split("\n")
    .find((line) => GENERATED_LINE.test(line) && namesAiAssistant(line));
  if (generatedLine) {
    return {
      ok: false,
      message: `commit message names an AI assistant in a "Generated with/by" line ("${generatedLine.trim()}"); AI attribution is not allowed in commit messages.`,
    };
  }

  return { ok: true };
}

const FOOTER_TOKEN = /^[A-Za-z][\w-]*: \S/;

export function evaluateFooterLookalike(message: NullableMessage): Verdict {
  const [, ...paragraphs] = stripDiffAndComments(message ?? "")
    .trim()
    .split(/\n\s*\n/);
  const firstLine =
    paragraphs.length > 1 ? (paragraphs[0]?.split("\n")[0] ?? "") : "";
  return FOOTER_TOKEN.test(firstLine)
    ? {
        ok: false,
        message: `the body opens with "${firstLine}", which reads as a footer token, so commitlint sees no body; reword it so it does not start with "${firstLine.split(":")[0]}:".`,
      }
    : { ok: true };
}

function toRuleOutcome(verdict: Verdict): [true] | [false, string] {
  return verdict.ok ? [true] : [false, verdict.message];
}

const plugin = {
  rules: {
    "refs-trailer": (parsed: ParsedCommit) =>
      toRuleOutcome(evaluateRefsTrailer(parsed.raw)),
    "no-ai-attribution": (parsed: ParsedCommit) =>
      toRuleOutcome(evaluateAiAttribution(parsed.raw)),
    "footer-lookalike": (parsed: ParsedCommit) =>
      toRuleOutcome(evaluateFooterLookalike(parsed.raw)),
  },
};

export default plugin;
