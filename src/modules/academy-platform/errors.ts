// Turns a database error from the migration 25 functions into a sentence a person can act on. The messages the functions raise
// themselves (error codes 22023, 53400, 55000, P0002, 23P01 and most 42501) are written for people, so they pass through. Anything else
// becomes a generic line: raw Postgres text is never shown.

type DbError = { code?: string; message?: string } | null | undefined;

/** The SQL has not been run on this project yet: a function, table or column is missing. */
export const isMissingMigration = (e: DbError): boolean =>
  !!e && ["42883", "PGRST202", "42P01", "PGRST205", "42703"].includes(e.code ?? "");

export const MIGRATION_NOTICE = "This part of the dashboard needs a database update (migration 25) that has not been run yet. Ask the platform team to run it.";

export function platformErrorMessage(error: DbError): string {
  if (!error) return "Something went wrong. Please try again.";
  if (isMissingMigration(error)) return MIGRATION_NOTICE;
  const m = error.message ?? "";
  switch (error.code) {
    case "23505":
      // Our own functions raise this code with a sentence for people; a real unique-index violation starts with "duplicate key".
      if (!/^duplicate key/i.test(m)) return m || "That already exists.";
      if (/reference/i.test(m)) return "That transaction ID has already been used for another payment.";
      if (/admissions_one_open/i.test(m)) return "You already have an open application here.";
      return "That already exists.";
    case "23514": return "Check the details and try again.";
    case "22023": case "53400": case "55000": case "P0002": return m || "Check the form and try again.";
    // Migration 73: the same teacher cannot take two classes at the same time. The sentence names the class and the time.
    case "23P01": return m || "That teacher already has a class at that time.";
    case "28000": return "Sign in to continue.";
    case "42501": return /row-level security/i.test(m) || !m ? "You are not allowed to do that." : m;
    default: return "Something went wrong. Please try again.";
  }
}
