// Starting outlines for a new course: module and lesson titles only, no lesson text, no copied material. An academy picks one,
// gets a draft course with the modules and lessons already in place, then renames, deletes and fills them in with its own teaching.
// The shapes mirror what create_course_from_outline() accepts (migration 35); tests/unit/course-templates.test.ts keeps them inside its limits.

export type OutlineModule = { title: string; lessons: string[] };

export type CourseTemplate = {
  id: string;
  name: string;
  /** One line shown in the list. */
  blurb: string;
  /** Used when the academy leaves the title / web address empty. */
  slug: string;
  summary: string;
  outline: OutlineModule[];
};

const mod = (title: string, ...lessons: string[]): OutlineModule => ({ title, lessons });

// Nawawi's forty hadith are taught by number in most syllabi, so the outline follows the numbering rather than inventing titles.
const hadithRange = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `Hadith ${from + i}`);

export const COURSE_TEMPLATES: CourseTemplate[] = [
  {
    id: "nazra",
    name: "Qaida and Nazra for beginners",
    blurb: "Letters and sounds, joining, reading words, then reading the last juz with a teacher.",
    slug: "qaida-nazra",
    summary: "Learn to read the Qur'an correctly from the first letter: sounds, vowels, joining letters and steady reading practice.",
    outline: [
      mod("Letters and their sounds", "The Arabic letters", "Where each letter is pronounced", "Letters in the beginning, middle and end of a word", "Letters that look alike"),
      mod("Vowels and signs", "Fatha, kasra and damma", "Tanween", "Sukoon", "Shadda", "Long vowels (madd letters)"),
      mod("Joining and reading", "Reading two-letter words", "Reading longer words", "Reading a full line slowly", "Common mistakes and how to fix them"),
      mod("Reading the Qur'an", "Reading the short surahs", "Reading with a steady pace", "Practice reading with the teacher", "Final reading check"),
    ],
  },
  {
    id: "tajweed",
    name: "Tajweed essentials",
    blurb: "The rules of recitation in the usual teaching order, from letter origins to stopping and starting.",
    slug: "tajweed-essentials",
    summary: "The core rules of tajweed taught step by step, with recitation practice after each rule.",
    outline: [
      mod("Introduction", "What tajweed is and why it matters", "Manners of reciting the Qur'an", "Seeking refuge and the Basmala"),
      mod("Letters", "Places of pronunciation (makharij)", "Qualities of the letters (sifat)", "Heavy and light letters", "Practice with the letters"),
      mod("Rules for noon sakin and tanween", "Izhar", "Idgham", "Iqlab", "Ikhfa", "Review and practice"),
      mod("Rules for meem sakin", "Idgham of meem", "Ikhfa of meem", "Izhar of meem", "Review and practice"),
      mod("Madd (lengthening)", "The natural madd", "The connected madd", "The separated madd", "The madd that needs a sukoon", "Review and practice"),
      mod("Stopping and starting", "Stopping signs in the mushaf", "How to stop on a word", "Where to start again", "Final recitation test"),
    ],
  },
  {
    id: "hifz",
    name: "Hifz programme plan",
    blurb: "A working structure for memorisation: placement, the daily routine, revision cycles and tests.",
    slug: "hifz-programme",
    summary: "A structured memorisation programme with a daily routine of new lesson, recent revision and old revision, plus regular tests.",
    outline: [
      mod("Starting out", "Assessing each student's reading before hifz", "Setting the daily target", "How the daily routine works", "Choosing a single printing of the mushaf"),
      mod("New lesson (sabaq)", "How to prepare a new lesson", "Listening and repeating with the teacher", "Fixing the lesson before moving on"),
      mod("Recent revision (sabqi)", "Revising the last few days", "Connecting the lessons together", "Common mistakes in recent revision"),
      mod("Old revision (manzil)", "Planning the revision cycle", "Revising a juz each day", "Keeping a revision log"),
      mod("Tests and progress", "Weekly listening test", "Monthly test", "Similar verses (mutashabihat)", "Completion and sending off"),
    ],
  },
  {
    id: "arabic-grammar",
    name: "Arabic grammar: Sarf and Nahw foundations",
    blurb: "The word forms of sarf, then the sentence rules of nahw, with parsing practice at the end.",
    slug: "arabic-sarf-nahw",
    summary: "The foundations of Arabic word forms (sarf) and sentence grammar (nahw), taught with examples from the Qur'an and short practice sets.",
    outline: [
      mod("Starting points", "The three kinds of word: noun, verb and particle", "What a sentence is", "Reading and writing the grammar terms"),
      mod("Word forms (sarf)", "The root and the pattern", "The past tense", "The present tense", "Command and prohibition", "Verbal nouns", "Plain and extended verb forms"),
      mod("Sentence rules (nahw)", "Nominal sentences", "Verbal sentences", "Nouns in the nominative", "Nouns in the accusative", "Nouns in the genitive", "Possession (idafa)", "Adjectives and the noun they describe"),
      mod("Practice", "Parsing a sentence", "Translating short passages", "Parsing verses of the Qur'an", "Revision test"),
    ],
  },
  {
    id: "fiqh-worship",
    name: "Fiqh of daily worship",
    blurb: "Purification, prayer, fasting, zakat and Hajj, set out so the teacher can add the school's own books.",
    slug: "fiqh-of-worship",
    summary: "The rulings of daily worship, from purification to Hajj, arranged for a teacher to fill in from the school of law the academy follows.",
    outline: [
      mod("Purification", "Water and what makes it fit for use", "Wudu", "Ghusl", "Tayammum", "Impurities and cleaning them"),
      mod("Prayer", "Times of prayer", "Conditions of prayer", "How to pray", "Prayer in congregation", "The Friday prayer", "Prayer when travelling or ill", "Making up missed prayers"),
      mod("Fasting", "What the fast is and who must keep it", "What breaks the fast", "Fasting in Ramadan", "Optional fasts"),
      mod("Zakat and charity", "Who gives and who receives", "What zakat is due on", "Working out the amount"),
      mod("Hajj and Umrah", "The meaning and conditions of Hajj", "The steps of Hajj", "The steps of Umrah"),
    ],
  },
  {
    id: "forty-hadith",
    name: "Forty Hadith study circle",
    blurb: "The forty hadith taken in groups of seven, by number, with an introduction and a review.",
    slug: "forty-hadith",
    summary: "A guided study of the collection of forty hadith, in six groups with a short introduction and a review at the end.",
    outline: [
      mod("Introduction", "The author and why he compiled the collection", "Terms used in studying hadith", "How to memorise and review"),
      mod("Hadith 1 to 7", ...hadithRange(1, 7)),
      mod("Hadith 8 to 14", ...hadithRange(8, 14)),
      mod("Hadith 15 to 21", ...hadithRange(15, 21)),
      mod("Hadith 22 to 28", ...hadithRange(22, 28)),
      mod("Hadith 29 to 35", ...hadithRange(29, 35)),
      mod("Hadith 36 to 42", ...hadithRange(36, 42)),
      mod("Review", "Lessons across the collection", "Memorisation test", "Final review"),
    ],
  },
  {
    id: "seerah",
    name: "Seerah of the Prophet: an overview",
    blurb: "The life of the Prophet in order, from Makkah and the Hijrah to Madinah and the Farewell Hajj.",
    slug: "seerah-overview",
    summary: "A course through the life of the Prophet (peace be upon him) in order, with the lessons each part holds for daily life.",
    outline: [
      mod("Before the message", "Arabia before Islam", "Birth and early life", "Marriage and the years before revelation"),
      mod("Makkah", "The first revelation", "The open call", "Opposition and patience", "Migration to Abyssinia", "The year of sorrow"),
      mod("The Hijrah", "The pledges at Aqaba", "The journey to Madinah", "The first community in Madinah"),
      mod("Madinah", "The battle of Badr", "The battle of Uhud", "The battle of the Trench", "The treaty of Hudaybiyyah", "The opening of Makkah"),
      mod("The final years", "The Farewell Hajj", "The last days", "Lessons from his character"),
    ],
  },
  {
    id: "kids-islamiyat",
    name: "Islamic studies for children",
    blurb: "Beliefs, prayer, manners and the stories of the prophets, in short lessons for ages six to twelve.",
    slug: "islamic-studies-children",
    summary: "Short, friendly lessons for children on belief, prayer, daily supplications, good manners and the stories of the prophets.",
    outline: [
      mod("What we believe", "Allah is One", "The angels", "The books", "The prophets", "The Last Day"),
      mod("Prayer", "Learning to make wudu", "Learning the prayer", "The short surahs we recite", "Praying at home and in the masjid"),
      mod("Daily supplications", "Waking up and going to sleep", "Eating and drinking", "Leaving and entering the house", "Other short supplications"),
      mod("Good manners", "Respecting parents and teachers", "Telling the truth", "Kindness and sharing", "Cleanliness", "Greeting and speaking politely"),
      mod("Stories of the prophets", "Adam and Nuh", "Ibrahim and Ismail", "Musa", "Yusuf", "Isa and Muhammad (peace be upon them)"),
    ],
  },
];

export const templateById = (id: string): CourseTemplate | undefined => COURSE_TEMPLATES.find((t) => t.id === id);
export const lessonCount = (t: CourseTemplate): number => t.outline.reduce((n, m) => n + m.lessons.length, 0);
