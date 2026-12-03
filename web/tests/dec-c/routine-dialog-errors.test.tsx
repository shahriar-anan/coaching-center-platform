import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RoutineUploadDialog } from "@/components/staff/offline/routine-upload-dialog";
import { ErrorBody, fixtures, mockApi, renderWithProviders } from "../helpers";

vi.mock("@/i18n/messages", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/i18n/messages")>();
  const { withBatchPay } = await import("../batch-pay/catalog");
  return withBatchPay(mod);
});

// 4 Dec 2026: when the API refuses a routine file it says why. The dialog shows that reason, not only "check the fields".

const UPLOAD = "/api/v1/offline-batches/b1/routines";

function word(): File {
  // Passes the browser's own check (name and the zip mark); the API decides the rest.
  return new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0])], "routine.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

async function uploadWith(response: ErrorBody) {
  const user = userEvent.setup();
  mockApi({ [`POST ${UPLOAD}`]: () => response });
  renderWithProviders(<RoutineUploadDialog batchId="b1" open onOpenChange={() => undefined} replacing />, {
    user: fixtures.masterAdmin,
    locale: "en",
  });
  await user.upload(screen.getByLabelText(/Routine \(PDF or Word\)/), word());
  await user.click(screen.getByRole("button", { name: "Upload and check" }));
}

describe("a refused routine file says why", () => {
  it("shows the file reason from the API under the file field", async () => {
    await uploadWith(
      new ErrorBody(400, {
        code: "VALIDATION_FAILED",
        message: "Request validation failed.",
        fieldErrors: [{ field: "file", message: "This Word file has text the system cannot read yet (for example Bangla in the table). Save it as PDF and upload the PDF." }],
      } as never),
    );
    expect(await screen.findByText(/has text the system cannot read yet/)).toBeInTheDocument();
    expect(screen.queryByText(/Check the highlighted fields/)).not.toBeInTheDocument();
  });

  it("shows the API's own sentence when the file does not match the routine format", async () => {
    await uploadWith(new ErrorBody(400, { code: "VALIDATION_FAILED", message: "This PDF does not match the routine format." } as never));
    expect(await screen.findByRole("alert")).toHaveTextContent("This PDF does not match the routine format.");
  });

  it("keeps the general sentence for any other refusal", async () => {
    await uploadWith(new ErrorBody(400, { code: "VALIDATION_FAILED", message: "Request validation failed." } as never));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent(/Check the highlighted fields/);
  });
});
