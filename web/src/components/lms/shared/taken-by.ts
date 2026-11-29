/**
 * Who took a course payment, as the API sends `recordedBy` (contracts section 9.6): the staff member's name; an empty string when
 * the name is missing, shown as "Staff"; null for an online payment, which has no one to name. Returns null for an online payment.
 */
export function takenByLabel(recordedBy: string | null | undefined, staffLabel: string): string | null {
  if (recordedBy === null || recordedBy === undefined) return null;
  return recordedBy.trim() === "" ? staffLabel : recordedBy;
}
