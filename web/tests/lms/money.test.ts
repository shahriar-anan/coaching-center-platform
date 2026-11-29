import { describe, expect, it } from "vitest";
import {
  accessEndDay,
  addDays,
  daysBetween,
  dhakaToday,
  discountActive,
  discounted,
  endOfDhakaDay,
  opensPaidItems,
  optionsPastAccess,
  resolveOption,
  standing,
} from "@/lib/api/lms/money";
import type { LmsPaymentOption } from "@/lib/api/lms/types";

const TODAY = "2026-11-25";

/** A three-part option: part 1 paid at checkout, parts 2 and 3 after 30 and 60 days. */
const threeParts: LmsPaymentOption = {
  id: "opt-3",
  labelEn: "Three parts",
  labelBn: "তিন কিস্তি",
  parts: [
    { seq: 1, amount: 1000, dueDays: null, dueDate: null },
    { seq: 2, amount: 1000, dueDays: 30, dueDate: null },
    { seq: 3, amount: 1000, dueDays: 60, dueDate: null },
  ],
};

describe("dates and Dhaka days (plan section 7)", () => {
  it("adds and counts whole days", () => {
    expect(addDays(TODAY, 30)).toBe("2026-12-25");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween(TODAY, "2026-12-01")).toBe(6);
    expect(daysBetween("2026-12-01", TODAY)).toBe(-6);
  });

  it("takes today in Dhaka, not UTC (20:00 UTC is already the next day there)", () => {
    expect(dhakaToday(Date.parse("2026-11-25T20:00:00Z"))).toBe("2026-11-26");
    expect(dhakaToday(Date.parse("2026-11-25T10:00:00Z"))).toBe("2026-11-25");
  });

  it("ends a fixed access day at the next Dhaka midnight", () => {
    expect(endOfDhakaDay("2026-11-25")).toBe("2026-11-25T18:00:00.000Z");
  });

  it("counts a discount only while it lasts", () => {
    const now = Date.parse("2026-11-25T00:00:00Z");
    expect(discountActive(10, null, now)).toBe(true);
    expect(discountActive(10, "2026-12-01T00:00:00Z", now)).toBe(true);
    expect(discountActive(10, "2026-11-20T00:00:00Z", now)).toBe(false);
    expect(discountActive(null, null, now)).toBe(false);
    expect(discountActive(0, null, now)).toBe(false);
  });
});

describe("prices", () => {
  it("takes the discount in whole taka", () => {
    expect(discounted(1000, 10)).toBe(900);
    expect(discounted(999, 10)).toBe(899);
    expect(discounted(1000, null)).toBe(1000);
  });

  it("scales an option's parts, the remainder going on the last part", () => {
    const resolved = resolveOption(threeParts, 10, TODAY);
    expect(resolved.listTotal).toBe(3000);
    expect(resolved.total).toBe(2700);
    expect(resolved.parts.map((part) => part.amount)).toEqual([900, 900, 900]);
    expect(resolved.parts.map((part) => part.dueOn)).toEqual([TODAY, "2026-12-25", "2027-01-24"]);
    expect(resolved.available).toBe(true);
  });

  it("puts a remainder on the last part", () => {
    const option: LmsPaymentOption = {
      ...threeParts,
      parts: [
        { seq: 1, amount: 333, dueDays: null, dueDate: null },
        { seq: 2, amount: 333, dueDays: 30, dueDate: null },
        { seq: 3, amount: 334, dueDays: 60, dueDate: null },
      ],
    };
    const resolved = resolveOption(option, 10, TODAY);
    expect(resolved.total).toBe(900);
    expect(resolved.parts.reduce((sum, part) => sum + part.amount, 0)).toBe(900);
  });

  it("adds a fixed date already past to the first payment (rule 2)", () => {
    const option: LmsPaymentOption = {
      id: "opt-past",
      labelEn: "Past date",
      labelBn: "পার হওয়া তারিখ",
      parts: [
        { seq: 1, amount: 500, dueDays: null, dueDate: null },
        { seq: 2, amount: 500, dueDays: null, dueDate: "2026-11-20" },
        { seq: 3, amount: 500, dueDays: null, dueDate: "2026-12-20" },
      ],
    };
    const resolved = resolveOption(option, null, TODAY);
    expect(resolved.parts).toEqual([
      { seq: 1, amount: 1000, dueOn: TODAY },
      { seq: 2, amount: 500, dueOn: "2026-12-20" },
    ]);
    expect(resolved.total).toBe(1500);
    expect(resolved.available).toBe(true);
  });

  it("is not offered when every later date has passed (rule 2)", () => {
    const option: LmsPaymentOption = {
      id: "opt-gone",
      labelEn: "Gone",
      labelBn: "শেষ",
      parts: [
        { seq: 1, amount: 500, dueDays: null, dueDate: null },
        { seq: 2, amount: 500, dueDays: null, dueDate: "2026-11-20" },
      ],
    };
    expect(resolveOption(option, null, TODAY).available).toBe(false);
  });
});

