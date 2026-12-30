/**
 * Safeguarding, privacy, terms and refunds, plus the teachers and how-it-works copy.
 *
 * DRAFT. These pages describe what the academy has committed to do. They are not legal advice. A lawyer must read the privacy,
 * terms and refund pages for the countries served before launch, and the owner must confirm every promise here is one the academy
 * can keep (written notes, monthly updates, lessons moved on notice).
 *
 * The owner approved the refund and cancellation wording on 2026-12-22 (one-week refund window, cancelled-lessons line). That is
 * the owner's approval of the terms, not a lawyer's review, so the lawyer reading above is still outstanding.
 */
import { GROUP_MAX, LESSON_MINUTES, LONGER_LESSON_MINUTES, REFUND, SIBLING_DISCOUNT, TERM_REFUND } from "./fees";

export type Block = { h: string; p?: string; list?: string[] };
export type Policy = {
  slug: "safeguarding" | "privacy" | "terms" | "refunds";
  title: string;
  seoTitle: string;
  description: string;
  lead: string;
  blocks: Block[];
};

export const POLICIES: Policy[] = [
  {
    slug: "safeguarding",
    title: "How we keep children safe",
    seoTitle: "Child Safeguarding Policy: How We Keep Online Quran Students Safe",
    description: "The rules every teacher follows when teaching children online: lesson links, parents in the room, no private messages, and how to report a concern.",
    lead: "A child learning on a screen is in your home, and a teacher is in a window. These are the rules every teacher and every member of staff follows.",
    blocks: [
      {
        h: "In the lesson",
        list: [
          "Lessons happen only on the lesson link we send you. Teachers never ask a child to join a personal account, a game or a chat app.",
          "A parent or another adult may sit in on any lesson, and for children under 10 we ask for an adult to be nearby.",
          "The camera shows the teacher's face and the lesson page. A teacher will ask a child to point the camera at the page, not at the room.",
          "A teacher does not teach a child of the opposite sex alone unless the parent has agreed. Girls and women are always offered a female teacher.",
        ],
      },
      {
        h: "Outside the lesson",
        list: [
          "Teachers never contact a child directly. Messages go to the parent or guardian.",
          "Teachers do not accept friend or follow requests from students or their families, and do not give out a personal phone number.",
          "Teachers do not ask for gifts, photos or personal information.",
        ],
      },
      {
        h: "Choosing teachers",
        list: [
          "Every teacher recites to us and teaches a practice lesson before they teach anyone.",
          "Every teacher is checked for a clean record for work with children in the country they live in, where such a check exists.",
          "Teachers sign this policy before their first lesson and again each year.",
        ],
      },
      {
        h: "If you are worried",
        p: "Tell us straight away, by the contact form on this site, and say as much or as little as you want. A concern about a teacher is looked at the same day. The teacher does not teach your child while it is looked at, and we do not tell the teacher who raised it unless you want us to. A serious concern about a child's safety is passed to the proper authority in the child's country. In an emergency, call the emergency number where you live.",
      },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    seoTitle: "Privacy Policy: What We Collect, Why and How to Ask Us to Delete It",
    description: "What the academy collects when you book a lesson, why, how long it keeps it, and how to ask for your data or your child's data to be deleted.",
    lead: "We ask for what we need to book and teach a lesson, and nothing else. This page says what that is.",
    blocks: [
      {
        h: "What we collect",
        list: [
          "From the free trial form: the student's name, the parent or guardian's email and phone, the student's age, the time zone, the course chosen and any note you write.",
          "From teaching: the dates and length of each lesson, and the teacher's notes on progress.",
          "From using this website: standard technical logs from the web host, such as the address of the page requested and the date.",
        ],
      },
      {
        h: "Why we collect it",
        p: "To book the trial, match a teacher, teach the lessons, send you notes and updates, take payment and answer your questions. We do not use it to advertise to you from other companies, and we do not sell it.",
      },
      {
        h: "Children",
        p: "In the United States, for a child under 13, we follow COPPA: a parent or guardian books and gives consent, and we collect only what the child's lessons need. In the United Kingdom, we follow UK GDPR and the Data Protection Act 2018, and we treat information about children with extra care. In Canada, we follow PIPEDA and the privacy laws of the province where you live. In Australia, we follow the Privacy Act 1988 and the Australian Privacy Principles. In the European Union, we follow the General Data Protection Regulation. We do not ask a child for an email address of their own.",
      },
      {
        h: "Who sees it",
        p: "The teacher who teaches the student sees the name, age and level. Our staff see the booking. Companies that help us run the service, such as the web host, the email service and the video-call service, handle data on our behalf and are not allowed to use it for their own purposes. We share information with a public authority only if the law requires it or to protect a child.",
      },
      {
        h: "How long we keep it",
        p: "Trial requests that do not lead to lessons are deleted after 90 days. Records of a student's lessons are kept while they learn with us and for 12 months after, then deleted or made anonymous. Payment records are kept as long as tax law requires.",
      },
      {
        h: "Your rights",
        p: "You can ask what we hold about you or your child, ask us to correct it, ask us to delete it, or ask us to stop using it. Write to us through the contact form, from the email address you booked with. We answer within 30 days.",
      },
      {
        h: "Cookies",
        p: "The site uses only the cookies it needs to work, such as the one that keeps a student signed in to their lessons. We do not use advertising or tracking cookies.",
      },
      {
        h: "Cancelled lessons",
        p: "A lesson cancelled with at least 12 hours' notice is moved to another time, and a lesson cancelled by the academy is always rescheduled or refunded if demanded.",
      },
    ],
  },
  {
    slug: "terms",
    title: "Terms of service",
    seoTitle: "Terms of Service: Booking, Lessons, Payment and Conduct",
    description: "The terms on which lessons are booked and taught: what you can expect from the academy, what we expect from you, and how either side can stop.",
    lead: "These are the terms of the service in plain language. By booking a lesson, you agree to them.",
    blocks: [
      {
        h: "The lessons",
        p: `Each lesson is ${LESSON_MINUTES} minutes. Where a course needs more time, or you ask for it, a lesson can run to ${LONGER_LESSON_MINUTES} minutes and is priced in proportion. A group lesson has at most ${GROUP_MAX} students. We give a teacher's name and the lesson link by email before the first lesson. If a teacher is ill or cannot teach, we find another teacher or move the lesson, and never charge for a lesson that did not happen.`,
      },
      {
        h: "Fees",
        p: `Fees are monthly, per student, in the currency shown on the Fees page, and are paid in advance by Payoneer or international bank transfer. We send the payment details by email, and we confirm the fee in writing before you pay. Brothers and sisters learning with us get ${SIBLING_DISCOUNT}% off each additional child. We tell you at least 30 days before any change to the fee, and a change does not apply to a month already paid.`,
      },
      {
        h: "Cancelling and moving lessons",
        p: "You can move a lesson with at least 12 hours' notice. A lesson missed without notice is counted. You can stop at any time, and the refund terms apply.",
      },
      {
        h: "What we expect",
        list: [
          "That a parent or guardian books for any student under 18.",
          "That students and parents treat teachers with respect, and that no lesson is recorded by them or shared with anyone.",
          "That the lesson link is kept private and not shared with anyone else.",
        ],
      },
      {
        h: "If we have to end lessons",
        p: "We may end lessons if a student, parent or teacher behaves in a way that puts someone at risk or makes teaching impossible. If we end lessons for any reason other than conduct, we refund the lessons not given.",
      },
      {
        h: "What the lessons are",
        p: "Our teachers teach the Quran, its recitation and the subjects on the courses pages. A lesson is not a religious ruling. For a question that needs a ruling, the teacher will say so and suggest where to ask.",
      },
    ],
  },
  {
    slug: "refunds",
    title: "Refund and cancellation policy",
    seoTitle: "Refund Policy: One-Week Money-Back and Cancellation Terms",
    description: `What you get back if you stop lessons: a full refund within ${REFUND.window} of your first payment, then a refund for lessons not taken.`,
    lead: "You should not be out of pocket for lessons you did not have. This is how we handle it.",
    blocks: [
      {
        h: "The trial",
        p: "The free trial lesson costs nothing and does not renew. There is nothing to cancel.",
      },
      { h: `Within ${REFUND.window} of your first payment`, p: REFUND.lines[0] },
      { h: "After the first week", p: REFUND.lines[1] },
      { h: "Six-month and yearly plans", p: TERM_REFUND },
      { h: "Lessons cancelled", p: REFUND.lines[2] },
      { h: "Where the law gives you longer", p: REFUND.lines[3] },
      {
        h: "How to ask",
        p: "Write to us through the contact form from the email you booked with. We confirm within two working days and send the refund to the same method you paid with. It can take five to ten working days to show on your statement.",
      },
    ],
  },
];

export const policyBySlug = (slug: string) => POLICIES.find((p) => p.slug === slug);

/* ───────────── Teachers ───────────── */
export const TEACHERS = {
  title: "Our teachers",
  seoTitle: "Our Quran Teachers: Male and Female, Chosen One by One",
  description: "How the academy chooses its teachers, what each one has to show before teaching, and how to ask for a male or a female teacher.",
  lead: "We do not publish a gallery of names we cannot back up. This page says how teachers are chosen and what you can ask for.",
  choose: [
    { h: "Male or female", p: "Both are available for every course. You say which you prefer when you book. Girls and women are always offered a female teacher, and boys can have one too." },
    { h: "Same teacher each week", p: "A child reads better for someone they know. You keep the same teacher unless you ask for another one." },
    { h: "Changing teacher", p: "If it is not working, say so. We change the teacher without a charge and without questions." },
    { h: "You know who is teaching", p: "Before your first lesson we tell you your teacher's name and what they have taught." },
  ],
  vetting: [
    "Each teacher recites to us from the Quran, and we listen for correct pronunciation and for the rules of tajweed.",
    "Each teacher teaches a practice lesson to one of our own staff, and we watch how they treat a student who is wrong.",
    "Each teacher is asked for their own teaching history and for the people who taught them. We tell you what a teacher can show, on request, before the trial.",
    "Each teacher signs the safeguarding policy and is checked for a clean record for work with children where a check is available.",
    "Teachers are checked again at the end of their first month, and their lessons are reviewed throughout the year.",
  ],
};

/* ───────────── How it works ───────────── */
export const HOW = {
  title: "How it works",
  seoTitle: "How Online Quran Classes Work: From Free Trial to Regular Lessons",
  description: "How it works step by step: book a free trial, meet a teacher, get a plan, start regular lessons and see progress in a monthly note.",
  lead: "You can go from the booking form to the first lesson in a few days.",
  glance: ["About two minutes to book", "A reply in a working day", `${LESSON_MINUTES} minutes for the free trial`, "No card for the free trial"],
  steps: [
    { h: "Book the free trial", when: "About two minutes", p: "Fill in the form: who is learning, the age, the level and your time zone. It takes about two minutes. Choose a male or a female teacher if you have a preference." },
    { h: "We confirm a time", when: "Usually within a working day", p: "We write back, usually within one working day, with a lesson time in your time zone and the name of the teacher. If the time does not suit you, we offer another." },
    { h: "Meet the teacher", when: `${LESSON_MINUTES} minutes on video`, p: `The trial is ${LESSON_MINUTES} minutes on video. The teacher listens to the student, explains how lessons work and answers your questions.` },
    { h: "Get a plan", when: "After the trial", p: "After the trial, you get a short written plan: the course, the number of lessons a week, the price and what to expect in the first month. You decide. There is no pressure, and no card details are asked for at this stage." },
    { h: "Start regular lessons", when: "Same time every week", p: "Lessons are at the same time each week. After each one, you get a few lines on what was covered and what to practice." },
    { h: "Every month, a check-in", when: "Once a month", p: "Each month the teacher writes to the parent with progress. If the plan needs to change, we change it, and we say so plainly if a student is moving slower than hoped." },
  ],
  needs: [
    "A phone, tablet or computer with a camera and a microphone",
    "A steady internet connection",
    "A quiet corner, and a parent nearby for younger children",
    "A copy of the Quran, though the teacher can show the page on screen",
  ],
};

/* ───────────── About ───────────── */
export const ABOUT = {
  title: "About the academy",
  seoTitle: "About the Academy: Online Quran and Islamic Studies for Western Families",
  description: "Who the academy is for, how lessons are taught, and what we do and do not promise.",
  lead: "We teach the Quran and the basics of Islam online, to children and adults who live in the United States, the United Kingdom, Canada, Australia and Europe.",
  paras: [
    "Families who live in the West often have the same problem. They want their children to read the Quran and know their faith, and the nearest mosque class is full, too far, or taught in a way their children do not respond to. Adults who never had the chance as children often have no one to ask.",
    "We teach by live video, one-to-one or in a group of at most four, in English, with Arabic for the Quran. Lessons are at the family's own time and in the family's own time zone.",
    "Lessons are short. We start at 30 minutes and go up to 45 where a course needs it or a family asks, because most students learn more in four short lessons than in one long one.",
    "We are open about what we do not yet have. We do not publish teacher names or photographs yet, and we do not claim a number of students or a rating we cannot show. When we have them, they will be on this site.",
  ],
  promises: [
    "A free trial with no card and no obligation.",
    "A teacher of the gender you ask for.",
    "A written note after each lesson and a monthly update.",
    `Prices in writing before you pay, and a refund if you stop within ${REFUND.window}.`,
    "Safeguarding rules that every teacher signs.",
  ],
  notPromises: [
    "We do not promise a Quran memorized by a given date. Progress depends on the student and on practice between lessons.",
    "A lesson is not a religious ruling, and the teacher will tell you when a question needs a scholar.",
  ],
};

/* ───────────── Contact ───────────── */
export const CONTACT = {
  title: "Contact",
  seoTitle: "Contact the Academy: Questions Before You Book a Free Trial",
  description: "Ask a question before you book. Write through the form and we reply within one working day.",
  lead: "Not ready to book? Send a question. We answer within one working day.",
};
