import { GROUP_MAX, REFUND_WINDOW, TRIAL } from "./fees";

/**
 * The lines that take turns in the home page hero, one title with one short description. The first is the page's real heading and its quick
 * answer, so it is what a search engine, a screen reader and a visitor with reduced motion all get. The others each speak to one kind of
 * visitor and use the words that visitor would type into a search box. Every claim is one the audience, course and fee pages already make.
 *
 * `ms` is how long the line stays: a little longer for the lines with more to read.
 */
export type HeroLine = { id: string; title: string; text: string; ms: number };

export const HERO_LINES: HeroLine[] = [
  {
    id: "live-teacher",
    title: "Learn the Quran online with a live teacher",
    text: `Lessons are one-to-one or in a group of ${GROUP_MAX}, with a male or a female teacher, at a time that suits your family. We teach children and adults in the USA, the UK, Canada, Australia and Europe.`,
    ms: 9000,
  },
  {
    id: "kids",
    title: "Online Quran classes for kids",
    text: "Children begin with the Arabic letters, then read aloud to a teacher who listens to every line. Younger ones are welcome too, if they can follow a lesson. Thirty-minute lessons, and a short written note for parents after each one.",
    ms: 7500,
  },
  {
    id: "adults",
    title: "Online Quran classes for adults",
    text: "Start from the letters, or pick up where you stopped years ago. Lessons are one-to-one and private, and the teacher listens and corrects as you read.",
    ms: 7000,
  },
  {
    id: "tajweed",
    title: "Learn Tajweed online, one-to-one",
    text: "Learn where each letter is spoken from and how it should sound, so your recitation is correct and clear. Tajweed begins once your reading is steady, with live correction.",
    ms: 7500,
  },
  {
    id: "hifz",
    title: "Online Hifz classes with a live teacher",
    text: "A daily routine of a new lesson, recent revision and old revision, recited to a teacher who follows every verse. Open to children from age 7, and adults are welcome.",
    ms: 7500,
  },
  {
    id: "sisters",
    title: "Female Quran teachers for women and girls",
    text: `Women and girls are always offered a female teacher at no extra charge, one-to-one or in a small women-only group of ${GROUP_MAX}. A lesson is moved with 12 hours' notice.`,
    ms: 7500,
  },
  {
    id: "new-muslims",
    title: "Islam for new Muslims, in plain English",
    text: "Learn how to pray, how to make wudu and the basic beliefs, one step at a time and without pressure. Choose a male or a female teacher, and change whenever you like.",
    ms: 7500,
  },
  {
    id: "trial",
    title: `Book a free ${TRIAL.minutes}-minute Quran lesson`,
    text: `Meet the teacher, read or recite, and leave with a plan for the first month. No card, no setup fee, no contract, and a refund within ${REFUND_WINDOW} of your first payment.`,
    ms: 8500,
  },
];
