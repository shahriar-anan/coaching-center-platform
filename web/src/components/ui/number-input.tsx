import { forwardRef } from "react";
import { cn } from "@/components/ui/cn";
import { controlBase, controlBorder } from "@/components/ui/control";
import type { TextInputProps } from "@/components/ui/text-input";

export const NumberInput = forwardRef<HTMLInputElement, TextInputProps>(function NumberInput(
  { invalid, className, onChange, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      inputMode="numeric"
      {...rest}
      type="number"
      // A field that holds 0 turns a typed 15 into "015", and React leaves it because both read as 15: drop the leading zeros.
      onChange={(event) => {
        const input = event.currentTarget;
        const trimmed = input.value.replace(/^(-?)0+(?=\d)/, "$1");
        if (trimmed !== input.value) input.value = trimmed;
        onChange?.(event);
      }}
      // The browser's spin buttons drew a tall box beside the number; the field keeps the same shape as a text field.
      className={cn(
        controlBase,
        controlBorder(invalid),
        "tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        className,
      )}
    />
  );
});
