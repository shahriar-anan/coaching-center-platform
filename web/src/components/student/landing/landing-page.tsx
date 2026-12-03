import { Closing } from "@/components/student/landing/closing";
import { Contact } from "@/components/student/landing/contact";
import { LandingCourses } from "@/components/student/landing/courses";
import { ExamCategories } from "@/components/student/landing/categories";
import { Featured } from "@/components/student/landing/featured";
import { Hero } from "@/components/student/landing/hero";
import { Numbers } from "@/components/student/landing/numbers";
import { Reviews } from "@/components/student/landing/reviews";
import { Steps } from "@/components/student/landing/steps";
import { Upcoming } from "@/components/student/landing/upcoming";

/**
 * The home page for a visitor who is not a signed-in student. The shell draws
 * it full width (see StudentShell). The order follows the old site's home page:
 * the banner with the exam categories, numbers, packages, then the courses. Each
 * section hides itself when it has no data (courses also hide when the courses
 * switch is off).
 */
export function LandingPage() {
  return (
    <div className="flex flex-col">
      <Hero />
      {/* The old site's statistics box, right under the banner as it was there. */}
      <Numbers />
      <ExamCategories />
      <Featured />
      <LandingCourses />
      <Upcoming />
      <Steps />
      <Reviews />
      <Contact />
      <Closing />
    </div>
  );
}
