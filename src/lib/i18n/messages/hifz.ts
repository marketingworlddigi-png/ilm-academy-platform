import type { Entry } from ".";

/** Copy for the Hifz diary as a student or a parent reads it. (The academy's own pages are plain English and are not translated.) */
export const HIFZ: readonly Entry[] = [
  // The three kinds of recitation
  ["Sabaq", "سبق", "السبق"],
  ["Sabqi", "سبقی", "السبقي"],
  ["Manzil", "منزل", "المنزل"],
  ["Sabaq: the new lesson learnt today", "سبق: آج یاد کیا ہوا نیا سبق", "السبق: الدرس الجديد الذي حُفظ اليوم"],
  ["Sabqi: revision of the last few days", "سبقی: پچھلے چند دنوں کے سبق کی دہرائی", "السبقي: مراجعة الأيام القليلة الماضية"],
  ["Manzil: revision of what was memorised earlier", "منزل: پہلے یاد کیے ہوئے حصے کی دہرائی", "المنزل: مراجعة ما حُفظ سابقًا"],

  // How it went (Excellent and Good are in the report card copy)
  ["Fair", "مناسب", "مقبول"],
  ["Weak", "کمزور", "ضعيف"],

  // The diary
  ["Days with an entry in the last 30 days", "پچھلے 30 دنوں میں ڈائری والے دن", "أيام فيها تسجيل خلال آخر 30 يومًا"],
  ["New lines learnt in the last 30 days", "پچھلے 30 دنوں میں یاد کی گئی نئی سطریں", "الأسطر الجديدة المحفوظة خلال آخر 30 يومًا"],
  ["Last new lesson", "آخری نیا سبق", "آخر درس جديد"],
  ["{n} line", "{n} سطر|{n} سطریں", "سطر واحد|سطران|{n} أسطر|{n} سطرًا"],
  ["{n} mistake", "{n} غلطی|{n} غلطیاں", "خطأ واحد|خطآن|{n} أخطاء|{n} خطأً"],
  ["What the three parts mean", "تینوں حصوں کا مطلب", "معنى الأقسام الثلاثة"],
  ["Hifz diary", "حفظ کی ڈائری", "مفكّرة الحفظ"],

  // The student's page
  ["My Hifz diary", "میری حفظ کی ڈائری", "مفكّرة الحفظ الخاصة بي"],
  ["What you recited in class: the new lesson, recent revision and older revision, as your teacher wrote it.", "آپ نے کلاس میں کیا سنایا: نیا سبق، حالیہ دہرائی اور پرانی دہرائی، جیسا آپ کے استاد نے لکھا۔", "ما سمّعته في الحصة: الدرس الجديد والمراجعة القريبة والمراجعة البعيدة، كما كتبها معلّمك."],
  ["No diary entries yet", "ابھی ڈائری میں کوئی اندراج نہیں", "لا توجد تسجيلات في المفكرة بعد"],
  ["When your teacher writes your Hifz diary, it appears here.", "جب آپ کے استاد آپ کی حفظ کی ڈائری لکھیں گے تو وہ یہاں نظر آئے گی۔", "عندما يكتب معلّمك مفكرة حفظك ستظهر هنا."],
];
