import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";

const TeamNameForm = () => {
  const form = useForm({ defaultValues: { name: "" } });

  return (
    <Form form={form} onSubmit={form.handleSubmit(() => {})}>
      <FormField
        control={form.control}
        name="name"
        rules={{ required: "請輸入隊伍名稱" }}
        render={({ field }) => (
          <FormItem>
            <FormLabel>隊伍名稱</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormDescription>20 字以內</FormDescription>
          </FormItem>
        )}
      />
      <button type="submit">儲存</button>
    </Form>
  );
};

describe("FormControl", () => {
  it("gives its field the label, description and error a screen reader reads", async () => {
    const user = userEvent.setup();
    render(<TeamNameForm />);
    const field = screen.getByRole("textbox", { name: "隊伍名稱" });

    expect(field).toHaveAccessibleDescription("20 字以內");
    expect(field).toBeValid();

    await user.click(screen.getByRole("button", { name: "儲存" }));

    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription("20 字以內 請輸入隊伍名稱");
  });
});
