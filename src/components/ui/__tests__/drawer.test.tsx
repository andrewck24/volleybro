import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { queryByAttribute, render } from "@testing-library/react";

describe("DrawerContent", () => {
  it("covers the web content viewport without safe-area overreach", () => {
    render(
      <Drawer open>
        <DrawerContent />
      </Drawer>,
    );

    expect(
      queryByAttribute("class", document.body, /bg-black[/]80/),
    ).toHaveClass("inset-0");
  });
});
