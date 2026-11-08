import { msg } from "@/lib/i18n/format";

/** The reasons certificate_status() can return when a learner is not yet eligible, listed so they are translated. */
export const CERT_REASONS: readonly string[] = [
  msg("Enroll in this course first"),
  msg("Complete every lesson first"),
  msg("Pass every quiz first"),
];
