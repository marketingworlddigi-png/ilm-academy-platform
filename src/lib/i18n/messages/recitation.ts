import type { Entry } from ".";

/** Copy for recitation as a student reads it, and the two notices. (The academy's own page is plain English and is not translated.) */
export const RECITATION: readonly Entry[] = [
  // The student's page
  ["My recitations", "میری تلاوت", "تلاواتي"],
  ["Record yourself reciting and send it to your teacher. Your teacher listens and replies with feedback.", "اپنی تلاوت ریکارڈ کر کے اپنے استاد کو بھیجیں۔ استاد سن کر آپ کو رائے کے ساتھ جواب دیں گے۔", "سجّل تلاوتك وأرسلها إلى معلّمك. يستمع معلّمك ويردّ عليك بملاحظاته."],
  ["Send a recitation", "تلاوت بھیجیں", "إرسال تلاوة"],
  ["Your recitations", "آپ کی تلاوتیں", "تلاواتك"],
  ["Waiting for your teacher", "استاد کے جواب کا انتظار", "بانتظار ردّ المعلّم"],
  ["Teacher replied", "استاد نے جواب دیا", "ردّ المعلّم"],
  ["Your teacher's feedback", "آپ کے استاد کی رائے", "ملاحظات معلّمك"],
  ["No recitations yet", "ابھی کوئی تلاوت نہیں", "لا توجد تلاوات بعد"],
  ["Record your first recitation above. Your teacher's reply will appear here.", "اوپر اپنی پہلی تلاوت ریکارڈ کریں۔ استاد کا جواب یہاں نظر آئے گا۔", "سجّل أول تلاوة لك أعلاه. سيظهر ردّ معلّمك هنا."],
  ["Sent {date}", "بھیجی گئی: {date}", "أُرسلت: {date}"],
  ["Replied {date}", "جواب: {date}", "الردّ: {date}"],
  ["Recording: {title}", "ریکارڈنگ: {title}", "التسجيل: {title}"],
  ["Delete", "حذف کریں", "حذف"],
  ["You have not joined an academy yet", "آپ نے ابھی کسی اکیڈمی میں شمولیت اختیار نہیں کی", "لم تنضم إلى أي أكاديمية بعد"],
  ["Once you join an academy, you can send recitations to your teacher here.", "کسی اکیڈمی میں شامل ہونے کے بعد آپ یہاں اپنے استاد کو تلاوت بھیج سکیں گے۔", "بعد انضمامك إلى أكاديمية يمكنك إرسال تلاواتك إلى معلّمك من هنا."],
  ["Recitation is not ready yet", "تلاوت کی سہولت ابھی تیار نہیں", "ميزة التلاوة غير جاهزة بعد"],
  ["The platform is being updated. Please check back soon.", "پلیٹ فارم اپ ڈیٹ ہو رہا ہے۔ تھوڑی دیر بعد دوبارہ دیکھیں۔", "يجري تحديث المنصة. يُرجى المراجعة لاحقًا."],

  // The recorder
  ["What are you reciting?", "آپ کیا سنا رہے ہیں؟", "ماذا ستتلو؟"],
  ["For example: Surah Al-Mulk, ayah 1 to 10", "مثال: سورۃ الملک، آیت 1 سے 10", "مثال: سورة الملك، الآيات 1 إلى 10"],
  ["Start recording", "ریکارڈنگ شروع کریں", "ابدأ التسجيل"],
  ["Stop recording", "ریکارڈنگ روکیں", "أوقف التسجيل"],
  ["Record again", "دوبارہ ریکارڈ کریں", "سجّل من جديد"],
  ["Send to my teacher", "استاد کو بھیجیں", "أرسل إلى معلّمي"],
  ["Listen before you send", "بھیجنے سے پہلے سن لیں", "استمع قبل الإرسال"],
  ["Recording", "ریکارڈنگ", "جارٍ التسجيل"],
  ["You can record up to 10 minutes. Your browser will ask to use the microphone.", "آپ زیادہ سے زیادہ 10 منٹ ریکارڈ کر سکتے ہیں۔ آپ کا براؤزر مائیکروفون استعمال کرنے کی اجازت مانگے گا۔", "يمكنك التسجيل حتى 10 دقائق. سيطلب المتصفح إذن استخدام الميكروفون."],
  ["Your browser could not use the microphone. Allow it in the address bar settings, then try again.", "آپ کا براؤزر مائیکروفون استعمال نہیں کر سکا۔ ایڈریس بار کی سیٹنگ میں اجازت دے کر دوبارہ کوشش کریں۔", "تعذّر على المتصفح استخدام الميكروفون. اسمح به من إعدادات شريط العنوان ثم حاول مرة أخرى."],
  ["This browser cannot record audio. Try an up to date Chrome, Edge, Firefox or Safari.", "یہ براؤزر آواز ریکارڈ نہیں کر سکتا۔ Chrome، Edge، Firefox یا Safari کا تازہ ورژن آزمائیں۔", "لا يستطيع هذا المتصفح تسجيل الصوت. جرّب إصدارًا حديثًا من Chrome أو Edge أو Firefox أو Safari."],
  ["This browser recorded in a format we cannot accept. Try another browser.", "اس براؤزر نے ایسے فارمیٹ میں ریکارڈ کیا جو ہم قبول نہیں کر سکتے۔ کوئی اور براؤزر آزمائیں۔", "سجّل هذا المتصفح بصيغة لا نستطيع قبولها. جرّب متصفحًا آخر."],

  // Messages after sending or deleting
  ["Record your recitation first", "پہلے اپنی تلاوت ریکارڈ کریں", "سجّل تلاوتك أولًا"],
  ["Write what you are reciting, for example Surah Al-Mulk, ayah 1 to 10 (up to 120 characters)", "لکھیں کہ آپ کیا سنا رہے ہیں، مثلاً سورۃ الملک، آیت 1 سے 10 (زیادہ سے زیادہ 120 حروف)", "اكتب ما ستتلوه، مثل سورة الملك، الآيات 1 إلى 10 (حتى 120 حرفًا)"],
  ["A recording can be from 1 second to 10 minutes long", "ریکارڈنگ 1 سیکنڈ سے 10 منٹ تک کی ہو سکتی ہے", "يمكن أن يكون التسجيل من ثانية واحدة إلى 10 دقائق"],
  ["The recording is too large. Keep it under 8 MB.", "ریکارڈنگ بہت بڑی ہے۔ اسے 8 MB سے کم رکھیں۔", "التسجيل كبير جدًا. اجعله أقل من 8 ميغابايت."],
  ["Sent. Your teacher will listen and reply here.", "بھیج دی گئی۔ آپ کے استاد سن کر یہیں جواب دیں گے۔", "تم الإرسال. سيستمع معلّمك ويردّ عليك هنا."],
  ["The recording was deleted.", "ریکارڈنگ حذف کر دی گئی۔", "تم حذف التسجيل."],
  ["That recording was not found", "وہ ریکارڈنگ نہیں ملی", "لم يُعثر على ذلك التسجيل"],

  // Notices
  ["Your teacher replied to your recitation", "آپ کے استاد نے آپ کی تلاوت پر جواب دیا", "ردّ معلّمك على تلاوتك"],
  ["{student} sent a recitation", "{student} نے تلاوت بھیجی", "وصلت تلاوة من {student}"],
];
