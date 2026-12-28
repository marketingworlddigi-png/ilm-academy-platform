import type { Entry } from ".";

/** Copy for report cards: the student's page, the printable card, and the notice sent when a term is published. */
export const REPORTS: readonly Entry[] = [
  // The student's page
  ["My report cards", "میرے رپورٹ کارڈ", "بطاقات تقريري"],
  ["Your results for each term, with your attendance and your teacher's remarks.", "ہر ٹرم کے آپ کے نتائج، آپ کی حاضری اور استاد کے تاثرات کے ساتھ۔", "نتائجك في كل فصل، مع حضورك وملاحظات معلّمك."],
  ["No report cards yet", "ابھی کوئی رپورٹ کارڈ نہیں", "لا توجد بطاقات تقرير بعد"],
  ["When your academy publishes the results of a term, your report card appears here.", "جب آپ کی اکیڈمی کسی ٹرم کے نتائج شائع کرے گی تو آپ کا رپورٹ کارڈ یہاں نظر آئے گا۔", "عندما تنشر أكاديميتك نتائج فصل دراسي، ستظهر بطاقة تقريرك هنا."],

  // The card itself
  ["Report card", "رپورٹ کارڈ", "بطاقة التقرير"],
  ["Percentage", "فیصد", "النسبة المئوية"],
  ["Grade", "گریڈ", "التقدير"],
  ["Result", "نتیجہ", "النتيجة"],
  ["Passed", "کامیاب", "ناجح"],
  ["Did not pass", "کامیاب نہیں", "لم ينجح"],
  ["{marks} out of {max} marks", "{max} میں سے {marks} نمبر", "{marks} من {max} درجة"],
  ["Pass mark: {n}%", "پاس ہونے کے لیے: {n}%", "درجة النجاح: {n}%"],
  ["Not marked yet", "ابھی نمبر نہیں لگے", "لم تُرصد الدرجة بعد"],
  ["Teacher's remark", "استاد کے تاثرات", "ملاحظة المعلّم"],
  ["Conduct", "اخلاق و کردار", "السلوك"],
  ["Excellent", "بہترین", "ممتاز"],
  ["Good", "اچھا", "جيد"],
  ["Satisfactory", "تسلی بخش", "مقبول"],
  ["Needs improvement", "بہتری کی ضرورت ہے", "يحتاج إلى تحسّن"],
  ["Class teacher", "کلاس ٹیچر", "معلّم الصف"],
  ["Principal", "پرنسپل", "المدير"],
  ["Grading scale", "گریڈنگ کا پیمانہ", "سلّم التقدير"],
  ["Issued on {date}", "اجراء کی تاریخ: {date}", "صدرت بتاريخ {date}"],

  // The notice
  ["Your report card is ready: {term}", "آپ کا رپورٹ کارڈ تیار ہے: {term}", "بطاقة تقريرك جاهزة: {term}"],
];
