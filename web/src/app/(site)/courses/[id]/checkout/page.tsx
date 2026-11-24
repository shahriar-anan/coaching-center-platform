import { CheckoutPage } from "@/components/lms/student/checkout-page";

export default async function Checkout({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CheckoutPage courseId={id} />;
}
