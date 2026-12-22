import type { FinanceSource } from "@/lib/api/exam/finance";

// One fixed colour per source, used everywhere on the finance page (legend, chart, tables). The six hues are the first six slots of
// the data-viz categorical palette in the order the sources are listed, so each neighbour pair passes the colour-vision checks. Light
// and dark are the same hues stepped for their surface. The chart's net line is the text colour, not a source colour.

const CSS = `
.finance-viz {
  --fin-src-1: #2a78d6;
  --fin-src-2: #eb6834;
  --fin-src-3: #1baf7a;
  --fin-src-4: #eda100;
  --fin-src-5: #e87ba4;
  --fin-src-6: #008300;
  --fin-src-7: #7a5a12;
  --fin-src-8: #0b7a86;
  --fin-src-9: #7b4fb0;
  --fin-src-10: #6b6f7d;
  --fin-src-11: #a4452f;
  --fin-src-12: #4f6b35;
  --fin-src-13: #7a5c99;
  --fin-src-14: #8a4a6b;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) .finance-viz {
    --fin-src-1: #3987e5;
    --fin-src-2: #d95926;
    --fin-src-3: #199e70;
    --fin-src-4: #c98500;
    --fin-src-5: #d55181;
    --fin-src-6: #008300;
    --fin-src-7: #b89a4a;
    --fin-src-8: #3fb3c0;
    --fin-src-9: #a98ae0;
    --fin-src-10: #a3a8b8;
    --fin-src-11: #d97a62;
    --fin-src-12: #8fb26c;
    --fin-src-13: #b59ad6;
    --fin-src-14: #d08aae;
  }
}
:root[data-theme="dark"] .finance-viz {
  --fin-src-1: #3987e5;
  --fin-src-2: #d95926;
  --fin-src-3: #199e70;
  --fin-src-4: #c98500;
  --fin-src-5: #d55181;
  --fin-src-6: #008300;
  --fin-src-7: #b89a4a;
  --fin-src-8: #3fb3c0;
  --fin-src-9: #a98ae0;
  --fin-src-10: #a3a8b8;
  --fin-src-11: #d97a62;
  --fin-src-12: #8fb26c;
  --fin-src-13: #b59ad6;
  --fin-src-14: #d08aae;
}
`;

/** The colour of each source, as a CSS variable that the theme above sets. */
export const SOURCE_COLOR: Record<FinanceSource, string> = {
  ONLINE_ORDERS: "var(--fin-src-1)",
  DIRECT_ENROLMENT: "var(--fin-src-2)",
  COURSE_PAYMENTS: "var(--fin-src-9)",
  COURSE_REFUNDS: "var(--fin-src-10)",
  BOOK_SALES: "var(--fin-src-11)",
  BOOK_REFUNDS: "var(--fin-src-12)",
  OFFLINE_BOOK_SALES: "var(--fin-src-13)",
  OFFLINE_BOOK_REFUNDS: "var(--fin-src-14)",
  OFFLINE_FEES: "var(--fin-src-3)",
  OTHER_ONLINE: "var(--fin-src-4)",
  STAFF_PAY: "var(--fin-src-5)",
  OFFLINE_INSTRUCTORS: "var(--fin-src-6)",
  ACCOUNTS_INCOME: "var(--fin-src-8)",
  ACCOUNTS_EXPENSE: "var(--fin-src-7)",
};

/** Puts the source colours on the page. Render it once, at the top of the finance page. */
export function FinanceTheme() {
  return <style>{CSS}</style>;
}
