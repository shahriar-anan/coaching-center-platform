/**
 * The preview's sample data (stage U). Made-up courses, people and money, built relative to today so dates always look current.
 * Nothing here is real: names and phone numbers are invented.
 */
import { addDays, dhakaToday, endOfDhakaDay } from "@/lib/api/lms/money";
import type {
  LmsAnnouncement,
  LmsBatchHit,
  LmsCategory,
  LmsCourseDraft,
  LmsCourseStatus,
  LmsEnrolmentPlan,
  LmsEnrolmentSource,
  LmsExamRef,
  LmsInstructor,
  LmsItemDraft,
  LmsPayMethod,
  LmsStaffInstructorAccount,
  LmsStaffRole,
  LmsStudentHit,
} from "@/lib/api/lms/types";

export const ME = "student-me";
export const DEMO_COURSE = "course-bjs";

export type CourseRecord = {
  id: string;
  status: LmsCourseStatus;
  publishedAt: string | null;
  live: LmsCourseDraft;
  staged: LmsCourseDraft | null;
  stagedBy: string | null;
  stagedAt: string | null;
  updatedAt: string;
  changeLog: { at: string; by: string; count: number }[];
};

export type EnrolmentRecord = {
  id: string;
  courseId: string;
  studentId: string;
  source: LmsEnrolmentSource;
  plan: LmsEnrolmentPlan;
  agreedTotal: number;
  parts: { seq: number; amount: number; dueOn: string }[];
  startedAt: string;
  accessEndsAt: string | null;
  revokedAt: string | null;
};

export type PaymentRecord = {
  id: string;
  enrolmentId: string;
  amount: number;
  method: LmsPayMethod;
  reference: string | null;
  paidOn: string;
  receiptNo: string;
  recordedBy: string | null;
  recordedByRole: LmsStaffRole | null;
  reviewStatus: "NONE" | "TO_REVIEW" | "REVIEWED";
  voidedAt: string | null;
  voidReason: string | null;
  refund: boolean;
};

export type ProgressRecord = { seconds: [number, number][]; done: boolean; openedAt: string };

export type QuestionRecord = {
  id: string;
  courseId: string;
  itemId: string;
  studentId: string;
  authorName: string;
  body: string;
  createdAt: string;
  hidden: boolean;
  answers: { id: string; authorName: string; authorRole: "MASTER_ADMIN" | "SYSTEM_ADMIN" | "INSTRUCTOR"; body: string; createdAt: string }[];
};

export type ReviewRecord = {
  id: string;
  courseId: string;
  studentId: string;
  authorName: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  status: "PENDING" | "APPROVED" | "HIDDEN";
  featured: boolean;
};

export type OrderRecord = {
  id: string;
  tranId: string;
  courseId: string;
  enrolmentId: string | null;
  purpose: "FULL" | "INSTALMENT" | "BALANCE";
  optionId: string | null;
  amount: number;
  status: "INITIATED" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  receiptNo: string | null;
};

export type Db = {
  version: number;
  categories: LmsCategory[];
  instructors: LmsInstructor[];
  staffInstructors: LmsStaffInstructorAccount[];
  courses: CourseRecord[];
  students: LmsStudentHit[];
  batches: (LmsBatchHit & { studentIds: string[] })[];
  exams: LmsExamRef[];
  enrolments: EnrolmentRecord[];
  payments: PaymentRecord[];
  orders: OrderRecord[];
  progress: Record<string, Record<string, ProgressRecord>>;
  questions: QuestionRecord[];
  reviews: ReviewRecord[];
  announcements: (LmsAnnouncement & { courseId: string })[];
  favourites: string[];
  receiptSeq: number;
};

export const DB_VERSION = 3;

const VIDEOS = ["M7lc1UVf-VE", "aqz-KE-bpKQ", "jNQXAC9IVRw"];

function at(day: string, time: string): string {
  return new Date(Date.parse(`${day}T${time}:00+06:00`)).toISOString();
}

