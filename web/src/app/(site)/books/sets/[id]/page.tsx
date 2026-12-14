import { SetPage } from "@/components/shop/store/set-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SetPage id={id} />;
}
