import { Account } from "@/components/user/account";
import { useUser } from "@/hooks/use-data";
import AccountPage from "@/app/(tabs)/@user/user/[userId]/page";
import Menu from "@/components/user/menu";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { deferred } from "@test/support/gates";
import { server } from "@test/support/msw/server";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";

vi.mock("next/navigation", () => ({
  usePathname: () => "/user/1",
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

beforeEach(() => localStorage.clear());

it("keeps the editor open during a save and updates both pages without a reload", async () => {
  const gate = deferred();
  let storedName = "原本";
  let sentUserId: unknown;
  let reads = 0;
  server.use(
    http.get("/api/users", () => {
      reads++;
      return HttpResponse.json({
        id: "1",
        name: storedName,
        email: "test@example.com",
      });
    }),
    http.post("/api/auth/update-user", async ({ request }) => {
      const body = (await request.json()) as { name: string; userId: string };
      sentUserId = body.userId;
      await gate.promise;
      storedName = body.name;
      return HttpResponse.json({ status: true });
    }),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Menu />
      {await AccountPage({ params: Promise.resolve({ userId: "1" }) })}
    </SwrIsolation>,
  );
  expect(await screen.findByRole("link", { name: "原本" })).toHaveAttribute(
    "href",
    "/user/1",
  );
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  const dialog = screen.getByRole("dialog", { name: "姓名" });
  const input = within(dialog).getByLabelText("姓名");
  await user.clear(input);
  await user.type(input, "新名字");
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  await user.keyboard("{Escape}");
  expect(dialog).toBeVisible();
  expect(input).toHaveValue("新名字");
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  gate.release();
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(screen.getByRole("link", { name: "新名字" })).toBeVisible();
  expect(screen.getByRole("button", { name: /新名字/ })).toBeVisible();
  expect(storedName).toBe("新名字");
  expect(sentUserId).toBe("1");
  await waitFor(() => expect(reads).toBeGreaterThan(1));
  await user.click(screen.getByRole("button", { name: /新名字/ }));
  expect(screen.getByRole("dialog", { name: "姓名" })).toBeVisible();
});

it("keeps the text and shows a reason when saving fails", async () => {
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: "原本", email: "test@example.com" }),
    ),
    http.post("/api/auth/update-user", () =>
      HttpResponse.json({}, { status: 500 }),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByText("原本");
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  const dialog = screen.getByRole("dialog", { name: "姓名" });
  const input = within(dialog).getByLabelText("姓名");
  await user.clear(input);
  await user.type(input, "新名字");
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  const notice = await screen.findByRole("alertdialog", {
    name: "哎呀，發球掛網！",
  });
  expect(notice).toHaveTextContent("伺服器暫時無法處理你的請求");
  await user.click(within(notice).getByRole("button", { name: "知道了" }));
  await waitFor(() => expect(input).toHaveFocus());
  expect(input).toHaveValue("新名字");
});

it("validates edits and permits an unchanged long Google name", async () => {
  const original = "g".repeat(41);
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: original, email: "test@example.com" }),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByText(original);
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  let dialog = screen.getByRole("dialog", { name: "姓名" });
  expect(within(dialog).getByRole("button", { name: "完成" })).toBeEnabled();
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  dialog = screen.getByRole("dialog", { name: "姓名" });
  const input = within(dialog).getByLabelText("姓名");
  await user.clear(input);
  await user.type(input, "   ");
  expect(within(dialog).getByText("請輸入姓名")).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "完成" })).toBeDisabled();
  await user.clear(input);
  await user.type(input, "a".repeat(40));
  expect(within(dialog).getByRole("button", { name: "完成" })).toBeEnabled();
  await user.type(input, "a");
  expect(within(dialog).getByText("姓名最多 40 個字")).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "完成" })).toBeDisabled();
});

