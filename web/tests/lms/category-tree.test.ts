import { describe, expect, it } from "vitest";
import {
  categoryChain,
  categoryPathLabel,
  childrenOf,
  coursesCategoryHref,
  subtreeIds,
  treeRows,
} from "@/lib/api/lms/category-tree";
import type { LmsCategory } from "@/lib/api/lms/types";
import { parseCourseView, matchesCourseView, withCourseView } from "@/components/lms/student/course-view";
import { courseCard } from "./support";

const cat = (over: Partial<LmsCategory> & Pick<LmsCategory, "id" | "titleEn">): LmsCategory => ({
  titleBn: over.titleEn ?? "",
  position: 0,
  courseCount: 0,
  parentId: null,
  ...over,
});

const all: LmsCategory[] = [
  cat({ id: "law", titleEn: "Law", position: 0, parentId: null }),
  cat({ id: "bar", titleEn: "Bar exam", position: 0, parentId: "law" }),
  cat({ id: "written", titleEn: "Written", position: 0, parentId: "bar" }),
  cat({ id: "maths", titleEn: "Maths", position: 1, parentId: null }),
  cat({ id: "orphan", titleEn: "Orphan", position: 2, parentId: "gone" }),
];

describe("course category tree (V113)", () => {
  it("lists the top level in position order, and treats a missing parent as top level", () => {
    expect(childrenOf(all, null).map((c) => c.id)).toEqual(["law", "maths", "orphan"]);
    expect(childrenOf(all, "law").map((c) => c.id)).toEqual(["bar"]);
  });

  it("walks from the top to a category and returns null for an unknown id", () => {
    expect(categoryChain(all, "written")?.map((c) => c.id)).toEqual(["law", "bar", "written"]);
    expect(categoryChain(all, "nope")).toBeNull();
  });

  it("stops at a loop in the data", () => {
    const loop = [cat({ id: "a", titleEn: "A", parentId: "b" }), cat({ id: "b", titleEn: "B", parentId: "a" })];
    expect(categoryChain(loop, "a")?.map((c) => c.id)).toEqual(["b", "a"]);
    expect(treeRows(loop).map((r) => r.category.id)).toEqual([]);
  });

  it("gives the tree order with depth", () => {
    expect(treeRows(all).map((r) => [r.category.id, r.depth])).toEqual([
      ["law", 0],
      ["bar", 1],
      ["written", 2],
      ["maths", 0],
      ["orphan", 0],
    ]);
  });

  it("collects a category and everything under it", () => {
    expect([...subtreeIds(all, "law")].sort()).toEqual(["bar", "law", "written"]);
    expect([...subtreeIds(all, "maths")]).toEqual(["maths"]);
  });

  it("labels a category by its path of titles", () => {
    expect(categoryPathLabel(all, "written", "en")).toBe("Law › Bar exam › Written");
    expect(categoryPathLabel(all, "nope", "en")).toBe("");
  });

  it("builds the student address of a category", () => {
    expect(coursesCategoryHref("law")).toBe("/courses/c/law");
  });
});

describe("course category tabs (student)", () => {
  it("reads All, Free and Enrolled from the URL, and All when unknown", () => {
    expect(parseCourseView("free")).toBe("FREE");
    expect(parseCourseView("ENROLLED")).toBe("ENROLLED");
    expect(parseCourseView("live")).toBe("ALL");
    expect(parseCourseView(null)).toBe("ALL");
  });

  it("writes All as no parameter and keeps other values", () => {
    expect(withCourseView(new URLSearchParams("view=FREE&q=x"), "ALL").toString()).toBe("q=x");
    expect(withCourseView(new URLSearchParams("q=x"), "ENROLLED").toString()).toBe("q=x&view=ENROLLED");
  });

  it("matches a course to its tab", () => {
    const free = courseCard({ pricing: { ...courseCard().pricing, free: true }, enrolled: false });
    const paid = courseCard({ enrolled: true });
    expect(matchesCourseView(free, "FREE")).toBe(true);
    expect(matchesCourseView(paid, "FREE")).toBe(false);
    expect(matchesCourseView(paid, "ENROLLED")).toBe(true);
    expect(matchesCourseView(free, "ENROLLED")).toBe(false);
    expect(matchesCourseView(paid, "ALL")).toBe(true);
  });
});
