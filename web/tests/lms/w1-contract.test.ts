import { afterEach, describe, expect, it, vi } from "vitest";

// The real API path: course calls always go to the API (the sample-data preview is gone, W5).
vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  apiUpload: vi.fn(async () => ({ storedName: "stored-1", name: "routine.pdf", byteSize: 3, url: "https://api.test/u/1" })),
}));

import { api, apiUpload } from "@/lib/api/client";
import { newLmsId } from "@/lib/api/lms/ids";
import { lmsUpload } from "@/lib/api/lms/request";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(apiUpload).mockClear();
});

describe("new section, item and option ids (contract section 1)", () => {
  it("makes UUID v4 strings, all different", () => {
    const ids = new Set(Array.from({ length: 200 }, () => newLmsId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(UUID);
  });

  it("gives the same shape without crypto.randomUUID (a plain http page)", () => {
    vi.stubGlobal("crypto", { getRandomValues: (bytes: Uint8Array) => bytes.fill(0xab) });
    const id = newLmsId();
    expect(id).toMatch(UUID);
    expect(id).toBe("abababab-abab-4bab-abab-abababababab");
  });
});

describe("staff uploads (contract section 3)", () => {
  it("sends the file and its kind to the staff upload route", async () => {
    const file = new File(["%PDF-"], "routine.pdf", { type: "application/pdf" });
    const onProgress = vi.fn();
    const uploaded = await lmsUpload(file, "PDF", onProgress);

    expect(uploaded).toEqual({ storedName: "stored-1", name: "routine.pdf", byteSize: 3, url: "https://api.test/u/1" });
    expect(apiUpload).toHaveBeenCalledTimes(1);
    const [path, form, options] = vi.mocked(apiUpload).mock.calls[0];
    expect(path).toBe("/api/v1/staff/lms/uploads");
    expect(form).toBeInstanceOf(FormData);
    expect((form as FormData).get("file")).toBeInstanceOf(File);
    expect((form as FormData).get("kind")).toBe("PDF");
    expect(options).toEqual({ onProgress });
  });

  it("uploads a cover or photo as IMAGE", async () => {
    await lmsUpload(new File([new Uint8Array([0xff, 0xd8, 0xff])], "cover.jpg", { type: "image/jpeg" }), "IMAGE");
    const form = vi.mocked(apiUpload).mock.calls[0][1] as FormData;
    expect(form.get("kind")).toBe("IMAGE");
  });
});

describe("old course helpers are gone from the client", () => {
  it("keeps the books and drops the course calls", () => {
    expect(typeof api.listBooks).toBe("function");
    expect("listCourses" in api).toBe(false);
    expect("createCourse" in api).toBe(false);
    expect("admitStudent" in api).toBe(false);
    expect("uploadCourseMaterial" in api).toBe(false);
  });
});
