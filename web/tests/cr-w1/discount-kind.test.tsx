import { fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en/courses";
import { PricingTab } from "@/components/lms/staff/pricing-tab";
import type { LmsCourseDraft } from "@/lib/api/lms/types";
import { formatMoney } from "@/lib/format";
import { renderWithProviders } from "../helpers";
import { emptyDraft } from "../lms/support";

/** The pricing tab with its own draft state, so a test can click through it as the admin does. */
function Harness({ initial }: { initial: LmsCourseDraft }) {
  const [draft, setDraft] = useState(initial);
  return <PricingTab draft={draft} setDraft={setDraft} readOnly={false} />;
}

function renderPricing(draft: Partial<LmsCourseDraft>) {
  renderWithProviders(<Harness initial={{ ...emptyDraft, ...draft }} />, { locale: "en" });
}

/** The one number box of the discount: it is the only input labelled with the discount's name. */
function discountBox(): HTMLInputElement {
  return screen.getByLabelText(en.staff.courseDiscount, { selector: "input" }) as HTMLInputElement;
}

describe("F3b: discount kind", () => {
  it("offers Percent and Amount, and starts on Percent for a percent discount", () => {
    renderPricing({ price: 12000, discountPercent: 10 });
    expect(screen.getByRole("button", { name: en.staff.discountPercentOption })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: en.staff.discountAmountOption })).toHaveAttribute("aria-pressed", "false");
    expect(discountBox().value).toBe("10");
  });

  it("clears the percent when the admin switches to Amount", () => {
    renderPricing({ price: 12000, discountPercent: 10 });
    fireEvent.click(screen.getByRole("button", { name: en.staff.discountAmountOption }));
    expect(discountBox().value).toBe("");
    expect(screen.getByRole("button", { name: en.staff.discountAmountOption })).toHaveAttribute("aria-pressed", "true");
  });

  it("clears the amount when the admin switches back to Percent", () => {
    renderPricing({ price: 12000, discountAmount: 2000 });
    expect(screen.getByRole("button", { name: en.staff.discountAmountOption })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: en.staff.discountPercentOption }));
    expect(discountBox().value).toBe("");
  });

  it("shows the full payment next to the regular price for an amount", () => {
    renderPricing({ price: 12000, discountAmount: 2000 });
    expect(
      screen.getByText(`Full payment: ${formatMoney(10000, "en")} (regular ${formatMoney(12000, "en")})`),
    ).toBeInTheDocument();
  });

  it("shows the full payment for a percent", () => {
    renderPricing({ price: 12000, discountPercent: 10 });
    expect(
      screen.getByText(`Full payment: ${formatMoney(10800, "en")} (regular ${formatMoney(12000, "en")})`),
    ).toBeInTheDocument();
  });

  it("refuses an amount that is not less than the price", () => {
    renderPricing({ price: 12000, discountAmount: 12000 });
    expect(screen.getByRole("alert")).toHaveTextContent(en.errors.discountAmount);
  });

  it("enables the end date for an amount as well as for a percent", () => {
    renderPricing({ price: 12000 });
    const endsBox = () => screen.getByLabelText(new RegExp(`^${en.staff.discountEnds}`));
    expect(endsBox()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: en.staff.discountAmountOption }));
    fireEvent.change(discountBox(), { target: { value: "2000" } });
    expect(discountBox().value).toBe("2000");
    expect(endsBox()).toBeEnabled();
  });
});
