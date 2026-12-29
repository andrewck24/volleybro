"use client";
import { TeamName } from "@/components/custom/team-name";
import { DraftRow } from "@/components/game/new/draft-row";
import { Choice, ChoiceGroup } from "@/components/game/settings/choice-group";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { category, division, phase } from "@/lib/constants/match";
import type { MatchInfoChange, TeamSide } from "@/entities/game";
import type { TMatchInfoForm } from "@/lib/features/game/types";
import { TEAM_NICKNAME_HINT, TeamNicknameSchema } from "@/shared/team-nickname";
import { format } from "date-fns";
import { zhTW } from "date-fns/locale";
import { useId, useState, type ComponentProps } from "react";
import { RiCalendarLine } from "react-icons/ri";

const matchDate = (date: Date) => format(date, "PPP", { locale: zhTW });
const summarize = (...values: (string | undefined)[]) =>
  values.filter(Boolean).join(" · ");

type SaveMatchInfo = (change: MatchInfoChange) => Promise<boolean>;

const MatchInfoRow = <T extends MatchInfoChange>({
  onSave,
  onChange,
  ...props
}: Omit<ComponentProps<typeof DraftRow<T>>, "onSave"> & {
  onSave?: SaveMatchInfo;
}) => (
  <DraftRow<T>
    {...props}
    onChange={onChange}
    onSave={
      onSave &&
      (async (value, initial) => {
        const change = Object.fromEntries(
          (Object.keys(value) as (keyof T)[])
            .filter((field) => value[field] !== initial[field])
            .map((field) => [field, value[field]]),
        );
        return Object.keys(change).length === 0 || onSave(change);
      })
    }
  />
);

const shortNameError = (value: string) =>
  TeamNicknameSchema.safeParse(value).success ? undefined : TEAM_NICKNAME_HINT;

const TeamNameBlock = ({
  side,
  name,
  nickname,
}: {
  side: TeamSide;
  name: string;
  nickname?: string;
}) => {
  const label = side === "home" ? "我方" : "對手";

  return (
    <span className="flex h-11 min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className={cn(
          "w-1 shrink-0 self-stretch rounded-full",
          side === "home" ? "bg-primary-text" : "bg-away-text",
        )}
      />
      <span className="min-w-0">
        {name && name !== label && <span className="sr-only">{label}</span>}
        <TeamName className="text-body-list leading-5 font-medium">
          {name || label}
        </TeamName>
        {nickname && (
          <TeamName className="text-subheadline leading-5 text-muted-foreground">
            {nickname}
          </TeamName>
        )}
      </span>
    </span>
  );
};

type Names = TMatchInfoForm["teams"];

