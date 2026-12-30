import { CreateForm } from "@/components/team/players/create-form";
import { Toaster } from "@/components/ui/toaster";
import { ERROR_MESSAGES } from "@/lib/api/error-messages";
import { SwrIsolation } from "@test/support/react/swr-isolation";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { server } from "@test/support/msw/server";

const mockPush = vi.fn();
const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

const TEAM_ID = "507f1f77bcf86cd799439011";

let submittedBodies: Record<string, unknown>[];

Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  submittedBodies = [];
  server.use(
    http.post(`/api/teams/${TEAM_ID}/players`, async ({ request }) => {
      submittedBodies.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({ id: "player-1" });
    }),
  );
});

async function pasteIntoField(field: HTMLElement, text: string) {
  await userEvent.click(field);
  await userEvent.paste(text);
}

async function setup({
  email,
  onCreated,
}: { email?: string; onCreated?: (id: string) => void } = {}) {
  render(
    <SwrIsolation>
      <CreateForm teamId={TEAM_ID} onCreated={onCreated} />
      <Toaster />
    </SwrIsolation>,
  );
  const nameField = await screen.findByPlaceholderText("輸入姓名");
  await pasteIntoField(nameField, "New Player");
  if (email) {
    await pasteIntoField(
      screen.getByPlaceholderText("user@example.com"),
      email,
    );
  }
  await userEvent.click(screen.getByRole("button", { name: /新增球員/ }));
}

describe("CreateForm", () => {
  it("shows a failed submit once, in the form, and raises no toast", async () => {
    server.use(
      http.post(`/api/teams/${TEAM_ID}/players`, () =>
        HttpResponse.json(
          { code: "UNEXPECTED", reason: "UNHANDLED_ERROR" },
          { status: 500 },
        ),
      ),
    );
    await setup();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(ERROR_MESSAGES.SERVER_ERROR.title);
    expect(alert).toHaveTextContent(ERROR_MESSAGES.SERVER_ERROR.description);
    expect(
      screen.getAllByText(ERROR_MESSAGES.SERVER_ERROR.description),
    ).toHaveLength(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("replaces with the new player's page on success", async () => {
    await setup();

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/team/${TEAM_ID}/players/player-1`,
      ),
    );
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.queryByText("球員已新增")).not.toBeInTheDocument();
  });

  it("opens the new player from the window without a success toast", async () => {
    const onCreated = vi.fn();
    await setup({ onCreated });
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith("player-1"));
    expect(screen.queryByText("球員已新增")).not.toBeInTheDocument();
  });

  it("offers the role field only once an email makes it an invitation", async () => {
    render(
      <SwrIsolation>
        <CreateForm teamId={TEAM_ID} />
      </SwrIsolation>,
    );

    await screen.findByPlaceholderText("輸入姓名");
    expect(screen.queryByText("角色")).not.toBeInTheDocument();

    await pasteIntoField(
      screen.getByPlaceholderText("user@example.com"),
      "invitee@example.com",
    );

    expect(await screen.findByText("角色")).toBeInTheDocument();
  });

  it("shows the label of the chosen position and role", async () => {
    render(
      <SwrIsolation>
        <CreateForm teamId={TEAM_ID} />
      </SwrIsolation>,
    );
    await pasteIntoField(
      await screen.findByPlaceholderText("user@example.com"),
      "invitee@example.com",
    );
    const position = screen.getByRole("combobox", { name: "位置" });
    const role = await screen.findByRole("combobox", { name: "角色" });
    expect(position).toHaveTextContent("無");
    expect(role).toHaveTextContent("一般成員");

    await userEvent.click(position);
    await userEvent.click(
      await screen.findByRole("option", { name: "舉球員 (S)" }),
    );

    await waitFor(() => expect(position).toHaveTextContent("舉球員 (S)"));
  });

  it("submits no role when no email was filled in", async () => {
    await setup();

    await waitFor(() => expect(submittedBodies).toHaveLength(1));
    expect(submittedBodies[0]).not.toHaveProperty("role");
  });

  it("submits no role when the email is cleared again", async () => {
    render(
      <SwrIsolation>
        <CreateForm teamId={TEAM_ID} />
      </SwrIsolation>,
    );

    const nameField = await screen.findByPlaceholderText("輸入姓名");
    await pasteIntoField(nameField, "New Player");
    const emailField = screen.getByPlaceholderText("user@example.com");
    await pasteIntoField(emailField, "invitee@example.com");
    await screen.findByText("角色");
    await userEvent.click(screen.getByRole("combobox", { name: "角色" }));
    await userEvent.click(
      await screen.findByRole("option", { name: "管理員" }),
    );
    await userEvent.clear(emailField);
    expect(screen.queryByText("角色")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /新增球員/ }));

    await waitFor(() => expect(submittedBodies).toHaveLength(1));
    expect(submittedBodies[0]).not.toHaveProperty("role");
  });
});
