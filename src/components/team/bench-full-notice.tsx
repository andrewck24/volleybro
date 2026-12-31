import { RiInformationLine } from "react-icons/ri";

export const BenchFullNotice = ({ id }: { id: string }) => (
  <p
    id={id}
    className="flex items-center gap-1 text-sm font-normal text-muted-foreground"
  >
    <RiInformationLine aria-hidden className="shrink-0" />
    已達替補人數上限
  </p>
);
