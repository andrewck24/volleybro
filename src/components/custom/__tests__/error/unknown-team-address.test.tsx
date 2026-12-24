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

const address = "/team/507f1f77bcf86cd799439011/schedule";

describe("UnknownTeamAddress", () => {
  it.each([address, "/team/507f1f77bcf86cd799439011/%E6%88%90%E5%93%A1"])(
    "is not found at its own address %s",
    (path) => {
      mockPathname = path;
      jest.spyOn(console, "error").mockImplementation(() => {});

      expect(() =>
        render(<UnknownTeamAddress address={decodeURIComponent(path)} />),
      ).toThrow(notFoundSignal);
    },
  );

  it.each(["/home", "/team/new"])(
    "stays out of the way at %s, although the team tab keeps it",
    (path) => {
      mockPathname = path;

      const { container } = render(<UnknownTeamAddress address={address} />);

      expect(container).toBeEmptyDOMElement();
    },
  );
});