it("keeps the draft when offline", async () => {
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: "原本", email: "test@example.com" }),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByText("原本");
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  const dialog = screen.getByRole("dialog", { name: "姓名" });
  const input = within(dialog).getByLabelText("姓名");
  await user.clear(input);
  await user.type(input, "新名字");
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  const notice = screen.getByRole("alertdialog", { name: "尚未儲存" });
  expect(notice).toHaveTextContent("目前沒有網路，連線後才能儲存");
  await user.click(within(notice).getByRole("button", { name: "知道了" }));
  await waitFor(() => expect(input).toHaveFocus());
  expect(input).toHaveValue("新名字");
  vi.restoreAllMocks();
});

it("asks before discarding a changed name", async () => {
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: "原本", email: "test@example.com" }),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByText("原本");
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  const dialog = screen.getByRole("dialog", { name: "姓名" });
  await user.type(within(dialog).getByLabelText("姓名"), "新");
  await user.click(within(dialog).getByRole("button", { name: "取消" }));
  expect(
    screen.getByRole("alertdialog", { name: "要捨棄這次修改嗎？" }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: "繼續編輯" }));
  expect(within(dialog).getByLabelText("姓名")).toHaveValue("原本新");
  await user.click(within(dialog).getByRole("button", { name: "取消" }));
  await user.click(screen.getByRole("button", { name: "捨棄修改" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
});

function RereadAccount() {
  const { mutate } = useUser();
  return <button onClick={() => void mutate()}>reread</button>;
}

const switchableSession = () => {
  const names: Record<string, string> = { "1": "原本", "2": "另一人" };
  let sessionId = "1";
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({
        id: sessionId,
        name: names[sessionId],
        email: "test@example.com",
      }),
    ),
    http.post("/api/auth/update-user", async ({ request }) => {
      const body = (await request.json()) as { name: string; userId: string };
      if (body.userId !== sessionId)
        return HttpResponse.json(
          { code: "UNAUTHORIZED", reason: "SESSION_REQUIRED" },
          { status: 401 },
        );
      names[sessionId] = body.name;
      return HttpResponse.json({ status: true });
    }),
  );
  return {
    names,
    signInAs: (id: string) => {
      sessionId = id;
    },
  };
};

const signInElsewhere = (accountId: string) =>
  act(() => {
    const marker = crypto.randomUUID();
    localStorage.setItem("active-team-sign-in", marker);
    localStorage.setItem("active-team-account", `${marker}:${accountId}`);
    window.dispatchEvent(
      new StorageEvent("storage", { key: "active-team-sign-in" }),
    );
  });

async function editName() {
  const session = switchableSession();
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <RereadAccount />
      <Menu />
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByRole("link", { name: "原本" });
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  const dialog = screen.getByRole("dialog", { name: "姓名" });
  const input = within(dialog).getByLabelText("姓名");
  await user.type(input, "新");
  return { session, user, dialog, input };
}

async function editThenRereadAsAnotherAccount() {
  const editing = await editName();
  editing.session.signInAs("2");
  signInElsewhere("2");
  fireEvent.click(screen.getByText("reread"));
  await screen.findByRole("link", { name: "另一人", hidden: true });
  return editing;
}

it("keeps the draft when the server refuses a save after the account changes", async () => {
  const { session, user, dialog, input } =
    await editThenRereadAsAnotherAccount();
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  const notice = await screen.findByRole("alertdialog", { name: "登入逾期" });
  expect(notice).toHaveTextContent("請重新登入");
  await user.click(within(notice).getByRole("button", { name: "知道了" }));
  expect(input).toHaveValue("原本新");
  expect(session.names).toEqual({ "1": "原本", "2": "另一人" });
});

it("does not put the saved name on another account's cached details", async () => {
  const { session, user, dialog } = await editThenRereadAsAnotherAccount();
  session.signInAs("1");
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(session.names["1"]).toBe("原本新");
  expect(screen.getByRole("link", { name: "另一人" })).toBeVisible();
});

