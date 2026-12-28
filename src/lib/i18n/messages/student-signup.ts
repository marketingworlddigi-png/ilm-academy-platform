import type { Entry } from ".";

/**
 * Copy for the "Your background" questions (five required, the rest optional) on the student sign-up form and on My account. The lists a student chooses from
 * (subjects, how they like to learn, languages, how they heard of us) reuse the labels the academy form already has.
 */
export const STUDENT_SIGNUP: readonly Entry[] = [
  // The section and its groups
  ["Your background", "آپ کا پس منظر", "خلفيتك"],
  ["Helps teachers place you in the right class. Questions marked optional can be skipped.", "اساتذہ کو آپ کو درست جماعت میں رکھنے میں مدد ملتی ہے۔ جن سوالوں پر «اختیاری» لکھا ہے انہیں چھوڑا جا سکتا ہے۔", "يساعد المعلمين على وضعك في الصف المناسب. يمكن تخطّي الأسئلة المكتوب عليها «اختياري»."],
  ["Questions marked optional can be skipped. You can change your answers at any time.", "جن سوالوں پر «اختیاری» لکھا ہے انہیں چھوڑا جا سکتا ہے۔ آپ اپنے جوابات کسی بھی وقت بدل سکتے ہیں۔", "يمكن تخطّي الأسئلة المكتوب عليها «اختياري». ويمكنك تغيير إجاباتك في أي وقت."],
  ["Choose your highest education completed", "اپنی مکمل کی ہوئی اعلیٰ ترین تعلیم منتخب کریں", "اختر أعلى مستوى تعليمي أكملته"],
  ["Choose what best describes you now", "منتخب کریں کہ اس وقت آپ کی مصروفیت کیا ہے", "اختر ما يصفك الآن بشكل أفضل"],
  ["Choose your Islamic education so far", "اب تک کی اپنی دینی تعلیم منتخب کریں", "اختر تعليمك الشرعي حتى الآن"],
  ["Choose your age group", "اپنا عمر کا گروہ منتخب کریں", "اختر فئتك العمرية"],
  ["Education", "تعلیم", "التعليم"],
  ["Your goals", "آپ کے مقاصد", "أهدافك"],
  ["A little more", "کچھ اور", "المزيد قليلًا"],

  // Questions
  ["Highest education completed", "مکمل کی ہوئی اعلیٰ ترین تعلیم", "أعلى مستوى تعليمي أكملته"],
  ["What best describes you now?", "اس وقت آپ کی مصروفیت کیا ہے؟", "ما الذي يصفك الآن بشكل أفضل؟"],
  ["Islamic education so far", "اب تک کی دینی تعلیم", "تعليمك الشرعي حتى الآن"],
  ["Choose the highest you have reached.", "جہاں تک پہنچے ہیں، سب سے اعلیٰ درجہ منتخب کریں۔", "اختر أعلى مستوى وصلت إليه."],
  ["What you want to achieve", "آپ کیا حاصل کرنا چاہتے ہیں", "ما الذي تريد تحقيقه"],
  ["Subjects you want to study", "وہ مضامین جو آپ پڑھنا چاہتے ہیں", "المواد التي تريد دراستها"],
  ["How you like to learn", "آپ کیسے سیکھنا پسند کرتے ہیں", "الطريقة التي تفضّل التعلّم بها"],
  ["Language you learn best in", "وہ زبان جس میں آپ بہتر سیکھتے ہیں", "اللغة التي تتعلّم بها على أفضل وجه"],
  ["When you can study", "آپ کب پڑھ سکتے ہیں", "متى يمكنك الدراسة"],
  ["Age group", "عمر کا گروہ", "الفئة العمرية"],

  // Highest education completed
  ["No formal schooling", "کوئی باقاعدہ اسکول کی تعلیم نہیں", "لا تعليم نظامي"],
  ["Below Matric", "میٹرک سے کم", "أقل من الماتريك"],
  ["Matric or O-level", "میٹرک یا او لیول", "الماتريك أو المستوى العادي (O-level)"],
  ["Intermediate or A-level", "انٹرمیڈیٹ یا اے لیول", "الإنترميديت أو المستوى المتقدم (A-level)"],
  ["Diploma or vocational", "ڈپلومہ یا فنی تعلیم", "دبلوم أو تعليم مهني"],
  ["Bachelor's degree", "بیچلر کی ڈگری", "درجة البكالوريوس"],
  ["Master's degree or higher", "ماسٹرز یا اس سے اعلیٰ ڈگری", "درجة الماجستير فما فوق"],

  // What best describes you now
  ["School student", "اسکول کا طالب علم", "طالب مدرسة"],
  ["College or university student", "کالج یا یونیورسٹی کا طالب علم", "طالب كلية أو جامعة"],
  ["Madrasa student", "مدرسے کا طالب علم", "طالب في مدرسة دينية"],
  ["Employed", "ملازم", "موظف"],
  ["Business or self-employed", "کاروبار یا اپنا روزگار", "تاجر أو يعمل لحسابه الخاص"],
  ["Homemaker", "گھریلو ذمہ داریاں", "رعاية شؤون المنزل"],

  // Islamic education so far
  ["None yet", "ابھی تک کوئی نہیں", "لا شيء حتى الآن"],
  ["Qur'an reading (Nazra)", "قرآن ناظرہ", "قراءة القرآن (ناظرة)"],
  ["Tajweed or basic Arabic", "تجوید یا بنیادی عربی", "التجويد أو العربية الأساسية"],
  ["Hifz (partly or fully)", "حفظ (جزوی یا مکمل)", "الحفظ (جزئيًا أو كاملًا)"],
  ["Some years of the Darse Nizami", "درسِ نظامی کے چند سال", "بضع سنوات من الدرس النظامي"],
  ["Completed the Darse Nizami (Alim or Alimah)", "درسِ نظامی مکمل (عالم یا عالمہ)", "أتممت الدرس النظامي (عالم أو عالمة)"],
  ["Takhassus or higher Islamic studies", "تخصص یا اعلیٰ اسلامی تعلیم", "التخصص أو دراسات إسلامية عليا"],
  // The same two answers and the goal below, worded for the academy's own site
  ["Some years of madrasa study", "مدرسے میں چند سال کی تعلیم", "بضع سنوات من الدراسة في المدرسة الشرعية"],
  ["Completed a full madrasa course (Alim or Alimah)", "مدرسے کا مکمل کورس مکمل (عالم یا عالمہ)", "أتممت دراسة كاملة في المدرسة الشرعية (عالم أو عالمة)"],
  ["Complete a full course of Islamic studies", "اسلامی علوم کا مکمل کورس مکمل کرنا", "إتمام برنامج كامل في العلوم الإسلامية"],
  // Registration lead on the academy's own site
  ["Registration takes about a minute. Your classes, lessons and fees are kept in one place.", "اندراج میں تقریباً ایک منٹ لگتا ہے۔ آپ کی کلاسیں، اسباق اور فیس ایک ہی جگہ محفوظ رہتی ہیں۔", "التسجيل يستغرق دقيقة تقريبًا، وتبقى حصصك ودروسك ورسومك في مكان واحد."],

  // What you want to achieve
  ["Understand my faith better", "اپنے دین کو بہتر سمجھنا", "فهم ديني بشكل أفضل"],
  ["Complete the Darse Nizami", "درسِ نظامی مکمل کرنا", "إتمام الدرس النظامي"],
  ["Prepare for a board exam", "بورڈ کے امتحان کی تیاری", "التحضير لامتحان البورد"],
  ["Become a teacher, imam or scholar", "استاد، امام یا عالم بننا", "أن أصبح معلمًا أو إمامًا أو عالمًا"],
  ["Revise what I studied before", "پہلے پڑھے ہوئے کی دہرائی", "مراجعة ما درستُه سابقًا"],

  // When you can study
  ["Morning", "صبح", "الصباح"],
  ["Afternoon", "دوپہر", "بعد الظهر"],
  ["Evening", "شام", "المساء"],
  ["Late night", "رات گئے", "آخر الليل"],
  ["Weekends", "ہفتہ وار تعطیل", "عطلة نهاية الأسبوع"],

  // Age group
  ["Under 18", "18 سال سے کم", "أقل من 18 سنة"],
  ["18 to 24", "18 سے 24 سال", "من 18 إلى 24 سنة"],
  ["25 to 34", "25 سے 34 سال", "من 25 إلى 34 سنة"],
  ["35 to 49", "35 سے 49 سال", "من 35 إلى 49 سنة"],
  ["50 or older", "50 سال یا اس سے زیادہ", "50 سنة فأكثر"],

  // Messages
  ["Your background is saved.", "آپ کا پس منظر محفوظ ہو گیا۔", "تم حفظ خلفيتك."],
  ["Could not save your background.", "آپ کا پس منظر محفوظ نہیں ہو سکا۔", "تعذّر حفظ خلفيتك."],
];
