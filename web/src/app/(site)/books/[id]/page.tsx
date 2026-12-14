import { BookPage } from "@/components/shop/store/book-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookPage id={id} />;
}
