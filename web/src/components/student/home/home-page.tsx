"use client";

import { RequireStudent } from "@/lib/auth/guards";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRoutine, type RoutineRow } from "@/lib/api/exam/catalog";
import { useSession } from "@/lib/auth/session-context";
import { formatDate, formatTime, pickTitle } from "@/lib/format";
import { useLocale } from "@/i18n/locale-context";
import { useServerNow } from "@/lib/time/clock";
import { Button } from "@/components/ui/button";
import { ArrowUpRight, BookOpen, ClipboardCheck, ListChecks, PenLine, GraduationCap, Package, School, ShoppingBag, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { Countdown } from "@/components/ui/countdown";
import { ErrorState } from "@/components/ui/error-state";
import { Pill } from "@/components/ui/pill";
import { Reveal } from "@/components/ui/reveal";
import { SectionEmpty, SectionPanel } from "@/components/ui/section-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { coursesEnabled, offlineAdmissionEnabled } from "@/lib/config";
import { MyCoursesStrip } from "@/components/lms/student/my-courses-page";
import { useMyAdmissions } from "@/lib/api/exam/my-admission";
import { admissionStep } from "@/lib/admission/gate";
import { usePublicBatches, type PublicBatch } from "@/lib/api/exam/public-admission";
import { examPath, isLive } from "@/components/student/catalog/catalog-helpers";
import { ExamStatusPill, TypePill } from "@/components/student/catalog/status-pill";
import { LandingPage } from "@/components/student/landing/landing-page";
import { HomeAdmissionCard } from "@/components/student/my-admission/admission-links";

const DISMISS_KEY = "exam-portal.home.dismissed";
/** Set to "1" by WS2 on registration. Shown once, then cleared. */
const WELCOME_KEY = "exam-portal.welcome";

/** One-time welcome after registration. Storage is only a per-browser convenience. */
/** Reads the flag once on mount; the card is client-only, so no server markup differs. */
function readWelcome(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_KEY) === "1";
  } catch {
    return false;
  }
}

function WelcomeCard({ name }: { name: string }) {
  const { t } = useLocale();
  const [show, setShow] = useState(readWelcome);
  useEffect(() => {
    try {
      window.localStorage.removeItem(WELCOME_KEY);
    } catch {
      /* storage blocked: the flag was never set */
    }
  }, []);
  if (!show) return null;
  return (
    <section aria-label={t("home.welcomeTitle", { name })} className="mb-4 grid gap-2 rounded-card border border-ok border-s-4 border-s-accent bg-card p-4">
      <p className="font-bold">{t("home.welcomeTitle", { name })}</p>
      <p className="text-body text-muted">{t("home.welcomeBody")}</p>
      <div>
        <Button variant="ghost" className="px-0" onClick={() => setShow(false)}>
          {t("home.dismiss")}
        </Button>
      </div>
    </section>
  );
}

