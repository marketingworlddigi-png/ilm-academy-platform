import type { Entry } from ".";

/** Copy for notices: the sentences built from a stored notice (class reminders, fees, receipts, admissions), the emails, and the student inbox. */
export const NOTIFICATIONS: readonly Entry[] = [
  // Notice sentences (also used in emails)
  ["Class: {title} at {when}", "کلاس: {title}، {when} پر", "حصة: {title} في {when}"],
  ["Class cancelled: {title}", "کلاس منسوخ: {title}", "أُلغيت الحصة: {title}"],
  ["{when}, {batch}", "{when}، {batch}", "{when}، {batch}"],
  ["You were added to {batch}", "آپ کو {batch} میں شامل کیا گیا", "تمت إضافتك إلى {batch}"],
  ["New fee: {title}", "نئی فیس: {title}", "رسوم جديدة: {title}"],
  ["{amount} due {date}, in {n} instalments", "{amount}، آخری تاریخ {date}، {n} اقساط میں", "{amount} تستحق في {date}، على {n} أقساط"],
  ["{amount} due {date}", "{amount}، آخری تاریخ {date}", "{amount} تستحق في {date}"],
  ["Overdue: {title} ({amount})", "تاخیر شدہ: {title} ({amount})", "متأخر: {title} ({amount})"],
  ["Due soon: {title} ({amount})", "جلد واجب الادا: {title} ({amount})", "يستحق قريبًا: {title} ({amount})"],
  ["Due {date}, instalment {no} of {of}", "آخری تاریخ {date}، قسط {no} از {of}", "تاريخ الاستحقاق {date}، القسط {no} من {of}"],
  ["Payment received: {amount}", "ادائیگی موصول ہوئی: {amount}", "تم استلام الدفعة: {amount}"],
  ["{title} (receipt {no})", "{title} (رسید {no})", "{title} (إيصال {no})"],
  ["Payment not accepted: {amount}", "ادائیگی قبول نہیں ہوئی: {amount}", "لم تُقبل الدفعة: {amount}"],
  ["A payment was cancelled: {amount}", "ایک ادائیگی منسوخ کر دی گئی: {amount}", "أُلغيت دفعة: {amount}"],
  ["{student} sent a payment of {amount}", "{student} نے {amount} کی ادائیگی بھیجی", "أرسل {student} دفعة بقيمة {amount}"],
  ["New admission request from {name}", "{name} کی طرف سے داخلے کی نئی درخواست", "طلب التحاق جديد من {name}"],
  ["General enquiry", "عمومی دریافت", "استفسار عام"],
  ["Your admission was approved", "آپ کا داخلہ منظور ہو گیا ہے", "تمت الموافقة على التحاقك"],
  ["Your admission request was not accepted", "آپ کی داخلے کی درخواست قبول نہیں ہوئی", "لم يُقبل طلب التحاقك"],
  ["The academy will contact you", "اکیڈمی آپ سے رابطہ کرے گی", "ستتواصل معك الأكاديمية"],

  // Email
  ["You get this email because you have an account with {academy}.", "آپ کو یہ ای میل اس لیے مل رہی ہے کہ {academy} میں آپ کا اکاؤنٹ ہے۔", "تصلك هذه الرسالة لأن لديك حسابًا لدى {academy}."],
  ["Turn off emails", "ای میلز بند کریں", "إيقاف رسائل البريد"],
  ["Open", "کھولیں", "افتح"],

  // Inbox
  ["Notifications", "اطلاعات", "الإشعارات"],
  ["Class reminders, fees, receipts and news from your academy.", "آپ کی اکیڈمی کی طرف سے کلاس کی یاد دہانیاں، فیسیں، رسیدیں اور خبریں۔", "تذكيرات الحصص والرسوم والإيصالات وأخبار أكاديميتك."],
  ["Email notifications", "ای میل اطلاعات", "إشعارات البريد الإلكتروني"],
  ["Emails are on. You get an email as well as a notice here.", "ای میلز چالو ہیں۔ آپ کو یہاں اطلاع کے ساتھ ای میل بھی ملتی ہے۔", "رسائل البريد مفعّلة. يصلك بريد إلكتروني إضافة إلى الإشعار هنا."],
  ["Emails are off. Notices only show here.", "ای میلز بند ہیں۔ اطلاعات صرف یہیں نظر آتی ہیں۔", "رسائل البريد متوقفة. تظهر الإشعارات هنا فقط."],
  ["Turn on emails", "ای میلز چالو کریں", "تشغيل رسائل البريد"],
  ["Emails are on.", "ای میلز چالو ہیں۔", "رسائل البريد مفعّلة."],
  ["Emails are off.", "ای میلز بند ہیں۔", "رسائل البريد متوقفة."],
  ["Mark all as read", "سب کو پڑھا ہوا نشان زد کریں", "تحديد الكل كمقروء"],
  ["All notices marked as read.", "تمام اطلاعات پڑھی ہوئی نشان زد ہو گئیں۔", "تم تحديد كل الإشعارات كمقروءة."],
  ["No notifications yet", "ابھی کوئی اطلاع نہیں", "لا توجد إشعارات بعد"],
  ["Reminders and news from your academy show up here.", "آپ کی اکیڈمی کی یاد دہانیاں اور خبریں یہاں نظر آتی ہیں۔", "تظهر هنا تذكيرات أكاديميتك وأخبارها."],
  ["Notifications are not available yet.", "اطلاعات ابھی دستیاب نہیں ہیں۔", "الإشعارات غير متاحة بعد."],
  ["Please try again later.", "براہِ کرم بعد میں دوبارہ کوشش کریں۔", "يُرجى المحاولة لاحقًا."],
  ["New", "نیا", "جديد"],
  ["Show older", "پرانی اطلاعات دکھائیں", "عرض الأقدم"],
  ["{n} unread", "{n} غیر پڑھی ہوئی", "{n} غير مقروءة"],
  ["Open notifications", "اطلاعات کھولیں", "افتح الإشعارات"],
  ["{n} new notification", "{n} نئی اطلاع|{n} نئی اطلاعات", "إشعار جديد|إشعاران جديدان|{n} إشعارات جديدة|{n} إشعارًا جديدًا"],
];
