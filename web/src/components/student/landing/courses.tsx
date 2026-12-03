import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseCard } from "@/components/lms/student/course-card";
import { coursesEnabled } from "@/lib/config";
import { useLmsCourses } from "@/lib/api/lms/hooks";
import { useLocale } from "@/i18n/locale-context";
import { Section } from "@/components/student/landing/section";

/** The newest four published courses, as course cards, after the packages. The section hides itself when the courses switch is off or there are no courses. */
export function LandingCourses() {
  const { t } = useLocale();
  // The hook runs before the switch check so the hook order never changes.
  const { data, isPending } = useLmsCourses(null, "", coursesEnabled);
  if (!coursesEnabled) return null;

  const title = t("landing.coursesTitle");
  const subtitle = t("landing.coursesSubtitle");
  const action = (
    <Link href="/courses" className="text-label font-semibold text-text-accent underline underline-offset-4">
      {t("landing.seeAll")}
    </Link>
  );

  if (isPending) {
    return (
      <Section id="landing-courses" title={title} subtitle={subtitle} action={action} center>
        <Skeleton variant="card" count={3} />
      </Section>
    );
  }
  // The API lists the courses oldest first, so the reversed list starts with the newest.
  const newest = [...(data ?? [])].reverse().slice(0, 4);
  if (newest.length === 0) return null;

  // On phones the cards stack down the page, one under another, so nothing scrolls sideways. From md the cards form a grid.
  return (
    <Section id="landing-courses" title={title} subtitle={subtitle} action={action} center>
      <ul className="grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(15rem,21rem))] md:justify-center md:gap-5">
        {newest.map((course) => (
          <li key={course.id} className="min-w-0">
            <CourseCard course={course} />
          </li>
        ))}
      </ul>
    </Section>
  );
}
