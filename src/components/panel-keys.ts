import { msg, type Translate } from "@/lib/i18n/format";

/**
 * Every string the lesson-page client panels (quiz, assignment, notes, questions) show. Client code never loads the
 * dictionary, so the server translates this list for the visitor's language and passes the table down; the panels read it
 * with translator(). tests/unit/i18n.test.ts checks that each tr() literal in those panels is listed here.
 */
export const PANEL_KEYS = [
  // quiz
  msg("This quiz has no questions yet."),
  msg("Answer every question first ({n} left)."),
  msg("Could not mark your answers. Please try again."),
  msg("pass mark {n}%"),
  msg("Last try: {score}/{total} (passed)"),
  msg("Last try: {score}/{total} (not passed)"),
  msg("Passed: {score} of {total} ({percent}%)"),
  msg("Not passed yet: {score} of {total} ({percent}%)"),
  msg("Well done."),
  msg("You need {n}% to pass. Check the answers below and try again."),
  msg("Try again"),
  msg("correct answer"),
  msg("your answer"),
  msg("Marking..."),
  msg("Submit answers"),
  // assignment
  msg("Worth {n} points"),
  msg("Marked: {score} / {max}"),
  msg("Your work"),
  msg("Handed in {date}. You can change it until it is marked."),
  msg("Handed in."),
  msg("Saving..."),
  msg("Update hand-in"),
  msg("Hand in"),
  msg("Enroll in this course to hand in work."),
  msg("Something went wrong. Please try again."),
  // notes
  msg("We could not save your note. You may need to enroll in this course first."),
  msg("Note saved."),
  msg("Note cleared."),
  msg("Loading your note..."),
  msg("My notes"),
  msg("Only you can see this note."),
  msg("Your note for this lesson"),
  msg("Save note"),
  // questions
  msg("Loading questions..."),
  msg("Questions are open to learners of this course."),
  msg("Questions about this lesson"),
  msg("Ask your teacher or classmates"),
  msg("Posting..."),
  msg("Post question"),
  msg("Enroll in this course to ask a question."),
  msg("No questions yet. Be the first to ask."),
  msg("hidden from learners"),
  msg("hidden"),
  msg("Teacher"),
  msg("Show again"),
  msg("Hide answer"),
  msg("Answer"),
  msg("Show question again"),
  msg("Hide question"),
  msg("Your answer"),
  msg("Post answer"),
  msg("Cancel"),
  // raised by the database and shown as-is, so listed here to be translated
  msg("Too many attempts today. Try again tomorrow."),
  msg("You have asked a lot of questions today. Try again tomorrow."),
  msg("You have posted a lot of answers today. Try again tomorrow."),
  msg("Enroll in this course to ask a question"),
  msg("Enroll in this course to answer"),
  msg("Enroll in this course to hand in work"),
  msg("Write your answer first"),
  msg("Write your answer"),
  msg("Keep your answer under 5000 characters"),
  msg("This work has been marked and can no longer be changed"),
  msg("Write your question (at least 3 characters)"),
  msg("Keep the question under 1000 characters"),
] as const;

/** The translated table handed to the client panels. */
export const panelMsgs = (t: Translate): Record<string, string> => Object.fromEntries(PANEL_KEYS.map((k) => [k, t(k)]));
