import type { Entry } from ".";

/** Library index, board, level and subject pages, book cards and the read action. */
export const LIBRARY: readonly Entry[] = [
  ["Not found", "صفحہ نہیں ملا", "الصفحة غير موجودة"],
  ["Library: books and notes by board, level and subject", "کتب خانہ: بورڈ، درجے اور علم کے مطابق کتب اور نوٹس", "المكتبة: كتب وملاحظات بحسب الهيئة والمستوى والمادة"],
  ["Browse books and study notes organised by board, level and subject. Every resource is listed only after its distribution permission has been verified.", "بورڈ، درجے اور علم کے مطابق ترتیب دی گئی کتب اور مطالعاتی نوٹس دیکھیں۔ ہر مواد اسی وقت درج ہوتا ہے جب اس کی اشاعت کی اجازت کی تصدیق ہو جائے۔", "تصفّح الكتب وملاحظات الدراسة مرتّبةً بحسب الهيئة والمستوى والمادة. لا يُدرج أي مورد إلا بعد التحقق من إذن توزيعه."],

  // library index
  ["The library", "کتب خانہ", "المكتبة"],
  ["Every book, *in its place.*", "ہر کتاب، *اپنی جگہ پر۔*", "كل كتاب، *في موضعه.*"],
  ["Choose a board, then your darja and subject, to find books and notes. A book is listed only after its distribution permission has been verified.", "کتابیں اور نوٹس تلاش کرنے کے لیے پہلے بورڈ، پھر اپنا درجہ اور مضمون منتخب کریں۔ کوئی کتاب اسی وقت درج ہوتی ہے جب اس کی اشاعت کی اجازت کی تصدیق ہو جائے۔", "اختر الهيئة ثم درجتك ومادتك لتجد الكتب والملاحظات. لا تُدرج الكتاب إلا بعد التحقق من إذن توزيعها."],
  ["How the library is organised", "کتب خانہ کیسے ترتیب دیا گیا ہے", "كيف نُظّمت المكتبة"],
  ["The body whose syllabus you follow.", "وہ ادارہ جس کے نصاب کی آپ پیروی کرتے ہیں۔", "الجهة التي تتبع منهجها."],
  ["Darja", "درجہ", "الدرجة"],
  ["Your year of study within that board.", "اس بورڈ میں آپ کا تعلیمی سال۔", "سنتك الدراسية ضمن تلك الهيئة."],
  ["Subject", "مضمون", "المادة"],
  ["Nahw, Fiqh, Hadith and the rest of the year's subjects.", "نحو، فقہ، حدیث اور اس سال کے باقی مضامین۔", "النحو والفقه والحديث وسائر مواد السنة."],
  ["Book", "کتاب", "الكتاب"],
  ["Texts and notes, each with its permission on record.", "متون اور نوٹس، ہر ایک کی اجازت ریکارڈ پر موجود ہے۔", "نصوص وملاحظات، وإذن كلٍّ منها مسجَّل."],
  ["Choose a board", "بورڈ منتخب کریں", "اختر الهيئة"],
  ["Start with *your syllabus*", "اپنے *نصاب* سے آغاز کریں", "ابدأ من *منهجك*"],
  ["The library is being prepared.", "کتب خانہ تیار کیا جا رہا ہے۔", "المكتبة قيد الإعداد."],
  ["Books appear here once their distribution permissions are verified.", "کتابیں یہاں اس وقت نظر آئیں گی جب ان کی اشاعت کی اجازت کی تصدیق ہو جائے گی۔", "تظهر الكتب هنا بمجرد التحقق من أذونات توزيعها."],
  ["{n} darja", "{n} درجہ|{n} درجات", "درجة واحدة|درجتان|{n} درجات|{n} درجة"],
  ["Open board", "بورڈ کھولیں", "افتح الهيئة"],
  ["Our promise on books", "کتابوں کے بارے میں ہمارا عہد", "عهدنا بشأن الكتب"],
  ["If we cannot show the permission, we do not publish the book.", "اگر ہم اجازت نہیں دکھا سکتے تو کتاب شائع نہیں کرتے۔", "إن لم نستطع إظهار الإذن، لم ننشر الكتاب."],
  ["Every title in the library carries a recorded licence or publisher permission. Read how that check works on the copyright page.", "کتب خانے میں موجود ہر کتاب کے ساتھ اس کا اجازت نامہ یا ناشر کی اجازت درج ہوتی ہے۔ یہ جانچ کیسے ہوتی ہے، یہ حقوقِ اشاعت کے صفحے پر پڑھیں۔", "يحمل كل عنوان في المكتبة ترخيصًا أو إذنًا من الناشر مسجَّلًا. اقرأ كيف تجري هذه المراجعة في صفحة حقوق النشر."],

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
