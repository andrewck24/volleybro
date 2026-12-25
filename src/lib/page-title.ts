import { ERROR_PAGE_MESSAGES } from "@/lib/api/error-messages";
import { PAGE_TITLES, WINDOW_TITLES } from "@/lib/page-title-table";

export const APP_NAME = "VolleyBro";
export const LANDING_TITLE = `${APP_NAME}｜排球比賽記錄與技術統計 App`;

const isAddressOf = (pattern: string, pathname: string) => {
  const parts = pattern.split("/");
  const segments = pathname.split("/");
  return (
    parts.length === segments.length &&
    parts.every((part, index) =>
      part.startsWith("[") ? segments[index] !== "" : part === segments[index],
    )
  );
};

const patternOf = (pathname: string) =>
  Object.keys(PAGE_TITLES).find((pattern) => isAddressOf(pattern, pathname));

export const isWindowAddress = (pathname: string) =>
  (patternOf(pathname) ?? "") in WINDOW_TITLES;

export const documentTitleOf = (title: string) => `${title} | ${APP_NAME}`;

export const SIGN_IN_TITLE = documentTitleOf("登入");

export const titleOfAddress = (pathname: string) =>
  documentTitleOf(
    PAGE_TITLES[patternOf(pathname) ?? ""] ??
      ERROR_PAGE_MESSAGES.pageNotFound.title,
  );
