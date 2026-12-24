import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormRadioGroup,
  FormRadioItem,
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

const ServeForm = ({
  onSubmit,
}: {
  onSubmit: (data: { serve: string }) => void;
}) => {
  const form = useForm({ defaultValues: { serve: "" } });

  return (
    <Form form={form} onSubmit={form.handleSubmit(onSubmit)}>
      <FormField
        control={form.control}
        name="serve"
        rules={{ required: true }}
        render={({ field }) => (
          <FormItem>
            <FormControl>
              <FormRadioGroup aria-label="本局發球權" {...field}>
                <FormRadioItem value="home">我方先發球</FormRadioItem>
                <FormRadioItem value="away">對方先發球</FormRadioItem>
              </FormRadioGroup>
            </FormControl>
          </FormItem>
        )}
      />
      <button type="submit">開始</button>
    </Form>
  );
};

describe("FormRadioGroup", () => {
  it("submits the chosen value", async () => {
    const user = userEvent.setup();
    const handleSubmit = jest.fn();
    render(<ServeForm onSubmit={handleSubmit} />);

    await user.click(screen.getByText("對方先發球"));
    await user.click(screen.getByRole("button", { name: "開始" }));

    expect(handleSubmit).toHaveBeenCalledWith(
      { serve: "away" },
      expect.anything(),
    );
    expect(screen.getByRole("radio", { name: "對方先發球" })).toBeChecked();
  });

  it("moves the focus to the choices when the field has an error", async () => {
    const user = userEvent.setup();
    render(<ServeForm onSubmit={jest.fn()} />);

    await user.click(screen.getByRole("button", { name: "開始" }));

    expect(screen.getByRole("radio", { name: "我方先發球" })).toHaveFocus();
  });
});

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
