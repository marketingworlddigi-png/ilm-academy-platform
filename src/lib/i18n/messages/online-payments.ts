import type { Entry } from ".";

/** Copy for paying a fee online, as a student sees it. (The academy's own settings page is plain English and is not translated.) Draft Urdu and Arabic: needs native review. */
export const ONLINE_PAYMENTS: readonly Entry[] = [
  ["Pay online", "آن لائن ادائیگی کریں", "ادفع عبر الإنترنت"],
  ["Pay now with your card or mobile wallet. Your receipt appears here as soon as the payment goes through.", "اپنے کارڈ یا موبائل والٹ سے ابھی ادائیگی کریں۔ ادائیگی مکمل ہوتے ہی آپ کی رسید یہاں نظر آ جائے گی۔", "ادفع الآن ببطاقتك أو محفظتك الإلكترونية. يظهر إيصالك هنا فور إتمام الدفع."],
  ["Practice mode: no real money moves.", "آزمائشی موڈ: کوئی اصل رقم منتقل نہیں ہوتی۔", "وضع تجريبي: لا تنتقل أي أموال حقيقية."],
  ["Amount to pay ({currency})", "ادا کی جانے والی رقم ({currency})", "المبلغ المراد دفعه ({currency})"],
  ["You can pay all of it or only part of it.", "آپ پوری رقم یا اس کا کچھ حصہ ادا کر سکتے ہیں۔", "يمكنك دفع المبلغ كله أو جزء منه فقط."],
  ["A payment is waiting to be confirmed. If you have already paid, it will show here in a few minutes.", "ایک ادائیگی کی تصدیق کا انتظار ہے۔ اگر آپ ادا کر چکے ہیں تو چند منٹ میں یہاں نظر آ جائے گی۔", "هناك دفعة بانتظار التأكيد. إن كنت قد دفعت فستظهر هنا خلال دقائق."],
  ["The academy is checking an online payment you made. They have been told. If money left your account, keep your receipt and contact them.", "اکیڈمی آپ کی آن لائن ادائیگی کی جانچ کر رہی ہے۔ انہیں اطلاع دے دی گئی ہے۔ اگر آپ کے اکاؤنٹ سے رقم کٹ گئی ہو تو اپنی رسید سنبھال کر رکھیں اور ان سے رابطہ کریں۔", "تراجع الأكاديمية دفعة أجريتها عبر الإنترنت وقد أُبلغت بها. إن خُصم المبلغ من حسابك فاحتفظ بإيصالك وتواصل معها."],
  ["Online payment is not available right now. Pay the way your academy shows above and send the proof.", "آن لائن ادائیگی ابھی دستیاب نہیں۔ اوپر دیے گئے طریقے سے ادا کریں اور ثبوت بھیج دیں۔", "الدفع عبر الإنترنت غير متاح الآن. ادفع بالطريقة التي تعرضها أكاديميتك أعلاه وأرسل الإثبات."],
  ["Enter the amount to pay, for example 25 or 49.50", "ادا کی جانے والی رقم لکھیں، مثلاً 25 یا 49.50", "أدخل المبلغ المراد دفعه، مثلًا 25 أو 49.50"],
  ["We could not start the payment. Please try again.", "ہم ادائیگی شروع نہیں کر سکے۔ براہِ کرم دوبارہ کوشش کریں۔", "تعذّر بدء الدفع. يرجى المحاولة مرة أخرى."],

  // The practice gateway's checkout page
  ["Practice payment", "آزمائشی ادائیگی", "دفعة تجريبية"],
  ["This practice gateway moves no real money and asks for no card details. It lets you and the academy try the whole payment flow.", "یہ آزمائشی گیٹ وے کوئی اصل رقم منتقل نہیں کرتا اور کارڈ کی تفصیل نہیں مانگتا۔ اس سے آپ اور اکیڈمی ادائیگی کا پورا عمل آزما سکتے ہیں۔", "هذه البوابة التجريبية لا تنقل أموالًا حقيقية ولا تطلب بيانات بطاقة. تتيح لك وللأكاديمية تجربة مسار الدفع كاملًا."],
  ["You are paying", "آپ ادا کر رہے ہیں", "أنت تدفع"],
  ["What should happen?", "کیا نتیجہ ہونا چاہیے؟", "ما النتيجة المطلوبة؟"],
  ["The payment succeeds", "ادائیگی کامیاب ہو جاتی ہے", "تنجح الدفعة"],
  ["The payment is declined", "ادائیگی مسترد ہو جاتی ہے", "تُرفض الدفعة"],
  ["The gateway reports a different amount", "گیٹ وے مختلف رقم بتاتا ہے", "تُبلغ البوابة عن مبلغ مختلف"],
  ["Pay with", "ادائیگی کا ذریعہ", "الدفع عبر"],
  ["Complete practice payment", "آزمائشی ادائیگی مکمل کریں", "إتمام الدفعة التجريبية"],
  ["Back to my fees", "میری فیس پر واپس جائیں", "العودة إلى رسومي"],
  ["This payment page is no longer open.", "یہ ادائیگی کا صفحہ اب کھلا نہیں ہے۔", "صفحة الدفع هذه لم تعد مفتوحة."],
  ["Your payment went through. Your receipt is in the list below.", "آپ کی ادائیگی ہو گئی۔ آپ کی رسید نیچے فہرست میں ہے۔", "تمت دفعتك. إيصالك في القائمة أدناه."],
  ["The practice payment was declined. Nothing was charged.", "آزمائشی ادائیگی مسترد ہو گئی۔ کچھ نہیں کاٹا گیا۔", "رُفضت الدفعة التجريبية. لم يُخصم أي مبلغ."],
  ["The gateway reported a different amount, so the academy was asked to check it.", "گیٹ وے نے مختلف رقم بتائی، اس لیے اکیڈمی سے جانچ کے لیے کہا گیا ہے۔", "أبلغت البوابة عن مبلغ مختلف، لذا طُلب من الأكاديمية مراجعته."],
  ["Your payment could not be confirmed. Please try again.", "آپ کی ادائیگی کی تصدیق نہ ہو سکی۔ براہِ کرم دوبارہ کوشش کریں۔", "تعذّر تأكيد دفعتك. يرجى المحاولة مرة أخرى."],
];
