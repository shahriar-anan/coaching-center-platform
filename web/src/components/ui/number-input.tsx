import { forwardRef } from "react";
import { cn } from "@/components/ui/cn";
import { controlBase, controlBorder } from "@/components/ui/control";
import type { TextInputProps } from "@/components/ui/text-input";

/**
 * Turns what was typed into a plain number: Bangla digits (০–৯) become 0–9, every other character goes except one dot and, when
 * negatives are allowed, a minus at the start. Leading zeros are dropped ("015" becomes "15", "0.5" stays).
 */
export function cleanNumberText(raw: string, allowNegative: boolean): string {
  const latin = raw.replace(/[\u09E6-\u09EF]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
  const negative = allowNegative && /^\s*-/.test(latin);
  const digits = latin.replace(/[^0-9.]/g, "");
  const dot = digits.indexOf(".");
  const oneDot = dot === -1 ? digits : digits.slice(0, dot + 1) + digits.slice(dot + 1).replace(/\./g, "");
  return (negative ? "-" : "") + oneDot.replace(/^0+(?=\d)/, "");
}

/**
 * A number box. It is a text box in `decimal` mode, so a phone shows the number keys and a Bangla keyboard can type ০–৯; the
 * value is cleaned as it is typed (see `cleanNumberText`). Negatives are kept only when `min` is below 0 or not given.
 */
export const NumberInput = forwardRef<HTMLInputElement, TextInputProps>(function NumberInput(
  { invalid, className, onChange, min, max, inputMode, ...rest },
  ref,
) {
  const allowNegative = min == null || Number(min) < 0;
  return (
    <input
      ref={ref}
      min={min}
      max={max}
      {...rest}
      type="text"
      inputMode={inputMode ?? "decimal"}
      // A field that holds 0 turns a typed 15 into "015", and React leaves it because both read as 15: the clean-up drops the zeros.
      onChange={(event) => {
        const input = event.currentTarget;
        const cleaned = cleanNumberText(input.value, allowNegative);
        if (cleaned !== input.value) input.value = cleaned;
        onChange?.(event);
      }}
      // The field keeps the same shape as a text field.
      className={cn(
        controlBase,
        controlBorder(invalid),
        "tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        className,
      )}
    />
  );
});
