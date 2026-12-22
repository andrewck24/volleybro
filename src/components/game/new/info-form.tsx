"use client";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormRadioGroup,
  FormRadioItem,
} from "@/components/ui/form";
import { Item, ItemActions, ItemContent } from "@/components/ui/item";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { category, division, phase } from "@/lib/constants/match";
import {
  MatchInfoFormSchema,
  type TMatchInfoForm,
} from "@/lib/features/game/types";
import { cn } from "@/lib/utils";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { useForm, type Resolver, type UseFormReturn } from "react-hook-form";
import { RiCalendarLine, RiCheckLine } from "react-icons/ri";

export const MatchInfoForm = ({
  info,
  setInfo,
  handleViewChange,
  className,
}: {
  info: TMatchInfoForm;
  setInfo: (info: TMatchInfoForm) => void;
  handleViewChange: (view: string) => void;
  className?: string;
}) => {
  const form = useForm<TMatchInfoForm>({
    resolver: zodResolver(MatchInfoFormSchema) as Resolver<TMatchInfoForm>,
    defaultValues: info,
  });

  const [openSection, setOpenSection] = useState("");

  const onSubmit = (data: TMatchInfoForm) => {
    setInfo({ ...info, ...data });
    handleViewChange("");
  };

  useEffect(() => {
    form.reset({ ...info }, { keepDirtyValues: true });
  }, [info, form]);

  return (
    <Form
      form={form}
      onSubmit={form.handleSubmit(onSubmit, ({ scoring }) => {
        if (scoring) setOpenSection("rules");
      })}
      className={cn(
        "flex h-full w-full flex-1 flex-col gap-2 overflow-y-hidden",
        className,
      )}
    >
      <Card className="flex-1 overflow-y-auto px-0 py-0">
        <BasicInfoFields form={form} />
        <Accordion
          type="single"
          collapsible
          value={openSection}
          onValueChange={setOpenSection}
        >
          <MatchInfoFields form={form} />
          <TimeLocationFields form={form} />
          <MatchRulesFields form={form} />
        </Accordion>
      </Card>
      <Button type="submit" size="lg">
        <RiCheckLine />
        確認
      </Button>
    </Form>
  );
};

const BasicInfoFields = ({ form }: { form: UseFormReturn<TMatchInfoForm> }) => {
  return (
    <>
      <FormField
        control={form.control}
        name="teams.home.name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>我方名稱</FormLabel>
            <FormControl>
              <Input placeholder="Taiwan" {...field} />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="teams.away.name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>對手名稱</FormLabel>
            <FormControl>
              <Input placeholder="Japan" {...field} />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>比賽名稱</FormLabel>
            <FormControl>
              <Input placeholder="Volleyball Nations League" {...field} />
            </FormControl>
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="time.date"
        render={({ field }) => (
          <FormItem className="flex flex-col">
            <FormLabel>比賽日期</FormLabel>
            <Popover>
              <PopoverTrigger asChild>
                <FormControl>
                  <Item asChild variant="outline">
                    <button type="button">
                      <ItemContent
                        className={cn(!field.value && "text-muted-foreground")}
                      >
                        {field.value
                          ? format(field.value, "PPP")
                          : "Pick a date"}
                      </ItemContent>
                      <ItemActions>
                        <RiCalendarLine className="size-4 opacity-50" />
                      </ItemActions>
                    </button>
                  </Item>
                </FormControl>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  showOutsideDays
                  mode="single"
                  selected={field.value}
                  onSelect={field.onChange}
                />
              </PopoverContent>
            </Popover>
          </FormItem>
        )}
      />
    </>
  );
};

const MatchInfoFields = ({ form }: { form: UseFormReturn<TMatchInfoForm> }) => {
  return (
    <AccordionItem value="match">
      <AccordionTrigger>比賽資訊</AccordionTrigger>
      <AccordionContent>
        <FormField
          control={form.control}
          name="number"
          render={({ field }) => (
            <FormItem>
              <FormLabel>比賽場次</FormLabel>
              <FormControl>
                <Input
                  placeholder="1"
                  type="number"
                  inputMode="numeric"
                  {...field}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phase"
          render={({ field }) => (
            <FormItem>
              <FormLabel>比賽階段</FormLabel>
              <FormControl>
                <FormRadioGroup className="grid-cols-2" {...field}>
                  {Object.entries(phase).map(([key, value], index) => (
                    <FormRadioItem key={key} value={index.toString()}>
                      {value}
                    </FormRadioItem>
                  ))}
                </FormRadioGroup>
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="division"
          render={({ field }) => (
            <FormItem>
              <FormLabel>組別</FormLabel>
              <FormControl>
                <FormRadioGroup className="grid-cols-3" {...field}>
                  {Object.entries(division).map(([key, value], index) => (
                    <FormRadioItem key={key} value={index.toString()}>
                      {value}
                    </FormRadioItem>
                  ))}
                </FormRadioGroup>
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="category"
          render={({ field }) => (
            <FormItem>
              <FormLabel>年齡組</FormLabel>
              <FormControl>
                <FormRadioGroup className="grid-cols-3" {...field}>
                  {Object.entries(category).map(([key, value], index) => (
                    <FormRadioItem key={key} value={index.toString()}>
                      {value}
                    </FormRadioItem>
                  ))}
                </FormRadioGroup>
              </FormControl>
            </FormItem>
          )}
        />
      </AccordionContent>
    </AccordionItem>
  );
};

const TimeLocationFields = ({
  form,
}: {
  form: UseFormReturn<TMatchInfoForm>;
}) => {
  return (
    <AccordionItem value="timelocation">
      <AccordionTrigger>時間地點</AccordionTrigger>
      <AccordionContent>
        <FormField
          control={form.control}
          name="time.start"
          render={({ field }) => (
            <FormItem>
              <FormLabel>開始時間</FormLabel>
              <FormControl>
                <Input type="time" {...field} />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="location.city"
          render={({ field }) => (
            <FormItem>
              <FormLabel>城市</FormLabel>
              <FormControl>
                <Input placeholder="Taipei" {...field} />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="location.hall"
          render={({ field }) => (
            <FormItem>
              <FormLabel>場地</FormLabel>
              <FormControl>
                <Input placeholder="Taipei Arena" {...field} />
              </FormControl>
            </FormItem>
          )}
        />
      </AccordionContent>
    </AccordionItem>
  );
};

const MatchRulesFields = ({
  form,
}: {
  form: UseFormReturn<TMatchInfoForm>;
}) => {
  return (
    <AccordionItem value="rules">
      <AccordionTrigger>比賽規則</AccordionTrigger>
      <AccordionContent>
        <FormField
          control={form.control}
          name="scoring.setCount"
          render={({ field }) => (
            <FormItem>
              <FormLabel>局數</FormLabel>
              <FormControl>
                <FormRadioGroup className="grid-cols-3" {...field}>
                  <FormRadioItem value="1">單局</FormRadioItem>
                  <FormRadioItem value="3">BO3</FormRadioItem>
                  <FormRadioItem value="5">BO5</FormRadioItem>
                </FormRadioGroup>
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="scoring.decidingSetPoints"
          render={({ field }) => (
            <FormItem>
              <FormLabel>決勝局積分</FormLabel>
              <FormControl>
                <Input
                  placeholder="15"
                  type="number"
                  inputMode="numeric"
                  {...field}
                />
              </FormControl>
            </FormItem>
          )}
        />
      </AccordionContent>
    </AccordionItem>
  );
};
