import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { useSWRConfig } from "swr";

export const RefreshAll = () => {
  const { mutate } = useSWRConfig();
  const [settled, setSettled] = useState(0);
  const handleClick = async () => {
    await mutate(() => true);
    setSettled((count) => count + 1);
  };
  return (
    <>
      <button onClick={() => void handleClick()}>全部重新整理</button>
      <output aria-label="重新整理次數">{settled}</output>
    </>
  );
};

export const refreshAll = async () => {
  const marker = screen.getByRole("status", { name: "重新整理次數" });
  const next = Number(marker.textContent) + 1;
  await userEvent.click(screen.getByRole("button", { name: "全部重新整理" }));
  await waitFor(() => expect(marker).toHaveTextContent(String(next)));
};
