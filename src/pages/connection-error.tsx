import { ConnectionErrorState } from "@/components/layout/connection-error-state";
import type { GetServerSideProps } from "next";

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.statusCode = 503;
  res.setHeader("Cache-Control", "private, no-store");
  return { props: {} };
};

export default ConnectionErrorState;
