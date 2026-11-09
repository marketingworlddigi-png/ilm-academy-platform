import type { Entry } from ".";

/** Copy for the richer home page sections and the glossary page. Glossary definitions live in content/glossary.ts. */
export const LANDING: readonly Entry[] = [
  // ---- glossary page chrome
  ["Glossary of madrasa terms: matn, sharh, hashiya, sanad and more", "مدرسے کی اصطلاحات کی فرہنگ: متن، شرح، حاشیہ، سند اور مزید", "معجم مصطلحات المدرسة: المتن والشرح والحاشية والسند وغيرها"],
  ["A plain-language glossary of the terms students meet in the Darse Nizami: books, ranks, Arabic grammar and law.", "درسِ نظامی میں طلبہ کو ملنے والی اصطلاحات کی آسان زبان میں فرہنگ: کتابیں، درجات، عربی قواعد اور فقہ۔", "معجم بلغة مبسّطة للمصطلحات التي يلقاها الطلاب في الدرس النظامي: الكتب والدرجات وقواعد العربية والفقه."],
  ["Glossary", "فرہنگ", "معجم"],
  ["Words every student *meets early.*", "وہ الفاظ جو ہر طالب علم کو *شروع ہی میں ملتے ہیں۔*", "كلمات يلقاها كل طالب *في أول الطريق.*"],
  ["{n} terms used in the madrasa, explained in plain language.", "مدرسے میں استعمال ہونے والی {n} اصطلاحات، آسان زبان میں۔", "{n} مصطلحًا يُستعمل في المدرسة، مشروحة بلغة مبسّطة."],
  ["Jump to a group", "کسی گروہ پر جائیں", "انتقل إلى مجموعة"],
  ["Books and texts", "کتابیں اور متون", "الكتب والنصوص"],
  ["The course of study", "تعلیمی سفر", "مسيرة الدراسة"],
  ["Arabic language", "عربی زبان", "اللغة العربية"],
  ["Law and sources", "فقہ اور مآخذ", "الفقه والمصادر"],
  ["Keep learning", "سیکھتے رہیں", "واصل التعلّم"],
  ["See these words *in the books.*", "یہ الفاظ *کتابوں میں* دیکھیں۔", "شاهد هذه الكلمات *في الكتب.*"],
  ["Open the library to meet matn, sharh and hashiya in the texts themselves, filed by board and darja.", "کتب خانہ کھولیں اور متن، شرح اور حاشیہ کو خود کتابوں میں دیکھیں، جو بورڈ اور درجے کے مطابق ترتیب دی گئی ہیں۔", "افتح المكتبة لترى المتن والشرح والحاشية في النصوص نفسها، مصنَّفة بحسب الهيئة والدرجة."],
  ["Terms every student meets", "وہ اصطلاحات جو ہر طالب علم کو ملتی ہیں", "مصطلحات يلقاها كل طالب"],

  // ---- glossary definitions (content/glossary.ts)
  ["The short base text of a classical work, often written to be memorised and then explained by a teacher.", "کسی کلاسیکی کتاب کی مختصر بنیادی عبارت، جو اکثر یاد کرنے کے لیے لکھی جاتی ہے اور پھر استاد اس کی وضاحت کرتا ہے۔", "النص المختصر الأصلي في الكتاب الكلاسيكي، يُكتب غالبًا ليُحفظ ثم يشرحه المعلّم."],
  ["A commentary that explains a matn line by line, giving reasons and examples.", "وہ تشریح جو متن کو سطر بہ سطر کھولتی ہے اور دلائل و مثالیں دیتی ہے۔", "كتاب يوضّح المتن سطرًا سطرًا، ويذكر العلل والأمثلة."],
  ["A marginal note on a sharh. It clarifies difficult points, raises objections and answers them.", "شرح کے حاشیے پر لکھی جانے والی تحریر، جو مشکل مقامات واضح کرتی، اعتراضات اٹھاتی اور ان کے جواب دیتی ہے۔", "تعليق على هامش الشرح، يوضّح المواضع الصعبة ويورد الاعتراضات ويجيب عنها."],
  ["An abridgement: a condensed version of a larger work, kept short enough to study or memorise.", "اختصار: کسی بڑی کتاب کی مختصر صورت، جو اتنی مختصر رکھی جاتی ہے کہ پڑھنا یا یاد کرنا آسان ہو۔", "اختصار لكتاب أكبر، يُبقى قصيرًا بحيث يسهل درسه أو حفظه."],
  ["A book. In the madrasa the word usually means a set text read under a teacher, not a book read alone.", "کتاب۔ مدرسے میں اس سے عموماً وہ نصابی کتاب مراد ہوتی ہے جو استاد کے ساتھ پڑھی جائے، نہ کہ تنہا مطالعے کی کتاب۔", "الكتاب. وفي المدرسة يُراد به غالبًا النص المقرر الذي يُقرأ على معلّم، لا كتاب يُطالَع منفردًا."],
  ["The table of contents or index of a book, which lists its chapters and where to find them.", "کتاب کی فہرستِ مضامین، جو ابواب اور ان کے مقامات بتاتی ہے۔", "فهرس الكتاب الذي يبيّن أبوابه وأماكنها."],
  ["A grade or year of the madrasa course. The Darse Nizami is arranged in eight darajat.", "مدرسے کے نصاب کا ایک درجہ یا سال۔ درسِ نظامی آٹھ درجات پر مشتمل ہے۔", "درجة أو سنة من منهج المدرسة. ويتألف الدرس النظامي من ثماني درجات."],
  ["The eight-year course of Islamic sciences taught in South Asian madrasas, named after Mulla Nizamuddin of Lucknow, who shaped it in the eighteenth century.", "جنوبی ایشیا کے مدارس میں پڑھایا جانے والا آٹھ سالہ نصابِ علومِ اسلامیہ، جو لکھنؤ کے ملا نظام الدین کے نام سے منسوب ہے، جنہوں نے اٹھارہویں صدی میں اسے ترتیب دیا۔", "منهج العلوم الشرعية في ثماني سنوات المعمول به في مدارس جنوب آسيا، ويُنسب إلى الملا نظام الدين في لكناو الذي صاغه في القرن الثامن عشر."],
  ["The final year, in which the student reads the six canonical collections of hadith under a teacher.", "آخری سال، جس میں طالب علم استاد کے سامنے حدیث کے چھ مستند مجموعے پڑھتا ہے۔", "السنة الأخيرة، يقرأ فيها الطالب على معلّمه المجاميع الستة المعتمدة في الحديث."],
  ["A lesson or lecture. A dars is usually a teacher reading a text aloud and explaining it.", "سبق یا لیکچر۔ درس عموماً یوں ہوتا ہے کہ استاد کتاب کی عبارت پڑھتا اور اس کی وضاحت کرتا ہے۔", "درس أو محاضرة. والدرس عادةً أن يقرأ المعلّم عبارة الكتاب ويشرحها."],
  ["A teacher of the classical sciences in a madrasa.", "مدرسے میں علومِ کلاسیکی پڑھانے والا استاد۔", "معلّم العلوم الكلاسيكية في المدرسة."],
  ["The introduction to a book, where the author states the purpose and scope of the work.", "کتاب کا تعارف، جس میں مصنف کتاب کا مقصد اور دائرہ بیان کرتا ہے۔", "مدخل الكتاب الذي يبيّن فيه المؤلف غرضه ومجال عمله."],
  ["A teacher's licence allowing a student to transmit a text or teach a science, usually naming the chain of teachers before them.", "استاد کی طرف سے دی جانے والی اجازت کہ شاگرد کوئی کتاب روایت کرے یا کوئی علم پڑھائے، عموماً اپنے سے پہلے اساتذہ کے سلسلے کے ذکر کے ساتھ۔", "إذن من المعلّم لتلميذه برواية نص أو تدريس علم، وعادةً مع ذكر سلسلة من تقدّمه من المعلّمين."],
  ["A chain of teachers that links a student back to the author of a text or to an earlier authority.", "اساتذہ کا وہ سلسلہ جو طالب علم کو کتاب کے مصنف یا کسی پہلے مستند عالم تک پہنچاتا ہے۔", "سلسلة المعلّمين التي تصل الطالب بمؤلف النص أو بإمام سابق."],
  ["The case endings of Arabic words and the rules that explain why they change. It is the central concern of nahw.", "عربی الفاظ کے آخر کی حرکات اور وہ قواعد جو ان کے بدلنے کی وجہ بتاتے ہیں۔ یہی نحو کا مرکزی موضوع ہے۔", "علامات أواخر الكلمات العربية والقواعد التي تفسّر تغيّرها، وهو محور علم النحو."],
  ["The pattern, or measure, into which a root is cast to form a word. Sarf teaches the patterns and what each one means.", "وہ سانچا یا پیمانہ جس میں مادّے کو ڈھال کر لفظ بنتا ہے۔ صرف میں اوزان اور ہر وزن کا مفہوم سکھایا جاتا ہے۔", "القالب أو الميزان الذي يُصاغ عليه الجذر لتتكوّن الكلمة. ويعلّم الصرف الأوزان ومعنى كل وزن."],
  ["A sentence. Nahw divides sentences into nominal and verbal kinds and explains how each is built.", "جملہ۔ نحو جملوں کو اسمیہ اور فعلیہ میں تقسیم کرتا ہے اور بتاتا ہے کہ ہر قسم کیسے بنتی ہے۔", "الجملة. يقسّم النحو الجمل إلى اسمية وفعلية ويبيّن كيف تُبنى كل منهما."],
  ["A school of jurisprudence, such as the Hanafi school, that follows a consistent method for deriving rulings.", "فقہ کا ایک مکتب، جیسے حنفی مکتب، جو احکام اخذ کرنے کے لیے ایک مسلسل اصولی طریقہ رکھتا ہے۔", "مدرسة فقهية، كالمذهب الحنفي، لها منهج مطّرد في استنباط الأحكام."],
  ["Evidence: the verse, hadith, consensus or analogy from which a ruling is drawn.", "دلیل: وہ آیت، حدیث، اجماع یا قیاس جس سے کوئی حکم اخذ کیا جائے۔", "الدليل: الآية أو الحديث أو الإجماع أو القياس الذي يُستنبط منه الحكم."],
  ["Consensus: the agreement of the qualified scholars of an age on a ruling, which jurists treat as a source of law.", "اجماع: کسی زمانے کے اہلِ علم کا کسی حکم پر متفق ہو جانا، جسے فقہا شرعی ماخذ مانتے ہیں۔", "الإجماع: اتفاق أهل العلم المؤهَّلين في عصر على حكم، ويعدّه الفقهاء مصدرًا من مصادر التشريع."],
  ["The effort of a qualified jurist to derive a ruling from the sources when no explicit text settles the matter.", "جب کوئی صریح نص مسئلہ طے نہ کرے تو ماہر فقیہ کا مآخذ سے حکم نکالنے کی کوشش۔", "بذل الفقيه المؤهَّل جهده في استنباط الحكم من المصادر حين لا يحسم المسألة نص صريح."],
  ["Following the ruling of a qualified jurist or school without asking for the evidence each time.", "کسی ماہر فقیہ یا فقہی مکتب کے حکم کی پیروی کرنا، ہر بار دلیل پوچھے بغیر۔", "اتباع حكم فقيه مؤهَّل أو مذهب دون طلب الدليل في كل مرة."],
  ["A reasoned legal opinion given by a qualified mufti in answer to a question.", "کسی سوال کے جواب میں مستند مفتی کی دی ہوئی دلیل پر مبنی شرعی رائے۔", "رأي شرعي معلَّل يصدره مفتٍ مؤهَّل جوابًا عن سؤال."],
  ["The chain of narrators through which a hadith reaches us. Hadith scholars judge a report partly by its isnad.", "راویوں کا وہ سلسلہ جس سے حدیث ہم تک پہنچتی ہے۔ محدثین کسی روایت کو جزوی طور پر اس کی اسناد سے پرکھتے ہیں۔", "سلسلة الرواة التي وصل بها الحديث إلينا. ويحكم المحدّثون على الرواية جزئيًا بإسنادها."],

  // ---- home: audiences
  ["Who it is for", "کن کے لیے ہے", "لمن هذا الموقع"],
  ["A place for *every kind of student.*", "ہر طرح کے طالب علم کے *لیے جگہ۔*", "مكان *لكل نوع من الطلاب.*"],
  ["Madrasa students", "مدرسے کے طلبہ", "طلاب المدارس"],
  ["Follow your own board's syllabus year by year, with the books, notes and lessons for your darja together in one place.", "اپنے بورڈ کے نصاب کو سال بہ سال پڑھیں، اور اپنے درجے کی کتابیں، نوٹس اور اسباق ایک ہی جگہ پائیں۔", "تابع منهج هيئتك سنةً بعد سنة، وكتب درجتك وملاحظاتها ودروسها في مكان واحد."],
  ["Part-time learners", "جزوقتی طلبہ", "المتعلمون بدوام جزئي"],
  ["Study in the evening or at the weekend. Lessons are short, progress is saved, and a weekly plan fits study around work.", "شام یا ہفتہ وار تعطیل میں پڑھیں۔ اسباق مختصر ہیں، پیش رفت محفوظ رہتی ہے، اور ہفتہ وار منصوبہ پڑھائی کو کام کے ساتھ ہم آہنگ کرتا ہے۔", "ادرس في المساء أو في عطلة الأسبوع. الدروس قصيرة، والتقدّم محفوظ، وخطة أسبوعية تلائم الدراسة مع العمل."],
  ["Adults starting again", "دوبارہ آغاز کرنے والے بالغ", "الكبار الذين يبدأون من جديد"],
  ["Begin from the language. The subject guides start with sarf and nahw, and the study guides explain how a kitab is read.", "زبان سے آغاز کریں۔ مضمون کی رہنمائی صرف و نحو سے شروع ہوتی ہے، اور مطالعاتی رہنما بتاتے ہیں کہ کتاب کیسے پڑھی جاتی ہے۔", "ابدأ من اللغة. تبدأ أدلة المواد بالصرف والنحو، وتشرح الأدلة الدراسية كيف يُقرأ الكتاب."],
  ["Teachers and madaris", "اساتذہ اور مدارس", "المعلّمون والمدارس"],
  ["Publish your courses, manage your students and keep your academy separate from every other.", "اپنے کورسز شائع کریں، اپنے طلبہ کا انتظام کریں، اور اپنی اکیڈمی کو دوسری ہر اکیڈمی سے الگ رکھیں۔", "انشر دوراتك، وأدر طلابك، وأبقِ أكاديميتك منفصلة عن كل أكاديمية أخرى."],

  // ---- home: ten sciences
  ["The ten sciences", "دس علوم", "العلوم العشرة"],
  ["Ten subjects, *each with its own guide.*", "دس مضامین، *ہر ایک کی اپنی رہنمائی۔*", "عشر مواد، *لكلٍّ دليله الخاص.*"],
  ["Open a subject to see what it covers, the texts commonly studied and how to approach it.", "کوئی مضمون کھولیں اور دیکھیں کہ اس میں کیا شامل ہے، کون سی کتابیں عام پڑھی جاتی ہیں اور اسے کیسے پڑھا جائے۔", "افتح مادةً لترى ما تشمله والنصوص الشائعة فيها وكيف تقاربها."],

  // ---- home: hadith band
  ["Seeking knowledge is an obligation upon every Muslim.", "علم حاصل کرنا ہر مسلمان پر فرض ہے۔", "طلب العلم فريضة على كل مسلم."],
  ["Reported by Ibn Majah", "ابن ماجہ نے روایت کیا", "رواه ابن ماجه"],

  // ---- home: eight years
  ["The eight years", "آٹھ سال", "السنوات الثماني"],
  ["Four stages, *one journey.*", "چار مراحل، *ایک سفر۔*", "أربع مراحل، *رحلة واحدة.*"],
  ["The course moves from the language to the tools of reasoning, then to the sources, then to the great texts. Each stage ends with something you can do.", "نصاب زبان سے شروع ہو کر استدلال کے اوزار، پھر مآخذ، پھر اعلیٰ کتب تک پہنچتا ہے۔ ہر مرحلہ ایسی صلاحیت پر ختم ہوتا ہے جو آپ عملاً کر سکیں۔", "ينتقل المنهج من اللغة إلى أدوات الاستدلال ثم إلى المصادر ثم إلى الكتب الكبرى. وتنتهي كل مرحلة بقدرة تستطيع أن تفعلها."],
  ["By the end of the stage", "مرحلے کے اختتام تک", "عند نهاية المرحلة"],

  // ---- home: inside a lesson
  ["Everything for a lesson, *on one page.*", "سبق کی ہر چیز، *ایک ہی صفحے پر۔*", "كل ما يخص الدرس، *في صفحة واحدة.*"],
  ["Read or watch, test yourself, ask a question and keep your own notes without leaving the lesson.", "پڑھیں یا دیکھیں، خود کو جانچیں، سوال پوچھیں اور اپنے نوٹس رکھیں، سبق چھوڑے بغیر۔", "اقرأ أو شاهد، واختبر نفسك، واسأل، واحتفظ بملاحظاتك دون أن تغادر الدرس."],
  ["Lessons that follow the syllabus, in order.", "اسباق جو نصاب کی ترتیب پر چلتے ہیں۔", "دروس تتبع المنهج بالترتيب."],
  ["A short quiz after each lesson.", "ہر سبق کے بعد مختصر کوئز۔", "اختبار قصير بعد كل درس."],
  ["Questions and answers under the lesson.", "سبق کے نیچے سوال و جواب۔", "أسئلة وأجوبة تحت الدرس."],
  ["Private notes that stay with the lesson.", "نجی نوٹس جو سبق کے ساتھ رہتے ہیں۔", "ملاحظات خاصة تبقى مع الدرس."],
  ["A certificate you can show and anyone can verify.", "ایسی سند جو آپ دکھا سکیں اور کوئی بھی جانچ سکے۔", "شهادة تستطيع إبرازها ويستطيع أي شخص التحقق منها."],

  // ---- home: trust
  ["Why you can rely on it", "آپ اس پر کیوں بھروسا کر سکتے ہیں", "لماذا تثق به"],
  ["Built on *verified permission.*", "*تصدیق شدہ اجازت* پر قائم۔", "قائم على *إذن موثَّق.*"],
  ["We would rather list fewer books than include one we cannot show the permission for.", "ہم کم کتابیں درج کرنا پسند کریں گے مگر کوئی ایسی کتاب شامل نہیں کریں گے جس کی اجازت دکھا نہ سکیں۔", "نفضّل أن نعرض كتبًا أقل على أن نُدرج كتابًا لا نستطيع إظهار إذنه."],
  ["Permission on record", "اجازت کا ریکارڈ", "إذن مسجَّل"],
  ["A book is listed only when its licence or publisher permission is recorded.", "کتاب اسی وقت درج کی جاتی ہے جب اس کا لائسنس یا ناشر کی اجازت ریکارڈ پر ہو۔", "لا يُدرَج الكتاب إلا إذا سُجّل ترخيصه أو إذن ناشره."],
  ["Certificates anyone can check", "ایسی اسناد جنہیں کوئی بھی جانچ سکے", "شهادات يمكن لأي شخص فحصها"],
  ["Each certificate carries a code that a teacher, employer or family can verify online.", "ہر سند پر ایک کوڈ ہوتا ہے جسے استاد، آجر یا گھر والے آن لائن جانچ سکتے ہیں۔", "تحمل كل شهادة رمزًا يستطيع المعلّم أو صاحب العمل أو الأسرة التحقق منه عبر الإنترنت."],
  ["Payments checked by a person", "ادائیگیاں جنہیں ایک فرد جانچتا ہے", "مدفوعات يراجعها شخص"],
  ["Bank, JazzCash and Easypaisa receipts are reviewed by a person before a plan is activated.", "بینک، جاز کیش اور ایزی پیسہ کی رسیدیں رکنیت فعال کرنے سے پہلے ایک فرد جانچتا ہے۔", "يراجع شخص إيصالات البنك وجاز كاش وإيزي بيسا قبل تفعيل الاشتراك."],
  ["Academies kept separate", "اکیڈمیاں ایک دوسرے سے الگ", "أكاديميات منفصلة"],
  ["Each approved academy sees only its own students and courses.", "ہر منظور شدہ اکیڈمی صرف اپنے طلبہ اور کورسز دیکھتی ہے۔", "تطّلع كل أكاديمية معتمدة على طلابها ودوراتها فقط."],

  // ---- home: guides + glossary teaser + faq
  ["From the guides", "رہنما مضامین سے", "من الأدلة"],
  ["Read this *before you begin.*", "شروع کرنے سے پہلے *یہ پڑھیں۔*", "اقرأ هذا *قبل أن تبدأ.*"],
  ["A short glossary explains the terms used in the madrasa, from matn and sharh to ijazah and taqlid.", "ایک مختصر فرہنگ مدرسے کی اصطلاحات بیان کرتی ہے، متن اور شرح سے لے کر اجازہ اور تقلید تک۔", "معجم موجز يشرح مصطلحات المدرسة، من المتن والشرح إلى الإجازة والتقليد."],
  ["Open the glossary", "فرہنگ کھولیں", "افتح المعجم"],
  ["See all questions", "تمام سوالات دیکھیں", "اطّلع على جميع الأسئلة"],

  // ---- footer
  ["© {year} Ilm Academy. All rights reserved.", "© {year} علم اکیڈمی۔ جملہ حقوق محفوظ ہیں۔", "© {year} أكاديمية علم. جميع الحقوق محفوظة."],
  // ---- quick answers (AEO)
  ["In short", "مختصراً", "باختصار"],
  ["Ilm Academy is an online home for the Darse Nizami, the classical eight-year madrasa course. It lists books and notes only where distribution permission is recorded, hosts lesson-by-lesson courses from approved academies, and offers long study guides in English, Urdu and Arabic.", "علم اکیڈمی درسِ نظامی، یعنی آٹھ سالہ روایتی مدرسہ نصاب، کا آن لائن گھر ہے۔ یہاں کتابیں اور نوٹس صرف اسی صورت درج کیے جاتے ہیں جب تقسیم کی اجازت درج ہو، منظور شدہ اداروں کے سبق بہ سبق کورسز موجود ہیں، اور انگریزی، اردو اور عربی میں تفصیلی مطالعاتی رہنما مضامین پیش کیے جاتے ہیں۔", "أكاديمية علم بيت إلكتروني للدرس النظامي، وهو المنهج المدرسي التقليدي ذو السنوات الثماني. تُدرَج فيها الكتب والملاحظات حيث يكون إذن التوزيع موثَّقًا فقط، وتستضيف مقررات من الأكاديميات المعتمدة درسًا بدرس، وتقدّم أدلة دراسية مطوّلة بالإنجليزية والأردية والعربية."],
  ["The Darse Nizami is the classical eight-year madrasa curriculum, named after Mulla Nizam al-Din of Lucknow (d. 1748). It teaches the tools first, which are Arabic grammar, logic and fiqh, so that a student can later read hadith and tafsir in the original.", "درسِ نظامی آٹھ سالہ روایتی مدرسہ نصاب ہے جس کا نام لکھنؤ کے ملا نظام الدین (م 1748ء) کے نام پر ہے۔ اس میں پہلے اوزار سکھائے جاتے ہیں، یعنی عربی گرامر، منطق اور فقہ، تاکہ طالب علم بعد میں حدیث اور تفسیر کو اصل زبان میں پڑھ سکے۔", "الدرس النظامي منهج مدرسي تقليدي مدته ثماني سنوات، سُمّي نسبةً إلى الملا نظام الدين اللكنوي (ت 1748م). يبدأ بتعليم الأدوات، أي النحو والصرف والمنطق والفقه، ليتمكّن الطالب لاحقًا من قراءة الحديث والتفسير بلغتهما الأصلية."],
  ["Ilm Academy is not a publisher. It lists Darse Nizami books and notes only where a licence or publisher permission is recorded, hosts courses taught by approved academies, and offers study guides. A certificate shows that a course was completed. It is not a board qualification or an ijazah.", "علم اکیڈمی ناشر نہیں ہے۔ یہ درسِ نظامی کی کتابیں اور نوٹس صرف اسی صورت درج کرتی ہے جب لائسنس یا ناشر کی اجازت درج ہو، منظور شدہ اداروں کے پڑھائے ہوئے کورسز فراہم کرتی ہے، اور مطالعاتی رہنما مضامین پیش کرتی ہے۔ سند اس بات کی علامت ہے کہ کورس مکمل ہوا۔ یہ بورڈ کی سند یا اجازہ نہیں ہے۔", "أكاديمية علم ليست ناشرًا. فهي تُدرِج كتب الدرس النظامي وملاحظاته حيث يكون الترخيص أو إذن الناشر موثَّقًا فقط، وتستضيف مقررات تُدرّسها أكاديميات معتمدة، وتقدّم أدلة دراسية. وشهادة الإتمام تدل على أن المقرر قد أُنجز، وهي ليست مؤهلًا من وفاق ولا إجازة."],
];
