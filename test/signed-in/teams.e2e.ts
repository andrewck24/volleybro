import { expect, test } from "@playwright/test";
import type { createFixture } from "./session-fixture";

type Fixture = Awaited<ReturnType<typeof createFixture>>;

function fixture(name: "OWNER" | "OUTSIDER"): Fixture {
  const input = process.env[`SIGNED_IN_${name}`];
  if (!input) throw new Error("Run this suite through `pnpm test:signed-in`");
  return JSON.parse(input) as Fixture;
}

test("a visitor is refused, an owner keeps a new team, and another user cannot read or change it", async ({
  browser,
  request,
  baseURL,
}) => {
  const owner = fixture("OWNER");
  const outsider = fixture("OUTSIDER");
  const anonymousWrite = await request.post("/api/teams", {
    data: { name: "Denied" },
  });
  expect(anonymousWrite.status()).toBe(401);

  const anonymousContext = await browser.newContext({ baseURL });
  const ownerContext = await browser.newContext({ baseURL });
  const outsiderContext = await browser.newContext({ baseURL });
  try {
    const anonymousPage = await anonymousContext.newPage();
    await anonymousPage.goto("/team/new");
    await expect(anonymousPage).toHaveURL(/\/auth\/sign-in$/);

    await ownerContext.addCookies(owner.cookies);
    await outsiderContext.addCookies(outsider.cookies);
    for (const [context, user] of [
      [ownerContext, owner],
      [outsiderContext, outsider],
    ] as const) {
      const session = await context.request.get("/api/auth/get-session");
      expect((await session.json())?.user?.email).toBe(user.email);
    }

    const page = await ownerContext.newPage();
    const userRead = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/users" &&
        response.request().method() === "GET",
    );
    await page.goto("/team/new");
    expect((await (await userRead).json()).email).toBe(owner.email);
    await expect(page.getByRole("heading", { name: "建立球隊" })).toBeVisible();

    await page.getByLabel("隊伍名稱").fill("Synthetic team");
    await page.getByLabel("隊伍簡稱").fill("SYN");
    const [created] = await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === "/api/teams" &&
          response.request().method() === "POST",
      ),
      page.getByRole("button", { name: "建立隊伍" }).click(),
    ]);
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    expect(id).toMatch(/^[a-f0-9]{24}$/i);
    await expect(page).toHaveURL(new RegExp(`/team/${id}\\?tab=about$`));

    const path = `/api/teams/${id}`;
    const ownerRead = await ownerContext.request.get(path);
    expect(ownerRead.status()).toBe(200);
    expect((await ownerRead.json()).name).toBe("Synthetic team");

    const outsiderRead = await outsiderContext.request.get(path);
    expect(outsiderRead.status()).toBe(403);
    const outsiderWrite = await outsiderContext.request.patch(path, {
      data: { name: "Denied" },
    });
    expect(outsiderWrite.status()).toBe(403);
    const afterDenial = await ownerContext.request.get(path);
    expect((await afterDenial.json()).name).toBe("Synthetic team");

    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Synthetic team" }),
    ).toBeVisible();
  } finally {
    await Promise.all([
      anonymousContext.close(),
      ownerContext.close(),
      outsiderContext.close(),
    ]);
  }
});
