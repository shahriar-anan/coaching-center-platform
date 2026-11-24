"use client";

import { use } from "react";
import { EnrolmentPage } from "@/components/lms/staff/enrolment-page";

export default function StaffEnrolment({ params }: { params: Promise<{ id: string; enrolmentId: string }> }) {
  const { id, enrolmentId } = use(params);
  return <EnrolmentPage courseId={id} enrolmentId={enrolmentId} />;
}
