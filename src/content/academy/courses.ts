/**
 * The academy's courses. One page each, and each page answers one search: what the course is, who it suits, what a lesson looks like
 * and how long it usually takes. Durations are typical ranges, said as such on the page, never promises.
 *
 * Kept from the platform's course topics: Qaida and Nazra, Hifz, Tajweed, Tafseer, Arabic for the Qur'an, Forty Hadith, Salah,
 * Taharah, Islamic Beliefs, Umrah Rulings, Essentials of Islam, Everyday Manners, Islamic Life for Women (Qur'an for Women became the
 * sisters' learning path). Added: Noorani Qaida, Islam for New Muslims, Daily Duas, Arabic Language, Seerah.
 * Hidden for now (still in programs.ts): Aalim, Pre-Aalim, Naat and Poetry.
 *
 * Nothing on these pages names a school of thought or a curriculum. The academy explains that to families who ask.
 */
import type { PhotoKey } from "@/content/banners";

export type GroupId = "reading" | "memorizing" | "understanding" | "faith";

export const GROUPS: Record<GroupId, { name: string; blurb: string }> = {
  reading: { name: "Learn to read the Quran", blurb: "From the letters to fluent, correct recitation." },
  memorizing: { name: "Memorize", blurb: "The Quran, the prophetic hadith and the duas you say every day." },
  understanding: { name: "Understand", blurb: "Meaning, language and the life of the Prophet, peace be upon him." },
  faith: { name: "Faith and daily practice", blurb: "Prayer, purity, belief and manners, taught so they can be done correctly." },
};
export const GROUP_ORDER: GroupId[] = ["reading", "memorizing", "understanding", "faith"];

/** The three groups a course can be for. A course carries any mix: all three, one of them, or two. */
export type Audience = "kids" | "men" | "women";
export const AUDIENCE_ORDER: Audience[] = ["kids", "men", "women"];
export const AUDIENCE_LABEL: Record<Audience, string> = { kids: "Kids", men: "Men", women: "Women" };

