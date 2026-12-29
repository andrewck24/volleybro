import { runInNewContext } from "node:vm";

export function evaluateActionsExpression(
  expression: string,
  context: Record<string, unknown>,
) {
  return runInNewContext(expression.replace(/^\$\{\{(.*)\}\}$/s, "$1"), {
    ...context,
  });
}
