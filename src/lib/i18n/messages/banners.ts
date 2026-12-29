import type { Entry } from ".";

/** Photo banners (the sliding image sections): captions, slide copy and slider controls. */
export const BANNERS: readonly Entry[] = [
  // Slider controls
  ["Ilm Academy highlights", "علم اکیڈمی کی جھلکیاں", "أبرز ما في أكاديمية علم"],
  ["Pause slideshow", "سلائیڈ شو روکیں", "إيقاف العرض مؤقتًا"],
  ["Play slideshow", "سلائیڈ شو چلائیں", "تشغيل العرض"],
  ["Slide {n} of {total}", "سلائیڈ {n} از {total}", "الشريحة {n} من {total}"],
  ["Choose a slide", "سلائیڈ منتخب کریں", "اختر شريحة"],
  ["Photographs of madrasas and manuscripts", "مدارس اور مخطوطات کی تصاویر", "صور مدارس ومخطوطات"],

  // Photo credits page
  ["Photo credits", "تصاویر کے حوالہ جات", "حقوق الصور"],
  ["Photo *credits.*", "تصاویر کے *حوالہ جات۔*", "حقوق *الصور.*"],
  ["Photo credits: who took the pictures on Ilm Academy", "تصاویر کے حوالہ جات: علم اکیڈمی کی تصاویر کس نے لیں", "حقوق الصور: من التقط الصور في أكاديمية علم"],
  ["The photographer, licence and original Wikimedia Commons page for every photograph shown on Ilm Academy.", "علم اکیڈمی پر دکھائی گئی ہر تصویر کا فوٹوگرافر، اجازت نامہ اور ویکی میڈیا کامنز پر اصل صفحہ۔", "المصوّر والترخيص وصفحة الأصل في ويكيميديا كومنز لكل صورة معروضة في أكاديمية علم."],
  ["Every photograph on the site, with its photographer, its licence and a link to the original.", "سائٹ پر موجود ہر تصویر، اس کے فوٹوگرافر، اجازت نامے اور اصل تصویر کے لنک کے ساتھ۔", "كل صورة في الموقع، مع مصوّرها وترخيصها ورابط الأصل."],
  ["The photographs of madrasas, mosques and manuscripts on this site are free-licence images from Wikimedia Commons. We are grateful to the photographers who shared them. Each is listed here with its photographer, the licence it was shared under and a link to the original.", "اس سائٹ پر مدارس، مساجد اور مخطوطات کی تصاویر ویکی میڈیا کامنز سے لی گئی آزاد اجازت نامے والی تصاویر ہیں۔ ہم ان فوٹوگرافروں کے شکر گزار ہیں جنہوں نے انہیں سب کے لیے پیش کیا۔ ہر تصویر یہاں اس کے فوٹوگرافر، جس اجازت نامے کے تحت وہ شیئر ہوئی اور اصل کے لنک کے ساتھ درج ہے۔", "صور المدارس والمساجد والمخطوطات في هذا الموقع صور حرّة الترخيص من ويكيميديا كومنز. ونحن ممتنّون للمصوّرين الذين شاركوها. وكل صورة مدرجة هنا مع مصوّرها والترخيص الذي نُشرت به ورابط الأصل."],
  ["Photographer", "فوٹوگرافر", "المصوِّر"],
  ["View original on Wikimedia Commons", "ویکی میڈیا کامنز پر اصل دیکھیں", "عرض الأصل في ويكيميديا كومنز"],
  ["The photographs have been converted to WebP, resized and cropped to fit the page, and some sit under a darker overlay so that text stays readable. Nothing else has been changed.", "تصاویر کو WebP میں تبدیل کیا گیا، ان کا سائز بدلا گیا اور صفحے کے مطابق تراشا گیا ہے، اور کچھ تصاویر پر گہری تہہ ہے تاکہ تحریر صاف پڑھی جا سکے۔ اس کے علاوہ کوئی تبدیلی نہیں کی گئی۔", "حُوّلت الصور إلى WebP وغُيّر حجمها وقُصّت لتناسب الصفحة، ويظهر بعضها تحت طبقة أغمق ليبقى النص مقروءًا. ولم يُجرَ أي تغيير آخر."],

  // Photo captions
  ["Ulugh Beg Madrasa, Samarkand", "الغ بیگ مدرسہ، سمرقند", "مدرسة أولوغ بيك، سمرقند"],
  ["Masjid al-Haram, Makkah", "مسجد الحرام، مکہ مکرمہ", "المسجد الحرام، مكة المكرمة"],
  ["Al-Masjid an-Nabawi, Madinah", "مسجد نبوی، مدینہ منورہ", "المسجد النبوي، المدينة المنورة"],
  ["Ablution fountain with taps, Jerusalem", "نلکوں والا وضو کا فوارہ، بیت المقدس", "نافورة وضوء بصنابير، القدس"],
  ["Tiled mihrab (prayer niche), Iran", "کاشی کاری والا محراب (نماز کا طاق)، ایران", "محراب مزخرف بالقاشاني (تجويف الصلاة)، إيران"],
  ["Prayer in Cairo, painting by Jean-Léon Gérôme, 1865", "قاہرہ میں نماز، ژاں لیون ژیروم کی پینٹنگ، 1865", "الصلاة في القاهرة، لوحة لجان ليون جيروم، 1865"],
  ["Arabic lettering drawn for this site", "اس سائٹ کے لیے بنائی گئی عربی خطاطی", "خط عربي رُسم خصيصًا لهذا الموقع"],
  ["Qur'an manuscript from Iran, 1697", "ایران کا قرآنی مخطوطہ، 1697ء", "مخطوطة قرآنية من إيران، 1697م"],
  ["Wazir Khan Mosque, Lahore", "مسجد وزیر خان، لاہور", "مسجد وزير خان، لاهور"],
  ["A tafsir manuscript, 1700", "تفسیر کا ایک مخطوطہ، 1700ء", "مخطوطة تفسير، 1700م"],
  ["Badshahi Mosque, Lahore, in the evening", "بادشاہی مسجد، لاہور، شام کے وقت", "مسجد بادشاهي، لاهور، وقت المساء"],
  ["Qur'an manuscript, Mamluk Egypt, 14th century", "قرآنی مخطوطہ، مملوک مصر، چودھویں صدی", "مخطوطة قرآنية، مصر المملوكية، القرن الرابع عشر"],
  ["Tile calligraphy, Mir-i-Arab Madrasa, Bukhara", "کاشی کاری کی خطاطی، مدرسہ میرِ عرب، بخارا", "خط على الخزف، مدرسة مير عرب، بخارى"],
  ["Double page of a Safavid Qur'an manuscript, Shiraz", "صفوی قرآنی مخطوطے کا دو ورقی صفحہ، شیراز", "صفحتان متقابلتان من مخطوطة قرآنية صفوية، شيراز"],
  ["Sher-Dor Madrasa, Samarkand", "مدرسہ شیر دار، سمرقند", "مدرسة شيردار، سمرقند"],
  ["Badshahi Mosque, Lahore, seen through an arch", "بادشاہی مسجد، لاہور، محراب کے بیچ سے", "مسجد بادشاهي، لاهور، من خلال قوس"],
  ["Children at a Quran lesson in a mosque, with their teacher", "مسجد میں قرآن کے سبق میں شریک بچے، اپنے استاد کے ساتھ", "أطفال في درس قرآن داخل مسجد، مع معلّمهم"],
  ["A children's Quran class in a mosque, with the Arabic letters on a blackboard", "مسجد میں بچوں کی قرآن کلاس، تختۂ سیاہ پر عربی حروف کے ساتھ", "حلقة قرآن للأطفال في مسجد، وعلى السبّورة الحروف العربية"],
  ["A girl follows a Quran lesson on a laptop", "ایک بچی لیپ ٹاپ پر قرآن کا سبق لے رہی ہے", "فتاة تتلقى درس قرآن عبر الحاسوب المحمول"],

  // Home slides
  ["Eight years of study, *laid out year by year.*", "آٹھ برس کا نصاب، *سال بہ سال ترتیب سے۔*", "ثماني سنوات من الدراسة، *مرتّبة سنةً بعد سنة.*"],
  ["Follow the full eight-year syllabus by board and darja, from the first language foundations to the great texts of the final years.", "بورڈ اور درجے کے مطابق پورا آٹھ سالہ نصاب دیکھیں، زبان کی ابتدائی بنیادوں سے لے کر آخری برسوں کی اعلیٰ کتب تک۔", "تابع المنهج الكامل ذا الثماني سنوات بحسب الهيئة التعليمية والدرجة، من أسس اللغة الأولى إلى الكتب الكبرى في السنوات الأخيرة."],
  ["See the eight years", "آٹھ سال دیکھیں", "اطّلع على السنوات الثماني"],

  ["Books and notes, *filed by board, darja and subject.*", "کتابیں اور نوٹس، *بورڈ، درجے اور مضمون کے مطابق۔*", "كتب ومذكرات، *مرتّبة حسب الهيئة والدرجة والمادة.*"],
  ["Browse by board, darja and subject. Each title shows its access level, and books are read in the browser reader.", "بورڈ، درجے اور مضمون کے مطابق دیکھیں۔ ہر عنوان اپنا رسائی کا درجہ دکھاتا ہے، اور کتابیں براؤزر کے ریڈر میں پڑھی جاتی ہیں۔", "تصفّح حسب الهيئة والدرجة والمادة. ويُظهر كل عنوان مستوى الوصول إليه، وتُقرأ الكتب في قارئ المتصفح."],

  ["Lessons that *build step by step.*", "اسباق جو *قدم بہ قدم آگے بڑھتے ہیں۔*", "دروس *تتدرّج خطوةً بخطوة.*"],
  ["Each lesson has notes, a quiz and a place to ask questions. Finishing a course can earn you a certificate anyone can verify online.", "ہر سبق کے ساتھ نوٹس، کوئز اور سوال پوچھنے کی جگہ ہے۔ کورس مکمل کرنے پر ایسی سند مل سکتی ہے جسے کوئی بھی آن لائن جانچ سکے۔", "لكل درس ملاحظات واختبار ومكان لطرح الأسئلة. وقد يمنحك إتمام الدورة شهادة يمكن لأي أحد التحقق منها عبر الإنترنت."],

  ["Learn how a kitab *is read.*", "جانیں کہ کتاب *کیسے پڑھی جاتی ہے۔*", "تعلّم كيف *يُقرأ الكتاب.*"],
  ["Long, plain-language guides on matn, sharh and hashiya, learning nahw and sarf together, revising classical texts and planning a part-time week.", "متن، شرح اور حاشیہ، نحو اور صرف کو ساتھ سیکھنے، قدیم متون کی دہرائی اور جز وقتی ہفتے کی منصوبہ بندی پر تفصیلی اور آسان رہنمائی۔", "أدلّة مفصّلة بلغة بسيطة عن المتن والشرح والحاشية، وتعلّم النحو والصرف معًا، ومراجعة النصوص الكلاسيكية، وتنظيم أسبوع الدراسة بدوام جزئي."],

  ["Run your academy's classes *online.*", "اپنی اکیڈمی کی کلاسیں *آن لائن چلائیں۔*", "أدِر دروس أكاديميتك *عبر الإنترنت.*"],

  // Library slides
  ["Read the guide, *then open the book.*", "پہلے رہنما پڑھیں، *پھر کتاب کھولیں۔*", "اقرأ الدليل، *ثم افتح الكتاب.*"],
  ["Ten subjects, *each one explained.*", "دس علوم، *ہر ایک کی وضاحت کے ساتھ۔*", "عشرة علوم، *كلٌّ منها مشروح.*"],
  ["From nahw to faraid, see what each subject covers and the books and notes filed under it.", "نحو سے فرائض تک، ہر مضمون کا دائرہ اور اس کے تحت رکھی گئی کتابیں اور نوٹس دیکھیں۔", "من النحو إلى الفرائض، اطّلع على ما يشمله كل علم وعلى الكتب والملاحظات المصنّفة تحته."],
  ["The words of the classroom, *in plain language.*", "درس گاہ کی اصطلاحات، *آسان زبان میں۔*", "مصطلحات الدرس، *بلغة بسيطة.*"],
  ["Look up terms such as matn, sharh, hashiya and i'rab, each with a short, clear definition.", "متن، شرح، حاشیہ اور اعراب جیسی اصطلاحات دیکھیں، ہر ایک کی مختصر اور واضح تعریف کے ساتھ۔", "ابحث عن مصطلحات مثل المتن والشرح والحاشية والإعراب، لكل منها تعريف موجز وواضح."],

  // Courses slides
  ["Notes, a quiz and *a place to ask.*", "نوٹس، کوئز اور *سوال پوچھنے کی جگہ۔*", "ملاحظات واختبار، و*مكانٌ للسؤال.*"],
  ["Every lesson pairs a video or reading with notes and a short quiz, so you can see what has stuck.", "ہر سبق میں ویڈیو یا مطالعے کے ساتھ نوٹس اور مختصر کوئز ہوتا ہے، تاکہ آپ دیکھ سکیں کہ کیا یاد رہا۔", "يجمع كل درس بين فيديو أو قراءة وملاحظات واختبار قصير، لترى ما ثبت في ذهنك."],
  ["A certificate *anyone can verify.*", "ایسی سند جسے *کوئی بھی جانچ سکے۔*", "شهادة *يمكن لأي أحد التحقق منها.*"],
  ["Read the FAQ", "عمومی سوالات پڑھیں", "اقرأ الأسئلة الشائعة"],
  ["Teach on *Ilm Academy.*", "علم اکیڈمی پر *پڑھائیں۔*", "درِّس عبر *أكاديمية علم.*"],
];
