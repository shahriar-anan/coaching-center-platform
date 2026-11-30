import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { NumberInput } from "@/components/ui/number-input";

function Price() {
  const [price, setPrice] = useState(0);
  return (
    <>
      <NumberInput aria-label="price" value={price} onChange={(e) => setPrice(Number(e.target.value) || 0)} />
      <output>{price}</output>
    </>
  );
}

describe("NumberInput", () => {
  it("drops the zero left in front of a typed number", () => {
    render(<Price />);
    const field = screen.getByLabelText<HTMLInputElement>("price");
    fireEvent.change(field, { target: { value: "015" } });
    expect(field.value).toBe("15");
    expect(screen.getByRole("status").textContent).toBe("15");
  });

  it("keeps a single zero and a decimal below one", () => {
    render(<Price />);
    const field = screen.getByLabelText<HTMLInputElement>("price");
    fireEvent.change(field, { target: { value: "0.5" } });
    expect(field.value).toBe("0.5");
    fireEvent.change(field, { target: { value: "0" } });
    expect(field.value).toBe("0");
  });
});
