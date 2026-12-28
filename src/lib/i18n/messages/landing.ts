import type { Entry } from ".";

/** Copy for the richer home page sections and the glossary page. Glossary definitions live in content/glossary.ts. */
export const LANDING: readonly Entry[] = [
  // ---- glossary page chrome
  ["Glossary of Islamic study terms: matn, sharh, hashiya, sanad and more", "اسلامی مطالعے کی اصطلاحات کی فرہنگ: متن، شرح، حاشیہ، سند اور مزید", "معجم مصطلحات الدراسة الإسلامية: المتن والشرح والحاشية والسند وغيرها"],
  ["A plain-language glossary of the terms students of the Islamic sciences meet: books, ranks, Arabic grammar and law.", "اسلامی علوم کے طلبہ کو پیش آنے والی اصطلاحات کی سادہ زبان میں فرہنگ: کتابیں، مراتب، عربی گرامر اور فقہ۔", "معجم بلغة واضحة للمصطلحات التي يصادفها طلاب العلوم الإسلامية: الكتب والمراتب والنحو العربي والفقه."],
  ["Glossary", "فرہنگ", "معجم"],
  ["Words every student *meets early.*", "وہ الفاظ جو ہر طالب علم کو *شروع ہی میں ملتے ہیں۔*", "كلمات يلقاها كل طالب *في أول الطريق.*"],
  ["{n} terms used in Islamic study, explained in plain language.", "اسلامی مطالعے میں استعمال ہونے والی {n} اصطلاحات، سادہ زبان میں۔", "{n} مصطلحًا مستعملًا في الدراسة الإسلامية، مشروحًا بلغة واضحة."],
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
  ["Begin from the Qur'an and the Arabic letters, or from sarf and nahw. The study guides explain how a kitab is read.", "قرآن اور عربی حروف سے آغاز کریں، یا صرف و نحو سے۔ مطالعاتی رہنما بتاتے ہیں کہ کتاب کیسے پڑھی جاتی ہے۔", "ابدأ من القرآن والحروف العربية، أو من الصرف والنحو. وتشرح أدلّة الدراسة كيف يُقرأ الكتاب."],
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
  ["Four stages, *one journey.*", "چار مراحل، *ایک سفر۔*", "أربع مراحل، *رحلة واحدة.*"],
  ["The Darse Nizami moves from the language to the tools of reasoning, then to the sources, then to the great texts. Each stage ends with something you can do.", "درسِ نظامی زبان سے شروع ہو کر استدلال کے اوزار، پھر مآخذ اور پھر اعلیٰ کتب تک پہنچتا ہے۔ ہر مرحلہ ایسی صلاحیت پر ختم ہوتا ہے جو آپ عملاً کر سکیں۔", "ينتقل الدرس النظامي من اللغة إلى أدوات الاستدلال، ثم إلى المصادر، ثم إلى الكتب الكبرى. وتنتهي كل مرحلة بقدرة تستطيع أن تُطبّقها."],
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
  ["Trust that *you can check.*", "ایسا اعتماد *جسے آپ خود جانچ سکیں۔*", "ثقة *يمكنكم التحقق منها.*"],
  ["A certificate shows that you completed a course. It is not a board qualification or an ijazah, and we say so plainly.", "سند اس بات کا ثبوت ہے کہ آپ نے کورس مکمل کیا۔ یہ بورڈ کی سند یا اجازہ نہیں، اور ہم یہ بات صاف کہتے ہیں۔", "الشهادة تثبت أنك أتممت دورة. وهي ليست مؤهلًا من هيئة تعليمية ولا إجازة، ونقول ذلك بوضوح."],
  ["Every course is published by an academy or teacher that an administrator has reviewed and approved.", "ہر کورس ایسی اکیڈمی یا استاد شائع کرتا ہے جسے منتظم نے جانچ کر منظور کیا ہو۔", "كل دورة تنشرها أكاديمية أو معلّم راجعه مشرف الموقع واعتمده."],
  ["Certificates anyone can check", "ایسی اسناد جنہیں کوئی بھی جانچ سکے", "شهادات يمكن لأي شخص فحصها"],
  ["Each certificate carries a code that a teacher, employer or family can verify online.", "ہر سند پر ایک کوڈ ہوتا ہے جسے استاد، آجر یا گھر والے آن لائن جانچ سکتے ہیں۔", "تحمل كل شهادة رمزًا يستطيع المعلّم أو صاحب العمل أو الأسرة التحقق منه عبر الإنترنت."],
  ["Payments checked by a person", "ادائیگیاں جنہیں ایک فرد جانچتا ہے", "مدفوعات يراجعها شخص"],
  ["Bank, JazzCash and Easypaisa receipts are reviewed by a person before a plan is activated.", "بینک، جاز کیش اور ایزی پیسہ کی رسیدیں رکنیت فعال کرنے سے پہلے ایک فرد جانچتا ہے۔", "يراجع شخص إيصالات البنك وجاز كاش وإيزي بيسا قبل تفعيل الاشتراك."],
  ["Academies kept separate", "اکیڈمیاں ایک دوسرے سے الگ", "أكاديميات منفصلة"],
  ["Each approved academy sees only its own students and courses.", "ہر منظور شدہ اکیڈمی صرف اپنے طلبہ اور کورسز دیکھتی ہے۔", "تطّلع كل أكاديمية معتمدة على طلابها ودوراتها فقط."],

  // ---- home: why choose Ilm Academy
  ["Why choose Ilm Academy", "علم اکیڈمی ہی کیوں", "لماذا تختار أكاديمية علم"],
  ["Made for how people *actually study.*", "اس انداز پر بنی جس طرح لوگ *حقیقت میں پڑھتے ہیں۔*", "مبنية على الطريقة التي *يدرس بها الناس فعلًا.*"],
  ["Short lessons, three languages, a free way to start and a library that opens in your browser.", "مختصر اسباق، تین زبانیں، مفت آغاز کا راستہ اور ایسا کتب خانہ جو براؤزر میں کھل جاتا ہے۔", "دروس قصيرة، وثلاث لغات، وبداية مجانية، ومكتبة تُفتح في المتصفح."],
  ["Study when it suits you", "جب آپ کو موقع ملے تب پڑھیں", "ادرس متى يناسبك"],
  ["Lessons are short and your progress is saved, so you can study in the evening or at the weekend and carry on from where you stopped.", "اسباق مختصر ہیں اور آپ کی پیش رفت محفوظ رہتی ہے، اس لیے آپ شام کو یا ہفتے کے آخر میں پڑھ سکتے ہیں اور جہاں رکے تھے وہیں سے آگے بڑھ سکتے ہیں۔", "الدروس قصيرة وتقدّمك محفوظ، فيمكنك الدراسة مساءً أو في عطلة نهاية الأسبوع ومتابعة ما توقفت عنده."],
  ["A wide range of Islamic courses", "اسلامی کورسز کی وسیع رینج", "مجموعة واسعة من الدورات الإسلامية"],
  ["{n} course topics, from Qur'an recitation and Tajweed to hadith, fiqh, tafsir and the full eight-year Aalim course.", "{n} کورس موضوعات، قرآن کی تلاوت اور تجوید سے لے کر حدیث، فقہ، تفسیر اور مکمل آٹھ سالہ عالم کورس تک۔", "{n} موضوعًا للدورات، من تلاوة القرآن والتجويد إلى الحديث والفقه والتفسير ودورة العالِم الكاملة ذات السنوات الثماني."],
  ["English, Urdu and Arabic", "انگریزی، اردو اور عربی", "الإنجليزية والأردية والعربية"],
  ["The whole site reads in all three, and Urdu and Arabic pages are set right to left, so you can study in the language you think in.", "پوری سائٹ تینوں زبانوں میں پڑھی جا سکتی ہے، اور اردو و عربی صفحات دائیں سے بائیں ترتیب میں ہیں، تاکہ آپ اسی زبان میں پڑھیں جس میں سوچتے ہیں۔", "الموقع كله متاح بهذه اللغات الثلاث، وصفحات الأردية والعربية مرتّبة من اليمين إلى اليسار، لتدرس باللغة التي تفكّر بها."],
  ["Books that open in your browser", "کتابیں جو براؤزر ہی میں کھل جائیں", "كتب تُفتح في المتصفح"],
  ["Read a book full screen, zoom in, jump to any page and switch to a night theme. Free titles need no account.", "کتاب پوری اسکرین پر پڑھیں، زوم کریں، کسی بھی صفحے پر جائیں اور رات کا تھیم لگائیں۔ مفت کتب کے لیے اکاؤنٹ ضروری نہیں۔", "اقرأ الكتاب بملء الشاشة، وكبّره، وانتقل إلى أي صفحة، وبدّل إلى المظهر الليلي. الكتب المجانية لا تتطلب حسابًا."],
  ["Beginners are welcome", "مبتدی بھی خوش آمدید", "المبتدئون مرحّب بهم"],
  ["Study guides explain how a kitab is read, and a glossary explains the terms from matn and sharh to ijazah and taqlid.", "مطالعاتی رہنما بتاتے ہیں کہ کتاب کیسے پڑھی جاتی ہے، اور فرہنگ متن اور شرح سے اجازہ اور تقلید تک کی اصطلاحات سمجھاتی ہے۔", "تشرح الأدلة الدراسية كيف تُقرأ الكتب، ويشرح المعجم المصطلحات من المتن والشرح إلى الإجازة والتقليد."],
  ["Courses for children", "بچوں کے لیے کورسز", "دورات للأطفال"],
  ["Qaida and Nazra, Hifz and Forty Hadith are marked as suited to children, so a parent can filter for them.", "قاعدہ و ناظرہ، حفظ اور چالیس احادیث بچوں کے لیے موزوں کے طور پر نشان زد ہیں، تاکہ والدین انہیں چھان سکیں۔", "القاعدة والناظرة والحفظ والأربعون حديثًا موسومة بأنها مناسبة للأطفال، فيستطيع الوالد تصفيتها."],
  ["The Darse Nizami, board by board", "درسِ نظامی، بورڈ بہ بورڈ", "الدرس النظامي، هيئةً هيئة"],
  ["The library follows your board's syllabus, darja by darja, with the books, notes and lessons for each darja together.", "کتب خانہ آپ کے بورڈ کے نصاب کے مطابق، درجہ بہ درجہ چلتا ہے، اور ہر درجے کی کتابیں، نوٹس اور اسباق ایک جگہ ملتے ہیں۔", "تتبع المكتبة منهج هيئتك التعليمية درجةً درجة، وتجتمع كتب كل درجة وملاحظاتها ودروسها معًا."],
  ["On any device", "کسی بھی ڈیوائس پر", "على أي جهاز"],
  ["Lessons, the library and the book reader fit a phone, a tablet or a computer, so study does not wait for a desk.", "اسباق، کتب خانہ اور کتاب کا ریڈر فون، ٹیبلٹ یا کمپیوٹر کی اسکرین پر درست بیٹھتے ہیں، سو پڑھائی کسی میز کا انتظار نہیں کرتی۔", "تتكيّف الدروس والمكتبة وقارئ الكتب مع الهاتف واللوح والحاسوب، فلا تنتظر الدراسة مكتبًا."],
  ["A free way to start", "مفت آغاز", "بداية مجانية"],
  ["Free courses and free books cost nothing. Premium adds more, paid by JazzCash, Easypaisa or bank transfer and checked by a person.", "مفت کورسز اور مفت کتب پر کوئی خرچ نہیں۔ پریمیم مزید کچھ شامل کرتا ہے، جس کی ادائیگی جاز کیش، ایزی پیسہ یا بینک ٹرانسفر سے ہوتی ہے اور اسے ایک فرد جانچتا ہے۔", "الدورات المجانية والكتب المجانية بلا مقابل. ويضيف الاشتراك المميَّز المزيد، ويُدفع عبر جاز كاش أو إيزي بيسا أو تحويل مصرفي ويراجعه شخص."],
  ["A home for madrasas and teachers", "مدارس اور اساتذہ کا گھر", "بيت للمدارس والمعلّمين"],
  ["Register your academy, publish your courses and run your own students, kept separate from every other academy.", "اپنی اکیڈمی رجسٹر کریں، اپنے کورسز شائع کریں اور اپنے طلبہ کو چلائیں، جو ہر دوسری اکیڈمی سے الگ رہتے ہیں۔", "سجّل أكاديميتك، وانشر دوراتك، وأدر طلابك، منفصلين عن كل أكاديمية أخرى."],

  // ---- home: guides + glossary teaser + faq
  ["From the guides", "رہنما مضامین سے", "من الأدلة"],
  ["Read this *before you begin.*", "شروع کرنے سے پہلے *یہ پڑھیں۔*", "اقرأ هذا *قبل أن تبدأ.*"],
  ["Open the glossary", "فرہنگ کھولیں", "افتح المعجم"],
  ["See all questions", "تمام سوالات دیکھیں", "اطّلع على جميع الأسئلة"],

  // ---- footer
  ["© {year} Ilm Academy. All rights reserved.", "© {year} علم اکیڈمی۔ جملہ حقوق محفوظ ہیں۔", "© {year} أكاديمية علم. جميع الحقوق محفوظة."],
  // ---- quick answers (AEO)
  ["In short", "مختصراً", "باختصار"],
  ["Ilm Academy is an online home for Islamic learning. It offers courses in Qur'an recitation and Tajweed, Arabic, hadith, fiqh, tafsir and aqidah, and the full eight-year Darse Nizami (Aalim) course, taught by approved academies and teachers, with a library of books and notes and long study guides in English, Urdu and Arabic.", "علم اکیڈمی اسلامی تعلیم کا آن لائن گھر ہے۔ یہاں تلاوتِ قرآن و تجوید، عربی، حدیث، فقہ، تفسیر اور عقیدہ کے کورس، اور آٹھ سالہ مکمل درسِ نظامی (عالم کورس) منظور شدہ اکیڈمیوں اور اساتذہ کے ذریعے پڑھائے جاتے ہیں، ساتھ کتابوں اور نوٹس کا کتب خانہ اور انگریزی، اردو اور عربی میں طویل مطالعاتی رہنما تحریریں موجود ہیں۔", "أكاديمية علم بيت إلكتروني للتعلّم الإسلامي. تقدّم دورات في تلاوة القرآن والتجويد والعربية والحديث والفقه والتفسير والعقيدة، ودورة الدرس النظامي (العالِم) كاملةً في ثماني سنوات، يدرّسها أكاديميات ومعلّمون معتمدون، مع مكتبة للكتب والمذكرات وأدلّة دراسة مطوّلة بالإنجليزية والأردية والعربية."],
  ["The Darse Nizami is the classical eight-year madrasa curriculum, named after Mulla Nizam al-Din of Lucknow (d. 1748). It teaches the tools first, which are Arabic grammar, logic and fiqh, so that a student can later read hadith and tafsir in the original.", "درسِ نظامی آٹھ سالہ روایتی مدرسہ نصاب ہے جس کا نام لکھنؤ کے ملا نظام الدین (م 1748ء) کے نام پر ہے۔ اس میں پہلے اوزار سکھائے جاتے ہیں، یعنی عربی گرامر، منطق اور فقہ، تاکہ طالب علم بعد میں حدیث اور تفسیر کو اصل زبان میں پڑھ سکے۔", "الدرس النظامي منهج مدرسي تقليدي مدته ثماني سنوات، سُمّي نسبةً إلى الملا نظام الدين اللكنوي (ت 1748م). يبدأ بتعليم الأدوات، أي النحو والصرف والمنطق والفقه، ليتمكّن الطالب لاحقًا من قراءة الحديث والتفسير بلغتهما الأصلية."],
  ["Ilm Academy is an online platform for Islamic courses. It hosts courses in Qur'an and Tajweed, Arabic, hadith, fiqh, tafsir and the Darse Nizami taught by approved academies and teachers, keeps a library of books and notes, and offers study guides. A certificate shows that a course was completed. It is not a board qualification or an ijazah.", "علم اکیڈمی اسلامی کورسز کا آن لائن پلیٹ فارم ہے۔ یہاں قرآن و تجوید، عربی، حدیث، فقہ، تفسیر اور درسِ نظامی کے کورس منظور شدہ اکیڈمیاں اور اساتذہ پڑھاتے ہیں، کتابوں اور نوٹس کا کتب خانہ ہے، اور مطالعاتی رہنما تحریریں ہیں۔ سند صرف کورس کی تکمیل ظاہر کرتی ہے۔ یہ بورڈ کی سند یا اجازہ نہیں۔", "أكاديمية علم منصة إلكترونية للدورات الإسلامية. تستضيف دورات في القرآن والتجويد والعربية والحديث والفقه والتفسير والدرس النظامي يدرّسها أكاديميات ومعلّمون معتمدون، وتحتفظ بمكتبة للكتب والمذكرات، وتقدّم أدلّة دراسة. والشهادة تدل على إتمام دورة، وهي ليست مؤهلًا من هيئة تعليمية ولا إجازة."],
];
