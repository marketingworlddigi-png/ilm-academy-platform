/**
 * Questions families ask before booking. Each answer opens with the answer itself, in one or two sentences, because that is the
 * part search engines and AI assistants quote. Nothing here names a school of thought; that conversation happens when a family asks.
 */
import { GROUP_MAX, LESSON_MINUTES, LONGER_LESSON_MINUTES, REFUND, SIBLING_DISCOUNT, TERMS, TERM_REFUND } from "./fees";

export type QA = { q: string; a: string };
export type FaqGroup = { id: string; title: string; items: QA[] };

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "starting", title: "Getting started",
    items: [
      { q: "How does the free trial work?", a: `You book one free ${LESSON_MINUTES}-minute lesson through the form. A teacher meets the student on video, listens to them read or recite, and tells you which course and how many lessons a week would suit them. No card is needed and nothing renews afterwards.` },
      { q: "What do we need for a lesson?", a: "A phone, tablet or computer with a camera and a microphone, a steady internet connection and a quiet corner. For Quran lessons the teacher shares the page on screen, so a student does not need to have a copy, though many families like to." },
      { q: "Which app do you use?", a: "We send a meeting link by email before each lesson. It opens in a browser, so a child does not have to install anything or make an account." },
      { q: "My child has never read Arabic. Where do we start?", a: "With Noorani Qaida, the short book of letters and sounds. It takes most children a few months. Book the trial and the teacher will confirm where your child should begin." },
      { q: "I am an adult beginner and embarrassed. Is that normal?", a: "Very. Many of our students are adults who never had the chance as children. Lessons are one-to-one, so no one else hears you read." },
    ],
  },
  {
    id: "teachers", title: "Teachers",
    items: [
      { q: "Can I choose a male or a female teacher?", a: "Yes. You say which you prefer when you book, and the trial class is with that teacher. Girls and women are always offered a female teacher." },
      { q: "Will my child have the same teacher each time?", a: "Yes, unless you ask for a change. We would rather a child read for someone they know." },
      { q: "How are teachers chosen?", a: "Each teacher reads and recites to us before they teach, teaches a practice lesson, and is checked on how they speak to children. The Teachers page explains it in full." },
      { q: "What if my child does not get on with their teacher?", a: "Tell us and we change the teacher, with no charge and no awkward conversation. A child who dreads the lesson will not learn." },
    ],
  },
  {
    id: "lessons", title: "Lessons and progress",
    items: [
      { q: "How long is a lesson?", a: `A lesson is ${LESSON_MINUTES} minutes, whichever course you take. Where a course needs more time, or you ask for it, a lesson can run to ${LONGER_LESSON_MINUTES} minutes, priced in proportion. A very young child can start with shorter lessons if the teacher thinks that suits them better.` },
      { q: "How many lessons a week do we need?", a: "Three or four for steady progress, two if time is short. Fewer than two is hard, because a week is long enough for a young student to forget what they learned." },
      { q: "Is a group class as good as a one-to-one class?", a: `It is different. In a group of at most ${GROUP_MAX}, each student reads for a shorter part of the lesson, so progress is slower, and the fee is lower. A student who needs more attention does better one-to-one.` },
      { q: "How will I know how my child is doing?", a: "You get a written note after every lesson, a short message each month on progress, and a call when the teacher wants to change the plan." },
      { q: "What if we miss a lesson?", a: "If you tell us at least 12 hours before, we move it to another time. If you miss it without notice, the teacher waits for ten minutes and the lesson is counted." },
    ],
  },
  {
    id: "money", title: "Fees and payment",
    items: [
      { q: "How much do lessons cost?", a: "Fees depend on the number of lessons a week and whether the lesson is one-to-one or in a group. The Fees page lists every price in US dollars, British pounds, Canadian dollars, euros and Australian dollars." },
      { q: "Is there a contract?", a: "No. Fees are monthly and you can stop at any time. A child can also pay for six or twelve months at once at a lower price, and even then the lessons you paid for and did not take are refunded." },
      { q: "Is there a discount for paying six months or a year at once?", a: `Yes, for children. Six months paid at once is ${TERMS[0].percentOff}% off the monthly price and twelve months is ${TERMS[1].percentOff}% off, which is about two months free. You pay once, the price stays the same for the whole term, and nothing renews on its own. We put the plan and the total in writing before you pay.` },
      { q: "Can I get a refund on a six-month or yearly plan?", a: TERM_REFUND },
      { q: "What happens when a six-month or yearly plan ends?", a: "Nothing renews on its own. We write to you a month before the term ends, and you can choose another term, go back to paying monthly, or stop." },
      { q: "Can we pause lessons for Eid, travel or exams on a term plan?", a: `Yes. A six-month plan can be held for up to ${TERMS[0].pauseWeeks} weeks and a yearly plan for up to ${TERMS[1].pauseWeeks} weeks. The term is extended by the same time, so no lessons are lost.` },
      { q: "Is there a discount for brothers and sisters?", a: `Yes: ${SIBLING_DISCOUNT}% off each additional child who learns with us.` },
      { q: "What is the refund policy?", a: `${REFUND.lines[0]} ${REFUND.lines[1]} ${REFUND.lines[3]}` },
      { q: "How do I pay?", a: "We confirm the plan and the price in writing when you enquire. If you decide to carry on after the trial, we send the payment details by email. You can pay by Payoneer or by international bank transfer from your own bank. Write \"Tuition fee\" and the student's name on the payment, then send us the receipt and we confirm it. We do not take PayPal or card payments. You do not pay anything for the trial." },
    ],
  },
  {
    id: "safety", title: "Safety and privacy",
    items: [
      { q: "Is online learning safe for my child?", a: "It can be, if some rules are kept. Teachers use the lesson link only, never a personal account. A parent can sit in on any lesson. Teachers do not message children privately. The Safeguarding page lists every rule." },
      { q: "What do you do with my information?", a: "We use it to book and teach lessons and to send you updates, and nothing else. We do not sell it. The Privacy page lists what we hold and how to ask for it to be removed." },
    ],
  },
];

export const ALL_FAQ: QA[] = FAQ_GROUPS.flatMap((g) => g.items);

/** The short list shown on the home page and in the FAQ schema there. */
const HOME_QUESTIONS = [
  "How does the free trial work?",
  "Can I choose a male or a female teacher?",
  "How much do lessons cost?",
  "Is a group class as good as a one-to-one class?",
  "Is online learning safe for my child?",
  "What is the refund policy?",
];
export const HOME_FAQ: QA[] = HOME_QUESTIONS.map((q) => ALL_FAQ.find((x) => x.q === q)).filter((x): x is QA => Boolean(x));
