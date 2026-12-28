import type { Entry } from ".";

/** Copy for the parent view: the page where a parent enters a code, the page for one child, and the messages that can reach a parent. */
export const PARENTS: readonly Entry[] = [
  // The parent's home
  ["Parent view", "والدین کا صفحہ", "عرض ولي الأمر"],
  ["Follow your child", "اپنے بچے کی پیش رفت دیکھیں", "تابع تقدّم طفلك"],
  ["See your child's attendance, fees and report cards. You can look, but you cannot change anything.", "اپنے بچے کی حاضری، فیس اور رپورٹ کارڈ دیکھیں۔ آپ صرف دیکھ سکتے ہیں، کچھ تبدیل نہیں کر سکتے۔", "اطّلع على حضور طفلك ورسومه وبطاقات تقريره. يمكنك الاطلاع فقط ولا يمكنك تغيير أي شيء."],
  ["The parent view is not available yet", "والدین کا صفحہ ابھی دستیاب نہیں", "عرض ولي الأمر غير متاح بعد"],
  ["It is still being set up. Please try again soon.", "اسے ابھی تیار کیا جا رہا ہے۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔", "ما زال قيد الإعداد. حاول مجددًا قريبًا."],
  ["Enter the code from the academy", "اکیڈمی کا دیا ہوا کوڈ درج کریں", "أدخل الرمز الذي أعطتك إياه الأكاديمية"],
  ["Code", "کوڈ", "الرمز"],
  ["Link my child", "میرے بچے کو جوڑیں", "اربط طفلي"],
  ["The academy gives you a code of 8 letters and numbers. It works once.", "اکیڈمی آپ کو 8 حروف اور ہندسوں کا کوڈ دیتی ہے۔ یہ صرف ایک بار کام کرتا ہے۔", "تعطيك الأكاديمية رمزًا من 8 أحرف وأرقام. ويعمل مرة واحدة فقط."],
  ["Your children", "آپ کے بچے", "أبناؤك"],
  ["No child linked yet", "ابھی کوئی بچہ منسلک نہیں", "لم يُربط أي طفل بعد"],
  ["When an academy gives you a code, enter it above and your child appears here.", "جب اکیڈمی آپ کو کوڈ دے تو اسے اوپر درج کریں، آپ کا بچہ یہاں نظر آئے گا۔", "عندما تعطيك أكاديمية رمزًا، أدخله أعلاه وسيظهر طفلك هنا."],
  ["Nothing to show right now. Please contact {academy}.", "فی الحال دکھانے کو کچھ نہیں۔ براہِ کرم {academy} سے رابطہ کریں۔", "لا يوجد ما يُعرض الآن. يُرجى التواصل مع {academy}."],
  ["Father", "والد", "الأب"],
  ["Mother", "والدہ", "الأم"],
  ["Guardian", "سرپرست", "ولي الأمر"],

  // One child
  ["Nothing to show right now", "فی الحال دکھانے کو کچھ نہیں", "لا يوجد ما يُعرض الآن"],
  ["All children", "تمام بچے", "كل الأبناء"],
  ["No attendance yet", "ابھی حاضری درج نہیں", "لا يوجد حضور مسجَّل بعد"],
  ["Attendance appears here once your child's classes have started.", "آپ کے بچے کی کلاسیں شروع ہوتے ہی حاضری یہاں نظر آئے گی۔", "يظهر الحضور هنا بمجرد بدء حصص طفلك."],
  ["Fees", "فیس", "الرسوم"],
  ["When the academy charges a fee, it shows here.", "جب اکیڈمی فیس لگائے گی تو وہ یہاں نظر آئے گی۔", "عندما تفرض الأكاديمية رسومًا ستظهر هنا."],
  ["Nothing is owed right now.", "اس وقت کوئی رقم واجب الادا نہیں۔", "لا يوجد مبلغ مستحق حاليًا."],
  ["Fees are paid from your child's own account, or directly at the academy.", "فیس آپ کے بچے کے اپنے اکاؤنٹ سے، یا براہِ راست اکیڈمی میں ادا کی جاتی ہے۔", "تُدفع الرسوم من حساب طفلك نفسه أو مباشرةً في الأكاديمية."],
  ["Report cards", "رپورٹ کارڈ", "بطاقات التقرير"],
  ["When the academy publishes the results of a term, the report card appears here.", "جب اکیڈمی کسی ٹرم کے نتائج شائع کرے گی تو رپورٹ کارڈ یہاں نظر آئے گا۔", "عندما تنشر الأكاديمية نتائج فصل دراسي ستظهر بطاقة التقرير هنا."],
  ["Stop following this student", "اس طالب علم کو فالو کرنا بند کریں", "إيقاف متابعة هذا الطالب"],
  ["You will no longer see this student here. The academy can give you a new code later.", "آپ کو یہاں یہ طالب علم نظر نہیں آئے گا۔ اکیڈمی بعد میں آپ کو نیا کوڈ دے سکتی ہے۔", "لن ترى هذا الطالب هنا بعد الآن. يمكن للأكاديمية أن تعطيك رمزًا جديدًا لاحقًا."],
  ["Stop following", "فالو کرنا بند کریں", "إيقاف المتابعة"],

  // What the actions answer
  ["Enter the 8-character code the academy gave you.", "اکیڈمی کا دیا ہوا 8 حروف کا کوڈ درج کریں۔", "أدخل الرمز المكوّن من 8 أحرف الذي أعطتك إياه الأكاديمية."],
  ["That code is not valid. It may have been used already, or it may have lapsed. Ask the academy for a new one.", "یہ کوڈ درست نہیں۔ ہو سکتا ہے یہ پہلے استعمال ہو چکا ہو یا اس کی میعاد ختم ہو گئی ہو۔ اکیڈمی سے نیا کوڈ مانگیں۔", "هذا الرمز غير صالح. ربما استُخدم من قبل أو انتهت صلاحيته. اطلب من الأكاديمية رمزًا جديدًا."],
  ["Linked. You can now follow your child here.", "منسلک ہو گیا۔ اب آپ یہاں اپنے بچے کی پیش رفت دیکھ سکتے ہیں۔", "تم الربط. يمكنك الآن متابعة طفلك هنا."],
  ["That link was not found.", "یہ لنک نہیں ملا۔", "لم يُعثر على هذا الرابط."],
  ["That link was not found", "یہ لنک نہیں ملا۔", "لم يُعثر على هذا الرابط."],
  ["You no longer follow this student.", "اب آپ اس طالب علم کو فالو نہیں کر رہے۔", "لم تعد تتابع هذا الطالب."],

  // What the database says when something is refused
  ["You are already linked to this student", "آپ پہلے ہی اس طالب علم سے منسلک ہیں", "أنت مرتبط بهذا الطالب بالفعل"],
  ["This code is for a parent or guardian. You cannot link your own account to yourself.", "یہ کوڈ والدین یا سرپرست کے لیے ہے۔ آپ اپنے ہی اکاؤنٹ کو خود سے منسلک نہیں کر سکتے۔", "هذا الرمز لولي الأمر. لا يمكنك ربط حسابك بنفسك."],
  ["Too many wrong codes. Wait an hour, then try again.", "بہت زیادہ غلط کوڈ درج ہو چکے ہیں۔ ایک گھنٹہ انتظار کریں، پھر دوبارہ کوشش کریں۔", "أدخلت رموزًا خاطئة كثيرة. انتظر ساعة ثم حاول مجددًا."],
];
