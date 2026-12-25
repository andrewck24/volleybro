import { ApiClientError } from "@/lib/api/api-client";
import { errorInsteadOf, kindOfReadError } from "@/lib/api/read-error";
import type { ApiError } from "@/lib/api/parse-api-error";

const failure = (info: ApiError) => new ApiClientError(info.reason, info);

const notFound = failure({
  code: "NOT_FOUND",
  reason: "GAME_NOT_FOUND",
  status: 404,
});
const refused = failure({
  code: "AUTHORIZATION",
  reason: "NOT_TEAM_MEMBER",
  status: 403,
});
const malformedId = failure({
  code: "VALIDATION",
  reason: "INVALID_INPUT",
  status: 400,
});
const invalidStoredData = failure({
  code: "VALIDATION",
  reason: "INVALID_INPUT",
  details: [["email"]],
  status: 400,
});
const timeout = failure({ code: "TRANSIENT", reason: "TIMEOUT", status: 503 });
const offline = failure({
  code: "TRANSIENT",
  reason: "NETWORK_ERROR",
  status: 503,
});
const crash = failure({
  code: "UNEXPECTED",
  reason: "UNHANDLED_ERROR",
  status: 500,
});

it.each([
  ["a missing item", notFound, "dataNotFound"],
  ["a refused item", refused, "dataNotFound"],
  ["a malformed id", malformedId, "dataNotFound"],
  ["stored data that fails validation", invalidStoredData, "server"],
  ["a timeout", timeout, "connection"],
  ["a lost connection", offline, "connection"],
  ["a server failure", crash, "server"],
  ["an error of unknown origin", new Error("boom"), "server"],
])("sorts %s", (_case, error, kind) => {
  expect(kindOfReadError(error)).toBe(kind);
});

it("lets only a missing or refused item replace loaded data", () => {
  const data = { id: "game-1" };

  expect(errorInsteadOf(data, notFound)).toBe(notFound);
  expect(errorInsteadOf(data, refused)).toBe(refused);
  expect(errorInsteadOf(data, crash)).toBeUndefined();
  expect(errorInsteadOf(data, offline)).toBeUndefined();
  expect(errorInsteadOf(undefined, crash)).toBe(crash);
  expect(errorInsteadOf(undefined, undefined)).toBeUndefined();
});
