import { msg } from "@/lib/i18n/format";

// Shared copy for the Darse Nizami overview, the FAQ and the how-it-works page.

export type Stage = {
  n: string;
  years: string;
  title: string;
  ur: string;
  summary: string;
  focus: string[];
  subjects: string[]; // subject slugs
  milestone: string;
};

export const STAGES: Stage[] = [
  {
    n: "I", years: msg("Years 1 and 2"), title: msg("Foundations of the language"), ur: "بنیادیں",
    summary: msg("The student learns to read Arabic as a system. Sarf tables are memorised, the first nahw primer is learned and basic fiqh gives the study of worship its practical anchor."),
    focus: [msg("Memorise the core sarf tables and the parts of speech."), msg("Read short sentences and name the role of each word."), msg("Learn the rulings of purification and prayer.")],
    subjects: ["sarf", "nahw", "fiqh"],
    milestone: msg("You can conjugate any regular verb and parse a simple sentence."),
  },
  {
    n: "II", years: msg("Years 3 and 4"), title: msg("Building the toolkit"), ur: "اوزار",
    summary: msg("Grammar deepens into the governing words and the formal arguments of the classical texts. Logic is introduced so that definitions and proofs can be followed."),
    focus: [msg("Study a middle nahw text and begin the Kafiyah."), msg("Begin mantiq with the five universals."), msg("Cover the Hanafi manuals on worship and dealings."), msg("Meet the first hadith selections.")],
    subjects: ["nahw", "mantiq", "fiqh", "hadith"],
    milestone: msg("You can follow a grammatical argument and define terms precisely."),
  },
  {
    n: "III", years: msg("Years 5 and 6"), title: msg("Reasoning from the sources"), ur: "استدلال",
    summary: msg("With the language secure, the student turns to how rulings are derived. Rhetoric is introduced to appreciate the Quran's style, and tafsir begins with a complete commentary."),
    focus: [msg("Study usul al-fiqh to see how jurists read the sources."), msg("Begin balaghah and the sciences of expression."), msg("Read a first complete tafsir."), msg("Study the fuller fiqh texts that give evidence.")],
    subjects: ["usul-al-fiqh", "balaghah", "tafsir", "fiqh"],
    milestone: msg("You can trace a ruling from its evidence to its conclusion."),
  },
  {
    n: "IV", years: msg("Years 7 and 8"), title: msg("The great texts"), ur: "اعلیٰ کتب",
    summary: msg("The final stage is reading the primary collections and the advanced works. Inheritance law is worked as a calculation and the creed is studied with its proofs."),
    focus: [msg("Read the six canonical collections of hadith."), msg("Study the advanced commentaries on tafsir and creed."), msg("Learn the law of inheritance and solve full cases."), msg("Revise the whole course.")],
    subjects: ["hadith", "tafsir", "aqidah", "faraid"],
    milestone: msg("You can read the primary sources directly and explain their use."),
  },
];

