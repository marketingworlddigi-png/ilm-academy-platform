import { GROUP_MAX } from "./fees";

/**
 * The four usual ways a family can learn the Quran, side by side, for the How it works page. It is meant to be fair: a mosque class and an
 * app each have real strengths and the table says so. No other school or company is named, and nothing here is a promise of a result.
 */

const NUMBER_WORD: Record<number, string> = { 2: "two", 3: "three", 4: "four", 5: "five", 6: "six" };
const groupSize = NUMBER_WORD[GROUP_MAX] ?? String(GROUP_MAX);

export const COMPARE = {
  eyebrow: "Ways to learn",
  title: "One-to-one, a group, a local class or an app",
  lead: "Families usually weigh four options. Here is what each one is like in practice, so the choice is made on what suits the student and not on what is advertised.",
  caption: "How learning one-to-one online, in a small group online, in a local mosque class and with apps or videos compare",
  options: [
    { name: "One-to-one online", note: "Our lessons" },
    { name: "Small group online", note: "Our lessons" },
    { name: "Mosque or local class", note: "In person" },
    { name: "Apps and videos", note: "On your own" },
  ],
  rows: [
    {
      label: "Who listens to the student",
      cells: [
        "The teacher hears every word the student reads.",
        `The teacher hears each student in turn, in a group of up to ${groupSize}.`,
        "The teacher, though in a large class each student may get only a short turn.",
        "Usually nobody. Some apps check a few sounds, but a teacher's ear catches more.",
      ],
    },
    {
      label: "When a mistake is corrected",
      cells: [
        "On the spot, and the whole lesson is about this student.",
        "On the spot, and the others in the group hear it too.",
        "When the teacher reaches the student, which depends on the size of the class.",
        "Often not at all, so a wrong sound can stay wrong for a long time.",
      ],
    },
    {
      label: "The pace",
      cells: [
        "Set by the student and changed from one week to the next.",
        "Set by the group, so it suits students at a similar level.",
        "Set by the class and its timetable.",
        "Set by you, which suits some students and slips for others.",
      ],
    },
    {
      label: "Times and place",
      cells: [
        "Agreed with the family, from home, in the student's own time zone.",
        "Fixed times the group agrees on, from home.",
        "Fixed by the mosque, and someone has to travel there.",
        "Any time, anywhere.",
      ],
    },
    {
      label: "Cost",
      cells: [
        "The highest of the four. The fees page lists every plan.",
        "Lower than one-to-one. The fees page lists every plan.",
        "Often free or low cost, depending on the place.",
        "Often free, or a small subscription.",
      ],
    },
    {
      label: "Knowing where the student stands",
      cells: [
        "The teacher sets the next step and tells the family honestly where the student is.",
        "The teacher sets the next step and tells each family where their child is.",
        "It varies from class to class.",
        "Scores and streaks the app keeps, which are not a teacher's judgment.",
      ],
    },
    {
      label: "Where it suits best",
      cells: [
        "A beginner, a child who needs patience, or anyone correcting their recitation.",
        "Students of a similar level who learn well beside others.",
        "Families who want the community of the mosque and can travel to it.",
        "Practice between lessons, or a first look before choosing a teacher.",
      ],
    },
  ],
  footTitle: "Many families use more than one way",
  foot: "A mosque class or an app works well beside a weekly lesson, and the teacher will say what to practice there.",
};
