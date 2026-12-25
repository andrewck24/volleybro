import { toastManager } from "@/components/ui/use-toast";
import { act, screen, waitFor } from "@testing-library/react";

export const anyToast = () =>
  screen.queryAllByText(/./, { selector: '[data-slot="ToastTitle"]' });

export const dismissToast = async () => {
  act(() => toastManager.close());
  await waitFor(() => expect(anyToast()).toHaveLength(0));
};
