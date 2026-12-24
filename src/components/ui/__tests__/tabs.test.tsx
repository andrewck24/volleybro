import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Tabs", () => {
  it("switches tabs when an arrow key moves the focus", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="players">
        <TabsList>
          <TabsTrigger value="players">成員</TabsTrigger>
          <TabsTrigger value="about">關於</TabsTrigger>
        </TabsList>
        <TabsContent value="players">成員名單</TabsContent>
        <TabsContent value="about">球隊資訊</TabsContent>
      </Tabs>,
    );

    await user.tab();
    await user.keyboard("{ArrowRight}");

    const about = screen.getByRole("tab", { name: "關於" });
    expect(about).toHaveFocus();
    expect(about).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("球隊資訊");
  });
});
