import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FiPlus } from "react-icons/fi";
import { RiRepeat2Line } from "react-icons/ri";

type CardPlayer = {
  id: string;
  name?: string;
  number?: number;
  position: string;
};

export const Court = ({
  isHeightConstrained = true,
  className,
  children,
}: {
  isHeightConstrained?: boolean;
  className?: string;
  children?: React.ReactNode;
}) => {
  return (
    <div
      data-slot="Court"
      data-height={isHeightConstrained ? "constrained" : "free"}
      className={cn(
        "group/court flex aspect-11/9 w-full shrink-0 flex-row gap-2 bg-primary p-2",
        isHeightConstrained && "max-h-[35vh]",
        className,
      )}
    >
      {children}
    </div>
  );
};

export const Outside = ({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) => {
  return (
    <div
      className={cn(
        "grid w-[calc((100%-2.5rem-8px)*0.8/3.8)] shrink-0 grid-cols-1 gap-y-2 border-y-4 border-transparent",
        "grid-rows-[calc((100%-1rem)/3-0.5rem-4px)_4px_repeat(2,minmax(0,1fr))]",
        "before:col-start-1 before:row-start-2 before:border-b-4 before:border-dashed before:border-primary-foreground before:content-['']",
        className,
      )}
    >
      {children}
    </div>
  );
};

export const Inside = ({ children }: { children?: React.ReactNode }) => {
  return (
    <div className="relative grid min-w-0 flex-1 grid-cols-3 grid-rows-2 gap-2 border-4 border-primary-foreground bg-court-back-zone p-2 [grid-template-areas:'z4_z3_z2''z5_z6_z1'] before:absolute before:top-0 before:min-h-[calc((100%-1rem)/3)] before:w-full before:border-b-4 before:border-background before:bg-court before:content-[''] dark:before:border-primary-foreground">
      {children}
    </div>
  );
};

const Card = ({
  children,
  className,
  onClick,
  empty,
  toggled,
  ...props
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  empty?: boolean;
  toggled?: boolean;
  [key: string]: unknown;
}) => {
  return (
    <div
      className={cn(
        "@container-size relative flex size-full flex-col items-center justify-center",
        "rounded-lg border-4 border-primary-foreground bg-card px-1 text-foreground dark:bg-foreground dark:text-card",
        "z-1 transition-all duration-200",
        empty && "border-primary-foreground/50 bg-primary-foreground/50",
        toggled &&
          "bg-primary text-primary-foreground dark:bg-primary dark:text-primary-foreground",
        className,
      )}
      onClick={onClick}
      {...props}
    >
      {children}
    </div>
  );
};

const Number = ({ children }: { children?: React.ReactNode }) => {
  return (
    <p
      className={cn(
        "flex items-center justify-center",
        "text-[min(3rem,60cqh,70cqw)] leading-none font-bold [&>svg]:size-[1em]",
        "group-data-[height=free]/court:text-[2.45rem]",
      )}
    >
      {children}
    </p>
  );
};

const Position = ({ children }: { children?: React.ReactNode }) => {
  return (
    <p
      className={cn(
        "flex items-center justify-center",
        "text-[min(1.25rem,30cqh)] leading-none font-normal [&>svg]:size-[1em]",
        "group-data-[height=free]/court:text-[1.25rem]",
      )}
    >
      {children}
    </p>
  );
};

export const SubIndicator = ({ number }: { number: number }) => {
  return (
    <Badge
      className={cn(
        "absolute aspect-square h-6 w-6",
        "flex items-center justify-center",
        "m-1 rounded-full border-2 border-primary-foreground",
        "transition-all duration-200",
        "text-primary-foreground [&>svg]:size-5",
        "-top-3 -right-3 bg-primary",
      )}
    >
      <RiRepeat2Line />
      <span className="sr-only">替補</span>
      <span className="flex w-6 justify-center">{number}</span>
    </Badge>
  );
};

export const PlayerCard = ({
  player,
  toggled,
  list,
  courtPosition,
  onClick,
  children,
}: {
  player: CardPlayer | null;
  toggled: boolean;
  list: string;
  courtPosition?: number;
  onClick: () => void;
  children?: React.ReactNode;
}) => {
  return (
    <Card
      data-player-card=""
      style={list === "starting" ? { gridArea: `z${courtPosition}` } : {}}
      toggled={toggled}
      empty={!player}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {player ? (
        <>
          {children}
          <Number>{player.number}</Number>
          <Position>{player.position}</Position>
        </>
      ) : (
        <>
          <Number>
            <FiPlus />
          </Number>
          <Position />
        </>
      )}
    </Card>
  );
};

const LoadingCard = ({ className }: { className?: string }) => {
  return (
    <Card className={cn("motion-safe:animate-pulse", className)}>
      <Number />
      <Position />
    </Card>
  );
};

export const PlaceholderCard = ({ className }: { className?: string }) => {
  return (
    <Card className={cn("border-transparent bg-transparent", className)}>
      <Number />
      <Position />
    </Card>
  );
};

export const AdjustButton = ({
  onClick,
  children,
}: {
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  children?: React.ReactNode;
}) => {
  return (
    <div className="@container-size z-10 min-h-0" onClick={onClick}>
      <div
        className={cn(
          "flex size-full flex-col items-center justify-center",
          "gap-[min(0.5rem,8cqh)] text-[min(1rem,30cqh)] leading-none",
          "text-primary-foreground [&>svg]:size-[min(2.5rem,52cqh)]",
        )}
      >
        {children}
      </div>
    </div>
  );
};

export const LoadingCourt = ({ className }: { className?: string }) => {
  return (
    <Court className={className}>
      <Outside>
        <AdjustButton />
        {Array.from({ length: 2 }).map((_, i) => (
          <LoadingCard key={i} />
        ))}
      </Outside>
      <Inside>
        {Array.from({ length: 6 }).map((_, i) => (
          <LoadingCard key={i} />
        ))}
      </Inside>
    </Court>
  );
};