it("keeps the draft and stores nothing after the same account signs in again", async () => {
  const { session, user, dialog, input } = await editName();
  signInElsewhere("1");
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  const notice = await screen.findByRole("alertdialog", { name: "登入逾期" });
  expect(notice).toHaveTextContent("請重新登入");
  await user.click(within(notice).getByRole("button", { name: "知道了" }));
  expect(input).toHaveValue("原本新");
  expect(session.names["1"]).toBe("原本");
});

it("keeps the draft on unauthorized save without dispatching a redirect event", async () => {
  const unauthorized = vi.fn();
  window.addEventListener("api:unauthorized", unauthorized);
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: "原本", email: "test@example.com" }),
    ),
    http.post("/api/auth/update-user", () =>
      HttpResponse.json({}, { status: 401 }),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByText("原本");
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  const dialog = screen.getByRole("dialog", { name: "姓名" });
  const input = within(dialog).getByLabelText("姓名");
  await user.type(input, "新");
  await user.click(within(dialog).getByRole("button", { name: "完成" }));
  const notice = await screen.findByRole("alertdialog", { name: "登入逾期" });
  expect(notice).toHaveTextContent("請重新登入");
  await user.click(within(notice).getByRole("button", { name: "知道了" }));
  expect(input).toHaveValue("原本新");
  expect(unauthorized).not.toHaveBeenCalled();
  window.removeEventListener("api:unauthorized", unauthorized);
});

it("explains when the account marker cannot confirm identity", async () => {
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: "原本", email: "test@example.com" }),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByText("原本");
  act(() => {
    localStorage.setItem("active-team-sign-in", "invalid");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "active-team-sign-in" }),
    );
  });
  expect(screen.queryByText("原本")).not.toBeInTheDocument();
  expect(screen.queryByText("test@example.com")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /姓名/ }));
  const notice = screen.getByRole("alertdialog", { name: "登入逾期" });
  expect(notice).toHaveTextContent("請重新登入");
  await user.click(within(notice).getByRole("button", { name: "知道了" }));
  expect(screen.getByRole("button", { name: /姓名/ })).toHaveFocus();
});

it("retries an account read that failed", async () => {
  let available = false;
  server.use(
    http.get("/api/users", () =>
      available
        ? HttpResponse.json({
            id: "1",
            name: "原本",
            email: "test@example.com",
          })
        : HttpResponse.json({}, { status: 500 }),
    ),
  );
  const user = userEvent.setup();
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByRole("button", { name: "再試一次" });
  available = true;
  await user.click(screen.getByRole("button", { name: "再試一次" }));
  expect(await screen.findByText("原本")).toBeVisible();
});

it("does not show account details or editing for another user id", async () => {
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: "原本", email: "test@example.com" }),
    ),
  );
  render(
    <SwrIsolation>
      {await AccountPage({ params: Promise.resolve({ userId: "2" }) })}
    </SwrIsolation>,
  );
  expect(await screen.findByText("找不到這筆資料")).toBeVisible();
  expect(screen.queryByText("原本")).not.toBeInTheDocument();
  expect(screen.queryByText("test@example.com")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /姓名/ }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /設定/ })).toHaveAttribute(
    "href",
    "/user",
  );
});

it("hides stale account details when the sign-in marker changes", async () => {
  localStorage.clear();
  server.use(
    http.get("/api/users", () =>
      HttpResponse.json({ id: "1", name: "原本", email: "test@example.com" }),
    ),
  );
  render(
    <SwrIsolation>
      <Account userId="1" />
    </SwrIsolation>,
  );
  await screen.findByText("原本");
  act(() => {
    localStorage.setItem("active-team-sign-in", crypto.randomUUID());
    window.dispatchEvent(
      new StorageEvent("storage", { key: "active-team-sign-in" }),
    );
  });
  await waitFor(() =>
    expect(screen.queryByText("原本")).not.toBeInTheDocument(),
  );
  expect(screen.queryByText("test@example.com")).not.toBeInTheDocument();
});
