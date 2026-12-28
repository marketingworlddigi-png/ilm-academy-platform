import type { Entry } from ".";

/**
 * Books and notes kept on another site (Google Drive and the like): the reader page and the class library rows. Urdu and Arabic are
 * drafts for a native speaker to review. {site} is the host's name (Google Drive, Dropbox, or the web address), which is never translated.
 */
export const EXTERNAL_LINKS: readonly Entry[] = [
  ["Kept on {site}", "{site} پر محفوظ", "محفوظ على {site}"],
  ["Open on {site}", "{site} پر کھولیں", "افتح على {site}"],
  ["This book is kept on {site}. It opens on their site, in a new tab.", "یہ کتاب {site} پر رکھی ہے۔ یہ ان کی سائٹ پر نئے ٹیب میں کھلتی ہے۔", "هذا الكتاب محفوظ على {site}. يُفتح على موقعهم في تبويب جديد."],
  ["If the book does not appear above, open it on {site}.", "اگر کتاب اوپر نظر نہ آئے تو اسے {site} پر کھولیں۔", "إذا لم يظهر الكتاب أعلاه، فافتحه على {site}."],
  ["Your browser cannot play this audio. Open it on {site}.", "آپ کا براؤزر یہ آڈیو نہیں چلا سکتا۔ اسے {site} پر کھولیں۔", "لا يستطيع متصفحك تشغيل هذا الصوت. افتحه على {site}."],
  // class library rows
  ["Link on {site}", "{site} پر لنک", "رابط على {site}"],
];
