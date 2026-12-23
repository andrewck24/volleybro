"use client";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CardHeader, CardTitle } from "@/components/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemTitle,
} from "@/components/ui/item";
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useReplacePosition } from "@/lib/features/team/hooks/use-replace-position";
import { lineupActions } from "@/lib/features/team/lineup-slice";
import {
  LiberoReplaceFormSchema,
  type LiberoReplaceFormValues,
} from "@/lib/features/team/types";
import { useAppDispatch } from "@/lib/redux/hooks";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import {
  RiAlertLine,
  RiArrowRightWideLine,
  RiCheckLine,
  RiQuestionLine,
} from "react-icons/ri";

const REPLACE_MODE_LABELS = { 0: "手動替換", 1: "自動替換" };

export const LiberoReplaceTrigger = () => {
  const { liberoReplaceMode, liberoReplacePosition, hasPairedReplacePosition } =
    useReplacePosition();

  return (
    <section className="flex w-full flex-col items-center justify-center gap-2 pb-2">
      <CardHeader className="w-full">
        <CardTitle>自由球員設定</CardTitle>
      </CardHeader>
      {!!liberoReplaceMode && !hasPairedReplacePosition && (
        <Alert variant="error">
          <RiAlertLine />
          <AlertTitle>無對位 {liberoReplacePosition}</AlertTitle>
          <AlertDescription>
            陣容中未設定對位 {liberoReplacePosition}
            ，無法使用自動替換自由球員功能。
          </AlertDescription>
        </Alert>
      )}
      <DialogTrigger
        render={
          <Item asChild variant="outline">
            <button type="button">
              <ItemTitle>替換模式</ItemTitle>
              <ItemContent className="text-primary-text">
                {REPLACE_MODE_LABELS[liberoReplaceMode === 0 ? 0 : 1]}{" "}
                {liberoReplaceMode ? liberoReplacePosition : ""}
              </ItemContent>
              <ItemActions>
                <RiArrowRightWideLine className="size-6" />
              </ItemActions>
            </button>
          </Item>
        }
      />
      {liberoReplaceMode === 0 ? (
        <Alert>
          <RiQuestionLine />
          <AlertTitle>手動替換自由球員</AlertTitle>
          <AlertDescription>
            記錄比賽過程中不會隨著輪轉自動替換自由球員，仍可以手動替換。
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <RiQuestionLine />
          <AlertTitle>自動替換自由球員</AlertTitle>
          <AlertDescription>
            當我方 {liberoReplacePosition} 發球輪次失分時，自動將該名{" "}
            {liberoReplacePosition}{" "}
            替換為第一位自由球員。且在自由球員即將輪轉至前排時，自動將自由球員更換為原先之{" "}
            {liberoReplacePosition}。
          </AlertDescription>
          {liberoReplacePosition !== "OP" && (
            <AlertDescription className="text-error-text">
              陣容中須有對位之 {liberoReplacePosition}。
            </AlertDescription>
          )}
        </Alert>
      )}
    </section>
  );
};

export const LiberoReplaceDialog = ({
  onSuccess,
}: {
  onSuccess: () => void;
}) => {
  const dispatch = useAppDispatch();
  const { liberoReplaceMode, liberoReplacePosition } = useReplacePosition();

  const form = useForm<LiberoReplaceFormValues>({
    resolver: zodResolver(LiberoReplaceFormSchema),
    defaultValues: {
      mode: String(liberoReplaceMode) as LiberoReplaceFormValues["mode"],
      position: liberoReplacePosition,
    },
  });

  useEffect(() => {
    form.reset({
      mode: String(liberoReplaceMode) as LiberoReplaceFormValues["mode"],
      position: liberoReplacePosition,
    });
  }, [form, liberoReplaceMode, liberoReplacePosition]);

  const onSubmit = (data: LiberoReplaceFormValues) => {
    const modeNumber = parseInt(data.mode, 10) as 0 | 1 | 2;
    dispatch(
      lineupActions.setLiberoReplace({
        liberoReplaceMode: modeNumber,
        liberoReplacePosition: data.position,
      }),
    );
    onSuccess();
  };

  return (
    <DialogContent>
      <Form
        form={form}
        onSubmit={form.handleSubmit(onSubmit)}
        className="min-h-0 flex-1 gap-0"
      >
        <DialogHeader>
          <DialogTitle>自由球員替換模式</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>
            選擇自由球員替換模式與替換對象。
          </DialogDescription>
          <FormField
            control={form.control}
            name="mode"
            render={({ field }) => (
              <FormItem>
                <FormLabel>替換模式</FormLabel>
                <Select
                  items={REPLACE_MODE_LABELS}
                  onValueChange={field.onChange}
                  value={field.value}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="選擇替換模式" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="0">{REPLACE_MODE_LABELS[0]}</SelectItem>
                    <SelectItem value="1">{REPLACE_MODE_LABELS[1]}</SelectItem>
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="position"
            render={({ field }) => (
              <FormItem>
                <FormLabel>替換對象</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="選擇替換對象" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="MB">MB</SelectItem>
                    <SelectItem value="OH">OH</SelectItem>
                    <SelectItem value="OP">OP</SelectItem>
                  </SelectContent>
                </Select>
              </FormItem>
            )}
          />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" size="lg">
            <RiCheckLine />
            確定
          </Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  );
};
