"use client";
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
import { category, division, phase } from "@/lib/constants/match";
import type { TMatchInfoForm } from "@/lib/features/game/types";
import { format } from "date-fns";
import { zhTW } from "date-fns/locale";
import { useId, useState, type ComponentProps } from "react";
import { RiCalendarLine } from "react-icons/ri";

const matchDate = (date: Date) => format(date, "PPP", { locale: zhTW });
const summarize = (...values: (string | undefined)[]) =>
  values.filter(Boolean).join(" · ");

export const TeamNamesRow = ({
  teams,
  teamName,
  onChange,
}: {
  teams: TMatchInfoForm["teams"];
  teamName: string;
  onChange: (teams: TMatchInfoForm["teams"]) => void;
}) => (
  <DraftRow
    label="隊伍資訊"
    rowLabel="隊伍資訊（選填）"
    value={{ home: teams.home.name || undefined, away: teams.away.name }}
    isChanged={(value, draft) =>
      (value.home || teamName) !== (draft.home || teamName) ||
      value.away !== draft.away
    }
    summary={`${teams.home.name || teamName || "我方"} 對 ${teams.away.name || "對手"}`}
    onChange={({ home, away }) =>
      onChange({
        home: { name: home === teamName ? "" : (home ?? "") },
        away: { name: away },
      })
    }
  >
    {({ home, away }, setDraft) => (
      <>
        <Field
          label="我方名稱"
          value={home ?? teamName}
          placeholder={teamName || "我方"}
          onChange={(event) => setDraft({ home: event.target.value, away })}
        />
        <Field
          label="對手名稱"
          value={away}
          placeholder="對手"
          onChange={(event) => setDraft({ home, away: event.target.value })}
        />
        <p className="text-subheadline text-muted-foreground">
          我方名稱留白時使用隊伍名稱。對手名稱留白時顯示「對手」。
        </p>
      </>
    )}
  </DraftRow>
);

export const MatchDetailsRows = ({
  info,
  onChange,
}: {
  info: TMatchInfoForm;
  onChange: (change: Partial<TMatchInfoForm>) => void;
}) => {
  const { name = "", number, time, location } = info;
  const { date, start = "" } = time ?? {};
  const { city = "", hall = "" } = location ?? {};

  return (
    <>
      <DraftRow
        label="比賽名稱與日期"
        value={{ name, date }}
        summary={summarize(name, date && matchDate(date))}
        onChange={({ name, date }) =>
          onChange({ name, time: { ...time, date } })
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
              date={value.date}
              onChange={(date) => setDraft({ ...value, date })}
            />
          </>
        )}
      </DraftRow>
      <DraftRow
        label="場次與組別"
        value={{
          number: number?.toString() ?? "",
          phase: info.phase,
          division: info.division,
          category: info.category,
        }}
        summary={summarize(
          number === undefined ? undefined : `第 ${number} 場`,
          info.phase ? phase[info.phase] : undefined,
          info.division ? division[info.division] : undefined,
          info.category ? category[info.category] : undefined,
        )}
        isValid={({ number }) =>
          number === "" || Number.isInteger(Number(number))
        }
        onChange={({ number, ...groups }) =>
          onChange({
            ...groups,
            number: number === "" ? undefined : Number(number),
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
              value={value.number}
              onChange={(event) =>
                setDraft({ ...value, number: event.target.value })
              }
            />
            <MatchChoices
              label="比賽階段"
              options={phase}
              value={value.phase}
              onChange={(phase) => setDraft({ ...value, phase })}
            />
            <MatchChoices
              label="組別"
              options={division}
              value={value.division}
              onChange={(division) => setDraft({ ...value, division })}
            />
            <MatchChoices
              label="年齡組"
              options={category}
              value={value.category}
              onChange={(category) => setDraft({ ...value, category })}
            />
          </>
        )}
      </DraftRow>
      <DraftRow
        label="時間地點"
        value={{ start, city, hall }}
        summary={summarize(start, city, hall)}
        onChange={({ start, city, hall }) =>
          onChange({ time: { ...time, start }, location: { city, hall } })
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
      </DraftRow>
    </>
  );
};

const Field = ({
  label,
  ...props
}: ComponentProps<typeof Input> & { label: string }) => {
  const id = useId();
  return (
    <div className="flex flex-col gap-2 pb-3">
      <Label htmlFor={id} className="text-body-list">
        {label}
      </Label>
      <Input id={id} {...props} />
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
