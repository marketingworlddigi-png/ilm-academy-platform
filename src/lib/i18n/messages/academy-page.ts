import type { Entry } from ".";

/** Copy for an academy's public page (/a/<academy>): the white-label storefront students and parents land on. */
export const ACADEMY_PAGE: readonly Entry[] = [
  // Header and hero
  ["Skip to the content", "مواد پر جائیں", "انتقل إلى المحتوى"],
  ["Apply now", "ابھی درخواست دیں", "قدّم طلبك الآن"],
  ["See our courses", "ہمارے کورسز دیکھیں", "اطّلع على دوراتنا"],
  ["Admissions are open", "داخلے جاری ہیں", "باب القبول مفتوح"],
  ["Admissions are paused right now", "فی الحال داخلے بند ہیں", "القبول متوقف حاليًا"],

  // Courses
  ["Our courses", "ہمارے کورسز", "دوراتنا"],
  ["Choose a course to see what it covers, then join or apply.", "کورس چنیں، دیکھیں کہ اس میں کیا پڑھایا جاتا ہے، پھر شامل ہوں یا درخواست دیں۔", "اختر دورة لترى محتواها، ثم انضمّ إليها أو قدّم طلبك."],
  ["This academy has not published a course yet. Please check again soon.", "اس اکیڈمی نے ابھی کوئی کورس شائع نہیں کیا۔ براہِ کرم جلد دوبارہ دیکھیں۔", "لم تنشر هذه الأكاديمية أي دورة بعد. يُرجى العودة قريبًا."],
  ["Apply for this course", "اس کورس کے لیے درخواست دیں", "قدّم طلبك لهذه الدورة"],
  ["The academy reviews your application and confirms your place with you.", "اکیڈمی آپ کی درخواست دیکھ کر آپ سے آپ کی نشست کی تصدیق کرتی ہے۔", "تراجع الأكاديمية طلبك وتؤكّد لك مقعدك."],
  ["Admissions paused", "داخلے بند ہیں", "القبول متوقف"],
  ["Fee on request", "فیس معلوم کرنے پر", "الرسوم عند الطلب"],
  ["one-time", "ایک بار", "مرة واحدة"],
  ["per month", "ماہانہ", "شهريًا"],
  ["Starts {date}", "آغاز {date}", "تبدأ في {date}"],
  ["{n} seat", "{n} نشست|{n} نشستیں", "مقعد واحد|مقعدان|{n} مقاعد|{n} مقعدًا"],
  ["Open to join", "شمولیت کے لیے کھلا", "مفتوحة للانضمام"],
  ["By admission", "داخلے کے ذریعے", "بالقبول"],

  // About and how to join
  ["About {academy}", "{academy} کے بارے میں", "عن {academy}"],
  ["How to join", "شامل کیسے ہوں", "كيف تنضمّ"],
  ["Create your account", "اپنا اکاؤنٹ بنائیں", "أنشئ حسابك"],
  ["It takes about a minute and keeps your progress safe.", "اس میں تقریباً ایک منٹ لگتا ہے اور آپ کی پیش رفت محفوظ رہتی ہے۔", "يستغرق نحو دقيقة ويحفظ تقدّمك."],
  ["Apply or enroll", "درخواست دیں یا داخلہ لیں", "قدّم طلبك أو سجّل"],
  ["Pick a course. Some open straight away; others the academy confirms with you on WhatsApp.", "کورس چنیں۔ کچھ فوراً کھل جاتے ہیں اور باقی کی تصدیق اکیڈمی واٹس ایپ پر آپ سے کرتی ہے۔", "اختر دورة. بعضها يُفتح فورًا، وبعضها تؤكّده لك الأكاديمية عبر الواتساب."],
  ["Start learning", "پڑھائی شروع کریں", "ابدأ التعلّم"],
  ["Your lessons, books, quizzes and certificates are all in one place.", "آپ کے اسباق، کتابیں، کوئز اور سرٹیفکیٹ سب ایک ہی جگہ ہیں۔", "دروسك وكتبك واختباراتك وشهاداتك كلها في مكان واحد."],

  // Contact
  ["Contact the academy", "اکیڈمی سے رابطہ کریں", "تواصل مع الأكاديمية"],
  ["Questions before you apply? Write to the academy directly.", "درخواست سے پہلے کوئی سوال ہے؟ اکیڈمی کو براہِ راست لکھیں۔", "لديك سؤال قبل التقديم؟ راسل الأكاديمية مباشرةً."],
  ["Message on WhatsApp", "واٹس ایپ پر پیغام بھیجیں", "راسل عبر الواتساب"],
  ["Website", "ویب سائٹ", "الموقع الإلكتروني"],
  ["Facebook", "فیس بک", "فيسبوك"],
  ["YouTube", "یوٹیوب", "يوتيوب"],
  ["Instagram", "انسٹاگرام", "إنستغرام"],
  ["Hello, I would like to know more about {academy}.", "السلام علیکم، میں {academy} کے بارے میں مزید جاننا چاہتا ہوں۔", "السلام عليكم، أودّ معرفة المزيد عن {academy}."],

  // Footer
  ["Powered by Ilm Academy", "علم اکیڈمی کے تعاون سے", "بدعم من أكاديمية علم"],
  ["All rights reserved.", "جملہ حقوق محفوظ ہیں۔", "جميع الحقوق محفوظة."],
  ["Choose a language", "زبان چنیں", "اختر اللغة"],
  ["Admissions for {academy}: courses, teachers and how to apply.", "{academy} میں داخلے: کورسز، اساتذہ اور درخواست دینے کا طریقہ۔", "القبول في {academy}: الدورات والمعلمون وطريقة التقديم."],
  ["{academy}: Islamic courses online", "{academy}: آن لائن اسلامی کورسز", "{academy}: دورات إسلامية عبر الإنترنت"],
];
