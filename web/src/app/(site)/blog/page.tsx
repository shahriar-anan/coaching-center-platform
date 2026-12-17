import type { Metadata } from "next";
import { BlogListPage } from "@/components/content/blog/blog-list-page";

export const metadata: Metadata = {
  title: "Blog & Case Study",
  description: "Clear explanations of legal topics, the courts and the legal profession, and notes for BJS and Bar Council candidates.",
};

export default function BlogPage() {
  return <BlogListPage />;
}
