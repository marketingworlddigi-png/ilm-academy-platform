import type { Entry } from ".";

/** Copy for visitor questions and student reviews as a visitor or student reads it. (The academy's own inbox pages are plain English and are not translated.) */
export const ENGAGEMENT: readonly Entry[] = [
  // The public page: reviews
  ["What students say", "طلبہ کیا کہتے ہیں", "ماذا يقول الطلاب"],
  ["Written by students of this academy after their first week.", "اس اکیڈمی کے طلبہ نے اپنے پہلے ہفتے کے بعد لکھا۔", "كتبها طلاب هذه الأكاديمية بعد أسبوعهم الأول."],
  ["{n} out of 5 stars", "5 میں سے {n} ستارے", "{n} من 5 نجوم"],
  ["Based on {n} review", "{n} جائزے کی بنیاد پر|{n} جائزوں کی بنیاد پر", "بناءً على تقييم واحد|بناءً على تقييمين|بناءً على {n} تقييمات|بناءً على {n} تقييمًا"],
  ["{n} star", "{n} ستارہ|{n} ستارے", "نجمة واحدة|نجمتان|{n} نجوم|{n} نجمة"],
  ["Reply from {academy}", "{academy} کا جواب", "ردّ {academy}"],

  // The public page: the question form
  ["Ask a question", "سوال پوچھیں", "اطرح سؤالًا"],
  ["Send your question here. The academy will reply by phone, WhatsApp or email.", "اپنا سوال یہاں بھیجیں۔ اکیڈمی فون، واٹس ایپ یا ای میل پر جواب دے گی۔", "أرسل سؤالك هنا. سترد عليك الأكاديمية عبر الهاتف أو واتساب أو البريد الإلكتروني."],
  ["Phone or WhatsApp", "فون یا واٹس ایپ", "الهاتف أو واتساب"],
  ["Give a phone number or an email, or both, so the academy can reply.", "فون نمبر یا ای میل، یا دونوں دیں تاکہ اکیڈمی جواب دے سکے۔", "اكتب رقم هاتف أو بريدًا إلكترونيًا أو كليهما لتتمكّن الأكاديمية من الردّ عليك."],
  ["Email (optional)", "ای میل (اختیاری)", "البريد الإلكتروني (اختياري)"],
  ["Course you are asking about (optional)", "جس کورس کے بارے میں پوچھ رہے ہیں (اختیاری)", "الدورة التي تسأل عنها (اختياري)"],
  ["Not about one course", "کسی ایک کورس کے بارے میں نہیں", "لا يخصّ دورة بعينها"],
  ["Your question", "آپ کا سوال", "سؤالك"],
  ["Please do not write passwords or payment details here.", "براہِ کرم یہاں پاس ورڈ یا ادائیگی کی تفصیل نہ لکھیں۔", "يُرجى عدم كتابة كلمات المرور أو بيانات الدفع هنا."],
  ["Send question", "سوال بھیجیں", "أرسل السؤال"],
  ["Ask another question", "ایک اور سوال پوچھیں", "اطرح سؤالًا آخر"],
  ["Leave this field empty", "اس خانے کو خالی چھوڑ دیں", "اترك هذا الحقل فارغًا"],
  ["Sent. The academy will reply on the number or email you gave.", "بھیج دیا گیا۔ اکیڈمی آپ کے دیے ہوئے نمبر یا ای میل پر جواب دے گی۔", "تم الإرسال. سترد الأكاديمية على الرقم أو البريد الذي كتبته."],

  // The question form: what goes wrong
  ["Enter your name (2 to 120 characters)", "اپنا نام لکھیں (2 سے 120 حروف)", "اكتب اسمك (من 2 إلى 120 حرفًا)"],
  ["Enter a phone or WhatsApp number or an email so the academy can reply", "فون یا واٹس ایپ نمبر یا ای میل لکھیں تاکہ اکیڈمی جواب دے سکے", "اكتب رقم هاتف أو واتساب أو بريدًا إلكترونيًا لتتمكّن الأكاديمية من الردّ عليك"],
  ["Enter a valid phone or WhatsApp number, for example 0300 1234567", "درست فون یا واٹس ایپ نمبر لکھیں، مثلاً 0300 1234567", "اكتب رقم هاتف أو واتساب صالحًا، مثل 0300 1234567"],
  ["Write your question (5 to 1000 characters)", "اپنا سوال لکھیں (5 سے 1000 حروف)", "اكتب سؤالك (من 5 إلى 1000 حرف)"],
  ["Please read your question once more, then send it again.", "براہِ کرم اپنا سوال ایک بار پھر پڑھیں، پھر دوبارہ بھیجیں۔", "يُرجى قراءة سؤالك مرة أخرى ثم إرساله من جديد."],
  ["This academy is not taking questions right now", "یہ اکیڈمی اس وقت سوالات قبول نہیں کر رہی", "هذه الأكاديمية لا تستقبل الأسئلة حاليًا"],
  ["That course is no longer available. Choose another one, or leave it empty.", "یہ کورس اب دستیاب نہیں۔ کوئی اور کورس چنیں یا اسے خالی چھوڑ دیں۔", "هذه الدورة لم تعد متاحة. اختر دورة أخرى أو اتركها فارغة."],
  ["Too many questions have been sent. Please try again later, or message the academy on WhatsApp.", "بہت زیادہ سوالات بھیجے جا چکے ہیں۔ براہِ کرم بعد میں کوشش کریں یا اکیڈمی کو واٹس ایپ پر پیغام بھیجیں۔", "أُرسل عدد كبير من الأسئلة. يُرجى المحاولة لاحقًا أو مراسلة الأكاديمية على واتساب."],
  ["Questions cannot be sent right now. Please message the academy on WhatsApp or email.", "اس وقت سوال نہیں بھیجا جا سکتا۔ براہِ کرم اکیڈمی کو واٹس ایپ یا ای میل پر پیغام بھیجیں۔", "تعذّر إرسال الأسئلة حاليًا. يُرجى مراسلة الأكاديمية على واتساب أو البريد الإلكتروني."],
  ["Your question was not sent. Please check your connection and try again.", "آپ کا سوال نہیں بھیجا جا سکا۔ اپنا انٹرنیٹ دیکھیں اور دوبارہ کوشش کریں۔", "لم يُرسَل سؤالك. تحقّق من اتصالك بالإنترنت وحاول مرة أخرى."],
  ["The academy has had many questions in the last hour. Please try again later, or message them on WhatsApp.", "اکیڈمی کو پچھلے ایک گھنٹے میں بہت سے سوالات ملے ہیں۔ براہِ کرم بعد میں کوشش کریں یا انہیں واٹس ایپ پر پیغام بھیجیں۔", "تلقّت الأكاديمية أسئلة كثيرة خلال الساعة الماضية. يُرجى المحاولة لاحقًا أو مراسلتهم على واتساب."],
  ["You have already sent a few questions today. The academy will reply soon.", "آپ آج پہلے ہی کئی سوال بھیج چکے ہیں۔ اکیڈمی جلد جواب دے گی۔", "لقد أرسلت بالفعل عدة أسئلة اليوم. ستردّ الأكاديمية قريبًا."],
  ["The academy's question box is full right now. Please message them on WhatsApp.", "اکیڈمی کا سوالات کا خانہ اس وقت بھرا ہوا ہے۔ براہِ کرم انہیں واٹس ایپ پر پیغام بھیجیں۔", "صندوق أسئلة الأكاديمية ممتلئ حاليًا. يُرجى مراسلتهم على واتساب."],

  // The student's review page
  ["Review my academy", "میری اکیڈمی کا جائزہ", "قيّم أكاديميتي"],
  ["Tell other families what studying here is like. You can write one review for each academy and change it whenever you like.", "دوسرے خاندانوں کو بتائیں کہ یہاں پڑھائی کیسی ہے۔ ہر اکیڈمی کے لیے ایک جائزہ لکھ سکتے ہیں اور جب چاہیں اسے بدل سکتے ہیں۔", "أخبر الأسر الأخرى كيف تبدو الدراسة هنا. يمكنك كتابة تقييم واحد لكل أكاديمية وتغييره متى شئت."],
  ["Once you have been at an academy for a week, you can review it here.", "کسی اکیڈمی میں ایک ہفتہ گزارنے کے بعد آپ یہاں اس کا جائزہ لکھ سکیں گے۔", "بعد أسبوع من انضمامك إلى أكاديمية يمكنك تقييمها من هنا."],
  ["Reviews are not ready yet", "جائزوں کی سہولت ابھی تیار نہیں", "ميزة التقييمات غير جاهزة بعد"],
  ["Written {date}", "لکھا گیا: {date}", "كُتب في {date}"],
  ["Hidden by the academy", "اکیڈمی نے چھپا دیا", "أخفته الأكاديمية"],
  ["Showing on the academy's page", "اکیڈمی کے صفحے پر نظر آ رہا ہے", "ظاهر في صفحة الأكاديمية"],
  ["The academy has hidden your review from its public page.", "اکیڈمی نے آپ کا جائزہ اپنے عوامی صفحے سے چھپا دیا ہے۔", "أخفت الأكاديمية تقييمك عن صفحتها العامة."],
  ["Reason given: {reason}", "بتائی گئی وجہ: {reason}", "السبب المذكور: {reason}"],
  ["You can change your review below. It stays hidden until the academy shows it again.", "آپ نیچے اپنا جائزہ بدل سکتے ہیں۔ جب تک اکیڈمی اسے دوبارہ ظاہر نہ کرے یہ چھپا رہے گا۔", "يمكنك تعديل تقييمك أدناه. سيبقى مخفيًا حتى تُظهره الأكاديمية من جديد."],
  ["Reply from the academy", "اکیڈمی کا جواب", "ردّ الأكاديمية"],
  ["You can write a review after your first week at this academy.", "اس اکیڈمی میں پہلا ہفتہ مکمل ہونے کے بعد آپ جائزہ لکھ سکتے ہیں۔", "يمكنك كتابة تقييم بعد أسبوعك الأول في هذه الأكاديمية."],
  ["You can start on {date}.", "آپ {date} سے لکھ سکتے ہیں۔", "يمكنك البدء في {date}."],
  ["Change my review", "میرا جائزہ بدلیں", "تعديل تقييمي"],
  ["Write my review", "میرا جائزہ لکھیں", "اكتب تقييمي"],
  ["Your rating", "آپ کی درجہ بندی", "تقييمك"],
  ["What was it like?", "تجربہ کیسا رہا؟", "كيف كانت التجربة؟"],
  ["Write 10 to 600 characters. Only your first name is shown with your review. Please do not write phone numbers or links.", "10 سے 600 حروف لکھیں۔ آپ کے جائزے کے ساتھ صرف آپ کا پہلا نام دکھایا جاتا ہے۔ براہِ کرم فون نمبر یا لنک نہ لکھیں۔", "اكتب من 10 إلى 600 حرف. يظهر اسمك الأول فقط مع تقييمك. يُرجى عدم كتابة أرقام هواتف أو روابط."],
  ["Save changes", "تبدیلیاں محفوظ کریں", "احفظ التغييرات"],
  ["Save my review", "میرا جائزہ محفوظ کریں", "احفظ تقييمي"],
  ["Delete my review", "میرا جائزہ حذف کریں", "احذف تقييمي"],

  // The student's review page: messages after saving
  ["Choose a rating from 1 to 5 stars", "1 سے 5 ستاروں میں سے درجہ بندی چنیں", "اختر تقييمًا من نجمة إلى 5 نجوم"],
  ["Write a few lines about your experience (10 to 600 characters)", "اپنے تجربے کے بارے میں چند سطریں لکھیں (10 سے 600 حروف)", "اكتب بضعة أسطر عن تجربتك (من 10 إلى 600 حرف)"],
  ["That academy was not found", "وہ اکیڈمی نہیں ملی", "لم يتم العثور على تلك الأكاديمية"],
  ["Thank you. Your review is saved.", "شکریہ۔ آپ کا جائزہ محفوظ ہو گیا۔", "شكرًا لك. تم حفظ تقييمك."],
  ["Your review was deleted.", "آپ کا جائزہ حذف کر دیا گیا۔", "تم حذف تقييمك."],
  ["Only students of this academy can review it", "صرف اس اکیڈمی کے طلبہ ہی اس کا جائزہ لکھ سکتے ہیں", "يمكن لطلاب هذه الأكاديمية فقط تقييمها"],
  ["You can write a review after your first week at this academy", "اس اکیڈمی میں پہلا ہفتہ مکمل ہونے کے بعد آپ جائزہ لکھ سکتے ہیں", "يمكنك كتابة تقييم بعد أسبوعك الأول في هذه الأكاديمية"],
  ["You have not written a review here", "آپ نے یہاں کوئی جائزہ نہیں لکھا", "لم تكتب تقييمًا هنا"],

  // Notices for the academy's team
  ["New question from {name}", "{name} کی طرف سے نیا سوال", "سؤال جديد من {name}"],
  ["About: {course}", "کورس: {course}", "بخصوص: {course}"],
  ["{name} left a review", "{name} نے جائزہ لکھا", "كتب {name} تقييمًا"],
];
