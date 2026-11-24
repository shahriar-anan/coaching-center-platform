import { OrderResultPage } from "@/components/lms/student/checkout-page";

/** Where the payment provider sends the student back. The order is read from its transaction id. */
export default async function Result({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tran?: string; simulate?: string }>;
}) {
  const { id } = await params;
  const { tran, simulate } = await searchParams;
  return <OrderResultPage courseId={id} tranId={tran ?? ""} simulate={simulate ?? null} />;
}