let seq = 0;
function id(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

function classItem(
  titleEn: string,
  titleBn: string,
  video: number,
  minutes: number,
  extra: Partial<LmsItemDraft> = {},
): LmsItemDraft {
  const videoId = VIDEOS[video % VIDEOS.length];
  return {
    id: id("item"),
    kind: "CLASS",
    titleEn,
    titleBn,
    free: false,
    availableFrom: null,
    videoSource: "YOUTUBE",
    videoId,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationMinutes: minutes,
    live: false,
    notesEn: "",
    notesBn: "",
    exam: null,
    pdf: null,
    attachments: [],
    ...extra,
  };
}

function examItem(exam: LmsExamRef, extra: Partial<LmsItemDraft> = {}): LmsItemDraft {
  return {
    id: id("item"),
    kind: "EXAM",
    titleEn: exam.titleEn,
    titleBn: exam.titleBn,
    free: false,
    availableFrom: null,
    videoSource: null,
    videoId: null,
    thumbnailUrl: null,
    durationMinutes: null,
    live: false,
    notesEn: "",
    notesBn: "",
    exam,
    pdf: null,
    attachments: [],
    ...extra,
  };
}

function materialItem(titleEn: string, titleBn: string, name: string, extra: Partial<LmsItemDraft> = {}): LmsItemDraft {
  return {
    id: id("item"),
    kind: "MATERIAL",
    titleEn,
    titleBn,
    free: false,
    availableFrom: null,
    videoSource: null,
    videoId: null,
    thumbnailUrl: null,
    durationMinutes: null,
    live: false,
    notesEn: "",
    notesBn: "",
    exam: null,
    pdf: { name, byteSize: 184_000, downloadable: false, storedName: name },
    attachments: [],
    ...extra,
  };
}

export function seedDb(): Db {
  seq = 0;
  const today = dhakaToday();
  const now = new Date().toISOString();

  const categories: LmsCategory[] = [
    { id: "cat-bjs", titleEn: "BJS preparation", titleBn: "বিজেএস প্রস্তুতি", position: 0, courseCount: 0 },
    { id: "cat-bar", titleEn: "Bar Council", titleBn: "বার কাউন্সিল", position: 1, courseCount: 0 },
    { id: "cat-basics", titleEn: "Law basics", titleBn: "আইনের মৌলিক পাঠ", position: 2, courseCount: 0 },
  ];

  const staffInstructors: LmsStaffInstructorAccount[] = [
    { id: "user-ins-1", name: "Rafiqul Islam" },
    { id: "user-ins-2", name: "Nusrat Jahan" },
  ];

  const instructors: LmsInstructor[] = [
    {
      id: "ins-1",
      nameEn: "Adv. Rafiqul Islam",
      nameBn: "অ্যাড. রফিকুল ইসলাম",
      bioEn: "Teaches civil and criminal procedure. Ten years in the district courts.",
      bioBn: "দেওয়ানি ও ফৌজদারি কার্যবিধি পড়ান। জেলা আদালতে দশ বছরের অভিজ্ঞতা।",
      photoUrl: null,
      userId: "user-ins-1",
      userName: "Rafiqul Islam",
    },
    {
      id: "ins-2",
      nameEn: "Nusrat Jahan, LL.M.",
      nameBn: "নুসরাত জাহান, এলএল.এম.",
      bioEn: "Constitutional law and the Evidence Act, in plain words.",
      bioBn: "সংবিধান ও সাক্ষ্য আইন, সহজ ভাষায়।",
      photoUrl: null,
      userId: "user-ins-2",
      userName: "Nusrat Jahan",
    },
    {
      id: "ins-3",
      nameEn: "Barrister Tanvir Hasan",
      nameBn: "ব্যারিস্টার তানভীর হাসান",
      bioEn: "Contract and land law. Former BJS examiner's assistant.",
      bioBn: "চুক্তি ও ভূমি আইন। বিজেএস পরীক্ষার প্রস্তুতিতে দীর্ঘ অভিজ্ঞতা।",
      photoUrl: null,
      userId: null,
      userName: null,
    },
  ];

  const exams: LmsExamRef[] = [
    { id: "exam-s1", scope: "EXAM", titleEn: "Weekly test 1: CPC Orders I to X", titleBn: "সাপ্তাহিক পরীক্ষা ১: দেওয়ানি কার্যবিধি আদেশ ১-১০", type: "MCQ", liveAt: at(addDays(today, -6), "20:00"), endAt: at(addDays(today, -6), "20:30") },
    { id: "exam-s2", scope: "EXAM", titleEn: "Written test: Evidence Act", titleBn: "লিখিত পরীক্ষা: সাক্ষ্য আইন", type: "WRITTEN", liveAt: at(addDays(today, 5), "15:00"), endAt: at(addDays(today, 5), "17:00") },
    { id: "exam-s3", scope: "EXAM", titleEn: "Practice: Constitution articles 1 to 47", titleBn: "অনুশীলন: সংবিধানের অনুচ্ছেদ ১-৪৭", type: "MCQ", liveAt: null, endAt: null },
    { id: "pkg-s1", scope: "PACKAGE", titleEn: "Bar Council MCQ model tests", titleBn: "বার কাউন্সিল MCQ মডেল টেস্ট", type: "MCQ", liveAt: null, endAt: null, examCount: 12 },
    { id: "exam-s4", scope: "EXAM", titleEn: "Mock test: Penal Code", titleBn: "মক টেস্ট: দণ্ডবিধি", type: "MCQ", liveAt: at(addDays(today, 12), "20:00"), endAt: at(addDays(today, 12), "20:40") },
  ];

  const bjs: LmsCourseDraft = {
    titleEn: "BJS Written Full Course",
    titleBn: "বিজেএস লিখিত পূর্ণাঙ্গ কোর্স",
    summaryEn: "Every written subject, class by class, with weekly tests and handouts.",
    summaryBn: "লিখিত পরীক্ষার সব বিষয়, ক্লাস ধরে ধরে, সাথে সাপ্তাহিক পরীক্ষা ও হ্যান্ডআউট।",
    descriptionEn:
      "<p>A complete course for the BJS written exam. Recorded classes follow the routine, so a new class opens each week.</p><p>You get the handouts of every class, weekly MCQ tests and written tests marked by our teachers.</p>",
    descriptionBn:
      "<p>বিজেএস লিখিত পরীক্ষার পূর্ণাঙ্গ প্রস্তুতি। রুটিন অনুযায়ী প্রতি সপ্তাহে নতুন ক্লাস খুলবে।</p><p>প্রতিটি ক্লাসের হ্যান্ডআউট, সাপ্তাহিক MCQ পরীক্ষা আর শিক্ষকদের হাতে মূল্যায়ন করা লিখিত পরীক্ষা থাকছে।</p>",
    categoryId: "cat-bjs",
    coverUrl: null,
    price: 6000,
    discountPercent: 10,
    discountEndsAt: endOfDhakaDay(addDays(today, 9)),
    popular: true,
    graceDays: 3,
    access: { kind: "FIXED_DATE", endsOn: addDays(today, 180), days: null },
    whatsappUrl: "https://chat.whatsapp.com/sample-bjs-group",
    instructorIds: ["ins-1", "ins-2"],
    paymentOptions: [
      {
        id: "opt-3",
        labelEn: "3 instalments",
        labelBn: "৩ কিস্তি",
        parts: [
          { seq: 1, amount: 2200, dueDays: null, dueDate: null },
          { seq: 2, amount: 2200, dueDays: 30, dueDate: null },
          { seq: 3, amount: 2200, dueDays: 60, dueDate: null },
        ],
      },
      {
        id: "opt-2",
        labelEn: "2 instalments (second on a set day)",
        labelBn: "২ কিস্তি (দ্বিতীয়টি নির্দিষ্ট দিনে)",
        parts: [
          { seq: 1, amount: 3300, dueDays: null, dueDate: null },
          { seq: 2, amount: 3300, dueDays: null, dueDate: addDays(today, 45) },
        ],
      },
    ],
    routinePdf: { name: "BJS-routine-December.pdf", byteSize: 96_000, downloadable: true, storedName: "routine-bjs.pdf" },
    sections: [
      {
        id: "sec-1",
        titleEn: "Civil Procedure Code",
        titleBn: "দেওয়ানি কার্যবিধি",
        items: [
          classItem("Class 1: Suits and jurisdiction", "ক্লাস ১: মামলা ও এখতিয়ার", 0, 48, {
            free: true,
            availableFrom: at(addDays(today, -20), "19:00"),
            notesEn: "Read sections 9 to 20 before the next class.",
            notesBn: "পরের ক্লাসের আগে ধারা ৯ থেকে ২০ পড়ে আসবেন।",
            attachments: [{ name: "class-1-handout.pdf", byteSize: 120_000, downloadable: true, storedName: "c1.pdf" }],
          }),
          classItem("Class 2: Res judicata and res sub judice", "ক্লাস ২: রেস জুডিকাটা ও রেস সাব জুডিস", 1, 55, { availableFrom: at(addDays(today, -13), "19:00") }),
          materialItem("Handout: CPC at a glance", "হ্যান্ডআউট: এক নজরে দেওয়ানি কার্যবিধি", "cpc-at-a-glance.pdf", { availableFrom: at(addDays(today, -13), "19:00") }),
          examItem(exams[0]),
        ],
      },
      {
        id: "sec-2",
        titleEn: "Evidence Act",
        titleBn: "সাক্ষ্য আইন",
        items: [
          classItem("Class 3: Relevancy of facts", "ক্লাস ৩: ঘটনার প্রাসঙ্গিকতা", 2, 50, { availableFrom: at(addDays(today, -6), "19:00") }),
          classItem("Class 4 (live): Admissions and confessions", "ক্লাস ৪ (লাইভ): স্বীকৃতি ও স্বীকারোক্তি", 0, 60, {
            live: true,
            availableFrom: at(addDays(today, 2), "19:00"),
          }),
          examItem(exams[1]),
        ],
      },
      {
        id: "sec-3",
        titleEn: "Constitution",
        titleBn: "সংবিধান",
        items: [
          classItem("Class 5: Fundamental rights", "ক্লাস ৫: মৌলিক অধিকার", 1, 52, { availableFrom: at(addDays(today, 9), "19:00") }),
          examItem(exams[2], { free: true }),
          materialItem("Model answers: Constitution", "আদর্শ উত্তর: সংবিধান", "constitution-model-answers.pdf", { availableFrom: at(addDays(today, 9), "19:00") }),
        ],
      },
    ],
  };

  const free: LmsCourseDraft = {
    ...bjs,
    titleEn: "Constitution in 5 classes (free)",
    titleBn: "৫ ক্লাসে সংবিধান (ফ্রি)",
    summaryEn: "A free short course to start with.",
    summaryBn: "শুরু করার জন্য একটি ফ্রি ছোট কোর্স।",
    descriptionEn: "<p>Five short classes on the parts of the Constitution asked most often.</p>",
    descriptionBn: "<p>সংবিধানের যে অংশগুলো সবচেয়ে বেশি আসে, সেগুলো নিয়ে পাঁচটি ছোট ক্লাস।</p>",
    categoryId: "cat-basics",
    price: 0,
    discountPercent: null,
    discountEndsAt: null,
    popular: false,
    access: { kind: "NONE", endsOn: null, days: null },
    whatsappUrl: null,
    instructorIds: ["ins-2"],
    paymentOptions: [],
    routinePdf: null,
    sections: [
      {
        id: "sec-f1",
        titleEn: "Classes",
        titleBn: "ক্লাস",
        items: [
          classItem("The Preamble", "প্রস্তাবনা", 2, 18),
          classItem("Fundamental principles of state policy", "রাষ্ট্র পরিচালনার মূলনীতি", 0, 22),
          classItem("Fundamental rights", "মৌলিক অধিকার", 1, 25),
          examItem(exams[2]),
        ],
      },
    ],
  };

  const bar: LmsCourseDraft = {
    ...bjs,
    titleEn: "Bar Council MCQ Course",
    titleBn: "বার কাউন্সিল MCQ কোর্স",
    summaryEn: "Seven subjects for the Bar Council MCQ, with model tests.",
    summaryBn: "বার কাউন্সিল MCQ-এর সাত বিষয়, মডেল টেস্টসহ।",
    descriptionEn: "<p>Classes on all seven subjects and the full model test package.</p>",
    descriptionBn: "<p>সাতটি বিষয়ের ক্লাস আর পুরো মডেল টেস্ট প্যাকেজ।</p>",
    categoryId: "cat-bar",
    price: 3500,
    discountPercent: null,
    discountEndsAt: null,
    popular: false,
    access: { kind: "DAYS", endsOn: null, days: 120 },
    whatsappUrl: null,
    instructorIds: ["ins-3"],
    paymentOptions: [
      {
        id: "opt-bar-2",
        labelEn: "2 instalments",
        labelBn: "২ কিস্তি",
        parts: [
          { seq: 1, amount: 2000, dueDays: null, dueDate: null },
          { seq: 2, amount: 1800, dueDays: 30, dueDate: null },
        ],
      },
    ],
    routinePdf: null,
    sections: [
      {
        id: "sec-b1",
        titleEn: "Penal Code",
        titleBn: "দণ্ডবিধি",
        items: [
          classItem("Penal Code: general exceptions", "দণ্ডবিধি: সাধারণ ব্যতিক্রম", 2, 40, { free: true }),
          classItem("Penal Code: offences against the body", "দণ্ডবিধি: দেহের বিরুদ্ধে অপরাধ", 0, 44),
          examItem(exams[4]),
        ],
      },
      {
        id: "sec-b2",
        titleEn: "Model tests",
        titleBn: "মডেল টেস্ট",
        items: [examItem(exams[3])],
      },
    ],
  };
  const barStaged: LmsCourseDraft = {
    ...bar,
    price: 3000,
    summaryEn: "Seven subjects for the Bar Council MCQ, with 12 model tests.",
    sections: [
      {
        ...bar.sections[0],
        items: [
          ...bar.sections[0].items,
          classItem("Penal Code: offences against property", "দণ্ডবিধি: সম্পত্তির বিরুদ্ধে অপরাধ", 1, 46, { availableFrom: at(addDays(today, 4), "20:00") }),
        ],
      },
      bar.sections[1],
    ],
  };

  const draft: LmsCourseDraft = {
    ...bar,
    titleEn: "Code of Civil Procedure: crash course",
    titleBn: "দেওয়ানি কার্যবিধি: ক্র্যাশ কোর্স",
    summaryEn: "",
    summaryBn: "",
    descriptionEn: "",
    descriptionBn: "",
    categoryId: "cat-bjs",
    price: 2500,
    paymentOptions: [],
    instructorIds: ["ins-1"],
    sections: [{ id: "sec-d1", titleEn: "Week 1", titleBn: "সপ্তাহ ১", items: [classItem("Orders I to X", "আদেশ ১-১০", 0, 50)] }],
  };

  const courses: CourseRecord[] = [
    { id: DEMO_COURSE, status: "PUBLISHED", publishedAt: at(addDays(today, -25), "10:00"), live: bjs, staged: null, stagedBy: null, stagedAt: null, updatedAt: now, changeLog: [] },
    { id: "course-free", status: "PUBLISHED", publishedAt: at(addDays(today, -40), "10:00"), live: free, staged: null, stagedBy: null, stagedAt: null, updatedAt: now, changeLog: [] },
    {
      id: "course-bar",
      status: "PUBLISHED",
      publishedAt: at(addDays(today, -15), "10:00"),
      live: bar,
      staged: barStaged,
      stagedBy: "System Admin (sample)",
      stagedAt: at(addDays(today, -1), "16:20"),
      updatedAt: now,
      changeLog: [],
    },
    { id: "course-draft", status: "DRAFT", publishedAt: null, live: draft, staged: null, stagedBy: null, stagedAt: null, updatedAt: now, changeLog: [] },
  ];

  const students: LmsStudentHit[] = [
    { id: ME, name: "Sample Student", phone: "01712-345678" },
    { id: "st-1", name: "Mahmudul Hasan", phone: "01811-204455" },
    { id: "st-2", name: "Farzana Akter", phone: "01911-338210" },
    { id: "st-3", name: "Sabbir Rahman", phone: "01611-772093" },
    { id: "st-4", name: "Tahmina Sultana", phone: "01511-905126" },
    { id: "st-5", name: "Arif Chowdhury", phone: "01311-448871" },
    { id: "st-6", name: "Jannatul Ferdous", phone: "01711-610342" },
    { id: "st-7", name: "Rakibul Hossain", phone: "01811-557720" },
  ];

  const batches = [
    { id: "batch-1", nameEn: "20th BJS Foundation Batch (sample)", nameBn: "২০তম বিজেএস ফাউন্ডেশন ব্যাচ (নমুনা)", students: 3, studentIds: ["st-5", "st-6", "st-7"] },
    { id: "batch-2", nameEn: "Bar Council evening batch (sample)", nameBn: "বার কাউন্সিল সান্ধ্য ব্যাচ (নমুনা)", students: 2, studentIds: ["st-1", "st-3"] },
  ];

  const db: Db = {
    version: DB_VERSION,
    categories,
    instructors,
    staffInstructors,
    courses,
    students,
    batches,
    exams,
    enrolments: [],
    payments: [],
    orders: [],
    progress: {},
    questions: [],
    reviews: [],
    announcements: [],
    favourites: [],
    receiptSeq: 1000,
  };

  // Other students on the demo course, in every state, for the staff Students tab.
  const opt3 = bjs.paymentOptions[0];
  const others: { student: string; startedDaysAgo: number; paidParts: number; plan: LmsEnrolmentPlan; method: LmsPayMethod; byRole?: LmsStaffRole }[] = [
    { student: "st-1", startedDaysAgo: 24, paidParts: 3, plan: "FULL", method: "SSLCOMMERZ" },
    { student: "st-2", startedDaysAgo: 20, paidParts: 1, plan: "INSTALMENT", method: "SSLCOMMERZ" },
    { student: "st-3", startedDaysAgo: 28, paidParts: 1, plan: "INSTALMENT", method: "SSLCOMMERZ" },
    { student: "st-4", startedDaysAgo: 34, paidParts: 1, plan: "INSTALMENT", method: "BKASH", byRole: "SYSTEM_ADMIN" },
    { student: "st-6", startedDaysAgo: 10, paidParts: 2, plan: "INSTALMENT", method: "CASH", byRole: "SYSTEM_ADMIN" },
  ];
  for (const other of others) {
    const start = addDays(today, -other.startedDaysAgo);
    const parts =
      other.plan === "FULL"
        ? [{ seq: 1, amount: 5400, dueOn: start }]
        : opt3.parts.map((part, index) => ({ seq: part.seq, amount: 1980, dueOn: index === 0 ? start : addDays(start, part.dueDays ?? 0) }));
    const enrolmentId = id("enr");
    db.enrolments.push({
      id: enrolmentId,
      courseId: DEMO_COURSE,
      studentId: other.student,
      source: "ORDER",
      plan: other.plan,
      agreedTotal: parts.reduce((sum, part) => sum + part.amount, 0),
      parts,
      startedAt: at(start, "11:00"),
      accessEndsAt: endOfDhakaDay(bjs.access.endsOn!),
      revokedAt: null,
    });
    const paidCount = other.plan === "FULL" ? 1 : other.paidParts;
    for (let p = 0; p < paidCount; p++) {
      db.receiptSeq += 1;
      db.payments.push({
        id: id("pay"),
        enrolmentId,
        amount: parts[p].amount,
        method: p === 0 ? "SSLCOMMERZ" : other.method,
        reference: p === 0 ? `SSL${db.receiptSeq}` : "TX-" + (8800 + p),
        paidOn: parts[p].dueOn,
        receiptNo: `CR-${db.receiptSeq}`,
        recordedBy: p === 0 ? null : other.byRole ? "Sample System Admin" : null,
        recordedByRole: p === 0 ? null : other.byRole ?? null,
        reviewStatus: p > 0 && other.byRole === "SYSTEM_ADMIN" ? "TO_REVIEW" : "NONE",
        voidedAt: null,
        voidReason: null,
        refund: false,
      });
    }
    // Some watching, for the watch report.
    const sections = bjs.sections.flatMap((section) => section.items).filter((item) => item.kind === "CLASS");
    db.progress[other.student] = {};
    sections.slice(0, other.paidParts + 1).forEach((item, index) => {
      const length = (item.durationMinutes ?? 30) * 60;
      const share = index % 2 === 0 ? 1 : 0.4;
      db.progress[other.student][item.id] = { seconds: [[0, Math.round(length * share)]], done: share >= 0.8, openedAt: now };
    });
  }

  // A batch grant on the Bar Council course.
  for (const student of ["st-1", "st-3"]) {
    db.enrolments.push({
      id: id("enr"),
      courseId: "course-bar",
      studentId: student,
      source: "BATCH",
      plan: "FREE",
      agreedTotal: 0,
      parts: [],
      startedAt: at(addDays(today, -12), "12:00"),
      accessEndsAt: endOfDhakaDay(addDays(today, 107)),
      revokedAt: null,
    });
  }

  const firstClass = bjs.sections[0].items[0];
  db.questions.push(
    {
      id: id("q"),
      courseId: DEMO_COURSE,
      itemId: firstClass.id,
      studentId: "st-2",
      authorName: "Farzana Akter",
      body: "Does section 9 cover suits of a religious nature too?",
      createdAt: at(addDays(today, -18), "21:10"),
      hidden: false,
      answers: [
        {
          id: id("a"),
          authorName: "Adv. Rafiqul Islam",
          authorRole: "INSTRUCTOR",
          body: "Only when a civil right depends on the question, for example a right to an office or to property. We go through the cases in class 2.",
          createdAt: at(addDays(today, -18), "22:40"),
        },
      ],
    },
    {
      id: id("q"),
      courseId: DEMO_COURSE,
      itemId: firstClass.id,
      studentId: "st-3",
      authorName: "Sabbir Rahman",
      body: "ধারা ১৫ অনুযায়ী মামলা কোন আদালতে দায়ের করতে হবে, একটু উদাহরণ দিয়ে বলবেন?",
      createdAt: at(addDays(today, -2), "20:05"),
      hidden: false,
      answers: [],
    },
  );

  db.reviews.push(
    { id: id("r"), courseId: DEMO_COURSE, studentId: "st-1", authorName: "Mahmudul Hasan", rating: 5, comment: "The classes follow the syllabus exactly. Handouts are very useful.", createdAt: at(addDays(today, -10), "18:00"), status: "APPROVED", featured: true },
    { id: id("r"), courseId: DEMO_COURSE, studentId: "st-2", authorName: "Farzana Akter", rating: 4, comment: "খুব ভালো লেগেছে, শুধু লাইভ ক্লাস আরেকটু বেশি হলে ভালো হতো।", createdAt: at(addDays(today, -7), "18:00"), status: "APPROVED", featured: false },
    { id: id("r"), courseId: DEMO_COURSE, studentId: "st-4", authorName: "Tahmina Sultana", rating: 5, comment: null, createdAt: at(addDays(today, -3), "18:00"), status: "APPROVED", featured: false },
    { id: id("r"), courseId: DEMO_COURSE, studentId: "st-6", authorName: "Jannatul Ferdous", rating: 3, comment: "Audio was low in class 2.", createdAt: at(addDays(today, -1), "18:00"), status: "PENDING", featured: false },
  );

  db.announcements.push(
    {
      id: id("ann"),
      courseId: DEMO_COURSE,
      titleEn: "Class 4 is live on Thursday",
      titleBn: "ক্লাস ৪ বৃহস্পতিবার লাইভ হবে",
      bodyEn: "Join at 7 pm from the class page. The recording stays there afterwards.",
      bodyBn: "সন্ধ্যা ৭টায় ক্লাসের পেজ থেকে যোগ দিন। পরে রেকর্ডিং সেখানেই থাকবে।",
      createdAt: at(addDays(today, -1), "12:00"),
    },
  );

  return db;
}
