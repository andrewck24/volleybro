import { expect, test } from "@playwright/test";
import type { createFixture } from "./session-fixture";

type Fixture = Awaited<ReturnType<typeof createFixture>>;

type Checkpoint =
  | "anonymous_write"
  | "anonymous_navigation"
  | "owner_session"
  | "outsider_session"
  | "owner_navigation"
  | "owner_hydration"
  | "team_create"
  | "team_navigation"
  | "owner_read"
  | "outsider_read"
  | "outsider_write"
  | "persisted_read"
  | "reload"
  | "reload_heading";

function fixture(name: "OWNER" | "OUTSIDER"): Fixture {
  const input = process.env[`FUNCTIONAL_${name}`];
  if (!input)
    throw new Error("Missing synthetic fixture from the isolated runner");
  return JSON.parse(input) as Fixture;
}

function checkpointStatus(
  stage: Checkpoint,
  response: { status(): number } | null,
  expected: number,
) {
  const status = response?.status() ?? 0;
  console.log(`functional_http=${stage}:${String(status).padStart(3, "0")}`);
  expect(status).toBe(expected);
}

async function checkpoint<T>(
  stage: Checkpoint,
  action: () => Promise<T>,
): Promise<T> {
  console.log(`functional_checkpoint=${stage}_start`);
  try {
    const result = await action();
    console.log(`functional_checkpoint=${stage}_pass`);
    return result;
  } catch (error) {
    console.log(`functional_checkpoint=${stage}_fail`);
    throw error;
  }
}

test("real Better Auth session protects team creation and allows owner UI and API", async ({
  browser,
  request,
  baseURL,
}) => {
  const owner = fixture("OWNER");
  const outsider = fixture("OUTSIDER");
  await checkpoint("anonymous_write", async () => {
    const anonymous = await request.post("/api/teams", {
      data: { name: "Denied" },
    });
    checkpointStatus("anonymous_write", anonymous, 401);
  });

  const anonymousContext = await browser.newContext({ baseURL });
  const ownerContext = await browser.newContext({ baseURL });
  const outsiderContext = await browser.newContext({ baseURL });
  try {
    await checkpoint("anonymous_navigation", async () => {
      const anonymousPage = await anonymousContext.newPage();
      const response = await anonymousPage.goto("/team/new", {
        waitUntil: "domcontentloaded",
      });
      checkpointStatus("anonymous_navigation", response, 200);
      await expect(anonymousPage).toHaveURL(/\/auth\/sign-in$/);
    });
    await ownerContext.addCookies(owner.cookies);
    await outsiderContext.addCookies(outsider.cookies);
    for (const [context, user, stage] of [
      [ownerContext, owner, "owner_session"],
      [outsiderContext, outsider, "outsider_session"],
    ] as const) {
      await checkpoint(stage, async () => {
        const response = await context.request.get("/api/auth/get-session");
        checkpointStatus(stage, response, 200);
        expect((await response.json())?.user?.email).toBe(user.email);
      });
    }

    const page = await ownerContext.newPage();
    await Promise.all([
      checkpoint("owner_hydration", async () => {
        const userRead = await page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/api/users" &&
            response.request().method() === "GET",
        );
        checkpointStatus("owner_hydration", userRead, 200);
        expect((await userRead.json()).email).toBe(owner.email);
      }),
      checkpoint("owner_navigation", async () => {
        const response = await page.goto("/team/new", {
          waitUntil: "domcontentloaded",
        });
        checkpointStatus("owner_navigation", response, 200);
        await expect(page).toHaveURL(/\/team\/new$/);
        await expect(
          page.getByRole("heading", { name: "建立球隊" }),
        ).toBeVisible();
      }),
    ]);

    const id = await checkpoint("team_create", async () => {
      await page.getByLabel("隊伍名稱").fill("Synthetic team");
      await page.getByLabel("隊伍簡稱").fill("SYN");
      const [result] = await Promise.all([
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/api/teams" &&
            response.request().method() === "POST",
        ),
        page.getByRole("button", { name: "建立隊伍" }).click(),
      ]);
      checkpointStatus("team_create", result, 201);
      const { id } = await result.json();
      expect(id).toMatch(/^[a-f0-9]{24}$/i);
      return id as string;
    });
    await checkpoint("team_navigation", async () => {
      await expect(page).toHaveURL(new RegExp(`/team/${id}\\?tab=about$`));
    });

    const path = `/api/teams/${id}`;
    await checkpoint("owner_read", async () => {
      const read = await ownerContext.request.get(path);
      checkpointStatus("owner_read", read, 200);
      expect((await read.json()).name).toBe("Synthetic team");
    });
    await checkpoint("outsider_read", async () => {
      const read = await outsiderContext.request.get(path);
      checkpointStatus("outsider_read", read, 403);
    });
    await checkpoint("outsider_write", async () => {
      const write = await outsiderContext.request.patch(path, {
        data: { name: "Denied" },
      });
      checkpointStatus("outsider_write", write, 403);
    });
    await checkpoint("persisted_read", async () => {
      const persisted = await ownerContext.request.get(path);
      checkpointStatus("persisted_read", persisted, 200);
      expect((await persisted.json()).name).toBe("Synthetic team");
    });
    await checkpoint("reload", async () => {
      const response = await page.reload({ waitUntil: "domcontentloaded" });
      checkpointStatus("reload", response, 200);
    });
    await checkpoint("reload_heading", async () => {
      await expect(
        page.getByRole("heading", { name: "Synthetic team" }),
      ).toBeVisible();
    });
  } finally {
    await Promise.all([
      anonymousContext.close(),
      ownerContext.close(),
      outsiderContext.close(),
    ]);
  }
});
