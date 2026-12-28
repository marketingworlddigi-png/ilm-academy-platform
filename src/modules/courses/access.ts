/**
 * Whether a course costs money. A course is paid when its academy set a fee on it (`courses.fee_paisa`, migration 25).
 * Before that migration the column is not there, so a row without it reads as free, exactly as every course was. Every course
 * card and page asks this one function, so the rule lives in one place. Payment itself is between the student and the academy;
 * the platform only shows the fee and routes a paid course through admission.
 */
export function courseIsPremium(course: { fee_paisa?: number | null }): boolean {
  return (course.fee_paisa ?? 0) > 0;
}
