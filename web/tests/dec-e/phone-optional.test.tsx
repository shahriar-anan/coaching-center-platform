import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/i18n/locale-context";
import { PurchaseSheet } from "@/components/student/purchase/purchase-sheet";
import SetPhonePage from "@/app/(auth)/set-phone/page";
import GoogleReturnPage from "@/app/(auth)/login/google/page";

// 4 Dec: a phone is optional. These cover the three places it changes on the web: the payment sheet asks for it only when
// the account has none; the Google sign-in goes on without asking; the set-phone page can be skipped.

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  session: { status: "authenticated" as "authenticated" | "anonymous", user: {} as Record<string, unknown> },
  acceptToken: vi.fn(),
  refreshMe: vi.fn(),
  search: "",
}));

vi.mock("@/lib/api/client", () => ({
  apiRequest: (...args: unknown[]) => mocks.apiRequest(...args),
  api: { refresh: () => mocks.refresh() },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}));

vi.mock("@/lib/auth/session-context", () => ({
  useSession: () => ({
    session: mocks.session,
    acceptToken: mocks.acceptToken,
    refreshMe: mocks.refreshMe,
    login: vi.fn(),
  }),
  destinationFor: () => "/my-modules",
  safeStudentNext: (next: string | null | undefined) => (next && next.startsWith("/") ? next : null),
}));

function renderEnglish(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <LocaleProvider initialLocale="en">{ui}</LocaleProvider>
    </QueryClientProvider>,
  );
}

const student = (extra: Record<string, unknown>) => ({
  id: "s1",
  role: "STUDENT",
  fullName: "Student",
  email: "student@example.test",
  emailVerifiedAt: "2026-10-01T00:00:00Z",
  status: "ACTIVE",
  studentCode: "S1",
  phoneRequired: false,
  ...extra,
});

const sheetItem = { kind: "exam" as const, id: "e1", title: "Civil law paper", price: 150 };

beforeEach(() => {
  mocks.apiRequest.mockReset();
  mocks.refresh.mockReset();
  mocks.replace.mockReset();
  mocks.acceptToken.mockReset();
  mocks.refreshMe.mockReset();
  mocks.search = "";
  mocks.session = { status: "authenticated", user: student({ phone: null, hasPhone: false }) };
});

it("the payment sheet asks for a mobile number when the account has none, and sends it with the order", async () => {
  // An order without a redirect page ends the flow in the sheet, so the test never leaves the page.
  mocks.apiRequest.mockResolvedValue({
    orderId: "o1",
    tranId: "t1",
    status: "PENDING",
    amount: 150,
    redirectUrl: null,
    scope: "EXAM",
    moduleId: null,
    examId: "e1",
  });
  renderEnglish(<PurchaseSheet open onOpenChange={() => undefined} item={sheetItem} />);

  const phone = screen.getByRole("textbox", { name: /Mobile number/ });
  expect(screen.getByText("The payment gateway needs a mobile number. It is saved to your account.")).toBeInTheDocument();
  fireEvent.change(phone, { target: { value: "01711000111" } });
  fireEvent.click(screen.getByRole("button", { name: /Pay .* securely/ }));

  await waitFor(() => expect(mocks.apiRequest).toHaveBeenCalledTimes(1));
  const [path, options] = mocks.apiRequest.mock.calls[0];
  expect(path).toBe("/api/v1/live-exam-orders");
  // The number goes as typed (spaces and dashes removed); the API normalises it and saves it to the account.
  expect(options.body).toEqual({ examId: "e1", phone: "01711000111" });
});

it("the payment sheet shows no mobile number field when the account already has one", () => {
  mocks.session = { status: "authenticated", user: student({ phone: "+8801711000111", hasPhone: true }) };
  renderEnglish(<PurchaseSheet open onOpenChange={() => undefined} item={sheetItem} />);

  expect(screen.queryByRole("textbox", { name: /Mobile number/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Pay .* securely/ })).toBeInTheDocument();
});

it("the payment sheet refuses an empty or invalid number before sending anything", async () => {
  renderEnglish(<PurchaseSheet open onOpenChange={() => undefined} item={sheetItem} />);

  fireEvent.click(screen.getByRole("button", { name: /Pay .* securely/ }));
  expect(await screen.findByText("Enter your mobile number to pay.")).toBeInTheDocument();

  fireEvent.change(screen.getByRole("textbox", { name: /Mobile number/ }), { target: { value: "12345" } });
  fireEvent.click(screen.getByRole("button", { name: /Pay .* securely/ }));
  expect(await screen.findByText("Enter a valid mobile number.")).toBeInTheDocument();
  expect(mocks.apiRequest).not.toHaveBeenCalled();
});

it("after Google sign-in a student with no phone goes straight on, not to set-phone", async () => {
  mocks.refresh.mockResolvedValue({ accessToken: "token" });
  mocks.acceptToken.mockResolvedValue(student({ phone: null, hasPhone: false }));

  renderEnglish(<GoogleReturnPage />);

  await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/my-modules"));
  expect(mocks.replace).not.toHaveBeenCalledWith(expect.stringContaining("/set-phone"));
});

it("the set-phone page offers Skip to the next page, and does not bounce a student with no phone", () => {
  mocks.search = "next=/my-modules";
  renderEnglish(<SetPhonePage />);

  expect(screen.getByText(/A phone number is optional/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Skip for now" })).toHaveAttribute("href", "/my-modules");
  expect(mocks.replace).not.toHaveBeenCalled();
});
