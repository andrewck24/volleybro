declare module "jest-axe" {
  type AxeResults = { violations: { id: string }[] };
  export function axe(html: Element | string): Promise<AxeResults>;
  export const toHaveNoViolations: {
    toHaveNoViolations(results: AxeResults): {
      pass: boolean;
      message(): string;
    };
  };
}
