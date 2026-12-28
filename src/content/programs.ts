import { msg } from "@/lib/i18n/format";
import type { PhotoKey } from "./banners";

/**
 * Course topics: the kinds of course online Islamic academies teach, from the first Qur'an lesson to the full Aalim programme.
 * The list follows what established online academies offer (a Qur'an hifz and nazra track, an Aalim track, short courses for
 * children and short courses on worship and manners). The durations, class lengths and ages are typical figures, not promises:
 * every academy that publishes on Ilm Academy sets its own, and the pages say so. Nothing here is a price, a rating or a count.
 */
export type ProgramCategory = "quran" | "alim" | "faith" | "life";

export const CATEGORIES: Record<ProgramCategory, { name: string; blurb: string; ar: string; mid: string; deep: string }> = {
  quran: { name: msg("The Qur'an"), blurb: msg("Learn to read it, recite it correctly, memorise it and understand it."), ar: "القرآن", mid: "#0c6a7a", deep: "#042a33" },
  alim: { name: msg("Aalim and Arabic"), blurb: msg("The long road: the Darse Nizami in a classroom, the bridge into it, and the Arabic that unlocks the books."), ar: "العلم", mid: "#7b2d83", deep: "#2a0f31" },
  faith: { name: msg("Faith and worship"), blurb: msg("Short courses on what a Muslim believes and how worship is done correctly."), ar: "العبادة", mid: "#b02a42", deep: "#3a0b15" },
  life: { name: msg("Life and character"), blurb: msg("Manners, daily life and the poetry of love for the Prophet."), ar: "الأخلاق", mid: "#9a5a00", deep: "#341d00" },
};
export const CATEGORY_ORDER: ProgramCategory[] = ["quran", "alim", "faith", "life"];

export type Program = {
  slug: string;
  cat: ProgramCategory;
  /** The Arabic word set large on the poster. */
  ar: string;
  name: string;
  blurb: string;
  /** Background photograph of the poster, from the credited set in banners.ts. */
  photo: PhotoKey;
  /** object-position of that photograph inside the poster. */
  pos: string;
  /** Suited to children, so it also appears under the "For children" filter. */
  kids: boolean;
  /** Taught for women, or stated as open to women, so it also appears under the "For women" filter. Left out when not. */
  women?: boolean;
  duration: string;
  session: string;
  who: string;
  topics: [string, string, string, string];
};

