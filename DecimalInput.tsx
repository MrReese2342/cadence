import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { tr } from "./i18n";

// Keep intermediate input such as "0," intact. Forms save only validated values.
export function decimal(text: string) {
  return Number(text.trim().replace(",", "."));
}

type Props = Omit<ComponentProps<"input">, "value" | "onChange" | "max"> & {
  value: string;
  onChange: (text: string) => void;
  max?: number;
};

export function DecimalInput({ value, onChange, max, ...props }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const n = decimal(value);
  const valid =
    value === "" ||
    (/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value.trim()) &&
      Number.isFinite(n) &&
      (max === undefined || n <= max));
  const message = !valid
    ? tr("Enter a number like 0.5 or 0,5.")
    : props.required && value && n <= 0
      ? tr("Enter an amount greater than zero.")
      : "";
  useLayoutEffect(() => {
    ref.current?.setCustomValidity(message);
  }, [message]);
  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
