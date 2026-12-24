import { UnknownTeamAddress } from "@/components/custom/error/unknown-team-address";
import { render } from "@testing-library/react";

const notFoundSignal = "NEXT_NOT_FOUND";
let mockPathname: string;
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

describe("UnknownTeamAddress", () => {
  it("is not found while the address is under the team tab", () => {
    mockPathname = "/team/507f1f77bcf86cd799439011/schedule";
    jest.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<UnknownTeamAddress />)).toThrow(notFoundSignal);
  });

  it("stays out of the way once the address has left the team tab, although the tab keeps it", () => {
    mockPathname = "/home";

    const { container } = render(<UnknownTeamAddress />);

    expect(container).toBeEmptyDOMElement();
  });
});
