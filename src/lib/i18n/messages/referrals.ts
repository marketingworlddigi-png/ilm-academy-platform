import type { Entry } from ".";

/** Copy for refer-a-family as a student reads it: the Refer a family page, the credit box on My fees, and what the actions say.
 *  (The academy's own Referrals page, under Fees, is plain English and is not translated.) */
export const REFERRALS: readonly Entry[] = [
  // The Refer a family page
  ["Refer a family", "ایک خاندان کو متعارف کروائیں", "إحالة أسرة"],
  ["Tell a family you know about the academy. When they start and pay their first fee, you both get a credit.", "کسی جاننے والے خاندان کو اکیڈمی کے بارے میں بتائیں۔ جب وہ شروع کر کے اپنی پہلی فیس ادا کریں گے تو آپ دونوں کو کریڈٹ ملے گا۔", "عرّف أسرة تعرفها بالأكاديمية. وعندما تبدأ وتدفع رسومها الأولى، يحصل كلاكما على رصيد."],
  ["Referrals are not open yet", "ریفرل ابھی شروع نہیں ہوئے", "الإحالات غير متاحة بعد"],
  ["When your academy switches referrals on, your personal code appears here.", "جب آپ کی اکیڈمی ریفرل چالو کرے گی تو آپ کا ذاتی کوڈ یہاں نظر آئے گا۔", "عندما تفعّل أكاديميتك الإحالات، يظهر رمزك الشخصي هنا."],
  ["Your code", "آپ کا کوڈ", "رمزك"],
  ["Your link", "آپ کا لنک", "رابطك"],
  ["Share the link, or give the code to the family. They can type it in the box on the free trial form.", "لنک شیئر کریں، یا کوڈ اس خاندان کو دے دیں۔ وہ اسے مفت ٹرائل فارم کے خانے میں لکھ سکتے ہیں۔", "شارك الرابط، أو أعطِ الرمز للأسرة. يمكنهم كتابته في الخانة الموجودة في نموذج الحصة التجريبية المجانية."],
  ["Share on WhatsApp", "واٹس ایپ پر شیئر کریں", "مشاركة عبر واتساب"],
  ["Send by email", "ای میل سے بھیجیں", "إرسال بالبريد الإلكتروني"],
  ["Copy link", "لنک کاپی کریں", "نسخ الرابط"],
  ["Link copied", "لنک کاپی ہو گیا", "تم نسخ الرابط"],
  ["A free trial class you may like", "ایک مفت ٹرائل کلاس جو آپ کو پسند آ سکتی ہے", "حصة تجريبية مجانية قد تعجبكم"],
  ["I study with {academy}. You can ask for a free trial class here:", "میری تعلیم {academy} میں جاری ہے۔ آپ یہاں مفت ٹرائل کلاس مانگ سکتے ہیں:", "أدرس مع {academy}. يمكنكم طلب حصة تجريبية مجانية من هنا:"],
  ["Give your code or link to a family that has not studied with us.", "اپنا کوڈ یا لنک ایسے خاندان کو دیں جس نے ہمارے ساتھ پہلے نہیں پڑھا۔", "أعطِ رمزك أو رابطك لأسرة لم تدرس معنا من قبل."],
  ["They ask for a free trial and enter your code.", "وہ مفت ٹرائل مانگتے ہیں اور آپ کا کوڈ لکھتے ہیں۔", "يطلبون حصة تجريبية مجانية ويكتبون رمزك."],
  ["When their first fee is paid and approved, you both get {percent}% off one month of fees.", "جب ان کی پہلی فیس ادا ہو کر منظور ہو جائے تو آپ دونوں کو ایک مہینے کی فیس پر {percent}% رعایت ملتی ہے۔", "عندما تُدفع رسومهم الأولى وتُعتمد، يحصل كلاكما على خصم {percent}% على رسوم شهر واحد."],
  ["A credit lasts 12 months. It comes off one fee that has no discount and no payment sent yet.", "کریڈٹ 12 مہینے تک چلتا ہے۔ یہ ایسی ایک فیس میں سے کم ہوتا ہے جس پر رعایت نہ ہو اور ابھی کوئی ادائیگی نہ بھیجی گئی ہو۔", "يبقى الرصيد صالحًا 12 شهرًا. ويُخصم من رسوم واحدة لا خصم عليها ولم تُرسل عنها أي دفعة بعد."],

  // Credits
  ["Your credits", "آپ کے کریڈٹ", "أرصدتك"],
  ["No credits yet. One appears here when a family you told us about pays their first fee.", "ابھی کوئی کریڈٹ نہیں۔ جب آپ کا بتایا ہوا کوئی خاندان اپنی پہلی فیس ادا کرے گا تو ایک کریڈٹ یہاں نظر آئے گا۔", "لا توجد أرصدة بعد. يظهر رصيد هنا عندما تدفع أسرة عرّفتنا بها رسومها الأولى."],
  ["{percent}% off one month of fees", "ایک مہینے کی فیس پر {percent}% رعایت", "خصم {percent}% على رسوم شهر واحد"],
  ["Thank you for telling a family about us", "کسی خاندان کو ہمارے بارے میں بتانے کا شکریہ", "شكرًا لأنك عرّفت أسرة بنا"],
  ["Welcome credit for joining through a referral", "ریفرل کے ذریعے شامل ہونے پر خوش آمدیدی کریڈٹ", "رصيد ترحيبي للانضمام عبر إحالة"],
  ["Used on", "یہاں استعمال ہوا", "استُخدم على"],
  ["Use before {date}", "{date} سے پہلے استعمال کریں", "يُستخدم قبل {date}"],
  ["Use a credit on My fees", "اپنی فیسوں میں کریڈٹ استعمال کریں", "استخدم رصيدًا في رسومي"],
  ["Ready to use", "استعمال کے لیے تیار", "جاهز للاستخدام"],
  ["Used", "استعمال ہو چکا", "مُستخدَم"],

  // Families the student told us about
  ["Families you told us about", "جن خاندانوں کے بارے میں آپ نے بتایا", "الأسر التي عرّفتنا بها"],
  ["None yet. We only show when a request was made and how far it got, never a name.", "ابھی کوئی نہیں۔ ہم صرف یہ دکھاتے ہیں کہ درخواست کب ہوئی اور کہاں تک پہنچی، کبھی کوئی نام نہیں۔", "لا شيء بعد. نعرض فقط متى قُدّم الطلب وإلى أي مرحلة وصل، ولا نعرض أي اسم أبدًا."],
  ["Request made {date}", "درخواست {date} کو ہوئی", "قُدّم الطلب في {date}"],
  ["Waiting for a first payment", "پہلی ادائیگی کا انتظار", "بانتظار الدفعة الأولى"],
  ["Credit given", "کریڈٹ دے دیا گیا", "تم منح الرصيد"],
  ["Closed", "بند", "مغلق"],

  // The credit box on My fees
  ["Your referral credit", "آپ کا ریفرل کریڈٹ", "رصيد الإحالة الخاص بك"],
  [
    "You have {n} referral credit. Open a fee below that has no discount and no payment yet, and choose Use a referral credit.",
    "آپ کے پاس {n} ریفرل کریڈٹ ہے۔ نیچے ایسی فیس کھولیں جس پر رعایت نہ ہو اور ابھی کوئی ادائیگی نہ بھیجی گئی ہو، پھر «ریفرل کریڈٹ استعمال کریں» چنیں۔|آپ کے پاس {n} ریفرل کریڈٹ ہیں۔ نیچے ایسی فیس کھولیں جس پر رعایت نہ ہو اور ابھی کوئی ادائیگی نہ بھیجی گئی ہو، پھر «ریفرل کریڈٹ استعمال کریں» چنیں۔",
    "لديك رصيد إحالة واحد. افتح أدناه رسومًا لا خصم عليها ولم تُرسل عنها أي دفعة بعد، ثم اختر «استخدام رصيد إحالة».|لديك رصيدا إحالة. افتح أدناه رسومًا لا خصم عليها ولم تُرسل عنها أي دفعة بعد، ثم اختر «استخدام رصيد إحالة».|لديك {n} أرصدة إحالة. افتح أدناه رسومًا لا خصم عليها ولم تُرسل عنها أي دفعة بعد، ثم اختر «استخدام رصيد إحالة».|لديك {n} رصيد إحالة. افتح أدناه رسومًا لا خصم عليها ولم تُرسل عنها أي دفعة بعد، ثم اختر «استخدام رصيد إحالة».",
  ],
  ["Use a referral credit", "ریفرل کریڈٹ استعمال کریں", "استخدام رصيد إحالة"],
  ["Choose a credit", "کریڈٹ چنیں", "اختر رصيدًا"],
  ["{percent}% off, use before {date}", "{percent}% رعایت، {date} سے پہلے استعمال کریں", "خصم {percent}%، يُستخدم قبل {date}"],
  ["Use credit", "کریڈٹ استعمال کریں", "استخدام الرصيد"],
  ["The credit comes off this fee only. Add it before you send a payment. A fee that already has a discount cannot take a credit.", "کریڈٹ صرف اسی فیس میں سے کم ہوگا۔ اسے ادائیگی بھیجنے سے پہلے لگائیں۔ جس فیس پر پہلے سے رعایت ہو اس پر کریڈٹ نہیں لگ سکتا۔", "يُخصم الرصيد من هذه الرسوم فقط. أضفه قبل إرسال أي دفعة. ولا يمكن إضافة رصيد إلى رسوم عليها خصم بالفعل."],

  // What the action says
  ["Choose the credit you want to use", "وہ کریڈٹ چنیں جو آپ استعمال کرنا چاہتے ہیں", "اختر الرصيد الذي تريد استخدامه"],
  ["Your referral credit was applied. The new amount is shown below.", "آپ کا ریفرل کریڈٹ لگ گیا ہے۔ نئی رقم نیچے دکھائی گئی ہے۔", "تم تطبيق رصيد الإحالة. المبلغ الجديد معروض أدناه."],

  // Messages the database gives a student
  ["Credit not found", "کریڈٹ نہیں ملا", "الرصيد غير موجود"],
  ["This credit has already been used", "یہ کریڈٹ پہلے ہی استعمال ہو چکا ہے", "استُخدم هذا الرصيد من قبل"],
  ["This credit has expired", "اس کریڈٹ کی مدت ختم ہو چکی ہے", "انتهت صلاحية هذا الرصيد"],
  ["This fee already has a discount, so a credit cannot be added", "اس فیس پر پہلے سے رعایت ہے، اس لیے کریڈٹ نہیں لگایا جا سکتا", "هذه الرسوم عليها خصم بالفعل، لذا لا يمكن إضافة رصيد"],
  ["A payment has already been sent for this fee, so a credit cannot be added", "اس فیس کی ادائیگی پہلے ہی بھیجی جا چکی ہے، اس لیے کریڈٹ نہیں لگایا جا سکتا", "أُرسلت دفعة لهذه الرسوم بالفعل، لذا لا يمكن إضافة رصيد"],
  ["This fee is too small to take a credit", "یہ فیس اتنی کم ہے کہ اس پر کریڈٹ نہیں لگ سکتا", "هذه الرسوم أقل من أن يُخصم منها رصيد"],
  ["Referrals are not switched on for this academy", "اس اکیڈمی میں ریفرل چالو نہیں ہیں", "الإحالات غير مفعّلة في هذه الأكاديمية"],
  ["Could not make a code just now. Please try again.", "ابھی کوڈ نہیں بنایا جا سکا۔ براہ کرم دوبارہ کوشش کریں۔", "تعذّر إنشاء الرمز الآن. يرجى المحاولة مرة أخرى."],
];
