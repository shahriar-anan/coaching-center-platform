import { Contact } from "@/components/student/landing/contact";
import { LandingCourses } from "@/components/student/landing/courses";
import { BookstoreHomeRow } from "@/components/shop/store/home-row";
import { shopEnabled } from "@/lib/config";
import { ExamCategories } from "@/components/student/landing/categories";
import { Featured } from "@/components/student/landing/featured";
import { Hero, type HeroViewer } from "@/components/student/landing/hero";
import { Numbers } from "@/components/student/landing/numbers";
import { OfflineAdmission } from "@/components/student/landing/offline";
import { Reviews } from "@/components/student/landing/reviews";
import { Steps } from "@/components/student/landing/steps";
import { SuccessStories } from "@/components/student/landing/success-stories";
import { Tracks } from "@/components/student/landing/tracks";
import { Upcoming } from "@/components/student/landing/upcoming";

/**
 * The home page for a visitor who is not a signed-in student. The shell draws it full width (see StudentShell). The navy hero and
 * its figures come first, then the two exams the school prepares for, the exam categories, the courses, the packages, offline
 * admission (a navy band), the next live exams, how to start, reviews and help. Each data section hides itself when it has no data
 * (courses also hide when the courses switch is off).
 */
export function LandingPage({ viewer = "visitor" }: { viewer?: HeroViewer }) {
  return (
    <div className="flex flex-col">
      <Hero viewer={viewer} />
      <Numbers />
      <Tracks />
      <ExamCategories />
      <LandingCourses />
      <Featured />
      {shopEnabled ? <BookstoreHomeRow /> : null}
      <OfflineAdmission />
      <Upcoming />
      <SuccessStories />
      <Steps />
      <Reviews />
      <Contact />
    </div>
  );
}
