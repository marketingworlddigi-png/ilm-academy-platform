import type { Entry } from ".";

/** Copy for discount codes as a student reads it, on their fees page. (The academy's own Discount codes page is plain English and is not translated.) */
export const COUPONS: readonly Entry[] = [
  ["Have a discount code?", "کیا آپ کے پاس رعایتی کوڈ ہے؟", "هل لديك رمز خصم؟"],
  ["Discount code", "رعایتی کوڈ", "رمز الخصم"],
  ["Apply code", "کوڈ لگائیں", "تطبيق الرمز"],
  ["The discount is taken off every instalment of this fee. A code can only be added before you send a payment.", "رعایت اس فیس کی ہر قسط میں سے کم کی جاتی ہے۔ کوڈ صرف ادائیگی بھیجنے سے پہلے لگایا جا سکتا ہے۔", "يُخصم المبلغ من كل قسط من هذه الرسوم. يمكن إضافة الرمز قبل إرسال أي دفعة فقط."],
  ["The discount is taken off this fee. A code can only be added before you send a payment.", "رعایت اس فیس میں سے کم کی جاتی ہے۔ کوڈ صرف ادائیگی بھیجنے سے پہلے لگایا جا سکتا ہے۔", "يُخصم المبلغ من هذه الرسوم. يمكن إضافة الرمز قبل إرسال أي دفعة فقط."],

  // What the action says
  ["Enter the discount code your academy gave you", "اپنی اکیڈمی کا دیا ہوا رعایتی کوڈ لکھیں", "أدخل رمز الخصم الذي أعطتك إياه أكاديميتك"],
  ["Your discount code was applied. The new amounts are shown below.", "آپ کا رعایتی کوڈ لگ گیا ہے۔ نئی رقوم نیچے دکھائی گئی ہیں۔", "تم تطبيق رمز الخصم. المبالغ الجديدة معروضة أدناه."],

  // Reasons the database gives (written there in English; shown here in the student's language)
  ["That code is not valid or has expired", "یہ کوڈ درست نہیں یا اس کی مدت ختم ہو چکی ہے", "هذا الرمز غير صالح أو انتهت صلاحيته"],
  ["That code is for a different course, so it does not apply to this fee", "یہ کوڈ کسی اور کورس کے لیے ہے، اس لیے اس فیس پر لاگو نہیں ہوتا", "هذا الرمز لدورة أخرى، لذا لا ينطبق على هذه الرسوم"],
  ["You have already used this code", "آپ یہ کوڈ پہلے استعمال کر چکے ہیں", "لقد استخدمت هذا الرمز من قبل"],
  ["A discount code has already been used on this fee", "اس فیس پر پہلے ہی رعایتی کوڈ لگ چکا ہے", "تم استخدام رمز خصم على هذه الرسوم من قبل"],
  ["This fee already has a discount", "اس فیس پر پہلے سے رعایت موجود ہے", "هذه الرسوم عليها خصم بالفعل"],
  ["A payment has already been sent on this fee, so a code cannot be added now. Ask your academy.", "اس فیس پر ادائیگی بھیجی جا چکی ہے، اس لیے اب کوڈ نہیں لگ سکتا۔ اپنی اکیڈمی سے پوچھیں۔", "تم إرسال دفعة على هذه الرسوم، لذا لا يمكن إضافة رمز الآن. اسأل أكاديميتك."],
  ["This fee is too small to take a discount", "یہ فیس اتنی کم ہے کہ اس پر رعایت نہیں دی جا سکتی", "هذه الرسوم أقل من أن يُطبَّق عليها خصم"],
  ["Only students of this academy can use its codes", "اس اکیڈمی کے کوڈ صرف اسی کے طلبہ استعمال کر سکتے ہیں", "رموز هذه الأكاديمية لا يستخدمها إلا طلابها"],
];