describe("access ends (rule 3)", () => {
  it("gives the last day of access for a fixed date and for a number of days", () => {
    expect(accessEndDay({ kind: "FIXED_DATE", endsOn: "2027-06-30", days: null }, TODAY)).toBe("2027-06-30");
    expect(accessEndDay({ kind: "DAYS", endsOn: null, days: 30 }, "2026-11-01")).toBe("2026-11-30");
    expect(accessEndDay({ kind: "NONE", endsOn: null, days: null }, TODAY)).toBeNull();
  });

  it("flags an option whose last due date falls after a fixed access end", () => {
    const rule = { kind: "FIXED_DATE" as const, endsOn: "2027-01-15", days: null };
    const late: LmsPaymentOption = {
      id: "late",
      labelEn: "Late",
      labelBn: "দেরি",
      parts: [{ seq: 1, amount: 100, dueDays: null, dueDate: "2027-02-01" }],
    };
    const early: LmsPaymentOption = { id: "early", labelEn: "Early", labelBn: "আগে", parts: [{ seq: 1, amount: 100, dueDays: 10, dueDate: null }] };
    expect(optionsPastAccess([late, early], rule, TODAY)).toEqual(["late"]);
  });

  it("flags an option whose longest part reaches the number of days of access", () => {
    const rule = { kind: "DAYS" as const, endsOn: null, days: 60 };
    expect(optionsPastAccess([threeParts], rule, TODAY)).toEqual(["opt-3"]);
    expect(optionsPastAccess([threeParts], { ...rule, days: 90 }, TODAY)).toEqual([]);
    expect(optionsPastAccess([threeParts], { kind: "NONE", endsOn: null, days: null }, TODAY)).toEqual([]);
  });

  it("does not count the days stored on the first part, which is paid at checkout", () => {
    const option: LmsPaymentOption = {
      id: "first",
      labelEn: "First",
      labelBn: "প্রথম",
      parts: [
        { seq: 1, amount: 100, dueDays: 400, dueDate: null },
        { seq: 2, amount: 100, dueDays: 10, dueDate: null },
      ],
    };
    expect(optionsPastAccess([option], { kind: "DAYS", endsOn: null, days: 60 }, TODAY)).toEqual([]);
  });

  it("reads a part the API sent without dueDays (a null left out of the JSON) by its due date", () => {
    const rule = { kind: "DAYS" as const, endsOn: null, days: 60 };
    // The API omits dueDays when it is null: this part is due on a fixed date, 90 days after TODAY.
    const dated = JSON.parse(`{"id":"dated","labelEn":"Dated","labelBn":"তারিখ","parts":[{"seq":1,"amount":100,"dueDate":"2027-02-28"}]}`) as LmsPaymentOption;
    expect(optionsPastAccess([dated], rule, TODAY)).toEqual(["dated"]);
    expect(optionsPastAccess([dated], { ...rule, days: 200 }, TODAY)).toEqual([]);
  });
});

describe("a discount the API sent without a percent", () => {
  it("is not counted as active", () => {
    expect(discountActive(undefined as unknown as number, null, Date.parse("2026-11-20T00:00:00Z"))).toBe(false);
  });
});

describe("where an enrolment stands (D7, section 6 rule 4)", () => {
  const parts = [
    { seq: 1, amount: 1000, dueOn: "2026-11-20" },
    { seq: 2, amount: 1000, dueOn: "2026-12-20" },
  ];
  const base = { parts, graceDays: 3, accessEndsAt: null, revoked: false, today: TODAY, now: Date.parse("2026-11-25T00:00:00Z") };

  it("is locked once the oldest unpaid part is past the grace days", () => {
    const result = standing({ ...base, paid: 0 });
    expect(result.status).toBe("LOCKED");
    expect(result.nextDue).toEqual({ seq: 1, amount: 1000, dueOn: "2026-11-20" });
    expect(result.locksOn).toBe("2026-11-24");
    expect(result.instalments.map((i) => i.state)).toEqual(["OVERDUE", "UPCOMING"]);
  });

  it("is active while the next part is more than three days away, and counts what is still due", () => {
    const result = standing({ ...base, paid: 1000 });
    expect(result.status).toBe("ACTIVE");
    expect(result.due).toBe(1000);
    expect(result.nextDue?.seq).toBe(2);
  });

  it("is due soon within three days, and overdue inside the grace days", () => {
    const soon = standing({ ...base, parts: [{ seq: 1, amount: 1000, dueOn: "2026-11-28" }], paid: 0 });
    expect(soon.status).toBe("DUE_SOON");
    const overdue = standing({ ...base, parts: [{ seq: 1, amount: 1000, dueOn: "2026-11-22" }], paid: 0 });
    expect(overdue.status).toBe("OVERDUE");
  });

  it("is completed when every part is paid", () => {
    expect(standing({ ...base, parts, paid: 2000 }).status).toBe("COMPLETED");
  });

  it("is ended once the access end has passed, and revoked wins over everything", () => {
    const now = Date.parse("2026-11-26T00:00:00Z");
    expect(standing({ ...base, now, accessEndsAt: "2026-11-01T00:00:00Z", paid: 2000 }).status).toBe("ENDED");
    expect(standing({ ...base, revoked: true, paid: 0 }).status).toBe("REVOKED");
  });

  it("opens paid items for the states a student may learn in", () => {
    expect(opensPaidItems("COMPLETED")).toBe(true);
    expect(opensPaidItems("OVERDUE")).toBe(true);
    expect(opensPaidItems("LOCKED")).toBe(false);
    expect(opensPaidItems("ENDED")).toBe(false);
    expect(opensPaidItems("REVOKED")).toBe(false);
  });
});