export const PROGRAMS: Program[] = [
  // The Qur'an
  { slug: "qaida-and-nazra", cat: "quran", ar: "القاعدة", name: msg("Qaida and Nazra"), photo: "bukhara", pos: "30% 40%", kids: true,
    blurb: msg("Learn the Arabic letters and their sounds, then read the Qur'an from the page with a teacher correcting you as you go."),
    duration: msg("At your own pace"), session: msg("30 minutes"), who: msg("Any age"),
    topics: [msg("Letters and their sounds"), msg("Joining letters into words"), msg("Short and long vowels"), msg("Reading the Qur'an by sight")] },
  { slug: "quran-hifz", cat: "quran", ar: "الحفظ", name: msg("Qur'an Hifz"), photo: "quran1697", pos: "50% 55%", kids: true,
    blurb: msg("Memorise the Qur'an with a daily routine of a new lesson, recent revision and old revision, with a teacher who listens to every recitation."),
    duration: msg("At your own pace"), session: msg("1 hour"), who: msg("Any age"),
    topics: [msg("Sabaq: the new lesson"), msg("Sabqi: recent revision"), msg("Manzil: revising the old"), msg("Tajweed while you memorise")] },
  { slug: "tajweed", cat: "quran", ar: "التجويد", name: msg("Tajweed"), photo: "mamluk", pos: "62% 48%", kids: false,
    blurb: msg("Recite with the rules of tajweed: where each letter comes from, how long to hold a vowel and when sounds merge or hide."),
    duration: msg("Set by the academy"), session: msg("30 to 60 minutes"), who: msg("Readers of the Qur'an"),
    topics: [msg("Points of articulation"), msg("Rules of noon and meem sakinah"), msg("Madd: lengthening a sound"), msg("Stopping and starting")] },
  { slug: "tafseer", cat: "quran", ar: "التفسير", name: msg("Tafseer and Translation"), photo: "tafsir", pos: "40% 52%", kids: false,
    blurb: msg("Read the Qur'an with its meaning: the translation, the reasons for revelation and the explanation of the classical scholars."),
    duration: msg("Set by the academy"), session: msg("30 to 60 minutes"), who: msg("Teens and adults"),
    topics: [msg("Word-by-word translation"), msg("Reasons for revelation"), msg("Explanation from the classical tafsirs"), msg("Lessons for daily life")] },
  { slug: "quran-for-women", cat: "quran", ar: "التلاوة", name: msg("Qur'an for Women"), photo: "bukhara", pos: "72% 50%", kids: false, women: true,
    blurb: msg("A Qur'an class for women: read from the page, recite with tajweed and revise what you have memorised, at a pace that suits you."),
    duration: msg("At your own pace"), session: msg("30 to 60 minutes"), who: msg("Women 15 and up"),
    topics: [msg("Letters and their sounds"), msg("Reading the Qur'an by sight"), msg("Points of articulation"), msg("Manzil: revising the old")] },

  // Aalim and Arabic
  { slug: "aalim", cat: "alim", ar: "العالم", name: msg("Aalim"), photo: "ulughBeg", pos: "68% 55%", kids: false, women: true,
    blurb: msg("The Darse Nizami as a classroom programme: Qur'an, hadith, fiqh, Arabic grammar and the rational sciences, taught in order."),
    duration: msg("8 years, or 6 after intermediate"), session: msg("2 hours"), who: msg("Men and women after matric or intermediate"),
    topics: [msg("Qur'an translation and tafsir"), msg("Hadith and fiqh"), msg("Sarf, nahw and Arabic literature"), msg("Logic, rhetoric and inheritance")] },
  { slug: "pre-aalim", cat: "alim", ar: "التمهيد", name: msg("Pre-Aalim"), photo: "sherDor", pos: "55% 45%", kids: false,
    blurb: msg("A six-month bridge for students who want to start the Darse Nizami: grammar, vocabulary and simple Arabic conversation first."),
    duration: msg("6 months"), session: msg("2 hours"), who: msg("After middle school"),
    topics: [msg("Nahw: how a sentence is built"), msg("Sarf: how words change"), msg("Lessons from the Qur'an"), msg("Vocabulary and conversation")] },
  { slug: "forty-hadith", cat: "alim", ar: "الحديث", name: msg("Forty Hadith"), photo: "safavid", pos: "50% 50%", kids: true,
    blurb: msg("Memorise forty short hadith with their meaning, one at a time, and learn how to quote them correctly."),
    duration: msg("2 months"), session: msg("30 minutes"), who: msg("Children 10 and up"),
    topics: [msg("Short, well-known hadith"), msg("Arabic text and meaning"), msg("Memorising with revision"), msg("Manners of narrating hadith")] },
  { slug: "arabic-for-the-quran", cat: "alim", ar: "العربية", name: msg("Arabic for the Qur'an"), photo: "wazirKhan", pos: "50% 60%", kids: false,
    blurb: msg("Learn enough Arabic to follow what you recite: common words, verb patterns and the grammar behind them."),
    duration: msg("Set by the academy"), session: msg("30 to 60 minutes"), who: msg("Teens and adults"),
    topics: [msg("The Qur'an's most frequent words"), msg("Verb patterns"), msg("Simple sentence grammar"), msg("Reading short passages")] },

  // Faith and worship
  { slug: "salah", cat: "faith", ar: "الصلاة", name: msg("Salah for Children"), photo: "badshahiEvening", pos: "50% 34%", kids: true,
    blurb: msg("Learn to pray correctly: the washing, the movements, what to say in each position and what breaks the prayer."),
    duration: msg("1 month"), session: msg("30 minutes"), who: msg("Children 7 to 14"),
    topics: [msg("Wudu, step by step"), msg("Standing, bowing and prostrating"), msg("What to recite and when"), msg("What breaks the prayer")] },
  { slug: "islamic-beliefs", cat: "faith", ar: "العقائد", name: msg("Islamic Beliefs"), photo: "badshahiArch", pos: "52% 42%", kids: false,
    blurb: msg("The core beliefs every Muslim should know, explained simply: Allah, the angels, the books, the prophets, the last day and destiny."),
    duration: msg("1 month"), session: msg("30 minutes"), who: msg("Ages 14 and up"),
    topics: [msg("Belief in Allah"), msg("Angels and revealed books"), msg("Prophethood"), msg("The last day and destiny")] },
  { slug: "umrah-rulings", cat: "faith", ar: "العمرة", name: msg("Umrah Rulings"), photo: "sherDor", pos: "70% 30%", kids: false,
    blurb: msg("Prepare for Umrah before you travel: the intention, ihram, tawaf, sa'i and the rulings on common mistakes, with a teacher to answer questions."),
    duration: msg("1 month"), session: msg("30 minutes"), who: msg("Ages 15 and up"),
    topics: [msg("Intention and ihram"), msg("Tawaf of the Kaaba"), msg("Sa'i between Safa and Marwa"), msg("Trimming the hair and common mistakes")] },
  { slug: "taharah", cat: "faith", ar: "الطهارة", name: msg("Taharah for Children"), photo: "ulughBeg", pos: "30% 60%", kids: true,
    blurb: msg("Cleanliness in Islam, taught simply: wudu, ghusl, tayammum and keeping clothes and places clean for prayer."),
    duration: msg("1 month"), session: msg("30 minutes"), who: msg("Children 10 and up"),
    topics: [msg("Wudu and what breaks it"), msg("Ghusl when it is needed"), msg("Tayammum"), msg("Clean clothes and clean places")] },

  // Life and character
  { slug: "essentials-of-islam", cat: "life", ar: "الدين", name: msg("Essentials of Islam"), photo: "quran1697", pos: "20% 50%", kids: true,
    blurb: msg("A four-month overview of what a Muslim needs to know: belief, prayer, fasting, character and stories from the Qur'an."),
    duration: msg("4 months"), session: msg("30 minutes"), who: msg("Children 10 and up"),
    topics: [msg("Faith and the five pillars"), msg("Prayer and fasting"), msg("Stories of the prophets"), msg("Everyday etiquette")] },
  { slug: "everyday-manners", cat: "life", ar: "الآداب", name: msg("Everyday Manners"), photo: "tafsir", pos: "75% 40%", kids: true,
    blurb: msg("Manners from the Sunnah for every day: eating, greeting, speaking, visiting and treating parents, neighbours and teachers well."),
    duration: msg("Set by the academy"), session: msg("30 minutes"), who: msg("Children 10 and up"),
    topics: [msg("Manners of eating and drinking"), msg("Greeting and speaking"), msg("Parents, neighbours and teachers"), msg("Sleeping, dressing and travelling")] },
  { slug: "islamic-life-for-women", cat: "life", ar: "الحياة", name: msg("Islamic Life for Women"), photo: "badshahiArch", pos: "50% 70%", kids: false, women: true,
    blurb: msg("A class for women on daily religious life: worship, modesty, rights in the family and the rulings women ask about."),
    duration: msg("1 month"), session: msg("30 minutes"), who: msg("Women 15 and up"),
    topics: [msg("Prayer and fasting rulings"), msg("Modesty and dress"), msg("Rights in the family"), msg("Questions women ask")] },
  { slug: "naat-and-poetry", cat: "life", ar: "النعت", name: msg("Naat and Poetry"), photo: "wazirKhan", pos: "40% 40%", kids: false,
    blurb: msg("Learn to read naat with correct pronunciation and meaning, and to appreciate the verses written in praise of the Prophet."),
    duration: msg("1 month"), session: msg("30 minutes"), who: msg("Ages 15 and up"),
    topics: [msg("Reading verses with correct pronunciation"), msg("The meaning of each line"), msg("The life of the poet"), msg("Manners of recital")] },
];

export const programBySlug = (slug: string) => PROGRAMS.find((p) => p.slug === slug);
export const programsIn = (cat: ProgramCategory) => PROGRAMS.filter((p) => p.cat === cat);

/** The filter tabs of the home shelf. "kids" and "women" are flags, not categories, so they cut across all four. */
export type ShelfTab = "all" | ProgramCategory | "kids" | "women";
export const SHELF_TABS: ShelfTab[] = ["all", "quran", "alim", "faith", "life", "kids", "women"];
/** The extra tabs a course appears under besides its category. */
export const flagTabs = (p: Program): ShelfTab[] => [...(p.kids ? ["kids" as const] : []), ...(p.women ? ["women" as const] : [])];
export const inTab = (p: Program, tab: ShelfTab) => tab === "all" || p.cat === tab || flagTabs(p).includes(tab);