export const TeamNamesRow = ({
  teams,
  teamName = "",
  teamNickname,
  onChange = () => {},
  onSave,
}: {
  teams: Names;
  teamName?: string;
  teamNickname?: string;
  onChange?: (teams: Names) => void;
  onSave?: SaveMatchInfo;
}) => {
  const homeName = onSave
    ? teams.home.name || ""
    : teams.home.name || undefined;
  const homeNickname = onSave
    ? (teams.home.nickname ?? "")
    : teams.home.nickname;
  const awayName = teams.away.name || "";
  const awayNickname = teams.away.nickname ?? "";
  return (
    <MatchInfoRow
      label="隊伍資訊"
      value={{ homeName, homeNickname, awayName, awayNickname }}
      summary={
        <span className="grid gap-3">
          <TeamNameBlock
            side="home"
            name={homeName || teamName}
            nickname={homeNickname ?? teamNickname}
          />
          <TeamNameBlock side="away" name={awayName} nickname={awayNickname} />
        </span>
      }
      isChanged={(value, draft) =>
        (value.homeName || teamName) !== (draft.homeName || teamName) ||
        (value.homeNickname ?? teamNickname ?? "") !==
          (draft.homeNickname ?? teamNickname ?? "") ||
        value.awayName !== draft.awayName ||
        value.awayNickname !== draft.awayNickname
      }
      isValid={(value) =>
        !shortNameError(value.homeNickname ?? teamNickname ?? "") &&
        !shortNameError(value.awayNickname)
      }
      onSave={onSave}
      onChange={(value) =>
        onChange({
          home: {
            name: value.homeName === teamName ? "" : (value.homeName ?? ""),
            nickname:
              value.homeNickname === teamNickname
                ? undefined
                : value.homeNickname,
          },
          away: {
            name: value.awayName,
            nickname: value.awayNickname || undefined,
          },
        })
      }
    >
      {(value, setDraft) => (
        <>
          <Field
            label="我方名稱"
            maxLength={20}
            value={value.homeName ?? teamName}
            placeholder={teamName || "我方"}
            onChange={(event) =>
              setDraft({ ...value, homeName: event.target.value })
            }
          />
          <Field
            label="我方簡稱"
            value={value.homeNickname ?? teamNickname ?? ""}
            error={shortNameError(value.homeNickname ?? teamNickname ?? "")}
            onChange={(event) =>
              setDraft({ ...value, homeNickname: event.target.value })
            }
          />
          <Field
            label="對手名稱"
            maxLength={20}
            value={value.awayName}
            placeholder="對手"
            onChange={(event) =>
              setDraft({ ...value, awayName: event.target.value })
            }
          />
          <Field
            label="對手簡稱"
            value={value.awayNickname}
            error={shortNameError(value.awayNickname)}
            onChange={(event) =>
              setDraft({ ...value, awayNickname: event.target.value })
            }
          />
          <p className="text-subheadline text-muted-foreground">
            {onSave
              ? "比賽畫面優先顯示簡稱。"
              : "我方名稱留白時使用隊伍名稱。比賽畫面優先顯示簡稱。"}
          </p>
        </>
      )}
    </MatchInfoRow>
  );
};

type MatchDetails = Omit<TMatchInfoForm, "teams" | "format" | "time"> & {
  time?: { date?: Date | string; start?: string; end?: string };
};

