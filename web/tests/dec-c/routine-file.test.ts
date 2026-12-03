import { describe, expect, it } from "vitest";
import { routineFileProblem, ROUTINE_MAX_BYTES } from "@/lib/api/exam/offline-batch-pay";

/** A small file with the given bytes and name (4 Dec 2026: routine uploads accept a PDF or a Word .docx). */
function routineFile(name: string, bytes: number[], type = ""): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

const PDF_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37];
const ZIP_BYTES = [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00];

describe("routineFileProblem: PDF or Word routine files", () => {
  it("accepts a PDF that starts with the %PDF- mark", async () => {
    expect(await routineFileProblem(routineFile("r.pdf", PDF_BYTES, "application/pdf"))).toBeNull();
  });

  it("accepts a Word .docx file that starts with the zip mark", async () => {
    expect(await routineFileProblem(routineFile("r.docx", ZIP_BYTES))).toBeNull();
  });

  it("refuses an old Word .doc file and a text file by name", async () => {
    expect(await routineFileProblem(routineFile("r.doc", ZIP_BYTES))).toBe("notPdf");
    expect(await routineFileProblem(routineFile("r.txt", PDF_BYTES, "text/plain"))).toBe("notPdf");
  });

  it("refuses a file over 20 MB", async () => {
    const large = routineFile("r.pdf", PDF_BYTES, "application/pdf");
    Object.defineProperty(large, "size", { value: 21 * 1024 * 1024 });
    expect(large.size).toBeGreaterThan(ROUTINE_MAX_BYTES);
    expect(await routineFileProblem(large)).toBe("tooLarge");
  });
});