function readDismissed(): string[] {
  try {
    return JSON.parse(window.sessionStorage.getItem(DISMISS_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

function writeDismissed(list: string[]) {
  try {
    window.sessionStorage.setItem(DISMISS_KEY, JSON.stringify(list));
  } catch {
    /* storage blocked: the card simply returns next visit */
  }
}

/** Each door's line icon and its own soft tint, so the four read apart at a glance in both themes. */
const DOORS: Record<"mcq" | "written" | "exams" | "courses" | "orders" | "packages" | "myBatches" | "batchOffers", { Icon: LucideIcon; tone: string }> = {
  myBatches: { Icon: GraduationCap, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
  batchOffers: { Icon: School, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
  mcq: { Icon: ListChecks, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
  written: { Icon: PenLine, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
  exams: { Icon: ClipboardCheck, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
  courses: { Icon: BookOpen, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
  orders: { Icon: ShoppingBag, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
  packages: { Icon: Package, tone: "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent" },
};

/** One door: the mockup's large card. An icon tile, a title and one line, and nothing else. */
/**
 * One door. A large tile: `solid` is the navy gradient of the course cards, `soft` the light card of the exam categories (the
 * home page's two card looks). The icon sits in a tile, the title and one line under it, a round arrow marks it as a link, and a
 * big faint copy of the icon fills the corner. On a phone the tile is a row; from md up it is a tall tile.
 */
function DoorLink({ href, icon, title, sub, look = "soft" }: { href: string; icon: keyof typeof DOORS; title: string; sub: string; look?: "solid" | "soft" }) {
  const { Icon, tone } = DOORS[icon];
  const solid = look === "solid";
  return (
    <Link
      href={href}
      className={cn(
        "group relative isolate flex items-center gap-4 overflow-hidden rounded-[20px] border p-4 fx-transition hover:-translate-y-0.5 hover:shadow-elev-2 md:min-h-[150px] md:flex-col md:items-start md:justify-between md:p-5",
        solid
          ? "border-transparent bg-[linear-gradient(135deg,var(--band)_0%,color-mix(in_oklab,var(--band)_62%,#1e4c8a)_100%)] text-on-band"
          : "border-border bg-card text-text",
        fx.press,
      )}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={1.25}
        className={cn("pointer-events-none absolute -bottom-5 -end-4 -z-10 size-28 -rotate-12 md:size-36", solid ? "text-white/[0.07]" : "text-accent/[0.08]")}
      />
      <span aria-hidden="true" className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", solid ? "bg-white/12 text-white" : tone)}>
        <Icon className="size-6" strokeWidth={1.75} />
      </span>
      <span className="grid min-w-0">
        <span className="font-display text-card-title font-extrabold leading-tight md:text-[19px]">{title}</span>
        <span className={cn("text-meta", solid ? "text-on-band/75" : "text-muted")}>{sub}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "ms-auto grid size-9 shrink-0 place-items-center rounded-full fx-transition group-hover:translate-x-0.5 md:absolute md:end-4 md:top-4 md:ms-0",
          solid ? "bg-white/15 text-white" : "bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent",
        )}
      >
        <ArrowUpRight className="size-[18px]" />
      </span>
    </Link>
  );
}

/** The doors of one section: a column of tiles on a phone, two side by side from md up. */
function DoorGroup({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 md:grid-cols-2 md:gap-4">{children}</div>;
}

/**
 * The study segment (stage U): one Exams door, which opens the MCQ and Written types on /exams, and the Courses door beside it while
 * the courses are on. The MCQ and Written doors used to sit here; /mcq and /written are unchanged.
 */
function ExamDoors() {
  const { t } = useLocale();
  return (
    <SectionPanel id="study-doors" title={t("home.studyTitle")} className="mt-0">
      <DoorGroup>
        {coursesEnabled ? (
          <>
            <DoorLink href="/exams" icon="exams" title={t("home.examsTitle")} sub={t("home.examsSub")} look="solid" />
            <DoorLink href="/courses" icon="courses" title={t("home.coursesTitle")} sub={t("home.coursesSub")} look="solid" />
          </>
        ) : (
          <>
            <DoorLink href="/mcq" icon="mcq" title={t("home.doorMcqTitle")} sub={t("home.doorMcqSub")} look="solid" />
            <DoorLink href="/written" icon="written" title={t("home.doorWrittenTitle")} sub={t("home.doorWrittenSub")} look="solid" />
          </>
        )}
      </DoorGroup>
    </SectionPanel>
  );
}

/** A segment of its own, set apart from the exams by a line: the student's orders and all the packages. Each door leads to its page. */
function ShopDoors() {
  const { t } = useLocale();
  return (
    <Reveal>
      <SectionPanel id="shop-doors" title={t("home.shopTitle")}>
        <DoorGroup>
          <DoorLink href="/my-modules" icon="orders" title={t("home.doorOrdersTitle")} sub={t("home.doorOrdersSub")} />
          <DoorLink href="/packages" icon="packages" title={t("home.doorPackagesTitle")} sub={t("home.doorPackagesSub")} />
        </DoorGroup>
      </SectionPanel>
    </Reveal>
  );
}

/** The admission states that are still on their way: the form, the review, and Ready before the join code is used. */
const IN_PROGRESS_STATES = ["AWAITING_FORM", "SUBMITTED", "CHANGES_REQUESTED", "READY"] as const;

/**
 * "Offline activities" on the dashboard (16 Nov): a segment like the exam and shop ones, two doors with one line each. My offline
 * batches says how many batches the student is in (and a join code waiting); Batches on offer says how many are open. Each opens its
 * tab of the offline activities page. Hidden while the offline switch is off.
 */
export function OfflineActivitiesTile() {
  const { t } = useLocale();
  const admissions = useMyAdmissions({ enabled: offlineAdmissionEnabled });
  const batches = usePublicBatches(offlineAdmissionEnabled);
  if (!offlineAdmissionEnabled) {
    return null;
  }
  // A list that is not an array (an unexpected answer) is shown as empty: the dashboard must not fail on the tile.
  const admissionList = Array.isArray(admissions.data) ? admissions.data : [];
  const batchList: PublicBatch[] = Array.isArray(batches.data) ? batches.data : [];
  const onboarded = admissionList.filter((admission) => admission.state === "ONBOARDED").length;
  const joining = admissionList.filter((admission) => admissionStep(admission) === "JOIN").length;
  const inProgress = admissionList.filter(
    (admission) => (IN_PROGRESS_STATES as readonly string[]).includes(admission.state) && admissionStep(admission) !== "JOIN",
  ).length;
  const mine = [
    onboarded > 0 ? t(onboarded === 1 ? "publicAdmission.tile.onboardedOne" : "publicAdmission.tile.onboardedMany", { count: onboarded }) : null,
    joining > 0 ? t("publicAdmission.tile.joinWaiting", { count: joining }) : null,
    onboarded === 0 && joining === 0 && inProgress > 0 ? t("publicAdmission.tile.inProgress") : null,
  ].filter(Boolean).join(" · ") || t("publicAdmission.tile.noBatch");
  const open = batchList.filter((batch) => batch.admissionsOpen).length;
  const offers = batches.isPending ? "…" : open > 0 ? t("publicAdmission.tile.openCount", { count: open }) : t("publicAdmission.tile.none");

  return (
    <Reveal>
      <SectionPanel id="offline-activities" title={t("publicAdmission.tile.title")}>
        <DoorGroup>
          <DoorLink href="/offline-activities?tab=mine" icon="myBatches" title={t("publicAdmission.tile.mineTitle")} sub={mine} />
          <DoorLink href="/offline-activities?tab=offers" icon="batchOffers" title={t("publicAdmission.tile.onOffer")} sub={offers} />
        </DoorGroup>
      </SectionPanel>
    </Reveal>
  );
}

function Nudges({ hasPhone, emailVerified, live }: {
  hasPhone: boolean;
  emailVerified: boolean;
  live: RoutineRow | undefined;
}) {
  const { t, locale } = useLocale();
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed());
  const items: { key: string; body: string; action: string; href: string }[] = [];
  if (live) {
    items.push({ key: "resume", body: t("home.nudgeResume", { title: pickTitle(live, locale) }), action: t("home.resume"), href: `${examPath(live.id)}/sit` });
  }
  if (!emailVerified) {
    items.push({ key: "email", body: t("home.nudgeEmail"), action: t("home.verifyEmail"), href: "/account" });
  }
  if (!hasPhone) {
    items.push({ key: "phone", body: t("home.nudgePhone"), action: t("home.addPhone"), href: "/set-phone" });
  }
  const visible = items.filter((item) => !dismissed.includes(item.key));
  if (!visible.length) return null;
  return (
    <section aria-label={t("home.nudgeLabel")} className="mb-4 grid gap-2">
      {visible.map((item) => (
        <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-warn border-s-4 border-s-accent bg-card p-3">
          <p className="text-body">{item.body}</p>
          <div className="flex items-center gap-2">
            <Link href={item.href} className="text-label font-bold text-accent underline">{item.action}</Link>
            <button
              type="button"
              aria-label={t("home.dismiss")}
              className={cn("min-h-11 min-w-11 rounded-full text-muted fx-transition", fx.tint, fx.pressIcon)}
              onClick={() => {
                const next = [...dismissed, item.key];
                setDismissed(next);
                writeDismissed(next);
              }}
            >
              ×
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}

/** One exam in a list card: the title, then the time and the type; the student's own status pill sits on the right. */
function RoutineLine({ row }: { row: RoutineRow & { liveAt: string; endAt: string } }) {
  const { locale } = useLocale();
  return (
    <Card href={examPath(row.id)}>
      <p className="text-body text-muted">
        {formatDate(row.liveAt, locale, { year: "auto" })} · {formatTime(row.liveAt, locale)} – {formatTime(row.endAt, locale)}
      </p>
      <p className="font-bold">{pickTitle(row, locale)}</p>
      <p className="mt-1 flex flex-wrap gap-2 text-body">
        <TypePill type={row.examType} />
        {row.myStatus ? <ExamStatusPill status={row.myStatus} examType={row.examType} retakeAvailable={row.retakeAvailable} /> : null}
      </p>
    </Card>
  );
}

function SignedInHome({ hasPhone, emailVerified, name }: {
  hasPhone: boolean;
  emailVerified: boolean;
  name: string;
}) {
  const { t, locale } = useLocale();
  const now = useServerNow(1000);
  const routine = useRoutine(true);

  const rows = routine.data ?? [];
  // Only exams with a date count as upcoming here; undated ones wait on the routine.
  const upcoming = rows
    .filter((row): row is typeof row & { liveAt: string; endAt: string } =>
      Boolean(row.liveAt && row.endAt && Date.parse(row.endAt) > now),
    )
    .sort((a, b) => Date.parse(a.liveAt) - Date.parse(b.liveAt));
  const next = upcoming[0];
  const nowRows = upcoming.filter((row) => isLive(row, now));
  const soon = upcoming.filter((row) => !isLive(row, now)).slice(0, 3);
  const liveRow = nowRows.find((row) => row.myStatus === "IN_PROGRESS");

  return (
    <>
      <WelcomeCard name={name} />
      <HomeAdmissionCard />
      <Nudges hasPhone={hasPhone} emailVerified={emailVerified} live={liveRow} />

      <ExamDoors />
      {coursesEnabled ? <MyCoursesStrip /> : null}
      <ShopDoors />
      <OfflineActivitiesTile />

      <SectionPanel id="next-exam" title={t("home.nextExam")}>
        {routine.isPending ? (
          <Skeleton variant="card" />
        ) : routine.isError && !routine.data ? (
          <ErrorState error={routine.error} onRetry={() => void routine.refetch()} />
        ) : !next ? (
          <SectionEmpty>{t("home.noUpcoming")}</SectionEmpty>
        ) : isLive(next, now) ? (
          <Card href={examPath(next.id)}>
            <span aria-hidden="true" className="inline-block size-2 rounded-full bg-accent fx:animate-pulse" />
            <Pill tone="warn" pulse>{t("home.liveNow")}</Pill>
            <p className="mt-1 font-bold">{pickTitle(next, locale)}</p>
            <p className="mt-1 text-body font-semibold text-text-accent">{t("home.sitNow")} ›</p>
          </Card>
        ) : (
          <Card className="border-s-4 border-s-accent">
            <p className="text-body text-muted">{t("home.startsIn", { title: pickTitle(next, locale) })}</p>
            <p className="text-card-title font-bold"><Countdown deadline={next.liveAt} /></p>
            <p className="text-body text-muted">{formatDate(next.liveAt, locale, { year: "auto" })} · {formatTime(next.liveAt, locale)}</p>
          </Card>
        )}
      </SectionPanel>

      <SectionPanel id="upcoming-section" title={t("home.upcomingSection")} action={<Link href="/routine" className="text-label font-semibold text-text-accent hover:underline">{t("home.seeAll")}</Link>}>
        {soon.length === 0 ? (
          <SectionEmpty>{t("home.noUpcoming")}</SectionEmpty>
        ) : (
          <div className="grid gap-2.5">{soon.map((row) => <RoutineLine key={row.id} row={row} />)}</div>
        )}
      </SectionPanel>

    </>
  );
}

/** The student's dashboard (16 Nov): what "/" showed a signed-in student before. Login lands here. */
export function DashboardPage() {
  return (
    <RequireStudent>
      <StudentDashboard />
    </RequireStudent>
  );
}

function StudentDashboard() {
  const { session } = useSession();
  if (session.status !== "authenticated") {
    return <Skeleton variant="card" count={3} />;
  }
  const user = session.user;
  return (
    <SignedInHome
      hasPhone={user.hasPhone ?? Boolean(user.phone)}
      emailVerified={Boolean(user.emailVerifiedAt)}
      name={user.fullName}
    />
  );
}

/**
 * "/": the landing page for everyone (16 Nov). A signed-in student gets the way back to the dashboard, and staff the way to the
 * admin panel, inside the hero in place of "Create account", so nothing sits above the hero (12 Dec).
 */
export function HomePage() {
  const { session } = useSession();
  if (session.status === "loading") {
    return <Skeleton variant="card" count={3} />;
  }
  if (session.status === "anonymous") {
    return <LandingPage />;
  }
  return <LandingPage viewer={session.user.role === "STUDENT" ? "student" : "staff"} />;
}