/** The audience in a sentence: "Kids, men and women", "Men and women", "Women only". Empty when none is set. */
export function whoText(who: readonly Audience[]): string {
  const have = AUDIENCE_ORDER.filter((a) => who.includes(a));
  if (have.length === 0) return "";
  if (have.length === 1) return `${AUDIENCE_LABEL[have[0]]} only`;
  const names = have.map((a, i) => (i === 0 ? AUDIENCE_LABEL[a] : AUDIENCE_LABEL[a].toLowerCase()));
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The order a course usually runs in, shown as numbered steps on its page. The teacher can change the order after hearing the student. */
export type CourseSteps = { eyebrow: string; title: string; lead: string; items: { h: string; p: string }[] };

export type Course = {
  slug: string;
  group: GroupId;
  /** Short name for menus and cards. */
  name: string;
  /** The search this page answers, as a person would type it. Kept here so nobody adds a second page for the same search. */
  intent: string;
  title: string;
  seoTitle: string;
  description: string;
  /** The direct answer, shown under the heading and read aloud by voice assistants. */
  answer: string;
  /** One Arabic word, set large on the course card. */
  ar: string;
  /** Who the course is for: any mix of Kids, Men and Women, shown as small tags on the card. Empty on a dashboard course until the owner ticks one. */
  who: Audience[];
  level: string;
  suits: string[];
  work: string[];
  lesson: string;
  time: string;
  faq: { q: string; a: string }[];
  next: string[];
  /**
   * Set only on a course added in the dashboard (see modules/academy-platform/site-page.ts): the built-in courses take their poster from
   * POSTERS in posters.ts. A dashboard course may also leave who it is for, level, suits, lesson, time or the Arabic word empty,
   * and its page then simply leaves that part out instead of showing something invented.
   */
  poster?: { photo: PhotoKey; pos: string; line: string };
  /**
   * A short, scannable version of `time` for the strip at the top of the page: a typical range, never a promise. Optional, so a
   * course added in the dashboard simply leaves it out.
   */
  typical?: string;
  /** The usual order of the lessons, for the few courses where the order is part of what the student wants to know. Optional. */
  steps?: CourseSteps;
  /** Priced in the advanced band on the fees page. */
  advanced?: boolean;
  kids?: boolean;
  adults?: boolean;
  sisters?: boolean;
  newMuslims?: boolean;
};

export const COURSES: Course[] = [
  {
    slug: "noorani-qaida", group: "reading", name: "Noorani Qaida", ar: "القاعدة", kids: true, adults: true, sisters: true, newMuslims: true,
    intent: "noorani qaida online",
    title: "Noorani Qaida online",
    seoTitle: "Noorani Qaida Online: Learn the Arabic Letters with a Live Teacher",
    description: "Live Noorani Qaida lessons online, one-to-one or in a small group. Start from the letters and finish able to read the Quran. Free trial class.",
    answer: "Noorani Qaida is the short first book that teaches the Arabic letters, their sounds and how they join into words. Here it is taught live, one-to-one or in a small group, and it ends when the student can read Quran text slowly and correctly.",
    who: ["kids", "men", "women"], level: "No Arabic needed",
    suits: [
      "A child who has never seen Arabic script, or who has been reading from memory instead of from the page.",
      "An adult who always meant to learn and is embarrassed to ask someone in the family.",
      "A new Muslim who wants to read the Quran in Arabic, not only in translation.",
    ],
    work: [
      "The 28 letters, one at a time, with the sound coming from the right place in the mouth",
      "Short vowels, then long vowels",
      "Sukoon, tanween and shaddah",
      "Joining letters into words, and reading a full line without stopping to spell it out",
      "Reading the same page aloud until the teacher has nothing left to correct",
    ],
    lesson: "The teacher shares the page on screen and the student reads a line. Every wrong sound gets stopped and repeated on the spot, usually three or four times, until the mouth has it. The last few minutes go to the next small step, and the student leaves with one page to read aloud at home, to a parent if there is one. Children often do best with two shorter lessons than one long one, and the teacher will say so after the trial class.",
    time: "A typical range is three to six months with three or four lessons a week. A child who reads Urdu or English easily tends to be faster, and a student who practices between lessons is faster than any of them. Nobody is moved on to the next page until the current one is clean.",
    typical: "3 to 6 months",
    steps: {
      eyebrow: "The usual order", title: "From the first letter to a full page",
      lead: "Each step is finished before the next begins, so nothing is built on a sound that is still wrong.",
      items: [
        { h: "The letters", p: "The 28 letters, one at a time, each sound made in the right place in the mouth." },
        { h: "Short and long vowels", p: "Short vowels first, then the long ones." },
        { h: "Sukoon, tanween and shaddah", p: "The signs that change how a letter is read." },
        { h: "Joining into words", p: "Letters joined into words, then a full line read without stopping to spell it out." },
        { h: "A clean page", p: "The same page read aloud until the teacher has nothing left to correct. After that the student is ready for Quran reading." },
      ],
    },
    faq: [
      { q: "My child is 4. Is that too young?", a: "Some four-year-olds manage a few letters, but most are ready at five or six. The trial class will show quickly whether to start now or wait a few months. There is no pressure either way." },
      { q: "Do I need to know Arabic to sit in and help?", a: "No. The teacher tells you what to listen for, and you do not need to read Arabic yourself to hear that your child is repeating the same sound three times." },
      { q: "What is the difference between Noorani Qaida and Nazra?", a: "Noorani Qaida teaches the letters, the vowels and how they join into words. Nazra is reading the Quran itself from the page. Qaida comes first, because a student who skips it tends to stumble over the same sounds for years. Once a student reads a full line of Qaida without spelling it out, the teacher moves them on to the Quran." },
      { q: "How long does it take to learn Noorani Qaida online?", a: "Most students finish in three to six months at three or four lessons a week. A child who already reads Urdu or English easily is often quicker, and practice between lessons counts for more than the length of the lesson. The teacher does not move to the next page until the current one is clean, so the pace is set by the student and not by the calendar." },
      { q: "Can an adult learn Noorani Qaida online?", a: "Yes. Lessons are one-to-one, so nobody else hears you read, and adults can practice on their own between lessons. Many adults are reading short words after a few weeks of regular lessons, though that depends on how often you practice. Embarrassment is the usual reason people wait years to start, and the teacher is used to it." },
      { q: "Do we need to buy a Noorani Qaida book?", a: "Not to begin. The teacher shares the page on screen, so the student reads from it without a copy. A printed book still helps, because the student can practice away from the screen and a parent can follow along. The teacher can tell you which edition matches the lessons." },
      { q: "What do students learn after Noorani Qaida?", a: "Reading the Quran itself, called Nazra, usually from the beginning or from the short surahs near the end. Tajweed follows once the student reads without spelling words out. Many families also add a short Daily Duas lesson as a lighter second class." },
    ],
    next: ["quran-reading", "tajweed"],
  },
  {
    slug: "quran-reading", group: "reading", name: "Quran Reading (Nazra)", ar: "التلاوة", kids: true, adults: true, sisters: true, newMuslims: true,
    intent: "learn to read quran online",
    title: "Learn to read the Quran online",
    seoTitle: "Learn to Read the Quran Online: Nazra Classes with a Live Teacher",
    description: "Nazra classes online: read the Quran from the page with a live teacher who corrects you as you go. One-to-one or small group. Free trial class.",
    answer: "Nazra means reading the Quran from the page. Once a student can read the letters, a teacher takes them through the Quran line by line, correcting pronunciation as they go, until they can recite on their own.",
    who: ["kids", "men", "women"], level: "Can read the Arabic letters",
    suits: [
      "A student who has finished Noorani Qaida or an equivalent and is ready for the Quran itself.",
      "An adult who can read some Arabic but stumbles, and wants a teacher to listen.",
      "A family that wants the child reading the Quran by Ramadan.",
    ],
    work: [
      "Reading from the start of the Quran, or from the short surahs near the end if the student prefers to begin there",
      "Stopping and starting at the right place",
      "Pace and rhythm, so recitation does not sound like spelling",
      "A first look at the common rules of tajweed, introduced only when a mistake shows the need for one",
      "Finishing a juz, then the next",
    ],
    lesson: "The student reads, the teacher listens and marks the mistakes. After the reading, the two go back over the places that went wrong, slowly. Most lessons end with the next section chosen and a line or two to practice. For a child, a parent in the room for the first few weeks helps more than any app.",
    time: "Completing the whole Quran in nazra usually takes between one and two years at three or four lessons a week, but that varies a great deal with the age of the student and how much they read between lessons. Many families set a goal, such as one juz a month, and the teacher paces to it.",
    typical: "1 to 2 years for the whole Quran",
    steps: {
      eyebrow: "The usual order", title: "What a stretch of lessons looks like",
      lead: "The routine is the same from the first lesson to the last, and only the place in the Quran moves on.",
      items: [
        { h: "Choose where to begin", p: "At the start of the Quran, or at the short surahs near the end if the student prefers." },
        { h: "Read a section aloud", p: "The student reads and the teacher listens, marking each mistake as it happens." },
        { h: "Go back over the mistakes", p: "The places that went wrong are read again, slowly, until they come out right." },
        { h: "Rules when they are needed", p: "A first look at tajweed, introduced only when a mistake shows the need for one." },
        { h: "Finish a juz, then the next", p: "Each lesson ends with the next section chosen and a line or two to practice at home." },
      ],
    },
    faq: [
      { q: "Do we need to finish Noorani Qaida first?", a: "A student needs to read the letters and short vowels comfortably. If you are not sure, book the trial class and the teacher will check by listening to a few lines." },
      { q: "Can an adult start here and skip the basics?", a: "If you can already sound out Arabic, yes. Most adults find that a month of careful reading shows exactly which sounds need work." },
      { q: "What does Nazra mean?", a: "Nazra means reading the Quran by looking at the text, as opposed to reciting from memory. The student reads aloud from the page while a teacher listens and corrects. It is the stage after learning the letters and before either memorizing the Quran or studying tajweed in depth." },
      { q: "How long does it take to finish the Quran with Nazra?", a: "Between one and two years for most students, at three or four lessons a week. The biggest factor is how much the student reads between lessons: a page or two every day gets through the Quran much sooner than reading only in the lesson. You get a written note after every lesson, so you can see where the student is at any time." },
      { q: "Can I learn to read the Quran online with a live teacher?", a: "Yes. The student reads aloud over video, the teacher follows on a shared page and stops each mistake as it happens, which is the part a video course or an app cannot do. For a child it helps to have a parent close enough to keep the device steady and the lesson on track." },
      { q: "My child reads quickly but makes mistakes. Is that normal?", a: "It is common. Children often read fast because they have heard familiar surahs many times, and that hides gaps in the letter sounds. The teacher slows the child down, has them read pages they have not heard before, and goes back to the sounds that fail. The aim is reading that holds up on a page the child has never seen." },
      { q: "Do we need a Quran at home for Nazra lessons?", a: "You can start without one, because the teacher shares the page on screen. A printed Quran is better for practice between lessons, especially for a child, since a phone screen invites other apps. Ask at the trial which copy matches the lessons." },
    ],
    next: ["tajweed", "quran-hifz"],
  },
  {
    slug: "tajweed", group: "reading", name: "Tajweed", ar: "التجويد", kids: true, adults: true, sisters: true, newMuslims: false,
    intent: "learn tajweed online",
    title: "Learn Tajweed online",
    seoTitle: "Learn Tajweed Online: Correct Quran Recitation with a Live Teacher",
    description: "Tajweed lessons online with a live teacher: where letters come from, how long to hold a vowel, when sounds merge. One-to-one or small group.",
    answer: "Tajweed is the set of rules for reciting the Quran correctly: where each letter comes from, how long to hold a vowel and when sounds merge or stay clear. It is learned by reciting to a teacher who corrects you, with the rules as the reason behind each correction.",
    who: ["kids", "men", "women"], level: "Reads the Quran without spelling words out",
    suits: [
      "A student who reads the Quran fluently but was never taught why it is read the way it is.",
      "Someone who leads family prayers and wants the recitation to be right.",
      "A hafiz or a student of hifz who wants the memorized text to be correct, not just remembered.",
    ],
    work: [
      "Makharij: the points in the mouth and throat where each letter is made",
      "Sifat: the qualities that separate letters which sound close",
      "Noon sakinah and meem sakinah, the rules students meet most",
      "Madd, the lengthening of vowels, and its different lengths",
      "Stopping and starting, with the signs that mark them in the text",
    ],
    lesson: "A rule is explained briefly with two or three examples from the Quran, and then the student recites a passage and the teacher stops at every place the rule applies. Students often find the rules easier to remember once they have heard them corrected in their own voice. A lesson usually covers one rule and returns to the previous ones in passing.",
    time: "A first pass through the main rules usually takes between four and eight months, depending on how often the student has lessons and how much they recite between them. The rules are understood quickly. Making them automatic takes much longer, and the teacher will say honestly where a student stands.",
    typical: "4 to 8 months for the main rules",
    steps: {
      eyebrow: "The usual order", title: "The order the rules are taught in",
      lead: "The order follows the mouth, because each rule depends on the one before it. Every lesson returns to earlier rules in passing.",
      items: [
        { h: "Makharij", p: "The points in the mouth and throat where each letter is made." },
        { h: "Sifat", p: "The qualities that separate letters which sound close." },
        { h: "Noon sakinah and meem sakinah", p: "The rules students meet most often in the Quran." },
        { h: "Madd", p: "The lengthening of vowels, and its different lengths." },
        { h: "Stopping and starting", p: "Where to stop and where to begin again, with the signs in the text that mark them." },
      ],
    },
    faq: [
      { q: "Do I have to learn the Arabic terms?", a: "You will hear them, since they are the names of the rules, but the teacher explains each one in English first. Most students pick up the terms without trying." },
      { q: "Can I take Tajweed alongside Hifz?", a: "Yes, and it is a good idea. Many hifz students take one tajweed lesson a week so the memorized portion stays correct." },
      { q: "Is it compulsory to learn tajweed?", a: "Scholars generally separate mistakes that change a letter or the meaning of a word from finer points of refinement. The first kind should be corrected by anyone who recites, and the second is worked on over time. The teacher will tell you honestly where a mistake falls. For a ruling on your own situation, ask a scholar." },
      { q: "How long does it take to learn tajweed?", a: "A first pass through the main rules usually takes four to eight months, depending on how often the student has lessons and how much they recite between them. The rules themselves are understood fairly quickly. Making them automatic in your own recitation takes much longer, and that is where most of the time goes." },
      { q: "Do I need to read the Quran fluently before starting tajweed?", a: "You should be able to read without spelling each word out. A student who is still sounding out letters is better served by Nazra, where the teacher fixes the most common sound mistakes first. The trial lesson settles it: the teacher listens to a few lines and says which course fits." },
      { q: "Can children learn tajweed?", a: "Yes, once they read the Quran fluently. A child learns the sound of a rule by ear more readily than from an explanation, so lessons for children lean on listening to the teacher and repeating. Rules come one at a time, with examples from surahs the child already knows." },
      { q: "Which tajweed rules should I learn first?", a: "The order here follows the mouth. Makharij come first, so each letter is made in the right place, then the qualities that separate similar letters. Next come the rules for noon sakinah and meem sakinah, which appear on almost every line, then madd and the rules for stopping. A rule is taught when the student's own recitation needs it." },
    ],
    next: ["quran-hifz", "tafsir"],
  },
  {
    slug: "quran-hifz", group: "memorizing", name: "Hifz", ar: "الحفظ", kids: true, adults: true, sisters: true, newMuslims: false, advanced: true,
    intent: "quran memorization online",
    title: "Memorize the Quran online",
    seoTitle: "Quran Memorization Online: Hifz Classes with a Live Teacher",
    description: "Hifz classes online: memorize the Quran with a daily routine of new lesson, recent revision and old revision, and a teacher who hears every recitation.",
    answer: "Memorizing the Quran works when it follows a fixed daily routine: a new lesson, a revision of the last few days, and a revision of everything learned before. Online, a teacher hears each of the three, one student at a time.",
    who: ["kids", "men", "women"], level: "Reads the Quran fluently",
    suits: [
      "A child who reads well and whose family can set aside time every day, including weekends.",
      "An adult who wants to memorize part of the Quran, such as the last juz or a favorite surah, without a target of the whole book.",
      "A student returning to hifz after a break who needs the old portion heard again.",
    ],
    work: [
      "Sabaq: the new lesson, a few lines to a page at a time",
      "Sabqi: the lessons of the last several days, said from memory",
      "Manzil: the older portion, revised in a cycle so nothing goes stale",
      "Tajweed while memorizing, so the text goes in correctly the first time",
      "A weekly check on the full portion learned so far",
    ],
    lesson: "The student recites the new lesson, then the recent one, then a section of the old portion, all from memory, while the teacher follows in the text. Mistakes are marked in the order they happen. Between lessons the student is expected to repeat the new lines many times, aloud, and to revise every day without a lesson. A lesson cannot replace that.",
    time: "Pace varies more here than anywhere else, so any figure from a school should be treated carefully. Some students complete the whole Quran in two to three years, others take five or more, and some choose a smaller goal. The teacher sets a daily target after the trial and reviews it every month with the family.",
    typical: "2 to 3 years or longer",
    steps: {
      eyebrow: "Inside a lesson", title: "The three parts of every hifz lesson",
      lead: "Memorizing is a cycle, not a line. Each lesson holds the new portion, the recent one and the old one, in that order.",
      items: [
        { h: "Sabaq, the new lesson", p: "A few lines to a page, repeated aloud many times between lessons." },
        { h: "Sabqi, the recent lessons", p: "The lessons of the last several days, said from memory." },
        { h: "Manzil, the older portion", p: "Revised in a cycle so that nothing goes stale." },
        { h: "A weekly check", p: "The whole portion learned so far is heard once a week." },
      ],
    },
    faq: [
      { q: "How much time does my child need at home?", a: "Plan on an hour or more a day for a student on the full course, split across the morning and the evening. Younger children can start with less. The teacher will give a number you can keep up." },
      { q: "Is online hifz as good as a hifz school?", a: "It is different. A school gives a full day of structure. Online suits a family that wants hifz alongside regular school, and it works when someone at home makes sure the daily revision happens." },
      { q: "How long does it take to memorize the Quran?", a: "Some students finish in two to three years, others take five or more, and some choose a smaller goal such as the last juz. Pace depends on the age of the student, the time they have each day and how well they revise. A school that promises a fixed number of months is guessing. Here the teacher sets a daily target after the trial and reviews it with the family every month." },
      { q: "What is the best age to start hifz?", a: "There is no single best age. Children can begin once they read the Quran fluently, and adults can memorize too. A daily routine the family can keep matters more than the starting age. A child started before reading well tends to memorize mistakes that are hard to undo later." },
      { q: "Can adults memorize the Quran online?", a: "Yes. Adults usually choose a portion, such as the last juz or a favorite surah, and memorize at a pace that fits work and family. Many find that knowing the meaning helps them hold the text. The hard part is daily revision more than the new lesson, and the teacher plans the schedule around that." },
      { q: "What do sabaq, sabqi and manzil mean in hifz?", a: "Sabaq is the new lesson. Sabqi is the revision of the last several days. Manzil is the older portion, revised in a cycle. A student recites all three in a lesson. Teachers treat manzil as the part that cannot be skipped, because old portions fade first when nobody revises them." },
      { q: "Can my child do hifz alongside regular school?", a: "Yes, and many online students do. A common pattern is one lesson before or after school, with revision at home in the morning and evening. Agree the daily slots with the teacher at the trial. In exam weeks the teacher can lighten the new lesson and keep the revision going, so nothing already learned is lost." },
    ],
    next: ["tajweed", "tafsir"],
  },
  {
    slug: "daily-duas", group: "memorizing", name: "Daily Duas", ar: "الدعاء", kids: true, adults: true, sisters: true, newMuslims: true,
    intent: "daily duas for kids to learn",
    title: "Learn the daily duas online",
    seoTitle: "Daily Duas for Kids and Adults: Learn and Memorize Online",
    description: "Learn the duas for waking, eating, travelling and prayer with a live teacher. Correct Arabic, the meaning in English, short lessons. Free trial class.",
    answer: "The daily duas are the short supplications for waking up, eating, entering the home, travelling and many other moments. In this course a teacher helps a student say each one in correct Arabic, understand it, and know when to use it.",
    who: ["kids", "men", "women"], level: "Reading Arabic is helpful but not required",
    suits: [
      "A young child who can already read a little and is ready to learn short phrases with their meaning.",
      "A family that wants the children saying the same duas as the parents, in the same words.",
      "A new Muslim who wants a manageable first list to learn.",
    ],
    work: [
      "Duas before and after eating, sleeping and waking",
      "Duas for entering and leaving the home and the mosque",
      "Duas for travel, rain, illness and difficulty",
      "The meaning of each, in plain English, and the situation it belongs to",
      "A short revision at the start of each lesson, so earlier ones are not lost",
    ],
    lesson: "A lesson adds two or three duas. The teacher says each phrase, the student repeats it, and the teacher explains what it means and when it is said. A few minutes go to the ones learned last time. Parents are encouraged to say the new dua with the child at the right moment during the week, because a dua said at the right time is the one that stays.",
    time: "A set of around twenty common duas takes most students two to three months with a lesson or two a week. It can run alongside a Quran reading course as a lighter second lesson.",
    typical: "2 to 3 months",
    faq: [
      { q: "Where do the duas come from?", a: "They are the supplications reported from the Prophet, peace be upon him, in the authentic collections. The teacher gives the source on request." },
      { q: "Can my child take this with Noorani Qaida?", a: "Yes. Many families add one short duas lesson a week to a reading course." },
      { q: "Which duas should a child learn first?", a: "Start with the ones tied to a moment that happens every day: before and after eating, before sleeping and on waking, entering and leaving the home. A child hears the moment and the words together, so they stay. Duas for travel, rain or illness can wait until the occasion comes up." },
      { q: "How many duas does the course cover?", a: "A set of around twenty common ones, taken two or three at a time. That is why the course usually runs two to three months at a lesson or two a week. A student who wants more can carry on once the first set is secure." },
      { q: "At what age can a child start learning duas?", a: "A child who can follow a lesson can learn short duas by listening and repeating, and we accept children younger than five who can do this. Reading Arabic helps a child hold on to the words, but it is not required. The teacher decides after the trial how many to try in one lesson." },
      { q: "How can I help my child remember the duas at home?", a: "Say the dua together at the moment it belongs to, every day, instead of testing it at the table. One new dua a week is plenty. Let the child say it first sometimes, and praise the effort more than the accuracy. A dua said at the right moment, in the child's own voice, is the one that sticks." },
      { q: "Can adults and new Muslims take the daily duas course?", a: "Yes. A new Muslim gets a short, manageable first list, and adults often use the lessons to correct duas they learned by ear. The format is the same as for children: say it, understand it, know when it is used." },
    ],
    next: ["salah", "essentials-of-islam"],
  },
  {
    slug: "forty-hadith", group: "memorizing", name: "Forty Hadith", ar: "الأربعون", kids: true, adults: true, sisters: true, newMuslims: false,
    intent: "forty hadith course for kids",
    title: "Forty Hadith course",
    seoTitle: "Forty Hadith for Kids and Adults: Memorize with Meaning, Online",
    description: "Memorize forty short hadith with their meaning, one at a time, with a live teacher. Learn how to quote them correctly. Free trial class.",
    answer: "This course takes forty short, well-known hadith one at a time. For each, the student learns the Arabic words, what they mean, the situation they came from, and how to quote them accurately.",
    who: ["kids", "men", "women"], level: "Reads Arabic",
    suits: [
      "A student old enough to read Arabic fluently who is ready to memorize something other than the Quran.",
      "A family working through a project together, one hadith every week or two.",
      "An adult who keeps hearing the same hadith quoted and wants to know the full text.",
    ],
    work: [
      "The Arabic text of each hadith, read, repeated and memorized",
      "The meaning, with a short note on who said it and when",
      "The lesson in it, and how it applies to an ordinary day",
      "How to attribute a hadith without adding to it or leaving a piece out",
      "Revision of the earlier ones at the start of every lesson",
    ],
    lesson: "Each lesson takes one hadith. The teacher reads it, the student repeats it, and the meaning is talked through in English. Then the earlier ones are said from memory. The student leaves with a single hadith to practice, which is usually enough, since short and clear sticks.",
    time: "Forty hadith at one a week takes about nine months. At two a week it is closer to four or five. The teacher sets the pace after seeing how quickly the student memorizes.",
    typical: "4 to 9 months, by weekly pace",
    faq: [
      { q: "Is this a hadith science course?", a: "No. It is a memorization and understanding course for a fixed set of short hadith, not a study of the chains of narration." },
      { q: "Does the student have to memorize the Arabic?", a: "That is the aim, a few words at a time. A student who finds it heavy can learn the meaning first and memorize the Arabic over a longer stretch. The teacher adjusts the pace." },
      { q: "How long does it take to memorize forty hadith?", a: "About nine months at one hadith a week, or four to five months at two a week. The teacher sets the pace after seeing how quickly the student memorizes, and slows down for a hadith that proves difficult. Short and clear sticks better than fast." },
      { q: "What age can a child start learning hadith?", a: "There is no fixed age. A child who reads Arabic comfortably can memorize the text, and a younger child can start by learning the meaning of a few hadith by ear and the Arabic later. The teacher will say after the trial where your child should begin." },
      { q: "Do students learn the meaning, or only the words?", a: "Both. Each lesson covers the Arabic text, the meaning in English, who said it and when, and what it asks of a person on an ordinary day. Words memorized without the meaning tend to fade, so the earlier hadith are revised at the start of every lesson." },
      { q: "How do I know the hadith are authentic?", a: "The course uses short, well-known hadith. For each one the student learns who said it, when, and how to quote it without adding to it or leaving a piece out. If you ask where a particular hadith comes from, the teacher answers from the sources, and says plainly when the question needs a scholar." },
      { q: "Can adults join the forty hadith course?", a: "Yes. The course is open to children, men and women, and the format is the same: one hadith, its meaning, and revision of the earlier ones. Adults often like it because they finally learn the full text of sayings they have heard quoted for years." },
    ],
    next: ["seerah", "everyday-manners"],
  },
  {
    slug: "tafsir", group: "understanding", name: "Tafsir", ar: "التفسير", kids: false, adults: true, sisters: true, newMuslims: false, advanced: true,
    intent: "tafsir classes online",
    title: "Tafsir classes online",
    seoTitle: "Tafsir Classes Online: Understand the Quran with a Live Teacher",
    description: "Tafsir lessons online with a live teacher: the translation, the reasons for revelation and the explanation of the classical scholars.",
    answer: "Tafsir is the explanation of the Quran: what the words mean, why a verse was revealed and what the scholars have said about it. In this course a teacher reads a passage with the student, explains it from the classical commentaries and asks what it means for daily life.",
    who: ["men", "women"], level: "No Arabic needed",
    suits: [
      "A teenager who has finished reading the Quran and wants to know what it says.",
      "An adult who has read translations and still has questions the translation does not answer.",
      "A parent who wants to answer their child's questions from knowledge instead of guessing.",
    ],
    work: [
      "A passage at a time: the Arabic read, then the translation read slowly",
      "The reason for revelation where there is one",
      "The explanation of the classical scholars, put in plain English",
      "Words that carry more than one meaning, and why the translation chose one",
      "A short discussion at the end: what does this ask of me",
    ],
    lesson: "The teacher and the student read a few verses together. The teacher explains word by word where it matters, then gives the meaning as the scholars gave it, and the student asks questions. There is no test. The aim is that the student can open the Quran afterwards and follow a page they could not follow before.",
    time: "This is an open-ended course. Students commonly choose a short surah or a juz to begin with and continue from there. A juz usually takes between two and four months at one lesson a week, but the pace depends on the questions asked, which is as it should be.",
    typical: "2 to 4 months a juz",
    steps: {
      eyebrow: "Inside a lesson", title: "How a passage is taken",
      lead: "Each passage follows the same order, so the student always knows where the lesson is going.",
      items: [
        { h: "Read the passage", p: "A few verses in Arabic, then the translation read slowly." },
        { h: "Why it was revealed", p: "The reason for revelation, where there is one." },
        { h: "What the scholars said", p: "The classical explanation, put in plain English." },
        { h: "Words with more than one meaning", p: "And why the translation chose one of them." },
        { h: "What does this ask of me", p: "A short discussion at the end of the lesson." },
      ],
    },
    faq: [
      { q: "Do I need to know Arabic?", a: "No. The Arabic is read, and the teacher draws attention to a word when it matters, but the lesson is in English." },
      { q: "Which commentaries are used?", a: "The teacher will tell you which ones they use and why when you book a trial. Families who have a preference are welcome to say so." },
      { q: "What is the difference between tafsir and translation?", a: "A translation gives the meaning of the words in another language. Tafsir explains the verse: why it was revealed, how a word is used and what the scholars have said about it. A translation can leave you with questions, and tafsir is where many of them are answered." },
      { q: "Where should a beginner start with tafsir?", a: "With a short surah the student already knows, or the last juz. A short, familiar passage makes the explanation easier to hold. After that, students usually choose a longer surah or the next juz, and the teacher continues from there at the student's pace." },
      { q: "How long does a tafsir course take?", a: "It is open-ended. A juz usually takes two to four months at one lesson a week, but the pace depends on the questions asked, and that is as it should be. A student can carry on for as long as they like, one portion after another." },
      { q: "Who can join the tafsir course?", a: "It is open to men and women, and no Arabic is needed, because the Arabic is read and then explained in English. Each lesson ends with a short discussion of what the passage asks of you, so students who bring a question get more from it." },
      { q: "What if scholars differ on a verse?", a: "The teacher says so, and explains what the different explanations are instead of presenting one as the only view. Where a question goes beyond the lesson, such as a ruling for a personal situation, the teacher says it needs a scholar and does not guess." },
    ],
    next: ["arabic-for-the-quran", "seerah"],
  },
  {
    slug: "arabic-for-the-quran", group: "understanding", name: "Arabic for the Quran", ar: "العربية", kids: false, adults: true, sisters: true, newMuslims: true,
    intent: "learn arabic to understand quran",
    title: "Arabic for understanding the Quran",
    seoTitle: "Learn Arabic to Understand the Quran: Online Classes",
    description: "Learn the Arabic you need to follow what you recite: the most common Quran words, verb patterns and the grammar behind them. Live online lessons.",
    answer: "This course teaches the part of Arabic that appears most often in the Quran: its most frequent words, the way verbs change and how a simple sentence is built. The goal is that a student recognizes what they recite, not that they speak Arabic.",
    who: ["men", "women"], level: "Reads Arabic script",
    suits: [
      "A reader who recites every day and wants to catch the meaning of what they say.",
      "An adult who has tried a vocabulary app and found it did not connect to the Quran.",
      "A parent who wants to follow along as their child recites.",
    ],
    work: [
      "The few hundred words that make up most of the Quran, learned in groups",
      "The common verb patterns and how to recognize them in a verse",
      "Pronouns, prepositions and the small words that join a sentence",
      "Simple sentence grammar, only as much as the next verse needs",
      "Reading short passages and saying what they mean in English",
    ],
    lesson: "Every lesson starts with a handful of words, shown in verses the student already knows. Then the teacher takes a passage and the student works out what it says, with help. Grammar appears when a verse needs it, so the rules arrive with a reason.",
    time: "Students usually notice that they follow common phrases within two to three months of weekly lessons. A broader understanding of the shorter surahs takes about a year. The course does not make anyone fluent in Arabic. The next course does that.",
    typical: "2 to 3 months for common phrases",
    faq: [
      { q: "Is this the same as learning Arabic?", a: "It is a smaller, targeted part of it. If you want to speak and write Arabic as well, the Arabic Language course is the one to take." },
      { q: "Will I be able to understand the Quran when I finish?", a: "You will recognize many of the words and common phrases, and follow the meaning of the shorter surahs with a translation beside you. You will not read the whole Quran without help, and no honest course promises that." },
      { q: "How long does it take to understand the Quran in Arabic?", a: "Students usually start to follow common words and phrases within two to three months of weekly lessons. Following the shorter surahs takes about a year. Reading the whole Quran without help takes much longer, and the course says so plainly. Regular lessons and daily recitation make the biggest difference." },
      { q: "How many words do I need to know to follow the Quran?", a: "Commonly cited figures say that a few hundred of the most frequent words make up most of the text, which is why the course starts with vocabulary and brings in grammar only when a verse needs it. Each lesson starts with a handful of words shown in verses the student already knows." },
      { q: "Do I need to know the Arabic alphabet first?", a: "You need to read Arabic script comfortably, even if slowly. A student who cannot yet read it should start with Noorani Qaida, which usually takes a few months. The teacher checks at the trial by listening to a few lines and says which course to begin with." },
      { q: "Is Quranic Arabic different from modern Arabic?", a: "They are close relatives. The Quran is in classical Arabic, the older form that Modern Standard Arabic grew from. They share the alphabet, most of the grammar and much of the vocabulary, but some words have changed meaning, and the Quran uses patterns that are rare in the news. This course works from the Quran's own verses. The Arabic Language course teaches the modern language." },
      { q: "Can an app teach me Arabic for the Quran?", a: "An app is a good way to build vocabulary, but it cannot hear you or explain why a verse is put together the way it is. A teacher can show the same word in surahs you already recite, and check that you have understood it, which an app does not do." },
    ],
    next: ["arabic-language", "tafsir"],
  },
  {
    slug: "arabic-language", group: "understanding", name: "Arabic Language", ar: "اللغة", kids: true, adults: true, sisters: true, newMuslims: true, advanced: true,
    intent: "learn arabic online",
    title: "Learn Arabic online",
    seoTitle: "Learn Arabic Online: Modern Standard Arabic with a Live Teacher",
    description: "Modern Standard Arabic lessons online for children and adults: reading, writing, listening and speaking with a live teacher. Free trial class.",
    answer: "This course teaches Modern Standard Arabic, the Arabic of books, news and formal speech, which is also the base for reading classical and Quranic Arabic. Lessons cover reading, writing, listening and speaking with a live teacher.",
    who: ["kids", "men", "women"], level: "Complete beginner to intermediate",
    suits: [
      "An adult who wants to speak and read Arabic, not only recite.",
      "A teenager who would like the language as a school subject or for travel.",
      "A family where the parents want to learn alongside the children.",
    ],
    work: [
      "The alphabet and the sounds, if the student is starting from nothing",
      "Everyday vocabulary, grouped by topic",
      "Sentence building: nouns, verbs and how they agree",
      "Listening and speaking practice in every lesson, with the teacher speaking mostly in Arabic once the student can follow",
      "Reading short texts and writing short paragraphs",
    ],
    lesson: "Beginners spend the first lessons on sounds and script. After that, a lesson moves between a short new topic, speaking practice and a reading or writing task. The teacher uses English to explain a point and Arabic for everything else, as soon as the student can follow it.",
    time: "Language learning is slow and the honest answer depends on how often the student practices. Many adults reach a comfortable basic level in a year with two or three lessons a week and some daily work between. Children usually need longer and enjoy it more with games.",
    typical: "About a year to a basic level",
    faq: [
      { q: "Which dialect do you teach?", a: "Modern Standard Arabic. It is understood across the Arab world, but it is not what people speak at home. If you want a particular dialect, tell us at the trial and we will say whether we can offer it." },
      { q: "Can children take this course?", a: "From about age 8, if the child reads English comfortably. A younger child usually does better learning to read the Quran first and starting Arabic later." },
      { q: "How long does it take to learn Arabic online?", a: "Many adults reach a comfortable basic level in about a year with two or three lessons a week and some daily work in between. Children usually need longer and learn best with games and short tasks. Nobody can promise a date, because the main factor is how often the student practices." },
      { q: "Is Arabic hard for English speakers to learn?", a: "It takes patience. The script and a few sounds need some weeks of practice. The grammar is regular once you see the patterns, and the patterns repeat. The bigger gap is vocabulary, since few Arabic words look like English ones, so steady daily practice matters more than long lessons." },
      { q: "Do I need to know the Arabic alphabet before starting?", a: "No. A complete beginner starts with the sounds and the script in the first lessons. A student who already reads the Quran can skip ahead, because they know the letters and sounds, and the teacher begins with vocabulary." },
      { q: "What is the difference between Modern Standard Arabic and Quranic Arabic?", a: "Modern Standard Arabic is the Arabic of books, news and formal speech. Quranic Arabic is the classical form it descends from. Someone who learns Modern Standard Arabic will recognize the grammar and much of the vocabulary in the Quran, though some words have changed meaning. If the Quran is your only goal, Arabic for the Quran is the shorter route." },
      { q: "Can a parent and child learn Arabic together?", a: "Yes. They can join the same group lesson, which holds at most four students, or take separate one-to-one lessons. Which suits better depends on the child's age and the gap in level, and the teacher will say after the trial." },
    ],
    next: ["tafsir", "seerah"],
  },
  {
    slug: "seerah", group: "understanding", name: "Seerah", ar: "السيرة", kids: false, adults: true, sisters: true, newMuslims: true,
    intent: "seerah course online",
    title: "Seerah course online",
    seoTitle: "Seerah Course Online: The Life of the Prophet with a Live Teacher",
    description: "Study the life of the Prophet, peace be upon him, in live online lessons: his early life, the revelation, Makkah, Madinah and his character.",
    answer: "The seerah is the life of the Prophet Muhammad, peace be upon him. This course follows it in order, from his birth to his death, with a teacher who tells the story from the early sources and draws out what it means for a Muslim today.",
    who: ["men", "women"], level: "No prior study needed",
    suits: [
      "A teenager who knows a few stories and would like the whole of it, in order.",
      "A new Muslim who wants to know the person Muslims follow.",
      "A parent who wants to answer their child's questions without looking them up.",
    ],
    work: [
      "The Prophet's family, birth and early life",
      "The first revelation and the years in Makkah",
      "The migration to Madinah and the first community",
      "The major events, including the battles, treaties and the farewell pilgrimage",
      "His character and his dealings with family, neighbors and opponents",
    ],
    lesson: "The teacher tells one part of the story at a time, in order, with the Quranic verses and hadith that bear on it. The student is asked questions, and is expected to ask them. The lesson ends with one thing taken from the events that the student can apply that week.",
    time: "Covering the whole seerah properly takes about eight to twelve months at one lesson a week. Many students prefer to take it in two halves: Makkah first, then Madinah.",
    typical: "8 to 12 months",
    faq: [
      { q: "Can adults learn it in a small group?", a: "Yes. A small group of adults works well for this course, as discussion is part of the lesson. Ask about group times at the trial." },
      { q: "Is it a lecture or a conversation?", a: "A conversation. The teacher tells the part of the story for the lesson, then asks questions and takes the student's. A student who prefers to listen can do that too." },
      { q: "Where should I start learning the seerah?", a: "At the beginning: the Prophet's family and birth, then the first revelation. Starting in order is easier than starting with the famous events, because each one makes more sense when you know what came before. The course follows this order, from his birth to his death." },
      { q: "How long does it take to study the seerah?", a: "Covering it properly takes about eight to twelve months at one lesson a week. Many students prefer to take it in two halves, Makkah first and then Madinah, so there is a natural place to pause." },
      { q: "Which sources does the seerah course use?", a: "The story is told from the early sources, with the Quranic verses and hadith that bear on each event. When accounts differ, or a report is weak, the teacher says so instead of smoothing it over." },
      { q: "Is the seerah course suitable for children?", a: "The course is taught to men and women, since it follows a story full of names, places and dates. A child does better with Essentials of Islam, which has short stories of the prophets and is taken a little at a time." },
      { q: "What is the difference between seerah and hadith?", a: "Hadith are reports of what the Prophet said, did or approved. The seerah is the connected story of his life, built from those reports and from other early accounts. In this course hadith are used as evidence inside the story, so a student hears both what happened and where we know it from." },
    ],
    next: ["forty-hadith", "tafsir"],
  },
  {
    slug: "salah", group: "faith", name: "Learn to Pray (Salah)", ar: "الصلاة", kids: true, adults: true, sisters: true, newMuslims: true,
    intent: "teach me how to pray salah online",
    title: "Learn how to pray (Salah)",
    seoTitle: "Learn How to Pray Salah: Step-by-Step Lessons Online",
    description: "Learn to pray correctly with a live teacher: wudu, the movements, what to say in each position and what breaks the prayer. For children and adults.",
    answer: "This course teaches the five daily prayers step by step: the washing before them, the standing, bowing and prostration, what is said in each position, and what spoils the prayer. A teacher watches the student pray on camera and corrects what needs it.",
    who: ["kids", "men", "women"], level: "No Arabic needed to begin",
    suits: [
      "A child who is about to start praying and wants to do it properly from the first day.",
      "A new Muslim who has seen others pray and wants to be sure of every step.",
      "An adult who prays but was never formally taught and has doubts about some of it.",
    ],
    work: [
      "Wudu, in order, including what breaks it",
      "The movements of the prayer and where the hands, eyes and feet go",
      "What is recited in each position, in Arabic with the meaning, learned one part at a time",
      "How the prayer differs among fajr, dhuhr, asr, maghrib and isha",
      "What to do if you forget or make a mistake in the prayer",
    ],
    lesson: "The teacher explains one part, shows it, and then the student does it on camera while the teacher watches. For a child, a parent can stand nearby. Words are learned a few lines at a time and practiced during the real prayers of the week. A lesson ends with a short revision of the earlier parts.",
    time: "Most students learn the full prayer in four to eight weeks with two lessons a week. Learning it well takes longer, because the recitation is practiced in the actual prayers and not only in the lesson.",
    typical: "4 to 8 weeks",
    faq: [
      { q: "Does the teacher need to see me pray?", a: "Yes, that is the main method: the student prays on camera and the teacher corrects what needs it. A parent can sit in, and a girl or woman can ask for a female teacher. A student who feels shy can start with the steps and the words and pray on camera when ready." },
      { q: "Do you teach the words of the prayer in Arabic?", a: "Yes, one part at a time, with the meaning in English. A student who cannot read Arabic yet learns by listening and repeating, and can take Noorani Qaida alongside." },
      { q: "How long does it take to learn how to pray?", a: "Most students learn the full prayer in four to eight weeks with two lessons a week. Learning it well takes longer, because the recitation is practiced in the real prayers of the week and not only in the lesson. The teacher tells you honestly when a student is ready to pray without help." },
      { q: "Can a new Muslim learn to pray online?", a: "Yes. The teacher starts with the shortest version you can do correctly, shows each movement, and teaches the words a few at a time. You do not need to read Arabic to begin. The Islam for New Muslims course covers prayer alongside the basic beliefs." },
      { q: "At what age should a child start learning to pray?", a: "There is no minimum age for starting lessons. Many families begin around seven, following the guidance to teach children to pray at that age, and a younger child who wants to copy a parent can start with wudu and the movements. A parent can sit in on any lesson." },
      { q: "What if I forget a part of the prayer or make a mistake?", a: "The course covers what to do when you forget a part or make a mistake, and the cases where a prayer must be repeated. The teacher goes through the common situations with examples, and says plainly when a particular case needs a scholar's answer." },
      { q: "Should I take the wudu course before learning to pray?", a: "Not necessarily. The prayer course teaches wudu in order, along with what breaks it. The Wudu and Purity course goes further into ghusl, tayammum and what counts as clean, and a month of weekly lessons covers it, so families often take it alongside or after the prayer course." },
    ],
    next: ["taharah", "daily-duas"],
  },
  {
    slug: "taharah", group: "faith", name: "Wudu and Purity (Taharah)", ar: "الطهارة", kids: true, adults: true, sisters: true, newMuslims: true,
    intent: "learn wudu and ghusl",
    title: "Wudu, ghusl and purification",
    seoTitle: "Learn Wudu, Ghusl and Tayammum: Purification Lessons Online",
    description: "Clear lessons on wudu, ghusl, tayammum and keeping clothes and places clean for prayer, with a live teacher. For children and adults.",
    answer: "Taharah means purification. This short course teaches wudu, ghusl and tayammum, what makes each necessary, and how to keep your clothes and your prayer space clean enough to pray.",
    who: ["kids", "men", "women"], level: "No Arabic needed",
    suits: [
      "A child approaching the age of obligation, whose parents want these things explained clearly and in the right order.",
      "A new Muslim who is not sure when ghusl is required.",
      "Anyone who has wondered whether their wudu is valid and never had someone to ask.",
    ],
    work: [
      "Wudu: each step, in order, and what breaks it",
      "Ghusl: when it is required and how it is done",
      "Tayammum: when water cannot be used",
      "What counts as clean and unclean, in clothes, bodies and places",
      "Common situations: travel, illness, cold weather, a long flight",
    ],
    lesson: "The teacher goes through one topic with examples from real life, such as a long drive or a school day. The student repeats it back in their own words, and the teacher answers questions on cases the family has run into. This is a course where questions are the lesson.",
    time: "A month of weekly lessons covers the course. Families often follow it with the Learn to Pray course.",
    typical: "About a month",
    faq: [
      { q: "Is this course for girls and women too?", a: "Yes. Sisters can request a female teacher, and the lesson covers the rulings that apply to women specifically." },
      { q: "How long does the course take?", a: "About a month of weekly lessons. A family that needs it quickly, for example before a trip, can ask for two lessons a week." },
      { q: "What is the difference between wudu and ghusl?", a: "Wudu is the washing of the face, arms and feet and the wiping of the head, done before prayer. Ghusl is washing the whole body, and it is required after certain events, such as janabah, and for women at the end of menstruation or postnatal bleeding. The course explains each case and how it is done." },
      { q: "What breaks wudu?", a: "Using the toilet, passing wind, deep sleep and losing consciousness break wudu. A few other cases are treated differently by different scholars, so the teacher goes through them in the lesson and tells you when a case needs a scholar's answer. When wudu breaks, you make it again before praying." },
      { q: "When can I use tayammum instead of wudu?", a: "When water cannot be found, or cannot be used without harm, such as during an illness. The course goes through the common situations, including travel and illness, so a student knows what applies and how tayammum is done." },
      { q: "At what age should children learn wudu?", a: "A child can learn the steps early by copying a parent. The detailed rulings, such as when ghusl becomes necessary, matter closer to puberty, and that is when a class helps most. Parents of a child approaching that age often find it easier to have a teacher explain it clearly and in the right order." },
      { q: "Does the course cover keeping clothes and the prayer space clean?", a: "Yes. Part of the course covers what counts as clean and unclean in clothes, bodies and places, and the everyday cases that raise doubt, such as a long drive or a school day." },
    ],
    next: ["salah", "islamic-studies-for-women"],
  },
  {
    slug: "islamic-beliefs", group: "faith", name: "Islamic Beliefs", ar: "العقائد", kids: false, adults: true, sisters: true, newMuslims: true,
    intent: "basic islamic beliefs course",
    title: "Islamic beliefs course",
    seoTitle: "Islamic Beliefs Course Online: What Every Muslim Should Know",
    description: "A short course on the core beliefs of Islam: Allah, the angels, the books, the prophets, the last day and destiny. Live lessons, explained simply.",
    answer: "This course covers the six articles of faith in Islam: belief in Allah, the angels, the revealed books, the prophets, the last day and destiny. Each one is explained in plain terms, with the verses and hadith it rests on.",
    who: ["men", "women"], level: "No prior study needed",
    suits: [
      "A teenager whose questions about faith are getting harder than a parent can answer in the car.",
      "A new Muslim who wants the foundations before the details.",
      "An adult who has practiced for years and never sat down with the basics.",
    ],
    work: [
      "Belief in Allah: who He is, His names, and what worship means",
      "Angels and what the sources say of them",
      "The books and the prophets, and why Muslims believe in all of them",
      "The last day: death, the grave, resurrection and judgment",
      "Destiny and free will, in a way a teenager can follow",
    ],
    lesson: "A lesson takes one topic. The teacher states it, gives the verses and hadith, and takes questions, including the difficult ones. Students are encouraged to bring the hardest question they have. A short summary closes every lesson.",
    time: "The course runs for about four to six weeks at one lesson a week. It can continue as a longer discussion class if the group wants it.",
    typical: "4 to 6 weeks",
    faq: [
      { q: "Do you take hard questions from teenagers?", a: "Yes, and the teacher would rather hear them in a lesson than leave them to the internet. If an answer needs a scholar, the teacher says so." },
      { q: "Can an adult who is new to Islam take it?", a: "Yes. It is pitched at teenagers but works for an adult beginner. If you are not sure where to start, Islam for New Muslims is the gentler first course." },
      { q: "What is the difference between the pillars of Islam and the articles of faith?", a: "The five pillars are actions: the testimony of faith, prayer, zakah, fasting and Hajj. The six articles of faith are beliefs: in Allah, the angels, the books, the prophets, the last day and destiny. This course covers the second list in depth. Essentials of Islam covers both at an introductory level." },
      { q: "How long is the Islamic beliefs course?", a: "About four to six weeks at one lesson a week. It can carry on as a longer discussion class if the group wants it. Each lesson takes one topic, gives the verses and hadith behind it, and closes with a short summary." },
      { q: "Does the course answer doubts about faith?", a: "Students bring questions such as why bad things happen, whether destiny cancels free will, or how to answer a classmate. The teacher answers from the Quran and hadith, takes the question seriously, and says plainly when it needs a scholar." },
      { q: "Do I need to read Arabic for this course?", a: "No. The course is taught in English. The verses and hadith are read in Arabic and then explained, but a student does not need to read them." },
      { q: "Is the beliefs course for Muslims only?", a: "It is written for Muslims, but anyone who wants to understand what Muslims believe is welcome to ask in the trial class. No one is pressed to change anything." },
    ],
    next: ["essentials-of-islam", "seerah"],
  },
  {
    slug: "essentials-of-islam", group: "faith", name: "Essentials of Islam", ar: "الدين", kids: true, adults: true, sisters: true, newMuslims: true,
    intent: "islamic studies for kids online",
    title: "Islamic studies for kids and beginners",
    seoTitle: "Islamic Studies for Kids Online: Essentials of Islam, Live Classes",
    description: "A four-month overview of what a Muslim needs to know: belief, prayer, fasting, character and stories of the prophets. Live online classes.",
    answer: "Essentials of Islam is a four-month overview for children and beginners: belief, the five pillars, prayer and fasting, the stories of the prophets and everyday manners. It is the broad first course before any of the others.",
    who: ["kids", "men", "women"], level: "No prior study needed",
    suits: [
      "A child raised in a Muslim home who has picked things up here and there and has gaps.",
      "A family that wants one weekly class to build on over the school year.",
      "A beginner of any age who wants the whole outline first.",
    ],
    work: [
      "Faith and the five pillars, each in its own lesson",
      "Prayer and fasting, enough to do both correctly",
      "Stories of the prophets, told and then discussed",
      "Everyday etiquette: greetings, eating, speaking and visiting",
      "A short review of everything covered, at the end",
    ],
    lesson: "Lessons are conversation, a story, a few questions and a small thing to try during the week. Younger children are asked to draw or retell instead of write. The teacher keeps a note of what each child has covered so no topic is repeated.",
    time: "Four months at one or two lessons a week. Many students carry on with a reading or memorization course afterwards.",
    typical: "About 4 months",
    faq: [
      { q: "How is this different from the Islamic Beliefs course?", a: "Essentials is broad and meant for younger students or beginners. Islamic Beliefs goes deeper into one area and is for older students and adults." },
      { q: "Can a child who has not started to read the Quran take it?", a: "Yes. The course is taught in English and needs no Arabic reading. It fits next to Noorani Qaida for a child who is learning to read." },
      { q: "Who is Essentials of Islam for?", a: "Children, and beginners of any age. A child who can follow a story and answer a few questions is ready, and we accept children younger than five who can follow a lesson. An older beginner can take the same course, and the teacher adjusts the lesson to the student." },
      { q: "What are the five pillars of Islam?", a: "The testimony of faith, prayer, zakah, fasting in Ramadan and pilgrimage to Makkah for those who are able. In this course each pillar has its own lesson, taught in plain language with examples a child can follow." },
      { q: "Does my child need to be able to write?", a: "No. Younger children are asked to draw or retell a story instead of writing. The teacher keeps a note of what each child has covered, so no topic is repeated." },
      { q: "Can brothers and sisters take Essentials of Islam together?", a: "Yes, in a group lesson of at most four students or one-to-one. Where several children from one family learn with us, a sibling discount applies to each additional child. The Fees page has the details." },
      { q: "What should my child take after Essentials of Islam?", a: "A common next step is a reading or memorization course, such as Noorani Qaida or Daily Duas, and Learn to Pray if the child is about to start praying. The teacher suggests a next step at the end of the four months." },
    ],
    next: ["salah", "islamic-beliefs"],
  },
  {
    slug: "islam-for-new-muslims", group: "faith", name: "Islam for New Muslims", ar: "الإسلام", kids: false, adults: true, sisters: true, newMuslims: true,
    intent: "classes for new muslims",
    title: "Classes for new Muslims",
    seoTitle: "Classes for New Muslims: Learn Islam at Your Own Pace, Online",
    description: "A calm, private course for new Muslims: how to pray, what to read first, and answers to the questions you do not want to ask in public.",
    answer: "This course is for people who have recently become Muslim, or are about to. It goes at the student's pace, starts with prayer and the basic beliefs, and leaves room for the questions that come up when your life is changing.",
    who: ["men", "women"], level: "No prior knowledge assumed",
    suits: [
      "Someone who said the shahada recently and is not sure what to do next.",
      "Someone who is still deciding and wants to ask questions without being pushed.",
      "A spouse or family member who wants to learn alongside a new Muslim.",
    ],
    work: [
      "How to pray, step by step, starting with the shortest version you can do correctly",
      "The basic beliefs of Islam, in plain language",
      "Which parts of the Quran to read first, and in what language",
      "What to expect at Ramadan, Friday prayers and a first mosque visit",
      "Telling family and friends, if that is on your mind",
    ],
    lesson: "The first lesson is mostly listening. The teacher asks what you want to know and what is worrying you, and plans from there. After that, each lesson takes one thing, such as the prayer, a pillar or a question you brought, and goes slowly. Nothing is rushed, and there is no pressure to change anything before you are ready.",
    time: "There is no set length. Most people take a lesson a week for two or three months, then add a reading course if they want to learn Arabic. You choose when to carry on and when to pause.",
    typical: "No set length",
    faq: [
      { q: "Can I request a teacher of the same gender?", a: "Yes. Tell us at the trial and we will arrange it." },
      { q: "Do I have to be Muslim already?", a: "No. If you are still finding out, you are welcome to ask questions in the trial class." },
      { q: "What should a new Muslim learn first?", a: "Prayer comes first, in the shortest form you can do correctly, then the basic beliefs, then which parts of the Quran to read. Trying to learn everything at once tires people out, so the course takes one thing a lesson and goes slowly." },
      { q: "Do I have to learn Arabic as a new Muslim?", a: "Prayer is said in Arabic, so the words are learned a little at a time, starting with the shortest. The teacher says them slowly and you repeat. Beyond the prayer, your learning can be in English, and reading Arabic can come later if you want it." },
      { q: "Is the course private?", a: "Lessons are one-to-one, and the Privacy page explains how details are handled. Who you tell about your decision, and when, is for you to choose, and the course includes time to talk it through if you want it. The lesson link goes to the email address you book with, so you can use one that only you read." },
      { q: "How much does the course cost?", a: "The trial lesson is free and needs no card. After that, fees are monthly and there is no contract, so you can stop at any time. The Fees page lists the price in your currency." },
      { q: "Can I bring questions that are not on the plan?", a: "Yes. The first lesson is mostly listening, and after that a lesson takes the question you brought or the next topic, whichever matters more to you. There is no test and no pressure to change anything before you are ready." },
    ],
    next: ["noorani-qaida", "salah"],
  },
  {
    slug: "everyday-manners", group: "faith", name: "Everyday Manners", ar: "الآداب", kids: true, adults: false, sisters: false, newMuslims: false,
    intent: "islamic manners and etiquette for kids",
    title: "Islamic manners and etiquette for children",
    seoTitle: "Islamic Manners and Etiquette for Kids: Online Lessons",
    description: "Manners from the Sunnah for every day: eating, greeting, speaking, visiting and treating parents, neighbors and teachers well. Live lessons for children.",
    answer: "This course teaches children the manners of the Sunnah for the ordinary parts of the day: eating and drinking, greeting, speaking, visiting, and how to treat parents, neighbors and teachers.",
    who: ["kids"], level: "No prior study needed",
    suits: [
      "Children aged eight and up who would benefit from a weekly class where the content is practical.",
      "Families who want the children to hear it from someone besides their parents.",
    ],
    work: [
      "Manners of eating and drinking",
      "Greeting and speaking, including how to disagree politely",
      "Behavior toward parents, neighbors and teachers",
      "Manners of the mosque and of visiting someone's home",
      "Sleeping, dressing and traveling",
    ],
    lesson: "The teacher tells a short account from the life of the Prophet, peace be upon him, or from the companions, then asks the child what they would do in a similar situation. Each lesson ends with something small to try that week, and the next lesson starts with how it went.",
    time: "The course takes around three months at a lesson a week. It combines well with Essentials of Islam.",
    typical: "About 3 months",
    faq: [
      { q: "Is the course religious or cultural?", a: "It is built on the Quran and hadith. Where families differ by culture, the teacher keeps to what the sources say and leaves custom to the family." },
      { q: "Can a parent sit in?", a: "Yes, in any lesson. Some parents join a few so the manners are practiced at home too." },
      { q: "Who is the manners course for?", a: "It is taught to children. A child who can follow a short story and answer a question about it is ready, and the teacher will say after the trial class whether to start now or wait. A parent can sit in on any lesson." },
      { q: "What do children learn in Islamic manners classes?", a: "Manners of eating and drinking, greeting and speaking (including how to disagree politely), behavior toward parents, neighbors and teachers, manners of the mosque and of visiting someone's home, and sleeping, dressing and traveling. Each is taken from the Quran and the Sunnah, not from custom." },
      { q: "How long is the manners course?", a: "Around three months at one lesson a week. It combines well with Essentials of Islam for a child who wants more than one class a week." },
      { q: "How do you teach manners without lecturing a child?", a: "Each lesson begins with a short account from the life of the Prophet, peace be upon him, or from the companions, and then asks what the child would do in a similar situation. The lesson ends with one small thing to try that week, and the next lesson starts with how it went." },
      { q: "Should my child start with Manners or Essentials of Islam?", a: "Essentials gives the broad outline of belief, prayer and character. Manners is narrower and practical. A child who needs the outline should start with Essentials, and one who already has the basics can start with Manners. Taking both, one after the other, works well." },
    ],
    next: ["essentials-of-islam", "forty-hadith"],
  },
  {
    slug: "islamic-studies-for-women", group: "faith", name: "Islamic Studies for Women", ar: "الحياة", kids: false, adults: true, sisters: true, newMuslims: false,
    intent: "islamic classes for women online",
    title: "Islamic studies for women",
    seoTitle: "Islamic Classes for Women Online: Taught by Female Teachers",
    description: "Islamic classes for women, taught by female teachers: worship, modesty, family rights and the rulings women ask about. Live lessons.",
    answer: "This is a course for women on daily religious life: prayer and fasting rulings, modesty, family rights and the questions women commonly ask. It is taught by a female teacher.",
    who: ["women"], level: "No prior study needed",
    suits: [
      "A woman who has questions she would rather ask another woman.",
      "A young woman about to marry or move out, who wants the rulings explained.",
      "A mother who wants to learn alongside her daughter.",
    ],
    work: [
      "Prayer and fasting rulings specific to women",
      "Modesty and dress, and what the sources say",
      "Rights and duties in marriage and the family",
      "Pregnancy, childbirth and the rulings on them",
      "Questions the student brings",
    ],
    lesson: "The teacher begins with one topic and the evidence for it. Then the time is open. This is a course where a student can ask what she has never been able to ask, and where the teacher will say plainly when an answer needs a scholar.",
    time: "The course runs for about two to three months at a lesson a week, and many students continue in an open class after that.",
    typical: "2 to 3 months",
    faq: [
      { q: "Is the teacher always a woman?", a: "Yes, in this course. We are open to groups of women and to private lessons." },
      { q: "Can a mother and daughter take it together?", a: "Yes, if the daughter is 15 or over. The teacher will say beforehand which lessons suit a younger student." },
      { q: "What topics does Islamic studies for women cover?", a: "Prayer and fasting rulings specific to women, modesty and dress, rights and duties in marriage and the family, pregnancy and childbirth, and the questions the student brings. The teacher gives the evidence for each topic, and the time after that is open for questions." },
      { q: "Can I ask questions I am embarrassed to ask?", a: "That is much of the reason the course exists. A woman teaches it, lessons can be one-to-one so nobody else hears, and the teacher answers plainly. When an answer needs a scholar, the teacher says so and does not guess." },
      { q: "How long is the Islamic studies course for women?", a: "About two to three months at one lesson a week. Many students continue in an open class afterwards, where the topics come from the students' own questions." },
      { q: "Is this course only for married women?", a: "No. Rights and duties in marriage and the family are one topic among several, next to prayer, fasting, modesty and the questions a student brings. It suits a woman of any age who has questions." },
      { q: "Is the course one-to-one or in a group?", a: "Both are possible. Some women prefer a private lesson, and others like a small group of women, where one student's question helps the rest. A group has at most four students. Say which you would like when you book." },
    ],
    next: ["taharah", "quran-reading"],
  },
  {
    slug: "umrah-rulings", group: "faith", name: "Umrah Rulings", ar: "العمرة", kids: false, adults: true, sisters: true, newMuslims: false,
    intent: "umrah course online",
    title: "Umrah course: rulings and preparation",
    seoTitle: "Umrah Course Online: Rulings and Preparation Before You Travel",
    description: "Prepare for Umrah before you travel: the intention, ihram, tawaf, sa'i and the rulings on common mistakes, with a teacher to answer questions.",
    answer: "This short course teaches the steps of Umrah in order: the intention and ihram, tawaf of the Kaaba, sa'i between Safa and Marwa, and trimming or shaving the hair. It also covers the mistakes pilgrims commonly make, so you know them before you go.",
    who: ["men", "women"], level: "No prior study needed",
    suits: [
      "Someone who has booked Umrah and wants to arrive prepared.",
      "A family traveling together, who would like to go through it as a group.",
      "A pilgrim who went before and was never sure they did it correctly.",
    ],
    work: [
      "The intention and ihram: what is allowed and what is not",
      "Tawaf: how to count the rounds, where to start and what to say",
      "Sa'i between Safa and Marwa",
      "Trimming or shaving the hair, and leaving ihram",
      "Common mistakes, and the cases that call for a scholar",
    ],
    lesson: "Each lesson takes one stage of Umrah. The teacher explains the steps and the duas, and shows the route on a diagram. Students bring their own situation, such as traveling with elderly parents, and the lesson goes through what applies.",
    time: "Most people take four lessons over a month before they travel. A single lesson is possible if time is short, and the teacher will say what it can cover.",
    typical: "4 lessons over a month",
    faq: [
      { q: "Does the course cover Hajj?", a: "Not yet. It is on our list for later. For Hajj you should also speak to your travel group's scholar." },
      { q: "Can I take it if I am leaving soon?", a: "Yes. A single lesson is possible if time is short, and the teacher will say what it can cover. Tell us your travel date when you book the trial." },
      { q: "What are the steps of Umrah in order?", a: "You enter ihram and make the intention at the miqat, perform tawaf of the Kaaba, pray two rak'ahs after it, complete seven trips of sa'i between Safa and Marwa, then trim or shave your hair to leave ihram. The course takes one stage a lesson, and explains which steps are essential and which are recommended." },
      { q: "How long does Umrah take?", a: "The rites themselves commonly take a few hours, depending on the crowds and on how easily a person walks. Tawaf and sa'i are the longest parts. Add the time to reach the miqat and enter ihram. A pilgrim traveling with elderly parents should allow more time, and the course helps you plan for it." },
      { q: "What mistakes do pilgrims commonly make during Umrah?", a: "Miscounting the rounds of tawaf, losing the starting line in a crowd, doing something ihram forbids, such as using scented products after making the intention, and leaving ihram before the sa'i is finished. The course goes through each so you can recognize it, and flags the cases that need a scholar." },
      { q: "How far ahead of my trip should I take the Umrah course?", a: "Most people take four lessons over the month before they travel, which leaves time to practice the duas and ask questions as they come up. If you are leaving sooner, a single lesson is possible, and the teacher will say what it can cover." },
      { q: "Is the Umrah course for women too?", a: "Yes. Women are offered a female teacher, and you can ask about anything that applies to you during ihram, tawaf and sa'i. A family traveling together can take the course in a small group, or each person can have a one-to-one lesson." },
    ],
    next: ["salah", "taharah"],
  },
];

export const courseBySlug = (slug: string) => COURSES.find((c) => c.slug === slug);
export const coursesIn = (g: GroupId) => COURSES.filter((c) => c.group === g);
