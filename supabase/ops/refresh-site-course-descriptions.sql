-- Bring the stored text of the website's 18 courses in the Al Hikma dashboard up to date.
-- Why: these courses were imported into the dashboard before every lesson became 30 minutes and before the age limits were replaced by
-- the Kids / Men / Women tags. Their stored description still has lines such as "Ages: From age 8, adults welcome" and "Class length:
-- 45 to 60 minutes", and students see that text on their course page. The website's own pages are written content and are already right.
--
-- What it does: for each of the 18 courses of the house academy whose stored description still contains an "Ages:" or "Class length:"
-- line, it replaces the description with the current text (the same text a fresh import writes: who the course is for, "Lesson length:
-- 30 minutes, up to 45 where the course needs it or on request", level, how a lesson goes, how long it takes). A course whose description no longer has those lines is NOT touched, so
-- anything you have rewritten by hand in the dashboard is safe. Nothing else changes: not the status, not the review fields, not the
-- lessons, not the students, not the public website. A published course stays published.
--
-- Paste ONE PART AT A TIME into the Supabase SQL editor and press Run (the editor shows only the last statement's result of a paste).
-- Order: PART 1 (look) -> PART 2 (update) -> PART 3 (check).

-- ===========================================================================================================================
-- PART 1: PREVIEW. Changes nothing. One row per course; "old_lines" shows the line students see today.
-- ===========================================================================================================================
select c.slug, c.status::text as status,
       (c.description ~ '(^|\n)(Ages: |Class length: )') as will_be_updated,
       coalesce(substring(c.description from '(?:^|\n)(Class length: [^\n]*)'), substring(c.description from '(?:^|\n)(Lesson length: [^\n]*)')) as length_line_today
from public.courses c
join public.academies a on a.id = c.academy_id
where a.is_house and a.deleted_at is null and c.deleted_at is null
  and c.slug = any(array[
    'noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz',
    'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran',
    'arabic-language', 'seerah', 'salah', 'taharah',
    'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners',
    'islamic-studies-for-women', 'umrah-rulings'
  ])
order by c.slug;

-- ===========================================================================================================================
-- PART 2: UPDATE. One statement, so every course is updated or none is. Lists each course it changed.
-- ===========================================================================================================================
update public.courses c
   set description = v.description
  from public.academies a,
       (values
    ('noorani-qaida', $d$Noorani Qaida is the short first book that teaches the Arabic letters, their sounds and how they join into words. Here it is taught live, one-to-one or in a small group, and it ends when the student can read Quran text slowly and correctly.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No Arabic needed

How a lesson goes
The teacher shares the page on screen and the student reads a line. Every wrong sound gets stopped and repeated on the spot, usually three or four times, until the mouth has it. The last few minutes go to the next small step, and the student leaves with one page to read aloud at home, to a parent if there is one. Children often do best with two shorter lessons than one long one, and the teacher will say so after the trial class.

How long it takes
A typical range is three to six months with three or four lessons a week. A child who reads Urdu or English easily tends to be faster, and a student who practices between lessons is faster than any of them. Nobody is moved on to the next page until the current one is clean.$d$),
    ('quran-reading', $d$Nazra means reading the Quran from the page. Once a student can read the letters, a teacher takes them through the Quran line by line, correcting pronunciation as they go, until they can recite on their own.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: Can read the Arabic letters

How a lesson goes
The student reads, the teacher listens and marks the mistakes. After the reading, the two go back over the places that went wrong, slowly. Most lessons end with the next section chosen and a line or two to practice. For a child, a parent in the room for the first few weeks helps more than any app.

How long it takes
Completing the whole Quran in nazra usually takes between one and two years at three or four lessons a week, but that varies a great deal with the age of the student and how much they read between lessons. Many families set a goal, such as one juz a month, and the teacher paces to it.$d$),
    ('tajweed', $d$Tajweed is the set of rules for reciting the Quran correctly: where each letter comes from, how long to hold a vowel and when sounds merge or stay clear. It is learned by reciting to a teacher who corrects you, with the rules as the reason behind each correction.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: Reads the Quran without spelling words out

How a lesson goes
A rule is explained briefly with two or three examples from the Quran, and then the student recites a passage and the teacher stops at every place the rule applies. Students often find the rules easier to remember once they have heard them corrected in their own voice. A lesson usually covers one rule and returns to the previous ones in passing.

How long it takes
A first pass through the main rules usually takes between four and eight months, depending on how often the student has lessons and how much they recite between them. The rules are understood quickly. Making them automatic takes much longer, and the teacher will say honestly where a student stands.$d$),
    ('quran-hifz', $d$Memorizing the Quran works when it follows a fixed daily routine: a new lesson, a revision of the last few days, and a revision of everything learned before. Online, a teacher hears each of the three, one student at a time.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: Reads the Quran fluently

How a lesson goes
The student recites the new lesson, then the recent one, then a section of the old portion, all from memory, while the teacher follows in the text. Mistakes are marked in the order they happen. Between lessons the student is expected to repeat the new lines many times, aloud, and to revise every day without a lesson. A lesson cannot replace that.

How long it takes
Pace varies more here than anywhere else, so any figure from a school should be treated carefully. Some students complete the whole Quran in two to three years, others take five or more, and some choose a smaller goal. The teacher sets a daily target after the trial and reviews it every month with the family.$d$),
    ('daily-duas', $d$The daily duas are the short supplications for waking up, eating, entering the home, travelling and many other moments. In this course a teacher helps a student say each one in correct Arabic, understand it, and know when to use it.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: Reading Arabic is helpful but not required

How a lesson goes
A lesson adds two or three duas. The teacher says each phrase, the student repeats it, and the teacher explains what it means and when it is said. A few minutes go to the ones learned last time. Parents are encouraged to say the new dua with the child at the right moment during the week, because a dua said at the right time is the one that stays.

How long it takes
A set of around twenty common duas takes most students two to three months with a lesson or two a week. It can run alongside a Quran reading course as a lighter second lesson.$d$),
    ('forty-hadith', $d$This course takes forty short, well-known hadith one at a time. For each, the student learns the Arabic words, what they mean, the situation they came from, and how to quote them accurately.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: Reads Arabic

How a lesson goes
Each lesson takes one hadith. The teacher reads it, the student repeats it, and the meaning is talked through in English. Then the earlier ones are said from memory. The student leaves with a single hadith to practice, which is usually enough, since short and clear sticks.

How long it takes
Forty hadith at one a week takes about nine months. At two a week it is closer to four or five. The teacher sets the pace after seeing how quickly the student memorizes.$d$),
    ('tafsir', $d$Tafsir is the explanation of the Quran: what the words mean, why a verse was revealed and what the scholars have said about it. In this course a teacher reads a passage with the student, explains it from the classical commentaries and asks what it means for daily life.

For: Men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No Arabic needed

How a lesson goes
The teacher and the student read a few verses together. The teacher explains word by word where it matters, then gives the meaning as the scholars gave it, and the student asks questions. There is no test. The aim is that the student can open the Quran afterwards and follow a page they could not follow before.

How long it takes
This is an open-ended course. Students commonly choose a short surah or a juz to begin with and continue from there. A juz usually takes between two and four months at one lesson a week, but the pace depends on the questions asked, which is as it should be.$d$),
    ('arabic-for-the-quran', $d$This course teaches the part of Arabic that appears most often in the Quran: its most frequent words, the way verbs change and how a simple sentence is built. The goal is that a student recognizes what they recite, not that they speak Arabic.

For: Men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: Reads Arabic script

How a lesson goes
Every lesson starts with a handful of words, shown in verses the student already knows. Then the teacher takes a passage and the student works out what it says, with help. Grammar appears when a verse needs it, so the rules arrive with a reason.

How long it takes
Students usually notice that they follow common phrases within two to three months of weekly lessons. A broader understanding of the shorter surahs takes about a year. The course does not make anyone fluent in Arabic. The next course does that.$d$),
    ('arabic-language', $d$This course teaches Modern Standard Arabic, the Arabic of books, news and formal speech, which is also the base for reading classical and Quranic Arabic. Lessons cover reading, writing, listening and speaking with a live teacher.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: Complete beginner to intermediate

How a lesson goes
Beginners spend the first lessons on sounds and script. After that, a lesson moves between a short new topic, speaking practice and a reading or writing task. The teacher uses English to explain a point and Arabic for everything else, as soon as the student can follow it.

How long it takes
Language learning is slow and the honest answer depends on how often the student practices. Many adults reach a comfortable basic level in a year with two or three lessons a week and some daily work between. Children usually need longer and enjoy it more with games.$d$),
    ('seerah', $d$The seerah is the life of the Prophet Muhammad, peace be upon him. This course follows it in order, from his birth to his death, with a teacher who tells the story from the early sources and draws out what it means for a Muslim today.

For: Men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No prior study needed

How a lesson goes
The teacher tells one part of the story at a time, in order, with the Quranic verses and hadith that bear on it. The student is asked questions, and is expected to ask them. The lesson ends with one thing taken from the events that the student can apply that week.

How long it takes
Covering the whole seerah properly takes about eight to twelve months at one lesson a week. Many students prefer to take it in two halves: Makkah first, then Madinah.$d$),
    ('salah', $d$This course teaches the five daily prayers step by step: the washing before them, the standing, bowing and prostration, what is said in each position, and what spoils the prayer. A teacher watches the student pray on camera and corrects what needs it.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No Arabic needed to begin

How a lesson goes
The teacher explains one part, shows it, and then the student does it on camera while the teacher watches. For a child, a parent can stand nearby. Words are learned a few lines at a time and practiced during the real prayers of the week. A lesson ends with a short revision of the earlier parts.

How long it takes
Most students learn the full prayer in four to eight weeks with two lessons a week. Learning it well takes longer, because the recitation is practiced in the actual prayers and not only in the lesson.$d$),
    ('taharah', $d$Taharah means purification. This short course teaches wudu, ghusl and tayammum, what makes each necessary, and how to keep your clothes and your prayer space clean enough to pray.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No Arabic needed

How a lesson goes
The teacher goes through one topic with examples from real life, such as a long drive or a school day. The student repeats it back in their own words, and the teacher answers questions on cases the family has run into. This is a course where questions are the lesson.

How long it takes
A month of weekly lessons covers the course. Families often follow it with the Learn to Pray course.$d$),
    ('islamic-beliefs', $d$This course covers the six articles of faith in Islam: belief in Allah, the angels, the revealed books, the prophets, the last day and destiny. Each one is explained in plain terms, with the verses and hadith it rests on.

For: Men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No prior study needed

How a lesson goes
A lesson takes one topic. The teacher states it, gives the verses and hadith, and takes questions, including the difficult ones. Students are encouraged to bring the hardest question they have. A short summary closes every lesson.

How long it takes
The course runs for about four to six weeks at one lesson a week. It can continue as a longer discussion class if the group wants it.$d$),
    ('essentials-of-islam', $d$Essentials of Islam is a four-month overview for children and beginners: belief, the five pillars, prayer and fasting, the stories of the prophets and everyday manners. It is the broad first course before any of the others.

For: Kids, men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No prior study needed

How a lesson goes
Lessons are conversation, a story, a few questions and a small thing to try during the week. Younger children are asked to draw or retell instead of write. The teacher keeps a note of what each child has covered so no topic is repeated.

How long it takes
Four months at one or two lessons a week. Many students carry on with a reading or memorization course afterwards.$d$),
    ('islam-for-new-muslims', $d$This course is for people who have recently become Muslim, or are about to. It goes at the student's pace, starts with prayer and the basic beliefs, and leaves room for the questions that come up when your life is changing.

For: Men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No prior knowledge assumed

How a lesson goes
The first lesson is mostly listening. The teacher asks what you want to know and what is worrying you, and plans from there. After that, each lesson takes one thing, such as the prayer, a pillar or a question you brought, and goes slowly. Nothing is rushed, and there is no pressure to change anything before you are ready.

How long it takes
There is no set length. Most people take a lesson a week for two or three months, then add a reading course if they want to learn Arabic. You choose when to carry on and when to pause.$d$),
    ('everyday-manners', $d$This course teaches children the manners of the Sunnah for the ordinary parts of the day: eating and drinking, greeting, speaking, visiting, and how to treat parents, neighbors and teachers.

For: Kids only
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No prior study needed

How a lesson goes
The teacher tells a short account from the life of the Prophet, peace be upon him, or from the companions, then asks the child what they would do in a similar situation. Each lesson ends with something small to try that week, and the next lesson starts with how it went.

How long it takes
The course takes around three months at a lesson a week. It combines well with Essentials of Islam.$d$),
    ('islamic-studies-for-women', $d$This is a course for women on daily religious life: prayer and fasting rulings, modesty, family rights and the questions women commonly ask. It is taught by a female teacher.

For: Women only
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No prior study needed

How a lesson goes
The teacher begins with one topic and the evidence for it. Then the time is open. This is a course where a student can ask what she has never been able to ask, and where the teacher will say plainly when an answer needs a scholar.

How long it takes
The course runs for about two to three months at a lesson a week, and many students continue in an open class after that.$d$),
    ('umrah-rulings', $d$This short course teaches the steps of Umrah in order: the intention and ihram, tawaf of the Kaaba, sa'i between Safa and Marwa, and trimming or shaving the hair. It also covers the mistakes pilgrims commonly make, so you know them before you go.

For: Men and women
Lesson length: 30 minutes, up to 45 where the course needs it or on request
Level: No prior study needed

How a lesson goes
Each lesson takes one stage of Umrah. The teacher explains the steps and the duas, and shows the route on a diagram. Students bring their own situation, such as traveling with elderly parents, and the lesson goes through what applies.

How long it takes
Most people take four lessons over a month before they travel. A single lesson is possible if time is short, and the teacher will say what it can cover.$d$)
       ) as v(slug, description)
 where a.id = c.academy_id and a.is_house and a.deleted_at is null
   and c.deleted_at is null and c.slug = v.slug
   and c.description ~ '(^|\n)(Ages: |Class length: )'
returning c.slug, c.status::text as status;

-- ===========================================================================================================================
-- PART 3: CHECK. Should show 0 in "still_old" and the number of courses in "now_30_minutes".
-- ===========================================================================================================================
select count(*) filter (where c.description ~ '(^|\n)(Ages: |Class length: )') as still_old,
       count(*) filter (where c.description like '%Lesson length: 30 minutes%') as now_30_minutes,
       count(*) as house_courses_checked
from public.courses c
join public.academies a on a.id = c.academy_id
where a.is_house and a.deleted_at is null and c.deleted_at is null
  and c.slug = any(array[
    'noorani-qaida', 'quran-reading', 'tajweed', 'quran-hifz',
    'daily-duas', 'forty-hadith', 'tafsir', 'arabic-for-the-quran',
    'arabic-language', 'seerah', 'salah', 'taharah',
    'islamic-beliefs', 'essentials-of-islam', 'islam-for-new-muslims', 'everyday-manners',
    'islamic-studies-for-women', 'umrah-rulings'
  ]);
