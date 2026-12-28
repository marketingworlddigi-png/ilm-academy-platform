import type { Entry } from ".";

/** Library index, board, level and subject pages, book cards and the read action. */
export const LIBRARY: readonly Entry[] = [
  ["Not found", "صفحہ نہیں ملا", "الصفحة غير موجودة"],
  ["Library: books and notes by board, level and subject", "کتب خانہ: بورڈ، درجے اور علم کے مطابق کتب اور نوٹس", "المكتبة: كتب وملاحظات بحسب الهيئة والمستوى والمادة"],
  ["Browse books and study notes organised by board, level and subject, and read them online in the browser reader.", "بورڈ، درجے اور مضمون کے مطابق ترتیب دی گئی کتابیں اور مطالعاتی نوٹس دیکھیں، اور براؤزر کے ریڈر میں آن لائن پڑھیں۔", "تصفّح الكتب ومذكرات الدراسة المرتّبة حسب الهيئة والدرجة والمادة، واقرأها عبر الإنترنت في قارئ المتصفح."],

  // library index
  ["The library", "کتب خانہ", "المكتبة"],
  ["Every book, *in its place.*", "ہر کتاب، *اپنی جگہ پر۔*", "كل كتاب، *في موضعه.*"],
  ["Choose a board, then your darja and subject, to find books and notes. Each title shows whether it is free or Premium.", "کتابیں اور نوٹس تلاش کرنے کے لیے پہلے بورڈ، پھر اپنا درجہ اور مضمون منتخب کریں۔ ہر عنوان بتاتا ہے کہ وہ مفت ہے یا پریمیم۔", "اختر هيئة، ثم درجتك ومادتك، لتجد الكتب والمذكرات. ويبيّن كل عنوان إن كان مجانيًا أو مميّزًا."],
  ["How the library is organised", "کتب خانہ کیسے ترتیب دیا گیا ہے", "كيف نُظّمت المكتبة"],
  ["The body whose syllabus you follow.", "وہ ادارہ جس کے نصاب کی آپ پیروی کرتے ہیں۔", "الجهة التي تتبع منهجها."],
  ["Darja", "درجہ", "الدرجة"],
  ["Your year of study within that board.", "اس بورڈ میں آپ کا تعلیمی سال۔", "سنتك الدراسية ضمن تلك الهيئة."],
  ["Subject", "مضمون", "المادة"],
  ["Nahw, Fiqh, Hadith and the rest of the year's subjects.", "نحو، فقہ، حدیث اور اس سال کے باقی مضامین۔", "النحو والفقه والحديث وسائر مواد السنة."],
  ["Book", "کتاب", "الكتاب"],
  ["Texts and notes, each showing its access level.", "متون اور نوٹس، ہر ایک اپنا رسائی کا درجہ دکھاتا ہے۔", "نصوص ومذكرات، يُظهر كل منها مستوى الوصول إليه."],
  ["Choose a board", "بورڈ منتخب کریں", "اختر الهيئة"],
  ["Start with *your syllabus*", "اپنے *نصاب* سے آغاز کریں", "ابدأ من *منهجك*"],
  ["The library is being prepared.", "کتب خانہ تیار کیا جا رہا ہے۔", "المكتبة قيد الإعداد."],
  ["Books will appear here soon.", "کتابیں جلد یہاں نظر آئیں گی۔", "ستظهر الكتب هنا قريبًا."],
  ["{n} darja", "{n} درجہ|{n} درجات", "درجة واحدة|درجتان|{n} درجات|{n} درجة"],
  ["Open board", "بورڈ کھولیں", "افتح الهيئة"],
  ["Plain-language guides on matn, sharh and hashiya, reading a kitab and planning a part-time week, to read before you open the text.", "متن، شرح اور حاشیہ، کتاب پڑھنے کے طریقے اور جز وقتی ہفتے کی منصوبہ بندی پر سادہ زبان کے رہنما، متن کھولنے سے پہلے پڑھنے کے لیے۔", "أدلّة بلغة واضحة عن المتن والشرح والحاشية، وعن قراءة الكتاب، وعن تنظيم أسبوع دراسة بدوام جزئي، لتقرأها قبل أن تفتح النص."],

  // board page
  ["{name}: levels and books", "{name}: درجات اور کتب", "{name}: المستويات والكتب"],
  ["Levels, subjects and books for {name}.", "{name} کے درجات، مضامین اور کتب۔", "المستويات والمواد والكتب الخاصة بـ{name}."],
  ["Choose your darja", "اپنا درجہ منتخب کریں", "اختر درجتك"],
  ["The course of study, *year by year*", "نصابِ تعلیم، *سال بہ سال*", "مسار الدراسة، *سنةً بعد سنة*"],
  ["No levels have been added to this board yet.", "اس بورڈ میں ابھی کوئی درجہ شامل نہیں کیا گیا۔", "لم تُضَف أي مستويات إلى هذه الهيئة بعد."],

  // level page
  ["{level} ({board}): subjects and books", "{level} ({board}): مضامین اور کتب", "{level} ({board}): المواد والكتب"],
  ["Subjects and books for {level}, {board}.", "{level}، {board} کے مضامین اور کتب۔", "المواد والكتب الخاصة بـ{level}، {board}."],
  ["Equivalent: {equiv}", "مساوی: {equiv}", "المعادِل: {equiv}"],
  ["Syllabus", "نصاب", "المنهج"],
  ["Subjects", "مضامین", "المواد"],
  ["Pick a subject to see the books and notes filed under it for this year.", "کوئی مضمون منتخب کریں تاکہ اس سال کے لیے اس کے تحت رکھی گئی کتب اور نوٹس دیکھ سکیں۔", "اختر مادةً لترى الكتب والملاحظات المصنّفة تحتها لهذه السنة."],
  ["No subjects have been added to this level yet.", "اس درجے میں ابھی کوئی مضمون شامل نہیں کیا گیا۔", "لم تُضَف أي مواد إلى هذا المستوى بعد."],
  ["{n} book", "{n} کتاب|{n} کتابیں", "كتاب واحد|كتابان|{n} كتب|{n} كتابًا"],
  ["Books coming soon", "کتابیں جلد شامل کی جائیں گی", "الكتب قريبًا"],

  // subject page
  ["{subject} books: {level}, {board}", "{subject} کی کتب: {level}، {board}", "كتب {subject}: {level}، {board}"],
  ["Books and notes for {subject} at {level} ({board}).", "{level} ({board}) میں {subject} کی کتب اور نوٹس۔", "كتب وملاحظات {subject} في {level} ({board})."],
  ["No books are listed here yet.", "یہاں ابھی کوئی کتاب درج نہیں ہے۔", "لا توجد كتب مدرجة هنا بعد."],

  // book card and read action
  ["Academy", "ادارہ", "الأكاديمية"],
  ["Academy members", "ادارے کے اراکین", "أعضاء الأكاديمية"],
  ["Read online", "آن لائن پڑھیں", "اقرأ عبر الإنترنت"],
  ["See plans", "رکنیتیں دیکھیں", "اطّلع على الاشتراكات"],
];
