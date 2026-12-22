import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useState } from "react";
import en from "@/i18n/messages/en/courses";
import { PricingTab } from "@/components/lms/staff/pricing-tab";
import type { LmsCourseDraft, LmsPaymentOption } from "@/lib/api/lms/types";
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

/** An option with the given parts, numbered from 1. */
function option(parts: { amount: number; dueDays?: number | null; dueDate?: string | null }[]): LmsPaymentOption {
  return {
    id: "opt-1",
    labelEn: "Three instalments",
    labelBn: "তিন কিস্তি",
    parts: parts.map((part, index) => ({ seq: index + 1, amount: part.amount, dueDays: part.dueDays ?? null, dueDate: part.dueDate ?? null })),
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

describe("F3a: instalment defaults", () => {
  it("adds instalments at 30, 60 and 90 days after enrolment", () => {
    renderPricing({ price: 12000, paymentOptions: [] });
    fireEvent.click(screen.getByRole("button", { name: en.staff.addOption }));
    fireEvent.click(screen.getByRole("button", { name: en.staff.addPart }));
    fireEvent.click(screen.getByRole("button", { name: en.staff.addPart }));

    const days = screen.getAllByLabelText(en.staff.dueDays).map((input) => (input as HTMLInputElement).value);
    expect(days).toEqual(["30", "60", "90"]);
  });
});

describe("F3a: row warnings", () => {
  it("warns that a fixed date already past goes onto the first payment", () => {
    renderPricing({
      price: 12000,
      paymentOptions: [option([{ amount: 4000 }, { amount: 4000, dueDate: "2020-01-01" }, { amount: 4000, dueDays: 60 }])],
    });
    expect(screen.getByText(en.staff.partPassed)).toBeInTheDocument();
  });

  it("warns when an instalment from the third on is not later than the one before", () => {
    renderPricing({
      price: 12000,
      paymentOptions: [option([{ amount: 4000 }, { amount: 4000, dueDays: 30 }, { amount: 4000, dueDays: 30 }])],
    });
    expect(screen.getByText("This must be later than instalment 2.")).toBeInTheDocument();
  });

  it("does not compare the second instalment with the first", () => {
    renderPricing({
      price: 12000,
      paymentOptions: [option([{ amount: 4000 }, { amount: 4000, dueDays: 0 }, { amount: 4000, dueDays: 30 }])],
    });
    expect(screen.queryByText(/must be later than instalment/)).toBeNull();
  });
});

describe("F3a: totals under each option", () => {
  it("shows the instalments total, the full price and how much more the instalments cost", () => {
    renderPricing({
      price: 12000,
      discountPercent: 10,
      paymentOptions: [option([{ amount: 4000 }, { amount: 4000, dueDays: 30 }, { amount: 4000, dueDays: 60 }])],
    });
    const full = formatMoney(10800, "en");
    expect(screen.getByText(`Instalments total ${formatMoney(12000, "en")} · Full price ${full}`)).toBeInTheDocument();
    expect(screen.getByText(`${formatMoney(1200, "en")} more than paying in full`)).toBeInTheDocument();
  });

  it("shows no extra line when the instalments cost no more than paying in full", () => {
    renderPricing({
      price: 12000,
      paymentOptions: [option([{ amount: 4000 }, { amount: 4000, dueDays: 30 }, { amount: 4000, dueDays: 60 }])],
    });
    expect(screen.queryByText(/more than paying in full/)).toBeNull();
  });

  it("shows the student's instalments with no discount", () => {
    renderPricing({
      price: 12000,
      discountPercent: 10,
      paymentOptions: [option([{ amount: 4000 }, { amount: 4000, dueDays: 30 }, { amount: 4000, dueDays: 60 }])],
    });
    const box = screen.getByText(en.staff.studentSees).parentElement as HTMLElement;
    expect(within(box).getByText(new RegExp(`^Total ${escapeRegExp(formatMoney(12000, "en") ?? "")}:`))).toBeInTheDocument();
  });
});
