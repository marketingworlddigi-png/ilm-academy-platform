import type { Entry } from ".";

/** Copy for Quick admission: one short form that makes the account and places the person in a course (the page, its messages and the links to it). */
export const QUICK_ADMISSION: readonly Entry[] = [
  // The page
  ["Quick admission", "فوری داخلہ", "القبول السريع"],
  ["Get your place *in a course today.*", "آج ہی کسی کورس میں *اپنی جگہ پائیں۔*", "احجز مكانك *في أي دورة اليوم.*"],
  ["One short form: choose a course, tell us who you are and set a password. Your account is made at the same time.", "ایک مختصر فارم: کورس منتخب کریں، اپنا تعارف دیں اور پاس ورڈ بنائیں۔ آپ کا اکاؤنٹ ساتھ ہی بن جاتا ہے۔", "نموذج قصير واحد: اختر دورة، وعرّفنا بنفسك، وأنشئ كلمة مرور. ويُنشأ حسابك في الوقت نفسه."],
  ["Choose any course from any approved academy.", "کسی بھی منظور شدہ ادارے کا کوئی بھی کورس منتخب کریں۔", "اختر أي دورة من أي أكاديمية معتمدة."],
  ["A free course opens for you as soon as your account is confirmed.", "مفت کورس آپ کے اکاؤنٹ کی تصدیق ہوتے ہی کھل جاتا ہے۔", "تُفتح لك الدورة المجانية بمجرد تأكيد حسابك."],
  ["A course with a fee, or one the academy admits by hand, goes to the academy as your application. They contact you on WhatsApp.", "فیس والا کورس، یا وہ جس میں ادارہ خود داخلہ دیتا ہے، ادارے کو آپ کی درخواست کے طور پر بھیجا جاتا ہے۔ وہ آپ سے واٹس ایپ پر رابطہ کرتے ہیں۔", "الدورة ذات الرسوم، أو التي تقبل فيها الأكاديمية الطلاب يدويًا، تصل إلى الأكاديمية كطلب التحاق. وتتواصل معك عبر الواتساب."],
  ["Your account is made at the same time, so you can follow everything from My account.", "آپ کا اکاؤنٹ ساتھ ہی بن جاتا ہے، اس لیے آپ سب کچھ «میرا اکاؤنٹ» سے دیکھ سکتے ہیں۔", "يُنشأ حسابك في الوقت نفسه، فتتابع كل شيء من «حسابي»."],
  ["A fee, where a course has one, is agreed with the academy and paid to it directly.", "اگر کورس کی فیس ہے تو وہ ادارے کے ساتھ طے ہوتی ہے اور اسی کو براہِ راست ادا کی جاتی ہے۔", "الرسوم، إن وُجدت للدورة، تُتفق مع الأكاديمية وتُدفع لها مباشرة."],
  ["Apply in one step", "ایک ہی مرحلے میں درخواست دیں", "قدّم طلبك في خطوة واحدة"],
  ["About a minute. We email you a link to confirm your address, and your place is arranged as soon as you sign in.", "تقریباً ایک منٹ لگتا ہے۔ ہم آپ کو ایڈریس کی تصدیق کا لنک ای میل کرتے ہیں، اور سائن اِن کرتے ہی آپ کی جگہ طے ہو جاتی ہے۔", "يستغرق نحو دقيقة. نرسل إليك رابطًا لتأكيد عنوانك، ويُرتَّب مكانك بمجرد تسجيل الدخول."],
  ["You are signed in as {email}. Choose a course and confirm your details.", "آپ {email} کے طور پر سائن اِن ہیں۔ کورس منتخب کریں اور اپنی تفصیل کی تصدیق کریں۔", "أنت مسجّل الدخول باسم {email}. اختر دورة وأكّد بياناتك."],
  ["A free course opens as soon as your account is confirmed. A course with a fee, or by admission, goes to the academy as your application.", "مفت کورس اکاؤنٹ کی تصدیق ہوتے ہی کھل جاتا ہے۔ فیس والا کورس، یا داخلے کے ذریعے والا، ادارے کو آپ کی درخواست کے طور پر بھیجا جاتا ہے۔", "تُفتح الدورة المجانية بمجرد تأكيد حسابك. أما الدورة ذات الرسوم، أو التي بالقبول، فتصل إلى الأكاديمية كطلب التحاق."],
  ["This course is open to join. You are enrolled as soon as your account is confirmed, and the lessons open.", "اس کورس میں شمولیت کھلی ہے۔ اکاؤنٹ کی تصدیق ہوتے ہی آپ داخل ہو جاتے ہیں اور اسباق کھل جاتے ہیں۔", "الانضمام إلى هذه الدورة مفتوح. تُسجَّل فيها بمجرد تأكيد حسابك وتُفتح الدروس."],
  ["This course is by admission. The academy gets your application and contacts you on WhatsApp to agree the timetable and any fee.", "اس کورس میں داخلہ ادارہ دیتا ہے۔ ادارے کو آپ کی درخواست ملتی ہے اور وہ واٹس ایپ پر آپ سے وقت کا نظام اور فیس (اگر ہو) طے کرتا ہے۔", "القبول في هذه الدورة تقرره الأكاديمية. تصلها طلبك وتتواصل معك عبر الواتساب لتتفقا على الجدول والرسوم إن وُجدت."],
  ["Start with + for a number from another country, for example +971 50 123 4567.", "دوسرے ملک کے نمبر کے لیے + سے شروع کریں، مثلاً +971 50 123 4567۔", "للأرقام من دولة أخرى ابدأ بعلامة +، مثل +971 50 123 4567."],
  ["About a minute. We email you a link to confirm your address. After you sign in we send a code to your WhatsApp, and then your place is arranged.", "تقریباً ایک منٹ لگتا ہے۔ ہم آپ کو ایڈریس کی تصدیق کا لنک ای میل کرتے ہیں۔ سائن اِن کرنے کے بعد ہم آپ کے واٹس ایپ پر کوڈ بھیجتے ہیں، پھر آپ کی جگہ طے ہو جاتی ہے۔", "يستغرق نحو دقيقة. نرسل إليك رابطًا لتأكيد عنوانك. وبعد تسجيل الدخول نرسل رمزًا إلى الواتساب الخاص بك، ثم يُرتَّب مكانك."],
  ["We send a 6-digit code to this number on WhatsApp to confirm it.", "اس نمبر کی تصدیق کے لیے ہم اس پر واٹس ایپ کے ذریعے 6 ہندسوں کا کوڈ بھیجتے ہیں۔", "نرسل رمزًا من 6 أرقام إلى هذا الرقم عبر الواتساب لتأكيده."],
  ["Get my admission", "میرا داخلہ حاصل کریں", "احصل على قبولي"],
  ["No course is open for admission yet. Please check again soon.", "ابھی کسی کورس میں داخلہ کھلا نہیں ہے۔ براہِ کرم کچھ دیر بعد دوبارہ دیکھیں۔", "لا توجد دورة مفتوحة للقبول بعد. يُرجى المراجعة لاحقًا."],
  ["Choose any course, fill one short form and get your place. Your account is made at the same time.", "کوئی بھی کورس منتخب کریں، ایک مختصر فارم بھریں اور اپنی جگہ پائیں۔ آپ کا اکاؤنٹ ساتھ ہی بن جاتا ہے۔", "اختر أي دورة، واملأ نموذجًا قصيرًا واحصل على مكانك. يُنشأ حسابك في الوقت نفسه."],

  // Messages from the form and the steps after it
  ["Keep your name under 100 characters", "اپنا نام 100 حروف سے کم رکھیں", "اجعل اسمك أقل من 100 حرف"],
  ["Enter a valid WhatsApp number, for example 0300 1234567", "درست واٹس ایپ نمبر درج کریں، مثلاً 0300 1234567", "أدخل رقم واتساب صحيحًا، مثل 0300 1234567"],
  ["Check your email to confirm your account. Your place in the course is arranged as soon as you sign in.", "اپنا اکاؤنٹ تصدیق کرنے کے لیے ای میل دیکھیں۔ سائن اِن کرتے ہی کورس میں آپ کی جگہ طے ہو جائے گی۔", "تحقق من بريدك الإلكتروني لتأكيد حسابك. يُرتَّب مكانك في الدورة بمجرد تسجيل الدخول."],
  ["Check your email to confirm your account. When you sign in we send a code to your WhatsApp, and then your place in the course is arranged.", "اپنا اکاؤنٹ تصدیق کرنے کے لیے ای میل دیکھیں۔ سائن اِن کرنے پر ہم آپ کے واٹس ایپ پر کوڈ بھیجتے ہیں، پھر کورس میں آپ کی جگہ طے ہو جاتی ہے۔", "تحقق من بريدك الإلكتروني لتأكيد حسابك. عند تسجيل الدخول نرسل رمزًا إلى الواتساب الخاص بك، ثم يُرتَّب مكانك في الدورة."],
  ["Your quick admission was not found. Please start again.", "آپ کا فوری داخلہ نہیں ملا۔ براہِ کرم دوبارہ شروع کریں۔", "لم نعثر على طلب القبول السريع الخاص بك. يُرجى البدء من جديد."],

  // The WhatsApp code step
  ["Confirm your *WhatsApp number.*", "اپنے *واٹس ایپ نمبر کی تصدیق کریں۔*", "أكّد *رقم الواتساب الخاص بك.*"],
  ["One last step: we send a 6-digit code to the number you gave, so the academy knows it reaches you.", "بس ایک آخری مرحلہ: آپ کے دیے ہوئے نمبر پر ہم 6 ہندسوں کا کوڈ بھیجتے ہیں تاکہ ادارے کو معلوم ہو کہ یہ آپ تک پہنچتا ہے۔", "خطوة أخيرة: نرسل رمزًا من 6 أرقام إلى الرقم الذي أدخلته، لتعلم الأكاديمية أنه يصل إليك."],
  ["The code arrives on WhatsApp, at the number shown here.", "کوڈ واٹس ایپ پر، یہاں دکھائے گئے نمبر پر آتا ہے۔", "يصل الرمز عبر الواتساب إلى الرقم المعروض هنا."],
  ["It works for 10 minutes, and you can ask for a new one.", "یہ 10 منٹ تک کارآمد رہتا ہے، اور آپ نیا کوڈ منگوا سکتے ہیں۔", "يصلح الرمز لمدة 10 دقائق، ويمكنك طلب رمز جديد."],
  ["Once the number is confirmed, your place in the course is arranged straight away.", "نمبر کی تصدیق ہوتے ہی کورس میں آپ کی جگہ طے ہو جاتی ہے۔", "بمجرد تأكيد الرقم يُرتَّب مكانك في الدورة على الفور."],
  ["Check your number", "اپنا نمبر دیکھ لیں", "راجع رقمك"],
  ["We will send a 6-digit code on WhatsApp to this number:", "ہم اس نمبر پر واٹس ایپ کے ذریعے 6 ہندسوں کا کوڈ بھیجیں گے:", "سنرسل رمزًا من 6 أرقام عبر الواتساب إلى هذا الرقم:"],
  ["I already have a code", "میرے پاس کوڈ پہلے سے ہے", "لدي رمز بالفعل"],
  ["Wrong number? Start again", "نمبر غلط ہے؟ دوبارہ شروع کریں", "الرقم خاطئ؟ ابدأ من جديد"],
  ["Cancel this admission", "یہ داخلہ منسوخ کریں", "إلغاء هذا الطلب"],

  // Links to it from other pages
  ["Want a place quickly?", "جلدی جگہ چاہیے؟", "هل تريد مكانًا بسرعة؟"],
  ["Use Quick admission: choose a course and fill one short form. Your account and your place are done together.", "فوری داخلہ استعمال کریں: کورس منتخب کریں اور ایک مختصر فارم بھریں۔ آپ کا اکاؤنٹ اور آپ کی جگہ ساتھ ہی ہو جاتی ہیں۔", "استخدم القبول السريع: اختر دورة واملأ نموذجًا قصيرًا. يُنجز حسابك ومكانك معًا."],
  ["New here? Use Quick admission", "نئے ہیں؟ فوری داخلہ استعمال کریں", "جديد هنا؟ استخدم القبول السريع"],
];
