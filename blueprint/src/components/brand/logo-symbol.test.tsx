import { renderToStaticMarkup } from "react-dom/server";
import { LogoSymbol } from "./logo-symbol";

it.each([
  ["adaptive", "currentColor"],
  ["brand", "#F6F4F5"],
] as const)("uses the public %s mark palette", (variant, leftFill) => {
  const view = renderToStaticMarkup(<LogoSymbol variant={variant} />);
  expect(
    [...view.matchAll(/fill="([^"]+)"/g)].map((match) => match[1]),
  ).toEqual([leftFill, "#FC7A56"]);
});