export const MatchDetailsRows = ({
  info,
  onChange,
  onSave,
}: {
  info: MatchDetails;
  onChange?: (change: Partial<TMatchInfoForm>) => void;
  onSave?: SaveMatchInfo;
}) => {
  const { name = "", number, time, location } = info;
  const date = time?.date ? new Date(time.date) : undefined;
  const start = time?.start ?? "";
  const { city = "", hall = "" } = location ?? {};

  return (
    <>
      <MatchInfoRow
        label="比賽名稱與日期"
        value={{ name, date: date?.toISOString() ?? null }}
        summary={summarize(name, date && matchDate(date))}
        onSave={onSave}
        onChange={({ name, date }) =>
          onChange?.({
            name,
            time: { ...time, date: date ? new Date(date) : undefined },
          })
        }
      >
        {(value, setDraft) => (
          <>
            <Field
              label="比賽名稱"
              placeholder="例如：城市盃"
              value={value.name}
              onChange={(event) =>
                setDraft({ ...value, name: event.target.value })
              }
            />
            <DateField
              date={value.date ? new Date(value.date) : undefined}
              onChange={(date) =>
                setDraft({ ...value, date: date?.toISOString() ?? null })
              }
            />
          </>
        )}
      </MatchInfoRow>
      <MatchInfoRow
        label="場次與組別"
        value={{
          number: number ?? null,
          phase: info.phase || null,
          division: info.division || null,
          category: info.category || null,
        }}
        summary={summarize(
          number === undefined ? undefined : `第 ${number} 場`,
          info.phase ? phase[info.phase] : undefined,
          info.division ? division[info.division] : undefined,
          info.category ? category[info.category] : undefined,
        )}
        isValid={({ number }) => number === null || Number.isInteger(number)}
        onSave={onSave}
        onChange={({ number, phase, division, category }) =>
          onChange?.({
            number: number ?? undefined,
            phase: phase ?? undefined,
            division: division ?? undefined,
            category: category ?? undefined,
          })
        }
      >
        {(value, setDraft) => (
          <>
            <Field
              label="比賽場次"
              type="number"
              inputMode="numeric"
              placeholder="例如：3"
              value={value.number ?? ""}
              onChange={(event) =>
                setDraft({
                  ...value,
                  number:
                    event.target.value === ""
                      ? null
                      : event.target.valueAsNumber,
                })
              }
            />
            <MatchChoices
              label="比賽階段"
              options={phase}
              value={value.phase ?? undefined}
              onChange={(phase) => setDraft({ ...value, phase: phase ?? null })}
            />
            <MatchChoices
              label="組別"
              options={division}
              value={value.division ?? undefined}
              onChange={(division) =>
                setDraft({ ...value, division: division ?? null })
              }
            />
            <MatchChoices
              label="年齡組"
              options={category}
              value={value.category ?? undefined}
              onChange={(category) =>
                setDraft({ ...value, category: category ?? null })
              }
            />
          </>
        )}
      </MatchInfoRow>
      <MatchInfoRow
        label="時間地點"
        value={{ start, city, hall }}
        summary={summarize(start, city, hall)}
        onSave={onSave}
        onChange={({ start, city, hall }) =>
          onChange?.({
            time: { ...time, date, start },
            location: { city, hall },
          })
        }
      >
        {(value, setDraft) => (
          <>
            <Field
              label="開始時間"
              type="time"
              value={value.start}
              onChange={(event) =>
                setDraft({ ...value, start: event.target.value })
              }
            />
            <Field
              label="城市"
              placeholder="例如：台北市"
              value={value.city}
              onChange={(event) =>
                setDraft({ ...value, city: event.target.value })
              }
            />
            <Field
              label="場地"
              placeholder="例如：大安運動中心"
              value={value.hall}
              onChange={(event) =>
                setDraft({ ...value, hall: event.target.value })
              }
            />
          </>
        )}
      </MatchInfoRow>
    </>
  );
};

const Field = ({
  label,
  error,
  ...props
}: ComponentProps<typeof Input> & { label: string; error?: string }) => {
  const id = useId();
  return (
    <div className="flex flex-col gap-2 pb-3">
      <Label htmlFor={id} className="text-body-list">
        {label}
      </Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      />
      {error && (
        <p
          id={`${id}-error`}
          className="text-subheadline text-destructive-text"
        >
          {error}
        </p>
      )}
    </div>
  );
};

const DateField = ({
  date,
  onChange,
}: {
  date: Date | undefined;
  onChange: (date: Date | undefined) => void;
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();

  return (
    <div className="flex flex-col gap-2 pb-3">
      <Label htmlFor={id} className="text-body-list">
        比賽日期
      </Label>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              variant="outline"
              className="h-control justify-between text-body-list"
            />
          }
        >
          {date ? matchDate(date) : "選擇日期"}
          <RiCalendarLine aria-hidden />
        </PopoverTrigger>
        <PopoverContent
          className="w-auto max-w-[calc(100vw-2*var(--page-gutter))] overflow-x-auto p-0"
          align="start"
        >
          <Calendar
            locale={zhTW}
            showOutsideDays
            mode="single"
            selected={date}
            defaultMonth={date}
            onSelect={(date) => {
              onChange(date);
              setIsOpen(false);
            }}
          />
          {date && (
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                onChange(undefined);
                setIsOpen(false);
              }}
            >
              清除日期
            </Button>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
};

const MatchChoices = <T extends number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, string>;
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}) => (
  <>
    <h3 className="pt-2 text-body-list font-medium">{label}</h3>
    <ChoiceGroup aria-label={label}>
      {Object.entries<string>(options).map(([key, text]) => {
        const option = Number(key) as T;
        const selected = option || undefined;
        return (
          <Choice
            key={key}
            isChosen={value === selected}
            onClick={() => onChange(selected)}
          >
            {text}
          </Choice>
        );
      })}
    </ChoiceGroup>
  </>
);
