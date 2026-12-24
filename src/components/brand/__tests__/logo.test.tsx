import {
  LogoType,
  TYPE_ARM_LEFT,
  TYPE_ARM_RIGHT,
  TYPE_LETTERS,
  TYPE_LETTERS_SHIFT,
  TYPE_VIEWBOX,
} from "@/components/brand/logo-type";
import { collect, type SvgLikeElement } from "@test/support/dom/svg-tree";

describe("LogoType", () => {
  it("renders the two v-arm paths plus 8 letter paths inside a translated group", () => {
    const elem = LogoType({});
    const svg = collect(elem, "svg")[0]!;
    const group = collect(elem, "g")[0]!;
    const armPaths = svg.props.children as SvgLikeElement[];
    const letterPaths = collect(group, "path");

    expect(svg.props.viewBox).toBe(TYPE_VIEWBOX);
    expect(group.props.transform).toBe(`translate(${TYPE_LETTERS_SHIFT} 0)`);
    expect(armPaths[0]!.props.d).toBe(TYPE_ARM_LEFT);
    expect(armPaths[1]!.props.d).toBe(TYPE_ARM_RIGHT);
    expect(letterPaths).toHaveLength(TYPE_LETTERS.length);
    expect(TYPE_LETTERS).toHaveLength(8);
  });
});
