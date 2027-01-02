import {
  expect,
  test,
  type APIResponse,
  type Response,
} from "@playwright/test";
import { signedInUser } from "./support/signed-in-user";

const SUMMARY_DEDUPING_INTERVAL_MS = 2000;

async function body<T>(response: APIResponse | Response): Promise<T> {
  expect(response.ok(), `${response.url()} ${response.status()}`).toBe(true);
  return response.json();
}

test("after the list deduplication interval, home shows the recorded score and match result", async ({
  context,
  page,
}) => {
  await context.addCookies(signedInUser("RECORDER").cookies);
  let lastListRead = 0;
  page.on("response", (response) => {
    if (
      new URL(response.url()).pathname === "/api/games" &&
      response.request().method() === "GET"
    )
      lastListRead = Date.now();
  });

  const team = await body<{ id: string }>(
    await context.request.post("/api/teams", {
      data: { name: "Synthetic recorders" },
    }),
  );
  const path = `/api/teams/${team.id}`;
  const [owner] = await body<{ id: string }[]>(
    await context.request.get(`${path}/players`),
  );
  const starters = [owner!.id];
  for (const number of [2, 3, 4, 5, 6]) {
    const player = await body<{ id: string }>(
      await context.request.post(`${path}/players`, {
        data: { name: `Synthetic player ${number}`, number },
      }),
    );
    starters.push(player.id);
  }
  await body(
    await context.request.patch(`${path}/lineups`, {
      data: [
        {
          options: { liberoReplaceMode: 0, liberoReplacePosition: "" },
          starting: starters.map((id) => ({ id })),
          liberos: [],
          substitutes: [],
        },
      ],
    }),
  );

  await page.goto("/home");
  await expect(page.getByText("沒有比賽")).toBeVisible();
  const loadedDocument = await page.evaluateHandle(() => document);

  await page.getByRole("button", { name: "新增比賽" }).click();
  const [created] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/games" &&
        response.request().method() === "POST",
    ),
    page.getByRole("button", { name: "建立比賽" }).click(),
  ]);
  const { id } = await body<{ id: string }>(created);
  const overview = `/game/${id}`;
  await expect(page).toHaveURL(new RegExp(`${overview}$`));

  await page.getByRole("button", { name: "新增一局" }).click();
  await page.getByRole("button", { name: "開始新一局" }).click();
  await page.getByRole("button", { name: /對方失分/ }).click();
  await page.getByRole("button", { name: "對方發球失誤" }).click();
  const [saved] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.startsWith(`/api/games/${id}/`) &&
        response.request().method() === "PUT",
    ),
    page.getByRole("dialog", { name: "逐球紀錄" }).getByText("發球").click(),
  ]);
  expect(saved.ok()).toBe(true);

  await page.getByRole("button", { name: "比賽總覽" }).click();
  const scoredSet = page.getByRole("button", { name: "第 1 局 進行中 1：0" });
  await expect(scoredSet).toBeVisible();

  await page.waitForTimeout(
    Math.max(0, lastListRead + SUMMARY_DEDUPING_INTERVAL_MS - Date.now()),
  );
  await page.getByRole("button", { name: "回到首頁" }).click();
  const listed = page.getByRole("link", { name: /Synthetic recorders/ });
  await expect(listed).toHaveAttribute("href", overview);
  expect(await loadedDocument.evaluate((held) => held === document)).toBe(true);
  await expect(listed).toHaveAccessibleName(
    /Synthetic recorders.*對手.*0.*0.*1.*0/,
  );

  await page.reload();
  await expect(listed).toHaveAccessibleName(
    /Synthetic recorders.*對手.*0.*0.*1.*0/,
  );
  await listed.click();
  await expect(scoredSet).toBeVisible();
  await page.getByRole("button", { name: "比賽設定" }).click();
  await page.getByRole("button", { name: /^結束比賽/ }).click();
  await page.getByRole("button", { name: "完成" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "結束比賽" })
    .click();
  await expect(page.getByRole("alertdialog")).not.toBeVisible();
  await page
    .getByRole("dialog", { name: "比賽設定" })
    .getByRole("button", { name: "關閉" })
    .click();
  await page.waitForTimeout(
    Math.max(0, lastListRead + SUMMARY_DEDUPING_INTERVAL_MS - Date.now()),
  );
  await page.getByRole("button", { name: "回到首頁" }).click();
  await expect(listed).toHaveAccessibleName(/獲勝/);
});
