// Plain-language glossary of the terms a student of the classical sciences meets. General knowledge; nothing here depends on a board.
import { msg } from "@/lib/i18n/format";

export type Term = { slug: string; en: string; ar: string; def: string };
export type TermGroup = { id: string; title: string; terms: Term[] };

export const GLOSSARY: TermGroup[] = [
  {
    id: "books", title: msg("Books and texts"),
    terms: [
      { slug: "matn", en: "Matn", ar: "متن", def: msg("The short base text of a classical work, often written to be memorised and then explained by a teacher.") },
      { slug: "sharh", en: "Sharh", ar: "شرح", def: msg("A commentary that explains a matn line by line, giving reasons and examples.") },
      { slug: "hashiya", en: "Hashiya", ar: "حاشية", def: msg("A marginal note on a sharh. It clarifies difficult points, raises objections and answers them.") },
      { slug: "mukhtasar", en: "Mukhtasar", ar: "مختصر", def: msg("An abridgement: a condensed version of a larger work, kept short enough to study or memorise.") },
      { slug: "kitab", en: "Kitab", ar: "كتاب", def: msg("A book. In the madrasa the word usually means a set text read under a teacher, not a book read alone.") },
      { slug: "fihrist", en: "Fihrist", ar: "فهرس", def: msg("The table of contents or index of a book, which lists its chapters and where to find them.") },
    ],
  },
  {
    id: "study", title: msg("The course of study"),
    terms: [
      { slug: "darja", en: "Darja", ar: "درجة", def: msg("A grade or year of the madrasa course. The Darse Nizami is arranged in eight darajat.") },
      { slug: "darse-nizami", en: "Darse Nizami", ar: "درس نظامي", def: msg("The eight-year course of Islamic sciences taught in South Asian madrasas, named after Mulla Nizamuddin of Lucknow, who shaped it in the eighteenth century.") },
      { slug: "daura-e-hadith", en: "Daura-e-Hadith", ar: "دورة الحديث", def: msg("The final year, in which the student reads the six canonical collections of hadith under a teacher.") },
      { slug: "dars", en: "Dars", ar: "درس", def: msg("A lesson or lecture. A dars is usually a teacher reading a text aloud and explaining it.") },
      { slug: "mudarris", en: "Mudarris", ar: "مدرّس", def: msg("A teacher of the classical sciences in a madrasa.") },
      { slug: "muqaddimah", en: "Muqaddimah", ar: "مقدمة", def: msg("The introduction to a book, where the author states the purpose and scope of the work.") },
      { slug: "ijazah", en: "Ijazah", ar: "إجازة", def: msg("A teacher's licence allowing a student to transmit a text or teach a science, usually naming the chain of teachers before them.") },
      { slug: "sanad", en: "Sanad", ar: "سند", def: msg("A chain of teachers that links a student back to the author of a text or to an earlier authority.") },
    ],
  },
  {
    id: "language", title: msg("Arabic language"),
    terms: [
      { slug: "irab", en: "I'rab", ar: "إعراب", def: msg("The case endings of Arabic words and the rules that explain why they change. It is the central concern of nahw.") },
      { slug: "wazn", en: "Wazn", ar: "وزن", def: msg("The pattern, or measure, into which a root is cast to form a word. Sarf teaches the patterns and what each one means.") },
      { slug: "jumla", en: "Jumla", ar: "جملة", def: msg("A sentence. Nahw divides sentences into nominal and verbal kinds and explains how each is built.") },
    ],
  },
  {
    id: "law", title: msg("Law and sources"),
    terms: [
      { slug: "madhhab", en: "Madhhab", ar: "مذهب", def: msg("A school of jurisprudence, such as the Hanafi school, that follows a consistent method for deriving rulings.") },
      { slug: "dalil", en: "Dalil", ar: "دليل", def: msg("Evidence: the verse, hadith, consensus or analogy from which a ruling is drawn.") },
      { slug: "ijma", en: "Ijma", ar: "إجماع", def: msg("Consensus: the agreement of the qualified scholars of an age on a ruling, which jurists treat as a source of law.") },
      { slug: "ijtihad", en: "Ijtihad", ar: "اجتهاد", def: msg("The effort of a qualified jurist to derive a ruling from the sources when no explicit text settles the matter.") },
      { slug: "taqlid", en: "Taqlid", ar: "تقليد", def: msg("Following the ruling of a qualified jurist or school without asking for the evidence each time.") },
      { slug: "fatwa", en: "Fatwa", ar: "فتوى", def: msg("A reasoned legal opinion given by a qualified mufti in answer to a question.") },
      { slug: "isnad", en: "Isnad", ar: "إسناد", def: msg("The chain of narrators through which a hadith reaches us. Hadith scholars judge a report partly by its isnad.") },
    ],
  },
];

export const TERM_COUNT = GLOSSARY.reduce((n, g) => n + g.terms.length, 0);
