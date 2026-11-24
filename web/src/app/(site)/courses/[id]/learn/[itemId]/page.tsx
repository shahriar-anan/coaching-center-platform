import { LearnPage } from "@/components/lms/student/learn-page";

export default async function Learn({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { itemId } = await params;
  return <LearnPage itemId={itemId} />;
}
