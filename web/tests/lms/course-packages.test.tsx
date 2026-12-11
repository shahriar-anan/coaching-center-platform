import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CoursePackagePage } from "@/components/lms/student/course-package-page";
import { CoursePackagesBlock } from "@/components/lms/student/course-package-card";
import type { LmsPackage } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";
import { courseCard } from "./support";

/** Course packages on the website (docs/courses/course-packages-plan.md, sections 4.7 and option a). */
const start = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }));
const data = vi.hoisted(() => ({ pack: null as LmsPackage | null, list: [] as LmsPackage[] }));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useStartPackageOrder: () => start,
  useLmsPackage: () => ({ data: data.pack, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useLmsPackages: () => ({ data: data.list, isPending: false, isError: false, error: null, refetch: vi.fn() }),
}));

function pack(extra: Partial<LmsPackage> = {}): LmsPackage {
  return {
    id: "p1",
    categoryId: null,
    titleEn: "Civil and criminal",
    titleBn: "দেওয়ানি ও ফৌজদারি",
    descriptionEn: "Two courses together.",
    descriptionBn: "দুটি কোর্স একসাথে।",
    coverUrl: null,
    pricing: { price: 6900, discountPercent: null, discountEndsAt: null, effectivePrice: 6900, free: false, moduleOnly: false },
    worth: 8500,
    popular: false,
    courses: [
      courseCard({ id: "c1", titleEn: "Civil procedure", titleBn: "দেওয়ানি কার্যবিধি" }),
      courseCard({ id: "c2", titleEn: "Penal code", titleBn: "দণ্ডবিধি" }),
    ],
    heldCourseIds: [],
    signedIn: true,
    ...extra,
  };
}

beforeEach(() => {
  start.mutate.mockReset();
  data.pack = pack();
  data.list = [pack()];
});

describe("course package page", () => {
  it("shows what the courses cost one by one and buys the package in full", () => {
    renderWithProviders(<CoursePackagePage packageId="p1" />, { user: fixtures.student, locale: "en" });
    expect(screen.getByText(en.packages.worthLabel)).toBeInTheDocument();
    expect(screen.getByText(/Save/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Buy for/ }));
    expect(start.mutate).toHaveBeenCalledWith(expect.objectContaining({ packageId: "p1" }), expect.any(Object));
  });

  it("refuses the purchase, naming the course, when the student already holds one (option a)", () => {
    data.pack = pack({ heldCourseIds: ["c2"] });
    renderWithProviders(<CoursePackagePage packageId="p1" />, { user: fixtures.student, locale: "en" });
    expect(screen.getByRole("note")).toHaveTextContent("You already have Penal code");
    expect(screen.queryByRole("button", { name: /^Buy for/ })).toBeNull();
  });

  it("asks a visitor to sign in first", () => {
    data.pack = pack({ signedIn: false });
    renderWithProviders(<CoursePackagePage packageId="p1" />, { locale: "en" });
    expect(screen.getByText(en.packages.signIn)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Buy for/ })).toBeNull();
  });
});

describe("course page: also in a package", () => {
  it("lists the packages holding the course, each linking to its page", () => {
    renderWithProviders(<CoursePackagesBlock courseId="c1" />, { locale: "en" });
    expect(screen.getByRole("heading", { name: en.packages.inPackages })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Civil and criminal/ })).toHaveAttribute("href", "/courses/packages/p1");
  });

  it("draws nothing when no package holds the course", () => {
    data.list = [];
    renderWithProviders(<CoursePackagesBlock courseId="c1" />, { locale: "en" });
    expect(screen.queryByRole("heading", { name: en.packages.inPackages })).toBeNull();
  });
});