export type Faq = { q: string; a: string };
export type FaqGroup = { id: string; title: string; items: Faq[] };

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "topics", title: msg("About the courses"),
    items: [
      { q: msg("What can I study on Ilm Academy?"), a: msg("You can study Qur'an reading and Tajweed, Hifz, Arabic, hadith, fiqh, tafsir and aqidah, short courses on worship and character, and the full eight-year Darse Nizami (Aalim). Each course topic says what it covers, who it suits and how long it usually takes.") },
      { q: msg("Do I need to know Arabic to start?"), a: msg("No. Beginner courses start from the Arabic letters and the basics of reading the Qur'an. Arabic for the Qur'an and the Pre-Aalim bridge take you further when you are ready.") },
      { q: msg("Are there courses for children?"), a: msg("Yes. Several topics, such as Qaida and Nazra, Qur'an Hifz and Salah for Children, are marked as suitable for children. Each topic page says who it suits.") },
      { q: msg("Who teaches the courses?"), a: msg("Approved academies and teachers. Each course names its academy, and every academy is reviewed before it can publish.") },
    ],
  },
  {
    id: "syllabus", title: msg("About the Darse Nizami"),
    items: [
      { q: msg("What is the Darse Nizami?"), a: msg("It is the eight-year course of Islamic sciences taught in madrasas across South Asia. It combines Arabic language, logic, jurisprudence, hadith, tafsir and creed, and is traditionally completed by reading the six canonical hadith collections in the final year.") },
      { q: msg("Which boards does Ilm Academy follow?"), a: msg("The library is organised by board. At present it follows the Kanz-ul-Madaris and Tanzeem-ul-Madaris syllabus, arranged darja by darja. More boards can be added as their syllabi are prepared.") },
      { q: msg("Do you teach every year of the course?"), a: msg("The structure of all eight years is in the library, but not every year has books and courses yet. Years without content are marked 'Syllabus coming soon' rather than left blank.") },
      { q: msg("Is the syllabus the same in every madrasa?"), a: msg("The shape is the same, but the exact texts differ between boards and schools. Our pages describe what is commonly studied; check your own board or teacher for the precise books.") },
    ],
  },
  {
    id: "books", title: msg("Books and the library"),
    items: [
      { q: msg("Are the books free?"), a: msg("Some are free to read without an account and some are marked Premium. The access level is shown on every book.") },
      { q: msg("Which books are in the library?"), a: msg("The library holds books and notes filed by board, darja and subject, mainly for the Darse Nizami. Each title shows its access level, and more are added over time.") },
      { q: msg("Can I download a book?"), a: msg("Books are read in the browser reader. Where a title can also be downloaded, its page says so.") },
      { q: msg("How do I find a book?"), a: msg("Open the library and choose your board, darja and subject, or use the site search. If a title is not there yet, it may be added as the library grows.") },
    ],
  },
  {
    id: "courses", title: msg("Courses and learning"),
    items: [
      { q: msg("How do the courses work?"), a: msg("A course is a set of lessons from an academy, each with a video or reading, notes, a quiz and sometimes an assignment. You can follow your progress from the learning page.") },
      { q: msg("Can I ask questions?"), a: msg("Yes. Each lesson has a place for questions and answers, and you can keep personal notes beside the lesson.") },
      { q: msg("Is there a certificate?"), a: msg("Courses can issue a certificate of completion. It records that you finished that course; it is not a board qualification or an ijazah.") },
      { q: msg("Can I study at my own pace?"), a: msg("Yes. Lessons are available once you enrol, and you can return to them whenever you wish.") },
    ],
  },
  {
    id: "payments", title: msg("Plans and payments"),
    items: [
      { q: msg("What does Premium include?"), a: msg("Premium unlocks the books and notes marked Premium for as long as your plan lasts. Free books remain free.") },
      { q: msg("How do I pay?"), a: msg("By bank transfer, JazzCash or Easypaisa. After paying you upload your proof of payment and we verify it.") },
      { q: msg("How long does verification take?"), a: msg("Each payment is checked by a person, so it is not instant. Your payments page shows its status.") },
      { q: msg("What if my payment is rejected?"), a: msg("The page tells you why, and you can submit corrected proof.") },
    ],
  },
  {
    id: "academies", title: msg("For teachers and academies"),
    items: [
      { q: msg("Can my academy teach on the platform?"), a: msg("Yes. You can register your academy, publish courses and manage lessons, quizzes and assignments.") },
      { q: msg("Do academies need approval?"), a: msg("Yes. A new academy is submitted for review and can publish courses once it is approved.") },
      { q: msg("Who owns the course content?"), a: msg("Academies publish their own lessons and are responsible for them.") },
    ],
  },
  {
    id: "account", title: msg("Your account"),
    items: [
      { q: msg("Do I need an account to browse?"), a: msg("No. The library and course pages can be browsed without one, and free books can be read online without signing in. You need an account to download, enrol, take notes or buy a plan.") },
      { q: msg("Which languages does the site support?"), a: msg("The site can be switched between English, Urdu and Arabic, and every page follows your choice. Titles and descriptions entered by academies and publishers, such as course and book names, stay in the language they were written in.") },
    ],
  },
];

export const HOW_STEPS: Array<{ n: string; title: string; text: string; points: string[] }> = [
  { n: "1", title: msg("Choose what to study"), text: msg("Start with a course topic, or open the library to choose the board whose syllabus you follow and the darja you are in. Each year lists its subjects."), points: [msg("Boards are listed with the years they cover."), msg("A darja without content yet is marked, not hidden.")] },
  { n: "2", title: msg("Find the books for each subject"), text: msg("Open a subject to see the books and notes filed under it. Every book shows its access level and, where available, its cover and author."), points: [msg("Free titles open right away, with no account needed."), msg("Premium titles unlock with a plan.")] },
  { n: "3", title: msg("Study with a course"), text: msg("Courses from academies follow the books lesson by lesson. Each lesson has notes, a quiz and a place to ask questions."), points: [msg("Progress is saved as you go."), msg("Notes and questions stay with the lesson.")] },
  { n: "4", title: msg("Practise and complete"), text: msg("Quizzes check understanding and assignments give a teacher something to review. Completing a course can earn a certificate."), points: [msg("A certificate records completion of that course."), msg("Its code can be verified by anyone.")] },
];
