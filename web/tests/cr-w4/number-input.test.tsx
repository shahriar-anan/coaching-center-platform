import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { NumberInput, cleanNumberText } from "@/components/ui/number-input";

function Field({ min, initial = "" }: { min?: number; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumberInput aria-label="amount" min={min} value={value} onChange={(event) => setValue(event.target.value)} />
      <output>{value}</output>
    </>
  );
}

describe("cleanNumberText", () => {
  it("turns Bangla digits into 0–9", () => {
    expect(cleanNumberText("২০২৪", true)).toBe("2024");
    expect(cleanNumberText("১৫০.৫০", true)).toBe("150.50");
  });

  it("drops letters and keeps one dot", () => {
    expect(cleanNumberText("abc", true)).toBe("");
    expect(cleanNumberText("1.2.3", true)).toBe("1.23");
    expect(cleanNumberText("12a3", false)).toBe("123");
  });

  it("drops leading zeros but keeps a zero before a dot", () => {
    expect(cleanNumberText("015", true)).toBe("15");
    expect(cleanNumberText("0.5", true)).toBe("0.5");
    expect(cleanNumberText("0", true)).toBe("0");
  });

  it("keeps a leading minus only when negatives are allowed", () => {
    expect(cleanNumberText("-5", true)).toBe("-5");
    expect(cleanNumberText("-5", false)).toBe("5");
    expect(cleanNumberText("5-", true)).toBe("5");
  });
});

describe("NumberInput", () => {
  it("is a text box in decimal mode, and a Bangla year becomes 2024", () => {
    render(<Field />);
    const field = screen.getByLabelText<HTMLInputElement>("amount");
    expect(field.type).toBe("text");
    expect(field.getAttribute("inputmode")).toBe("decimal");
    fireEvent.change(field, { target: { value: "২০২৪" } });
    expect(field.value).toBe("2024");
  });

  it("writes the cleaned value back and passes it to onChange", () => {
    render(<Field />);
    const field = screen.getByLabelText<HTMLInputElement>("amount");
    fireEvent.change(field, { target: { value: "১৫০.৫০" } });
    expect(field.value).toBe("150.50");
    expect(document.querySelector("output")?.textContent).toBe("150.50");
  });

  it("turns letters into an empty box", () => {
    render(<Field initial="7" />);
    const field = screen.getByLabelText<HTMLInputElement>("amount");
    fireEvent.change(field, { target: { value: "abc" } });
    expect(field.value).toBe("");
  });

  it("drops a minus when min is 0, and keeps it when there is no min", () => {
    const { unmount } = render(<Field min={0} />);
    const limited = screen.getByLabelText<HTMLInputElement>("amount");
    fireEvent.change(limited, { target: { value: "-5" } });
    expect(limited.value).toBe("5");
    unmount();

    render(<Field />);
    const open = screen.getByLabelText<HTMLInputElement>("amount");
    fireEvent.change(open, { target: { value: "-5" } });
    expect(open.value).toBe("-5");
  });

  it("keeps min and max as attributes", () => {
    render(<NumberInput aria-label="lowAt" min={0} max={999} value="" onChange={() => undefined} />);
    const field = screen.getByLabelText<HTMLInputElement>("lowAt");
    expect(field.getAttribute("min")).toBe("0");
    expect(field.getAttribute("max")).toBe("999");
  });

  it("keeps a passed inputMode", () => {
    render(<NumberInput aria-label="count" inputMode="numeric" value="" onChange={() => undefined} />);
    expect(screen.getByLabelText("count").getAttribute("inputmode")).toBe("numeric");
  });
});
