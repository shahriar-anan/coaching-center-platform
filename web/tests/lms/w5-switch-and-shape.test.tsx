import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentRecordsPage } from "@/components/staff/payment-records/payment-records-page";
import { ItemDialog } from "@/components/lms/staff/item-dialog";
import { PricingTab } from "@/components/lms/staff/pricing-tab";
import StaffFinanceEntriesPage from "@/app/(staff)/staff/finance/entries/page";
import type { LmsCourseDraft, LmsItemDraft } from "@/lib/api/lms/types";
import { fixtures, mockApi, renderWithProviders, routerState } from "../helpers";
import { emptyDraft } from "./support";

// The courses switch is a flag read at import time; the tests flip it per case through this object.
const flags = vi.hoisted(() => ({ courses: false }));
vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  get coursesEnabled() {
    return flags.courses;
  },
}));

beforeEach(() => {
  flags.courses = false;
  routerState.replace.mockImplementation((href: string) => {
    routerState.search = href.split("?")[1] ?? "";
  });
});

const FINANCE_ROUTE = "/staff/finance/entries?range=custom&from=2026-10-01&to=2026-10-31";

const financeSummary = {
  from: "2026-10-01",
  to: "2026-10-31",
  income: 800,
  expense: 200,
  net: 600,
  sources: [
    { source: "ONLINE_ORDERS", direction: "INCOME", total: 300, count: 1 },
    { source: "COURSE_PAYMENTS", direction: "INCOME", total: 500, count: 1 },
    { source: "COURSE_REFUNDS", direction: "EXPENSE", total: 200, count: 1 },
  ],
  previous: { from: "2026-09-01", to: "2026-09-30", income: 0, expense: 0, net: 0 },
  change: { income: null, expense: null, net: null },
};

const financeEntries = {
  items: [
    {
      source: "ONLINE_ORDERS",
      date: "2026-10-05",
      description: "Order 1",
      amount: 300,
      direction: "INCOME",
      reference: "REF-1",
      id: "00000000-0000-0000-0000-000000000001",
      batchId: null,
    },
  ],
  page: 0,
  size: 50,
  total: 1,
  income: 300,
  expense: 0,
  bySource: financeSummary.sources,
};

describe("the courses switch off: Payment records (plan 16.3, W5 item 4)", () => {
  it("offers no COURSE kind when the switch is off", async () => {
    mockApi({
      "GET /api/v1/payment-records": [],
      "GET /api/v1/payment-records/edits": [],
      "GET /api/v1/offline-batches": [],
    });
    renderWithProviders(<PaymentRecordsPage />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/payment-records" });

    expect(await screen.findByRole("option", { name: "Online purchase" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Course payment" })).toBeNull();
  });

  it("offers the COURSE kind when the switch is on (the control for the case above)", async () => {
    flags.courses = true;
    mockApi({
      "GET /api/v1/payment-records": [],
      "GET /api/v1/payment-records/edits": [],
      "GET /api/v1/offline-batches": [],
    });
    renderWithProviders(<PaymentRecordsPage />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/payment-records" });

    expect(await screen.findByRole("option", { name: "Course payment" })).toBeInTheDocument();
  });
});

describe("the courses switch off: Finance (plan 16.3, W5 item 4)", () => {
  it("lists no course source when the switch is off, though the API counts them", async () => {
    mockApi({
      "GET /api/v1/finance/summary": financeSummary,
      "GET /api/v1/offline-batches": [],
      "GET /api/v1/finance/entries": financeEntries,
    });
    renderWithProviders(<StaffFinanceEntriesPage />, { user: fixtures.masterAdmin, locale: "en", route: FINANCE_ROUTE });

    expect((await screen.findAllByText("Order 1")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Course payments")).toBeNull();
    expect(screen.queryByText("Course refunds")).toBeNull();
  });

  it("lists the course sources when the switch is on (the control for the case above)", async () => {
    flags.courses = true;
    mockApi({
      "GET /api/v1/finance/summary": financeSummary,
      "GET /api/v1/offline-batches": [],
      "GET /api/v1/finance/entries": financeEntries,
    });
    renderWithProviders(<StaffFinanceEntriesPage />, { user: fixtures.masterAdmin, locale: "en", route: FINANCE_ROUTE });

    expect((await screen.findAllByText("Course payments")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Course refunds")).length).toBeGreaterThan(0);
  });
});

/** A course item as the API sends it: a null field is left out of the JSON, so the key is not there at all. */
function apiItem(overrides: Partial<LmsItemDraft> & Record<string, unknown> = {}): LmsItemDraft {
  const item: Record<string, unknown> = {
    id: "00000000-0000-4000-8000-000000000001",
    kind: "MATERIAL",
    titleEn: "Notes one",
    titleBn: "নোট এক",
    free: false,
    availableFrom: null,
    videoSource: "YOUTUBE",
    durationMinutes: null,
    live: true,
    notesEn: "",
    notesBn: "",
    attachments: [],
    ...overrides,
  };
  return item as unknown as LmsItemDraft;
}

describe("a null the API leaves out of the JSON (W5 item 5)", () => {
  it("does not let a material save without its PDF when pdf is left out of the item", async () => {
    mockApi({ "GET /api/v1/staff/lms/exam-options": [] });
    renderWithProviders(<ItemDialog initial={apiItem()} isNew={false} onSave={() => {}} onClose={() => {}} />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: "/staff/courses/x",
    });

    expect(await screen.findByRole("button", { name: "Save item" })).toBeDisabled();
  });

  it("lets a material save once it has its PDF", async () => {
    mockApi({ "GET /api/v1/staff/lms/exam-options": [] });
    const pdf = { name: "notes.pdf", byteSize: 10, downloadable: false, storedName: "stored-1" };
    renderWithProviders(<ItemDialog initial={apiItem({ pdf } as Partial<LmsItemDraft>)} isNew={false} onSave={() => {}} onClose={() => {}} />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: "/staff/courses/x",
    });

    expect(await screen.findByRole("button", { name: "Save item" })).toBeEnabled();
  });

  it("keeps the discount end date locked when the discount percent is left out", () => {
    // The API leaves discountPercent out of the draft when there is no discount: the key is not there at all.
    const draft: Partial<LmsCourseDraft> = { ...emptyDraft, price: 3000 };
    delete draft.discountPercent;
    renderWithProviders(<PricingTab draft={draft as LmsCourseDraft} setDraft={() => {}} readOnly={false} />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: "/staff/courses/x",
    });

    const label = screen.getByText("Discount ends", { selector: "label" }) as HTMLLabelElement;
    const input = document.getElementById(label.htmlFor);
    expect(input).not.toBeNull();
    expect(input).toBeDisabled();
  });
});
