import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PayeePage } from "@/components/staff/accounting/payee-page";
import { EntryPage } from "@/components/staff/accounting/entries/entry-page";
import type { Entry, EntryDetail } from "@/lib/api/accounting/types";
import { ACC_ACCOUNT_IDS } from "@/lib/api/accounting/ids";
import { fixtures, mockApi, renderWithProviders } from "../helpers";
import { routerState } from "../helpers/router";
import { ACCOUNTS, GROUPS, MILON_PAYEE, entry } from "./fixtures";
import { ANSWER_SHEET, OFFLINE_ID, OFFLINE_TYPES, entryPage, payeeOf } from "./fixtures-entries";

/*
 * Edit and Delete on each row of a payee's entries (2 Dec 2026), and Delete on the entry page: Edit opens the entry's own form in place
 * and sends the correction; a voided row has no Edit; Delete asks first, offers the paired entry (ticked by default) and sends the choice.
 */

const CHARGE: Entry = entry({
  id: "e-charge",
  no: 1042,
  kind: "CHARGE",
  amount: "2500.00",
  date: "2026-11-10",
  accountId: null,
  accountName: null,
  typeId: ANSWER_SHEET.id,
  typeNameEn: ANSWER_SHEET.nameEn,
  typeNameBn: ANSWER_SHEET.nameBn,
  typeKind: "COUNTED",
  unitEn: "answer sheet",
  unitBn: "উত্তরপত্র",
  quantity: "50",
  unitPrice: "50.00",
  version: 2,
});

/** The payment saved with the charge ("paid now"): it points at the charge. */
const PAYMENT: Entry = entry({
  id: "e-pay",
  no: 1043,
  kind: "PAYMENT",
  amount: "500.00",
  date: "2026-11-20",
  accountId: ACC_ACCOUNT_IDS.BKASH,
  accountName: "bKash",
  pairedEntryId: "e-charge",
});

const VOIDED: Entry = entry({ id: "e-void", no: 1041, kind: "PAYMENT", amount: "100.00", status: "VOIDED", voidReason: "Typed twice" });

function payeeRoutes(items: Entry[], extra: Record<string, unknown> = {}) {
  return mockApi({
    "GET /api/v1/accounting/groups": GROUPS,
    "GET /api/v1/accounting/accounts": ACCOUNTS,
    [`GET /api/v1/accounting/groups/${OFFLINE_ID}/types`]: OFFLINE_TYPES,
    [`GET /api/v1/accounting/payees/${MILON_PAYEE.id}`]: payeeOf(),
    "GET /api/v1/accounting/entries": entryPage(items),
    ...extra,
  });
}

function renderPayee() {
  return renderWithProviders(<PayeePage payeeId={MILON_PAYEE.id} />, {
    user: fixtures.masterAdmin,
    locale: "en",
    route: `/staff/accounting/payees/${MILON_PAYEE.id}`,
  });
}

/** The table row (or phone card) that holds an entry's number link. */
async function rowOf(no: number): Promise<HTMLElement> {
  const link = (await screen.findAllByRole("link", { name: `#${no}` }))[0];
  const row = link.closest("tr") ?? link.closest("li") ?? link.parentElement?.parentElement;
  if (!row) {
    throw new Error(`no row for #${no}`);
  }
  return row as HTMLElement;
}

