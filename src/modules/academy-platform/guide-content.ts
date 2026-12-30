/**
 * The "How to use your dashboard" guide: one short looping clip for each option in the academy dashboard.
 *
 * A clip is a small drawn copy of the page (the real button and field names, made-up people and numbers) plus a few steps. While it
 * plays, a cursor moves to each step's target, types into fields and reveals what the page shows next. The clips are drawn from this data
 * rather than recorded, so they never go out of date with a screenshot and they stay readable on a phone.
 *
 * Every label below is copied from the real page. Check one against the page before changing it.
 */

export type Block =
  | { id: string; k: "stat"; label: string; value: string; w?: "half" }
  | { id: string; k: "btn"; label: string; tone?: "primary" | "ghost" }
  | { id: string; k: "field"; label: string; value?: string; select?: boolean; w?: "half" }
  | { id: string; k: "row"; cells: string[]; pill?: string }
  | { id: string; k: "tabs"; items: string[] }
  | { id: string; k: "note"; text: string };

/** One step: the cursor goes to `at`, `say` is shown beside it, `type` is typed into a field, `show` brings hidden blocks into view. */
export type Step = { say: string; at: string; type?: string; show?: string[] };

export type Clip = {
  /** The title bar of the drawn page. */
  bar: string;
  blocks: Block[];
  /** Block ids that are not visible until a step shows them. */
  hidden?: string[];
  steps: Step[];
};

export type Topic = {
  id: string;
  group: string;
  title: string;
  /** The menu route, for example "Fees, then Charge students". */
  where: string;
  /** The page's address after /academy/{slug}, for the "Open this page" link. */
  path: string;
  /** One sentence: what this option is for. */
  what: string;
  clip: Clip;
};

export const GUIDE_GROUPS = ["Start here", "Students", "Teaching", "Fees", "Courses and team", "Your page"] as const;

