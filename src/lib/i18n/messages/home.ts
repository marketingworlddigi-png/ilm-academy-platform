import type { Entry } from ".";

/** Home page, the kitab illustration, the subject marquee and the "continue learning" card. *Asterisks* mark the emphasised phrase. */
export const HOME: readonly Entry[] = [
  // hero
  ["Islamic courses · Online", "اسلامی کورسز · آن لائن", "دورات إسلامية · عبر الإنترنت"],
  ["Islamic courses online, *taught step by step.*", "اسلامی کورسز آن لائن، *قدم بہ قدم پڑھائے جاتے ہیں۔*", "دورات إسلامية عبر الإنترنت، *تُدرَّس خطوةً بخطوة.*"],
  ["Qur'an and Tajweed, Arabic, hadith, fiqh, tafsir and the full Darse Nizami: courses from independent academies and teachers, with books and notes organised by board, level and subject.", "قرآن و تجوید، عربی، حدیث، فقہ، تفسیر اور مکمل درسِ نظامی: آزاد اکیڈمیوں اور اساتذہ کے کورسز، اور بورڈ، درجے اور مضمون کے مطابق ترتیب دی گئی کتابیں اور نوٹس۔", "القرآن والتجويد، والعربية، والحديث، والفقه، والتفسير، والدرس النظامي كاملًا: دورات من أكاديميات ومعلّمين مستقلين، مع كتب ومذكرات مرتّبة حسب الهيئة والدرجة والمادة."],
  ["Search books and courses", "کتب اور کورسز تلاش کریں", "ابحث في الكتب والدورات"],
  ["Search a book, subject or course", "کوئی کتاب، علم یا کورس تلاش کریں", "ابحث عن كتاب أو مادة أو دورة"],
  ["Popular:", "مقبول:", "الأكثر طلبًا:"],
  ["Browse the library", "کتب خانہ دیکھیں", "تصفّح المكتبة"],

  // numbers
  ["Ilm Academy in numbers", "علم اکیڈمی اعداد و شمار میں", "أكاديمية علم بالأرقام"],
  ["Board", "بورڈ", "هيئة تعليمية"],
  ["Boards", "بورڈز", "هيئات تعليمية"],
  ["Subjects in the library", "کتب خانے کے مضامین", "مواد المكتبة"],
  ["Published course", "شائع شدہ کورس", "دورة منشورة"],
  ["Published courses", "شائع شدہ کورسز", "دورات منشورة"],
  ["Approved academy", "منظور شدہ ادارہ", "أكاديمية معتمدة"],
  ["Approved academies", "منظور شدہ ادارے", "أكاديميات معتمدة"],

  // darajat
  ["Start from your *darja*", "اپنے *درجے* سے آغاز کریں", "ابدأ من *درجتك*"],
  ["Full library", "پورا کتب خانہ", "المكتبة كاملة"],
  ["Syllabus coming soon", "نصاب جلد شامل کیا جائے گا", "المنهج قريبًا"],
  ["{n} subject", "{n} مضمون|{n} مضامین", "مادة واحدة|مادتان|{n} مواد|{n} مادة"],
  ["The path", "تعلیمی سفر", "المسار"],
  ["darajat, one syllabus, *every book in its place.*", "درجات، ایک نصاب، *ہر کتاب اپنی جگہ پر۔*", "درجات، ومنهج واحد، *وكل كتاب في موضعه.*"],
  ["In the library, the Darse Nizami is laid out year by year, from the first year to Daura-e-Hadith. Each darja lists its subjects, and each subject its books.", "کتب خانے میں درسِ نظامی سال بہ سال ترتیب دیا گیا ہے، پہلے سال سے دورۂ حدیث تک۔ ہر درجہ اپنے مضامین اور ہر مضمون اپنی کتابیں دکھاتا ہے۔", "في المكتبة يُعرض الدرس النظامي سنةً بسنة، من السنة الأولى إلى دورة الحديث. وتعرض كل درجة موادّها، وتعرض كل مادة كتبها."],
  ["Explore the library", "کتب خانہ دیکھیں", "استكشف المكتبة"],

  // courses
  ["Courses from trusted academies", "معتبر اداروں کے کورسز", "دورات من أكاديميات موثوقة"],
  ["All courses", "تمام کورسز", "جميع الدورات"],

  // how it works
  ["Three steps to a certificate", "سند تک تین مراحل", "ثلاث خطوات نحو الشهادة"],
  ["Pick what to study", "پڑھنے کا موضوع منتخب کریں", "اختر ما تريد دراسته"],
  ["Choose a course topic or, for the Darse Nizami, your board and darja. The library and courses follow your choice.", "کورس کا کوئی موضوع منتخب کریں، یا درسِ نظامی کے لیے اپنا بورڈ اور درجہ۔ کتب خانہ اور کورسز آپ کے انتخاب کے مطابق چلتے ہیں۔", "اختر موضوع دورة، أو اختر هيئتك ودرجتك إن كنت تدرس الدرس النظامي. وتتبع المكتبة والدورات اختيارك."],
  ["Learn at your pace", "اپنی رفتار سے سیکھیں", "تعلّم بالوتيرة التي تناسبك"],
  ["Watch lessons, read the book pages they point to, take the tests and keep your own notes.", "اسباق دیکھیں، ان میں بتائے گئے کتاب کے صفحات پڑھیں، امتحانات دیں اور اپنے نوٹس محفوظ رکھیں۔", "شاهد الدروس، واقرأ صفحات الكتب التي تشير إليها، وأدِّ الاختبارات، واحتفظ بملاحظاتك."],
  ["Finish and get certified", "مکمل کریں اور سند حاصل کریں", "أكمل وانل الشهادة"],
  ["Complete every lesson and pass the tests to earn a certificate anyone can verify online.", "تمام اسباق مکمل کریں اور امتحانات پاس کریں تاکہ ایسی سند ملے جسے کوئی بھی آن لائن تصدیق کر سکے۔", "أكمل جميع الدروس واجتز الاختبارات لتنال شهادة يمكن لأي شخص التحقق منها عبر الإنترنت."],

  // academies band
  ["For madaris and academies", "مدارس اور اداروں کے لیے", "للمدارس والأكاديميات"],
  ["Run your academy *on one platform.*", "اپنا ادارہ *ایک ہی پلیٹ فارم سے چلائیں۔*", "أدِر أكاديميتك *من منصة واحدة.*"],
  ["See what academies get", "دیکھیں کہ اداروں کو کیا ملتا ہے", "اطّلع على ما تقدّمه المنصة للأكاديميات"],
  ["Payment received", "ادائیگی موصول ہو گئی", "تم استلام الدفعة"],
  ["Your own courses, lessons and teachers", "آپ کے اپنے کورسز، اسباق اور اساتذہ", "دوراتك ودروسك ومعلّموك الخاصون"],
  ["Students and progress kept separate from every other academy", "طلبہ اور ان کی پیش رفت دوسرے تمام اداروں سے الگ محفوظ رہتی ہے", "يبقى الطلاب وتقدّمهم منفصلين عن كل الأكاديميات الأخرى"],
  ["The library of books and notes beside your lessons", "آپ کے اسباق کے ساتھ کتابوں اور نوٹس کا کتب خانہ", "مكتبة الكتب والمذكرات إلى جانب دروسكم"],
  ["Teachers", "اساتذہ", "المعلّمون"],
  ["Students", "طلبہ", "الطلاب"],
  ["Payments", "ادائیگیاں", "المدفوعات"],
  ["Search courses", "کورسز تلاش کریں", "ابحث في الدورات"],
  ["New course", "نیا کورس", "دورة جديدة"],
  ["Course", "کورس", "الدورة"],
  ["Enrolled", "داخل طلبہ", "المسجّلون"],
  ["Published", "شائع شدہ", "منشورة"],
  ["Draft", "مسودہ", "مسودة"],
  ["Visible only to your academy.","صرف آپ کے ادارے کو نظر آتا ہے۔", "ظاهر لأكاديميتكم فقط."],
  ["Invite a teacher", "استاذ کو مدعو کریں", "دعوة معلّم"],
  ["Add a student", "طالب علم شامل کریں", "إضافة طالب"],
  ["Active", "فعال", "نشط"],
  ["Pending", "زیرِ التوا", "قيد الانتظار"],

  // pricing
  ["Simple pricing", "سادہ قیمتیں", "أسعار بسيطة"],
  ["Every book and course marked Free, with an account.", "اکاؤنٹ کے ساتھ ہر وہ کتاب اور کورس جس پر مفت کا نشان ہو۔", "كل كتاب ودورة معلَّمة بأنها مجانية، مع حساب."],
  ["Save ~{n}%", "تقریباً {n} فیصد بچت", "وفّر نحو {n} في المئة"],
  ["Choose {name}", "{name} منتخب کریں", "اختر {name}"],
  ["per month", "ماہانہ", "شهريًا"],
  ["per year", "سالانہ", "سنويًا"],
  ["for {n} months", "{n} ماہ کے لیے", "لمدة {n} أشهر"],

  // questions
  ["Questions", "سوالات", "أسئلة"],
  ["Which boards and darajat are covered?", "کون سے بورڈ اور درجات شامل ہیں؟", "ما الهيئات والدرجات المشمولة؟"],
  ["The library is organised by board and level. Boards and levels appear here as soon as their syllabus has been added, so an empty darja simply means it is still being prepared.", "کتب خانہ بورڈ اور درجے کے مطابق ترتیب دیا گیا ہے۔ بورڈ اور درجے اسی وقت یہاں نظر آتے ہیں جب ان کا نصاب شامل کر دیا جائے، لہٰذا کسی درجے کا خالی ہونا صرف یہ بتاتا ہے کہ اس کی تیاری جاری ہے۔", "نُظّمت المكتبة بحسب الهيئة والمستوى. تظهر الهيئات والمستويات هنا بمجرد إضافة منهجها، فخلوّ درجةٍ ما يعني أنها ما زالت قيد الإعداد."],
  ["How do I pay with JazzCash or Easypaisa?", "جاز کیش یا ایزی پیسہ سے ادائیگی کیسے کروں؟", "كيف أدفع عبر جاز كاش أو إيزي بيسا؟"],
  ["Choose a plan, send the amount to the account shown at checkout, then enter the transaction ID from the SMS and upload the receipt. We check it and activate Premium once approved.", "کوئی رکنیت منتخب کریں، ادائیگی کے صفحے پر دکھائے گئے اکاؤنٹ میں رقم بھیجیں، پھر پیغام میں آنے والا ٹرانزیکشن آئی ڈی درج کریں اور رسید اپ لوڈ کریں۔ ہم اس کی جانچ کرتے ہیں اور منظوری کے بعد پریمیم فعال کر دیتے ہیں۔", "اختر خطة، وأرسل المبلغ إلى الحساب الظاهر عند الدفع، ثم أدخل رقم العملية من الرسالة النصية وارفع الإيصال. نراجعه ونفعّل الاشتراك المميّز بعد الموافقة."],
  ["Can my madrasa use Ilm Academy?", "کیا میرا مدرسہ علم اکیڈمی استعمال کر سکتا ہے؟", "هل يمكن لمدرستي استخدام أكاديمية علم؟"],
  ["Yes. Register your academy, and once approved you can add teachers, publish courses and run your students, separate from every other academy.", "جی ہاں۔ اپنا ادارہ رجسٹر کریں، منظوری کے بعد آپ اساتذہ شامل کر سکتے ہیں، کورسز شائع کر سکتے ہیں اور اپنے طلبہ کا انتظام کر سکتے ہیں، جو دوسرے تمام اداروں سے الگ رہتا ہے۔", "نعم. سجّل أكاديميتك، وبعد الموافقة يمكنك إضافة المعلّمين ونشر الدورات وإدارة طلابك بمعزل عن كل الأكاديميات الأخرى."],

  // closing call to action
  ["Begin today, from the Qur'an or the Aalim course. Free lessons need only an account.", "آج ہی آغاز کریں، قرآن سے یا عالم کورس سے۔ مفت اسباق کے لیے صرف ایک اکاؤنٹ درکار ہے۔", "ابدأ اليوم، من القرآن أو من دورة العالِم. الدروس المجانية لا تحتاج إلا إلى حساب."],

  // kitab illustration
  ["Matn", "متن", "المتن"],
  ["Sharh", "شرح", "الشرح"],
  ["Hashiya", "حاشیہ", "الحاشية"],
  ["Sūrat al-ʿAlaq · 96:1", "سورۃ العلق · ۹۶:۱", "سورة العلق · 96:1"],
  ["Matn in the centre, sharh in the margins: the way every kitab is laid out.", "متن درمیان میں اور شرح حاشیے میں: ہر کتاب اسی ترتیب سے چھپتی ہے۔", "المتن في الوسط والشرح في الهامش: هكذا تُرتَّب كل كتاب."],

  // subject marquee labels
  ["Nahw", "نحو", "النحو"],
  ["Sarf", "صرف", "الصرف"],
  ["Fiqh", "فقہ", "الفقه"],
  ["Usul al-Fiqh", "اصولِ فقہ", "أصول الفقه"],
  ["Hadith", "حدیث", "الحديث"],
  ["Tafsir", "تفسیر", "التفسير"],
  ["Mantiq", "منطق", "المنطق"],
  ["Balaghah", "بلاغت", "البلاغة"],
  ["Aqidah", "عقیدہ", "العقيدة"],
  ["Faraid", "فرائض", "الفرائض"],

  // continue-learning card
  ["Free with an account", "اکاؤنٹ کے ساتھ مفت", "مجانًا مع حساب"],
  ["Start your first lesson", "اپنا پہلا سبق شروع کریں", "ابدأ درسك الأول"],
  ["Every book and course marked Free", "ہر وہ کتاب اور کورس جس پر مفت کا نشان ہو", "كل كتاب ودورة معلَّمة بأنها مجانية"],
  ["Your progress saved on every device", "آپ کی پیش رفت ہر آلے پر محفوظ رہتی ہے", "يُحفظ تقدّمك على جميع أجهزتك"],
  ["Premium whenever you are ready", "جب چاہیں پریمیم اختیار کریں", "الاشتراك المميّز متى شئت"],
  ["Create free account", "مفت اکاؤنٹ بنائیں", "أنشئ حسابًا مجانيًا"],
  ["Continue learning", "پڑھائی جاری رکھیں", "تابع التعلّم"],
  ["Course progress", "کورس میں پیش رفت", "التقدّم في الدورة"],
  ["{done} of {total} lessons · {percent}%", "{total} میں سے {done} اسباق · {percent}%", "{done} من {total} دروس · {percent}%"],
  ["Resume", "دوبارہ شروع کریں", "استئناف"],
];