describe("payee entries table: row actions", () => {
  it("links each entry number to its own page", async () => {
    payeeRoutes([PAYMENT, CHARGE]);
    renderPayee();

    const links = await screen.findAllByRole("link", { name: "#1042" });
    expect(links[0]).toHaveAttribute("href", "/staff/accounting/entries/e-charge");
  });

  it("opens the entry's edit form from its row and sends the correction with the reason and the version", async () => {
    const user = userEvent.setup();
    const api = payeeRoutes([PAYMENT, CHARGE], {
      [`PATCH /api/v1/accounting/entries/${CHARGE.id}`]: { ...CHARGE, quantity: "40", amount: "2000.00", version: 3 },
    });
    renderPayee();

    await user.click(within(await rowOf(1042)).getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit #1042" });
    const quantity = within(dialog).getByLabelText(/^Quantity/);
    await user.clear(quantity);
    await user.type(quantity, "40");
    await user.type(within(dialog).getByLabelText(/^Reason/), "Forty sheets, not fifty");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.calls.some((call) => call.method === "PATCH")).toBe(true));
    const patch = api.calls.find((call) => call.method === "PATCH");
    expect(patch?.path).toBe(`/api/v1/accounting/entries/${CHARGE.id}`);
    expect(patch?.body).toMatchObject({ quantity: "40", reason: "Forty sheets, not fifty", version: 2 });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("offers no Edit on a voided row, but still offers Delete", async () => {
    payeeRoutes([VOIDED]);
    renderPayee();

    const row = await rowOf(1041);
    expect(within(row).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("asks before deleting, offers the paired payment ticked by default, and deletes both", async () => {
    const user = userEvent.setup();
    const api = payeeRoutes([PAYMENT, CHARGE], {
      [`DELETE /api/v1/accounting/entries/${CHARGE.id}`]: {},
    });
    renderPayee();

    await user.click(within(await rowOf(1042)).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete #1042?" });
    expect(within(dialog).getByText(/removed for good/)).toBeInTheDocument();
    expect(within(dialog).getByText("#1043 was saved together with this one. Ticked, it is deleted too.")).toBeInTheDocument();
    expect(within(dialog).getByRole("switch", { name: /^Also delete the paired entry/ })).toHaveAttribute("aria-checked", "true");
    expect(api.calls.some((call) => call.method === "DELETE")).toBe(false);

    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.calls.some((call) => call.method === "DELETE")).toBe(true));
    const sent = api.calls.find((call) => call.method === "DELETE");
    expect(sent?.path).toBe(`/api/v1/accounting/entries/${CHARGE.id}`);
    expect(sent?.search).toBe("?alsoDeletePaired=true");
    expect(await screen.findByText("Entry deleted")).toBeInTheDocument();
  });

  it("deletes only the entry when the paired switch is turned off", async () => {
    const user = userEvent.setup();
    const api = payeeRoutes([PAYMENT, CHARGE], {
      [`DELETE /api/v1/accounting/entries/${PAYMENT.id}`]: {},
    });
    renderPayee();

    await user.click(within(await rowOf(1043)).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete #1043?" });
    await user.click(within(dialog).getByRole("switch", { name: /^Also delete the paired entry/ }));
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(api.calls.some((call) => call.method === "DELETE")).toBe(true));
    expect(api.calls.find((call) => call.method === "DELETE")?.search).toBe("?alsoDeletePaired=false");
  });

  it("cancelling the delete sends nothing", async () => {
    const user = userEvent.setup();
    const api = payeeRoutes([VOIDED]);
    renderPayee();

    await user.click(within(await rowOf(1041)).getByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("switch")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.calls.some((call) => call.method === "DELETE")).toBe(false);
  });
});

describe("entry page: delete", () => {
  const DETAIL: EntryDetail = { ...CHARGE, paired: PAYMENT, edits: [] };

  it("deletes the entry with its pair and goes back to the person's page", async () => {
    const user = userEvent.setup();
    const api = mockApi({
      "GET /api/v1/accounting/groups": GROUPS,
      "GET /api/v1/accounting/accounts": ACCOUNTS,
      [`GET /api/v1/accounting/groups/${OFFLINE_ID}/types`]: OFFLINE_TYPES,
      [`GET /api/v1/accounting/entries/${DETAIL.id}`]: DETAIL,
      [`DELETE /api/v1/accounting/entries/${DETAIL.id}`]: {},
    });
    renderWithProviders(<EntryPage entryId={DETAIL.id} />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: `/staff/accounting/entries/${DETAIL.id}`,
    });

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete #1042?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(api.calls.find((call) => call.method === "DELETE")?.search).toBe("?alsoDeletePaired=true"));
    await waitFor(() => expect(routerState.replace).toHaveBeenCalledWith(`/staff/accounting/payees/${MILON_PAYEE.id}`));
  });
});