export const GUIDE_TOPICS: Topic[] = [
  // ---------------------------------------------------------------- Start here
  {
    id: "overview", group: "Start here", title: "Overview", where: "Overview", path: "",
    what: "The first page you see: how the academy is doing today and what is waiting for you.",
    clip: {
      bar: "Overview",
      blocks: [
        { id: "s1", k: "stat", label: "Enrolments", value: "18", w: "half" },
        { id: "s2", k: "stat", label: "New applications", value: "3", w: "half" },
        { id: "r1", k: "row", cells: ["Needs your attention"], pill: "3" },
        { id: "r2", k: "row", cells: ["Recent activity"] },
        { id: "b1", k: "btn", label: "New course", tone: "primary" },
        { id: "b2", k: "btn", label: "Copy link", tone: "ghost" },
        { id: "b3", k: "btn", label: "View your page", tone: "ghost" },
      ],
      steps: [
        { at: "s1", say: "The numbers at the top show your students and enrolments, and how many new applications are waiting." },
        { at: "r1", say: "Needs your attention lists what to deal with first, such as new requests or payments to check." },
        { at: "r2", say: "Recent activity is the latest things that happened in your academy." },
        { at: "b2", say: "Copy link copies your academy's public address so you can send it to students." },
        { at: "b3", say: "View your page opens the site exactly as a visitor sees it." },
      ],
    },
  },
  {
    id: "insights", group: "Start here", title: "Insights", where: "Insights", path: "/insights",
    what: "Charts that show how your academy is growing and which students or batches need a closer look.",
    clip: {
      bar: "Insights",
      blocks: [
        { id: "s1", k: "stat", label: "New enrolments", value: "12", w: "half" },
        { id: "s2", k: "stat", label: "Class attendance", value: "88%", w: "half" },
        { id: "r1", k: "row", cells: ["Batch by batch", "Evening Qaida", "Morning Hifz"] },
        { id: "r2", k: "row", cells: ["Students to check on"], pill: "2" },
        { id: "b1", k: "btn", label: "Show the numbers", tone: "ghost" },
        { id: "n1", k: "note", text: "Table of the same figures, for reading or printing." },
      ],
      hidden: ["n1"],
      steps: [
        { at: "s1", say: "New enrolments shows how many students joined over time." },
        { at: "s2", say: "Class attendance shows how many students come to their classes." },
        { at: "r1", say: "Batch by batch lets you compare your batches side by side." },
        { at: "r2", say: "Students to check on lists the students who may need a message or a call." },
        { at: "b1", show: ["n1"], say: "Under a chart, Show the numbers opens the same figures as a table." },
      ],
    },
  },
  {
    id: "notifications", group: "Start here", title: "Notifications", where: "Notifications", path: "/notifications",
    what: "A short list of things that need you: new requests, payments to check and class reminders.",
    clip: {
      bar: "Notifications",
      blocks: [
        { id: "r1", k: "row", cells: ["New admission request", "Maryam"], pill: "New" },
        { id: "r2", k: "row", cells: ["Payment waiting to check", "Omar"], pill: "New" },
        { id: "r3", k: "row", cells: ["Class reminder", "Tomorrow, 5:00 pm"] },
        { id: "n1", k: "note", text: "Emails to your students: the list of emails the academy has sent." },
      ],
      steps: [
        { at: "r1", say: "New admission requests, payments waiting for you and class reminders collect here." },
        { at: "r2", say: "Press a notice to open the page it is about." },
        { at: "r3", say: "A red number beside Notifications in the menu tells you how many are unread." },
        { at: "n1", say: "Further down, Emails to your students lists what the academy has sent." },
      ],
    },
  },

  // ---------------------------------------------------------------- Students
  {
    id: "students-add", group: "Students", title: "Add a student", where: "Students, then Add a student", path: "/students/new",
    what: "Put a student on your academy yourself, for example after they pay you directly or write to you on WhatsApp.",
    clip: {
      bar: "Students  /  Add a student",
      blocks: [
        { id: "f1", k: "field", label: "Student's name" },
        { id: "f2", k: "field", label: "Email address" },
        { id: "f3", k: "field", label: "Enrol them in a course", select: true, value: "No course" },
        { id: "f4", k: "field", label: "Put them in a batch", select: true, value: "Choose for me" },
        { id: "b1", k: "btn", label: "Add student", tone: "primary" },
        { id: "n1", k: "note", text: "Added. If they have no account yet, they join when they sign up with this email." },
      ],
      hidden: ["n1"],
      steps: [
        { at: "f1", type: "Aisha Khan", say: "Type the student's name." },
        { at: "f2", type: "aisha@example.com", say: "Add the email they will sign in with. Phone or WhatsApp is optional." },
        { at: "f3", type: "Learn to Pray (Salah)", say: "Choose their course. A draft course is marked as a draft." },
        { at: "f4", type: "Evening Qaida", say: "Choose a batch, or leave it: an automatic batch with room takes them." },
        { at: "b1", show: ["n1"], say: "Press Add student. Someone with no account yet waits on the list and joins as soon as they sign up." },
      ],
    },
  },
  {
    id: "students-import", group: "Students", title: "Import students", where: "Students, then Import students", path: "/students/import",
    what: "Add many students at once from a file or a pasted list.",
    clip: {
      bar: "Students  /  Import students",
      blocks: [
        { id: "f1", k: "field", label: "Or paste the list here" },
        { id: "f2", k: "field", label: "Enrol them in a course", select: true, value: "No course" },
        { id: "b1", k: "btn", label: "Import students", tone: "primary" },
        { id: "r1", k: "row", cells: ["Waiting to sign up", "2 people"] },
      ],
      hidden: ["r1"],
      steps: [
        { at: "f1", type: "Omar Ali, omar@example.com", say: "Paste your list, one student on each line, or choose a file instead." },
        { at: "f2", type: "Learn to Pray (Salah)", say: "Choose the course, and a batch if you want one, for everyone on the list." },
        { at: "b1", show: ["r1"], say: "Press Import students. People who have no account yet appear under Waiting to sign up." },
        { at: "r1", say: "They are added to the course the moment they sign up with the same email." },
      ],
    },
  },
  {
    id: "parents", group: "Students", title: "Parents", where: "Parents", path: "/parents",
    what: "Let a parent follow their child's attendance, fees and report cards, without being able to change anything.",
    clip: {
      bar: "Parents",
      blocks: [
        { id: "f1", k: "field", label: "Student", select: true, value: "Choose a student" },
        { id: "f2", k: "field", label: "This person is the student's", select: true, value: "Choose" },
        { id: "b1", k: "btn", label: "Make a code", tone: "primary" },
        { id: "r1", k: "row", cells: ["Codes waiting to be used", "K7M2-QX4P"], pill: "Waiting" },
      ],
      hidden: ["r1"],
      steps: [
        { at: "f1", type: "Aisha Khan", say: "Choose the student the parent wants to follow." },
        { at: "f2", type: "Mother", say: "Say who the parent is to the student." },
        { at: "b1", show: ["r1"], say: "Make a code gives a one-time code. Send it to the parent." },
        { at: "r1", say: "The parent signs in and enters the code. After that they can see attendance, fees and report cards." },
      ],
    },
  },
  {
    id: "admissions", group: "Students", title: "Applications", where: "Admissions", path: "/admissions",
    what: "People who ask to join a course by admission, waiting for you to reply, approve or decline.",
    clip: {
      bar: "Applications",
      blocks: [
        { id: "n1", k: "note", text: "Your application link: share it, or use Open the application form." },
        { id: "r1", k: "row", cells: ["Maryam Noor", "Evening batch"], pill: "New" },
        { id: "f1", k: "field", label: "Note for your records (optional)" },
        { id: "b1", k: "btn", label: "Approve", tone: "primary" },
        { id: "b2", k: "btn", label: "Mark as contacted", tone: "ghost" },
        { id: "b3", k: "btn", label: "Decline", tone: "ghost" },
      ],
      steps: [
        { at: "n1", say: "Share your application link. Everyone who applies appears below." },
        { at: "r1", say: "Reply to the applicant first, on WhatsApp or by phone." },
        { at: "f1", type: "Spoke on WhatsApp, joins the evening batch", say: "Write a private note for your own records." },
        { at: "b2", say: "Mark as contacted keeps the application open while you wait for an answer." },
        { at: "b1", say: "Approve gives them access to the course. Decline closes the application." },
      ],
    },
  },
  {
    id: "requests", group: "Students", title: "Trial and enrollment requests", where: "Requests", path: "/enquiries",
    what: "Everyone who asks for a free trial class, asks to enroll, or sends a question from your website lands here.",
    clip: {
      bar: "Requests",
      blocks: [
        { id: "t1", k: "tabs", items: ["All", "Free trial", "Enrollment", "Questions"] },
        { id: "r1", k: "row", cells: ["Sara Ahmed", "Asked 2 hours ago"], pill: "Free trial" },
        { id: "b1", k: "btn", label: "WhatsApp", tone: "ghost" },
        { id: "b2", k: "btn", label: "Add as student", tone: "ghost" },
        { id: "f1", k: "field", label: "Note for your team (optional)" },
        { id: "b3", k: "btn", label: "Mark as answered", tone: "primary" },
      ],
      steps: [
        { at: "t1", say: "Free trial requests, enrollments and questions all arrive here. Use the tabs to show one kind." },
        { at: "r1", say: "The ones waiting longest are at the top, so nobody is left waiting." },
        { at: "b1", say: "Reply on WhatsApp, by phone or by email. The buttons use whatever the visitor gave you." },
        { at: "b2", say: "Add as student opens the Add a student form with their details already filled in." },
        { at: "f1", type: "Called, starts Saturday", say: "Write a note for your team." },
        { at: "b3", say: "Mark as answered moves it to the Answered list." },
      ],
    },
  },
  {
    id: "announcements", group: "Students", title: "Announcements", where: "Announcements", path: "/announcements",
    what: "Post a notice about a holiday, a new class or an exam.",
    clip: {
      bar: "Announcements",
      blocks: [
        { id: "f1", k: "field", label: "Title" },
        { id: "f2", k: "field", label: "Message" },
        { id: "f3", k: "field", label: "Who is it for?", select: true, value: "Every course" },
        { id: "f4", k: "field", label: "Also send it by email", value: "Off", w: "half" },
        { id: "f5", k: "field", label: "Keep it pinned at the top", value: "Off", w: "half" },
        { id: "b1", k: "btn", label: "Post announcement", tone: "primary" },
      ],
      steps: [
        { at: "f1", type: "Eid holiday", say: "Give the notice a short title." },
        { at: "f2", type: "No classes on Friday. Classes resume on Saturday.", say: "Write the message." },
        { at: "f3", type: "Learn to Pray (Salah)", say: "Choose who it is for: one course, or every course." },
        { at: "f4", type: "On", say: "Tick Also send it by email if students must not miss it." },
        { at: "b1", say: "Post announcement shows it on the students' learning page." },
      ],
    },
  },

  // ---------------------------------------------------------------- Teaching
  {
    id: "classes-batch", group: "Teaching", title: "Make a batch", where: "Classes, then New batch", path: "/classes",
    what: "A batch is a group of students who learn together at the same time, with one teacher and one live class link.",
    clip: {
      bar: "Classes  /  New batch",
      blocks: [
        { id: "f1", k: "field", label: "Batch name" },
        { id: "f2", k: "field", label: "Course", select: true, value: "Choose a course", w: "half" },
        { id: "f3", k: "field", label: "Teacher", select: true, value: "Choose", w: "half" },
        { id: "f4", k: "field", label: "Live class link (Zoom, Google Meet, Jitsi)" },
        { id: "f5", k: "field", label: "Most students", w: "half" },
        { id: "f6", k: "field", label: "Fill this batch automatically", value: "Off", w: "half" },
        { id: "b1", k: "btn", label: "Create batch", tone: "primary" },
      ],
      steps: [
        { at: "f1", type: "Evening Qaida", say: "Name the batch. The time of day is a clear name." },
        { at: "f2", type: "Learn to Pray (Salah)", say: "Choose the course and the teacher." },
        { at: "f4", type: "https://meet.google.com/abc-defg-hij", say: "Paste the live class link. Each class copies it, and you can change one class's link later." },
        { at: "f5", type: "8", say: "Set the most students the batch can hold." },
        { at: "f6", type: "On", say: "Turn on automatic filling. New students of this course then join the batch until it is full." },
        { at: "b1", say: "Press Create batch. Open it next to add classes and students." },
      ],
    },
  },
  {
    id: "classes-run", group: "Teaching", title: "Run a batch", where: "Classes, then open a batch", path: "/classes",
    what: "Build the timetable, change a class, and mark who came.",
    clip: {
      bar: "Classes  /  Evening Qaida",
      blocks: [
        { id: "f1", k: "field", label: "Class title" },
        { id: "f2", k: "field", label: "Starts at", w: "half" },
        { id: "f3", k: "field", label: "For how many weeks", w: "half" },
        { id: "b1", k: "btn", label: "Add to timetable", tone: "primary" },
        { id: "r1", k: "row", cells: ["Qaida lesson", "Thu 24 Dec, 5:00 pm"], pill: "Scheduled" },
        { id: "b2", k: "btn", label: "Edit", tone: "ghost" },
        { id: "b3", k: "btn", label: "Take attendance", tone: "ghost" },
      ],
      hidden: ["r1", "b2", "b3"],
      steps: [
        { at: "f1", type: "Qaida lesson", say: "Under Add classes, give the weekly class a title." },
        { at: "f2", type: "5:00 pm", say: "Choose the start time. Times are Pakistan time." },
        { at: "f3", type: "12", say: "Choose how many weeks it repeats." },
        { at: "b1", show: ["r1", "b2", "b3"], say: "Add to timetable. Every class now shows under Upcoming classes." },
        { at: "b2", say: "Edit changes one class: its time, length, link or note. A cancelled class shows Reschedule." },
        { at: "b3", say: "After the class, Take attendance. Students you add under Add students join the batch." },
      ],
    },
  },
  {
    id: "reports", group: "Teaching", title: "Report cards", where: "Report cards", path: "/reports",
    what: "Set up a term, add its tests, enter marks, then publish. Students see their own report card and you can print it for parents.",
    clip: {
      bar: "Report cards  /  Terms and results",
      blocks: [
        { id: "f1", k: "field", label: "Term name" },
        { id: "f2", k: "field", label: "Pass mark (percent)", w: "half" },
        { id: "b1", k: "btn", label: "Create term", tone: "primary" },
        { id: "r1", k: "row", cells: ["Quran reading test", "Full marks 50"] },
        { id: "b2", k: "btn", label: "Enter marks", tone: "ghost" },
        { id: "b3", k: "btn", label: "Publish report cards", tone: "primary" },
      ],
      hidden: ["r1", "b2", "b3"],
      steps: [
        { at: "f1", type: "Term 1", say: "Start a term: its name, its first and last day, and the pass mark." },
        { at: "f2", type: "40", say: "Students at or above the pass mark pass the term." },
        { at: "b1", show: ["r1", "b2", "b3"], say: "Create term, then add the tests for it: subject, test name, full marks and date." },
        { at: "b2", say: "Enter marks beside a test, type each student's marks, then Save marks." },
        { at: "b3", say: "Publish report cards. Students see their own, and each can be printed or saved as a PDF." },
      ],
    },
  },
  {
    id: "hifz", group: "Teaching", title: "Hifz diary", where: "Hifz diary", path: "/hifz",
    what: "Record what each student recited today. The student and linked parents can read it.",
    clip: {
      bar: "Hifz diary  /  Aisha Khan",
      blocks: [
        { id: "f1", k: "field", label: "Day", value: "Today" },
        { id: "f2", k: "field", label: "What was recited (Sabaq: new lesson)" },
        { id: "f3", k: "field", label: "How it went", select: true, value: "Choose", w: "half" },
        { id: "f4", k: "field", label: "Mistakes", w: "half" },
        { id: "b1", k: "btn", label: "Save this day", tone: "primary" },
      ],
      steps: [
        { at: "f1", say: "Open a student from the list, then choose the day." },
        { at: "f2", type: "Surah Al-Mulk, verses 1 to 5", say: "Write what was recited. Do the same for Sabqi (recent revision) and Manzil (older revision)." },
        { at: "f3", type: "Good", say: "Choose how it went: Excellent, Good, Fair or Weak." },
        { at: "f4", type: "1", say: "Add the number of lines and mistakes, and a note if you want." },
        { at: "b1", say: "Save this day. The student and linked parents can now read it." },
      ],
    },
  },
  {
    id: "recitations", group: "Teaching", title: "Recitations", where: "Recitations", path: "/recitations",
    what: "Students record themselves reciting and send it to you. You listen and reply with feedback.",
    clip: {
      bar: "Recitations",
      blocks: [
        { id: "r1", k: "row", cells: ["Yusuf Raza", "Surah Al-Fatiha"], pill: "Waiting" },
        { id: "f1", k: "field", label: "How it went", select: true, value: "Choose" },
        { id: "f2", k: "field", label: "Feedback for the student (optional)" },
        { id: "b1", k: "btn", label: "Send reply", tone: "primary" },
      ],
      steps: [
        { at: "r1", say: "A student's recording arrives here. Open it and listen." },
        { at: "f1", type: "Good", say: "Choose how it went." },
        { at: "f2", type: "Well done. Hold the long vowels a little longer.", say: "Write feedback for the student." },
        { at: "b1", say: "Send reply. The student is told. Change my reply lets you edit it later." },
      ],
    },
  },
  {
    id: "library", group: "Teaching", title: "Class library", where: "Library", path: "/library",
    what: "Upload books, notes and worksheets once. Students open them from their own page, and only people in your academy can reach them.",
    clip: {
      bar: "Library",
      blocks: [
        { id: "f1", k: "field", label: "Title" },
        { id: "f2", k: "field", label: "Who can open it", select: true, value: "Choose" },
        { id: "b1", k: "btn", label: "Add to library", tone: "primary" },
        { id: "f3", k: "field", label: "Link address" },
        { id: "b2", k: "btn", label: "Add link to library", tone: "primary" },
      ],
      steps: [
        { at: "f1", type: "Qaida worksheet 1", say: "Choose a file to upload, then give it a title." },
        { at: "f2", type: "My students", say: "Say what it is and who can open it." },
        { at: "b1", say: "Add to library. Students open it from their own page." },
        { at: "f3", type: "https://drive.google.com/file/d/...", say: "Or keep the file where it already is: paste a link, for example a Google Drive file." },
        { at: "b2", say: "Add link to library. It opens from the same place as an uploaded file." },
      ],
    },
  },
  {
    id: "certificates", group: "Teaching", title: "Certificates", where: "Certificates", path: "/certificates",
    what: "Students receive a certificate when they finish a course. Anyone can check one by its code.",
    clip: {
      bar: "Certificates",
      blocks: [
        { id: "r1", k: "row", cells: ["Aisha Khan", "Learn to Pray (Salah)"], pill: "Issued" },
        { id: "b1", k: "btn", label: "Design the certificate", tone: "ghost" },
        { id: "f1", k: "field", label: "Wording under the student's name" },
        { id: "b2", k: "btn", label: "Save design", tone: "primary" },
        { id: "b3", k: "btn", label: "Withdraw", tone: "ghost" },
      ],
      steps: [
        { at: "r1", say: "A certificate is issued when a student finishes a course. Each one has a code anyone can check." },
        { at: "b1", say: "Design the certificate opens the design: its language and its wording." },
        { at: "f1", type: "has completed the course with good results", say: "Change the wording that appears under the student's name." },
        { at: "b2", say: "Save design. Certificates you issue from now on use it." },
        { at: "b3", say: "Withdraw stops a certificate's code from verifying. You must give a reason, which is kept." },
      ],
    },
  },

  // ---------------------------------------------------------------- Fees
  {
    id: "fees-charge", group: "Fees", title: "Charge students", where: "Fees, then Charge students", path: "/fees/charge",
    what: "Bill a whole batch or chosen students. Set the price once in US dollars; each student is billed in their own currency.",
    clip: {
      bar: "Fees  /  Charge students",
      blocks: [
        { id: "f1", k: "field", label: "Name of the fee" },
        { id: "f2", k: "field", label: "Price per student (US dollars)", w: "half" },
        { id: "f3", k: "field", label: "First due date", w: "half" },
        { id: "f4", k: "field", label: "Who pays", select: true, value: "Choose" },
        { id: "b1", k: "btn", label: "Charge students", tone: "primary" },
        { id: "n1", k: "note", text: "Aisha  £39.15     Omar  CA$72.13     Yusuf  $50.00" },
      ],
      hidden: ["n1"],
      steps: [
        { at: "f1", type: "January fee", say: "Name the fee." },
        { at: "f2", type: "50", say: "Set the price in US dollars. Each student is billed in their own currency at your rate." },
        { at: "f3", type: "1 January", say: "Choose the first due date, and whether it is paid in instalments." },
        { at: "f4", type: "Evening Qaida batch", say: "Choose who pays: a whole batch or chosen students. Only active students can be charged." },
        { at: "b1", show: ["n1"], say: "Press Charge students. Each student sees the fee on their dashboard, in their own currency." },
      ],
    },
  },
  {
    id: "fees-payment", group: "Fees", title: "Record a payment and print the receipt", where: "Fees (the ledger)", path: "/fees",
    what: "When a student pays you, record it against their fee and a numbered receipt is made.",
    clip: {
      bar: "Fees  /  Ledger",
      blocks: [
        { id: "r1", k: "row", cells: ["Aisha Khan", "January fee", "£39.15 left"], pill: "Unpaid" },
        { id: "b1", k: "btn", label: "Record a payment", tone: "ghost" },
        { id: "f1", k: "field", label: "Amount received (GBP)", w: "half" },
        { id: "f2", k: "field", label: "Transaction ID (optional)", w: "half" },
        { id: "b2", k: "btn", label: "Save and get receipt", tone: "primary" },
        { id: "n1", k: "note", text: "Receipt R-00001 made. The fee is now paid in full." },
      ],
      hidden: ["f1", "f2", "b2", "n1"],
      steps: [
        { at: "r1", say: "The ledger lists every fee and what is left on it. Filter it by batch or student." },
        { at: "b1", show: ["f1", "f2", "b2"], say: "Press Record a payment under the fee the student paid." },
        { at: "f1", type: "39.15", say: "The amount is filled in with what is left. Change it for a part payment, and choose how they paid." },
        { at: "f2", type: "ZZ-1042", say: "Add the transaction ID if there is one." },
        { at: "b2", show: ["n1"], say: "Save and get receipt. A receipt is numbered and added to the receipts book." },
      ],
    },
  },
  {
    id: "fees-coupons", group: "Fees", title: "Discount codes", where: "Fees, then Discount codes", path: "/fees/coupons",
    what: "Make a code that takes a percentage or a fixed amount off a fee.",
    clip: {
      bar: "Fees  /  Discount codes",
      blocks: [
        { id: "f1", k: "field", label: "The code", w: "half" },
        { id: "f2", k: "field", label: "Name of the offer", w: "half" },
        { id: "f3", k: "field", label: "Takes off", select: true, value: "A percentage of the fee", w: "half" },
        { id: "f4", k: "field", label: "How much", w: "half" },
        { id: "f5", k: "field", label: "How many students (optional)" },
        { id: "b1", k: "btn", label: "Make the code", tone: "primary" },
        { id: "r1", k: "row", cells: ["WELCOME10", "10% off", "0 of 20 used"] },
      ],
      hidden: ["r1"],
      steps: [
        { at: "f1", type: "WELCOME10", say: "Type the code students will enter." },
        { at: "f2", type: "Welcome offer", say: "Name the offer for your own records." },
        { at: "f3", say: "Choose a percentage of the fee, or a fixed amount in US dollars." },
        { at: "f4", type: "10", say: "A percentage is a number from 1 to 99. An amount is in dollars and is converted for each student." },
        { at: "f5", type: "20", say: "Optionally set a last day and how many students can use it." },
        { at: "b1", show: ["r1"], say: "Make the code. It appears under Your codes with how many times it was used." },
      ],
    },
  },
  {
    id: "fees-reports", group: "Fees", title: "Fee reports", where: "Fees, then Reports", path: "/fees/reports",
    what: "See money collected and still owed, and download the details.",
    clip: {
      bar: "Fees  /  Fee reports",
      blocks: [
        { id: "s1", k: "stat", label: "Collected", value: "$163", w: "half" },
        { id: "s2", k: "stat", label: "Still to collect", value: "$36", w: "half" },
        { id: "f1", k: "field", label: "From", value: "1 Jan", w: "half" },
        { id: "f2", k: "field", label: "To", value: "31 Jan", w: "half" },
        { id: "b1", k: "btn", label: "Show", tone: "primary" },
        { id: "b2", k: "btn", label: "Overdue fees only", tone: "ghost" },
        { id: "b3", k: "btn", label: "Receipts book for this period", tone: "ghost" },
      ],
      steps: [
        { at: "s1", say: "The totals are in US dollars, whatever currency each student paid in." },
        { at: "f1", type: "1 Jan", say: "Choose the period you want to look at." },
        { at: "b1", say: "Press Show to update the page for that period." },
        { at: "b2", say: "Under Download, Overdue fees only is a list of fees past their due date." },
        { at: "b3", say: "Receipts book for this period lists every receipt you made in it, ready for your accountant." },
      ],
    },
  },
  {
    id: "fees-settings", group: "Fees", title: "Fee settings and exchange rates", where: "Fees, then Settings", path: "/fees/settings",
    what: "Say how students should pay, choose the receipt number prefix, and keep your exchange rates current.",
    clip: {
      bar: "Fees  /  Fee settings",
      blocks: [
        { id: "f1", k: "field", label: "How students should pay" },
        { id: "f2", k: "field", label: "Receipt prefix", w: "half" },
        { id: "f3", k: "field", label: "Rate for GBP", w: "half" },
        { id: "b1", k: "btn", label: "Get today's rates", tone: "ghost" },
        { id: "b2", k: "btn", label: "Save settings", tone: "primary" },
      ],
      steps: [
        { at: "f1", type: "Pay by bank transfer, then send us the receipt.", say: "Write how students should pay. They read this on their fee page." },
        { at: "f2", type: "R", say: "The receipt prefix starts every receipt number, for example R-00001." },
        { at: "b1", say: "Get today's rates fills in the exchange rate for each currency. Rates you typed yourself are kept." },
        { at: "f3", type: "0.78", say: "Or type a rate yourself. A fee keeps the rate that was set the day it was charged." },
        { at: "b2", say: "Save settings." },
      ],
    },
  },
  {
    id: "fees-online", group: "Fees", title: "Online payments", where: "Fees, then Online payments", path: "/fees/online",
    what: "Let students pay by card or mobile wallet. The money goes to your own gateway account.",
    clip: {
      bar: "Fees  /  Online payments",
      blocks: [
        { id: "f1", k: "field", label: "Gateway", select: true, value: "Choose", w: "half" },
        { id: "f2", k: "field", label: "Online payment", select: true, value: "Off", w: "half" },
        { id: "n1", k: "note", text: "Your webhook address: copy this into your gateway's settings." },
        { id: "b1", k: "btn", label: "Save", tone: "primary" },
      ],
      steps: [
        { at: "f1", say: "Choose the payment gateway your academy has an account with." },
        { at: "f2", type: "On", say: "Turn Online payment on." },
        { at: "n1", say: "Copy the webhook address into your gateway, so each payment reaches your receipts book by itself." },
        { at: "b1", say: "Save. Payment attempts are listed on the same page." },
      ],
    },
  },

  // ---------------------------------------------------------------- Courses and team
  {
    id: "courses", group: "Courses and team", title: "Courses", where: "Courses", path: "/courses",
    what: "The courses your academy offers. Open one to add its lessons and materials, set how students join, then publish it.",
    clip: {
      bar: "Courses",
      blocks: [
        { id: "f1", k: "field", label: "Title", w: "half" },
        { id: "f2", k: "field", label: "Web address", w: "half" },
        { id: "b1", k: "btn", label: "Create draft", tone: "primary" },
        { id: "r1", k: "row", cells: ["Tajweed Basics"], pill: "Draft" },
        { id: "b2", k: "btn", label: "Manage", tone: "ghost" },
      ],
      hidden: ["r1", "b2"],
      steps: [
        { at: "f1", type: "Tajweed Basics", say: "To make a course, type its title." },
        { at: "f2", type: "tajweed-basics", say: "The web address is the end of the course's page address." },
        { at: "b1", show: ["r1", "b2"], say: "Create draft. You can also start from a template, which comes with an outline." },
        { at: "b2", say: "Manage opens the course: add lessons and materials, set how students join, then publish it." },
      ],
    },
  },
  {
    id: "team", group: "Courses and team", title: "Your team", where: "Team", path: "/teachers",
    what: "Add teachers and helpers, or invite them with a link. A helper sees only the areas you choose.",
    clip: {
      bar: "Team",
      blocks: [
        { id: "f1", k: "field", label: "Their email address" },
        { id: "f2", k: "tabs", items: ["Teacher", "Accountant", "Assistant", "Custom helper"] },
        { id: "b1", k: "btn", label: "Add them now", tone: "primary" },
        { id: "r1", k: "row", cells: ["Waiting to accept", "teacher@example.com"] },
      ],
      hidden: ["r1"],
      steps: [
        { at: "f1", type: "teacher@example.com", say: "Type the email of the person you are adding." },
        { at: "f2", say: "Under What they will do, pick one. A Teacher marks work and answers questions. An Accountant sees only fees. A Custom helper gets exactly the areas you tick." },
        { at: "b1", show: ["r1"], say: "Add them now. Someone with an account joins at once. Anyone else waits under Waiting to accept and joins the first time they sign in with that email. Prefer a link? Press Create an invitation link instead, then email it from the page or send it on WhatsApp." },
      ],
    },
  },
  {
    id: "reviews", group: "Courses and team", title: "Reviews", where: "Reviews", path: "/reviews",
    what: "Students can leave one review each after their first week. You can reply to every review.",
    clip: {
      bar: "Reviews",
      blocks: [
        { id: "r1", k: "row", cells: ["Maryam", "Clear lessons, patient teacher."] },
        { id: "f1", k: "field", label: "Reply to this review (optional)" },
        { id: "b1", k: "btn", label: "Send reply", tone: "primary" },
        { id: "b2", k: "btn", label: "Hide this review", tone: "ghost" },
      ],
      steps: [
        { at: "r1", say: "A student's review shows here. Reviews you leave showing appear on your public page." },
        { at: "f1", type: "JazakAllah khair for your kind words.", say: "Write a reply. Your reply appears under the review." },
        { at: "b1", say: "Send reply." },
        { at: "b2", say: "Hide this review takes it off your page. You must give a reason, and the student can read it." },
      ],
    },
  },

  // ---------------------------------------------------------------- Your page
  {
    id: "branding", group: "Your page", title: "Branding", where: "Branding", path: "/branding",
    what: "Your logo, colours and words, shown on your page, your application form and your students' learning pages.",
    clip: {
      bar: "Branding  /  Make the page yours",
      blocks: [
        { id: "b1", k: "btn", label: "Choose a picture", tone: "ghost" },
        { id: "f1", k: "field", label: "Main colour", w: "half" },
        { id: "f2", k: "field", label: "Accent colour", w: "half" },
        { id: "f3", k: "field", label: "Tagline" },
        { id: "f4", k: "field", label: "WhatsApp number" },
        { id: "b2", k: "btn", label: "Save branding", tone: "primary" },
      ],
      steps: [
        { at: "b1", say: "Choose a picture for your logo." },
        { at: "f1", type: "#0C6A7A", say: "Pick the main colour and the accent colour. Use the standard colours puts them back." },
        { at: "f3", type: "Learn the Quran with care", say: "Add a tagline and a welcome message for visitors." },
        { at: "f4", type: "+44 7000 000000", say: "Add how people reach you: email, WhatsApp, website and social pages." },
        { at: "b2", say: "Save branding." },
      ],
    },
  },
  {
    id: "share", group: "Your page", title: "Share your page", where: "Share your page", path: "/share",
    what: "Links, a ready-to-send message, a button for your own website and a poster maker.",
    clip: {
      bar: "Share your page",
      blocks: [
        { id: "r1", k: "row", cells: ["Your links", "Your page address"] },
        { id: "b1", k: "btn", label: "Copy link", tone: "ghost" },
        { id: "n1", k: "note", text: "A message you can send: Admissions are open. Apply online." },
        { id: "b2", k: "btn", label: "Copy message", tone: "ghost" },
        { id: "b3", k: "btn", label: "Open the poster maker", tone: "primary" },
      ],
      steps: [
        { at: "b1", say: "Copy link copies your page address, your application link, or a link to one course." },
        { at: "b2", say: "Copy message copies a ready-made invitation to paste into WhatsApp or an email." },
        { at: "r1", say: "Share on opens WhatsApp, Facebook, Telegram or email with the message already written." },
        { at: "b3", say: "Open the poster maker to make a printable poster with your link." },
      ],
    },
  },
  {
    id: "domain", group: "Your page", title: "Web address", where: "Web address", path: "/domain",
    what: "Let students open your academy at an address you own.",
    clip: {
      bar: "Web address",
      blocks: [
        { id: "f1", k: "field", label: "Web address" },
        { id: "b1", k: "btn", label: "Save address", tone: "primary" },
        { id: "n1", k: "note", text: "Open the DNS settings of your domain at your registrar and add both records." },
        { id: "b2", k: "btn", label: "Check my address", tone: "primary" },
        { id: "n2", k: "note", text: "Your academy is live at this address." },
      ],
      hidden: ["n1", "b2", "n2"],
      steps: [
        { at: "f1", type: "learn.youracademy.com", say: "Type the address you own, for example learn.youracademy.com." },
        { at: "b1", show: ["n1", "b2"], say: "Save address. The page then lists two records to add." },
        { at: "n1", say: "At the company you bought the domain from, open its DNS settings and add both records. Copy each value exactly." },
        { at: "b2", show: ["n2"], say: "Press Check my address. DNS changes can take a few minutes, sometimes a few hours. Once it is live, students open your academy there, with a secure padlock." },
      ],
    },
  },
  {
    id: "settings", group: "Your page", title: "Academy details", where: "Settings", path: "/settings",
    what: "The name and description people see when they find your academy.",
    clip: {
      bar: "Settings  /  Academy details",
      blocks: [
        { id: "f1", k: "field", label: "Academy name" },
        { id: "f2", k: "field", label: "About your academy" },
        { id: "b1", k: "btn", label: "Save details", tone: "primary" },
      ],
      steps: [
        { at: "f1", type: "Your academy's name", say: "Change the name people see." },
        { at: "f2", type: "A short description for visitors.", say: "Write a short description of the academy." },
        { at: "b1", say: "Save details. Logo, colours and contact details are under Branding." },
      ],
    },
  },
];

export function topicById(id: string): Topic | undefined {
  return GUIDE_TOPICS.find((t) => t.id === id);
}
