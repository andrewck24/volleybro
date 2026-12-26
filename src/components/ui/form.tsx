"use client";

import * as React from "react";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { useRender } from "@base-ui/react/use-render";
import {
  Controller,
  ControllerProps,
  FieldPath,
  FieldValues,
  FormProvider,
  useFormContext,
  UseFormReturn,
} from "react-hook-form";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import type { StyledProps } from "@/components/ui/styled-props";

interface FormProps<TFieldValues extends FieldValues> {
  form: UseFormReturn<TFieldValues>;
  onSubmit: React.FormEventHandler<HTMLFormElement>;
  className?: string;
  children?: React.ReactNode;
}

const Form = <TFieldValues extends FieldValues = FieldValues>({
  form,
  onSubmit,
  className,
  children,
  ...props
}: FormProps<TFieldValues>) => (
  <FormProvider {...form}>
    <form
      data-slot="Form"
      onSubmit={onSubmit}
      className={cn("flex flex-col gap-4", className)}
      {...props}
    >
      {children}
    </form>
  </FormProvider>
);

type FormFieldContextValue<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
  name: TName;
};

const FormFieldContext = React.createContext<FormFieldContextValue>(
  {} as FormFieldContextValue,
);

const FormField = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  ...props
}: ControllerProps<TFieldValues, TName>) => {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  );
};

const useFormField = () => {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);
  const { getFieldState, formState } = useFormContext();

  const fieldState = getFieldState(fieldContext.name, formState);

  if (!fieldContext) {
    throw new Error("useFormField should be used within <FormField>");
  }

  const { id } = itemContext;

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  };
};

type FormItemContextValue = {
  id: string;
};

const FormItemContext = React.createContext<FormItemContextValue>(
  {} as FormItemContextValue,
);

const FormItem = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => {
  const id = React.useId();

  return (
    <FormItemContext.Provider value={{ id }}>
      <div
        data-slot="FormItem"
        className={cn("flex flex-col gap-1", className)}
        {...props}
      />
    </FormItemContext.Provider>
  );
};

const FormControl = ({
  children,
  ...props
}: React.HTMLAttributes<HTMLElement> & { children: React.ReactElement }) => {
  const { error, formItemId, formDescriptionId, formMessageId } =
    useFormField();
  const controlProps = {
    "data-slot": "FormControl",
    id: formItemId,
    "aria-describedby": !error
      ? `${formDescriptionId}`
      : `${formDescriptionId} ${formMessageId}`,
    "aria-invalid": !!error,
    ...props,
  };

  return useRender({ render: children, props: controlProps });
};

const FormDescription = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) => {
  const { formDescriptionId } = useFormField();

  return (
    <p
      data-slot="FormDescription"
      id={formDescriptionId}
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
};

const FormMessage = ({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) => {
  const { error, formMessageId } = useFormField();
  const body = error ? String(error?.message) : children;

  if (!body) return null;

  return (
    <p
      data-slot="FormMessage"
      id={formMessageId}
      className={cn(
        "text-sm leading-none font-medium text-error-text",
        className,
      )}
      {...props}
    >
      {body}
    </p>
  );
};

const FormSubmitError = ({
  error,
  className,
}: {
  error?: { title: string; description: string };
  className?: string;
}) =>
  error && (
    <Alert variant="error" className={className}>
      <AlertTitle>{error.title}</AlertTitle>
      <AlertDescription>{error.description}</AlertDescription>
    </Alert>
  );

const FormLabel = ({
  className,
  ...props
}: React.ComponentProps<typeof Label>) => {
  const { formItemId } = useFormField();

  return (
    <div className="flex flex-row items-baseline gap-2">
      <Label
        data-slot="FormLabel"
        className={cn(className)}
        htmlFor={formItemId}
        {...props}
      />
      <FormMessage />
    </div>
  );
};

const FormRadioGroup = ({
  className,
  onChange,
  ref,
  ...props
}: Omit<StyledProps<typeof RadioGroupPrimitive<string>>, "onChange" | "ref"> & {
  onChange?: (value: string) => void;
  ref?: React.Ref<HTMLInputElement>;
}) => (
  <RadioGroupPrimitive
    data-slot="FormRadioGroup"
    className={cn("grid gap-2", className)}
    onValueChange={(next) => onChange?.(next)}
    inputRef={ref}
    {...props}
  />
);

const FormRadioItem = ({
  children,
  className,
  value,
  id,
  ...props
}: StyledProps<typeof RadioPrimitive.Root>) => (
  <FormItem>
    <Label
      htmlFor={id}
      className={cn(
        buttonVariants({ variant: "segmented" }),
        "relative has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background",
        className,
      )}
    >
      <FormControl>
        <RadioPrimitive.Root
          data-slot="FormRadioItem"
          id={id}
          value={value}
          className="pointer-events-none absolute inset-0 opacity-0"
          {...props}
        />
      </FormControl>
      {children}
    </Label>
  </FormItem>
);

export {
  Form,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  FormSubmitError,
  FormField,
  FormRadioGroup,
  FormRadioItem,
};
