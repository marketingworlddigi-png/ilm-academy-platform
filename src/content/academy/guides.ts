/**
 * Guides for parents and new learners. Each one answers a question people type into a search box, starts with the answer and then
 * gives the detail. They are short on purpose. Each links to the course it leads to.
 *
 * Religious content here must be read by a qualified person before launch. Nothing names a school of thought.
 */
import type { GuidePhotoKey } from "./guide-photos";

export type GuideBlock = { h: string; p?: string[]; list?: string[]; ordered?: boolean };

export type AcademyGuide = {
  slug: string;
  /** The photograph shown with this guide, from guide-photos.ts. One for each guide. */
  photo: GuidePhotoKey;
  title: string;
  seoTitle: string;
  description: string;
  /** The direct answer, shown first and used as the page's short answer. */
  answer: string;
  minutes: number;
  blocks: GuideBlock[];
  courses: string[];
  related: string[];
};

export const GUIDES: AcademyGuide[] = [
  {
    slug: "what-age-to-start-quran-classes",
    photo: "arched-corridor",
    title: "What age should a child start Quran classes?",
    seoTitle: "What Age Should a Child Start Quran Classes? A Parent's Guide",
    description: "Most children are ready for Quran lessons between five and seven. How to tell if yours is, what to do if not yet, and how to start well.",
    answer: "Most children are ready to start learning to read the Quran between five and seven, when they can sit for 20 to 30 minutes and have started to read in English. A younger child can begin earlier with sounds and short duas, in a few minutes at a time.",
    minutes: 4,
    blocks: [
      {
        h: "Five to seven is the usual range",
        p: [
          "By five, most children can name letters and copy a sound. By six or seven, many read simple English words. That is the point at which the Arabic letters stop being a game and start being a skill, and when a short lesson once a day makes sense.",
          "Some children are ready sooner, and some are not ready until eight. Neither is a problem. A child who starts at eight with a good teacher often catches up with a child who started at five and struggled.",
        ],
      },
      {
        h: "Signs your child is ready",
        p: ["You do not need all of these, but most should be true."],
        list: [
          "They can sit and look at a page with an adult for ten minutes without leaving.",
          "They can say a sound after you, and say it again when you ask.",
          "They like being read to and ask to hear things again.",
          "They know the English alphabet, or most of it.",
          "They are willing to talk to someone who is not a parent on a screen.",
        ],
      },
      {
        h: "If they are younger than five",
        p: [
          "Skip the letters. Say the daily duas aloud together, short ones to begin with, and listen to a recitation of a short surah while they play or in the car. A child who hears the Quran every day learns the sound of it long before they can read it.",
          "We take children younger than five too, as long as they can follow a lesson. The teacher keeps it like a game, with sounds and short duas, and a parent stays nearby. If your child cries or goes quiet, stop and try again in six months.",
        ],
      },
      {
        h: "What the first month looks like",
        p: [
          "Expect a few letters a week. Most children start with Noorani Qaida, and for the first month the teacher will mostly work on sounds, because the shapes are the easy part. Practice at home for five minutes a day is better than twenty minutes twice a week.",
          "Sit with your child for the first few lessons, even if you cannot read Arabic yourself. You do not need to correct anything. Being there tells your child the lesson matters.",
        ],
      },
    ],
    courses: ["noorani-qaida", "daily-duas"],
    related: ["how-long-does-it-take-to-learn-to-read-the-quran", "online-quran-classes-safe-for-children"],
  },
  {
    slug: "how-long-does-it-take-to-learn-to-read-the-quran",
    photo: "quran-cover",
    title: "How long does it take to learn to read the Quran?",
    seoTitle: "How Long Does It Take to Learn to Read the Quran? Honest Timelines",
    description: "Realistic timelines for learning to read the Quran: from the letters to fluent reading, for children and adults, and what makes it faster or slower.",
    answer: "Most students take between three and six months to learn the Arabic letters and read short words, and another one to two years to read the whole Quran with a teacher. The range is wide. How often a student practices matters more than how often they have lessons.",
    minutes: 5,
    blocks: [
      {
        h: "Two stages, not one",
        p: [
          "People ask this as if there were one finish line. There are two. The first is learning the letters, the vowels and how to join them: Noorani Qaida, or a similar book. The second is reading the Quran itself, page after page, until it is fluent.",
        ],
      },
      {
        h: "Stage one: the letters",
        p: [
          "A typical range is three to six months at three or four lessons a week. A child who is already reading English comfortably tends to be at the shorter end. An adult who practices every day can finish in two or three months. A student who has lessons but never opens the book between them may be at it for a year.",
        ],
      },
      {
        h: "Stage two: reading the Quran",
        p: [
          "To get through the whole Quran in nazra, reading from the page with a teacher, expect somewhere between one and two years at three or four lessons a week. A juz a month is a gentler pace that many families choose, and at that pace the whole Quran takes thirty months, which is two and a half years. Many students go faster in the last third, because the earlier pages have trained their eyes.",
          "Fluency comes later, and it comes from reading the same material many times. A student who has finished the Quran once will often read it much better the second time.",
        ],
      },
      {
        h: "What makes it faster",
        p: ["Here is what we see in students who move quickly."],
        list: [
          "Practice on the days without a lesson, even for ten minutes.",
          "The same teacher each week, who remembers where the student was last time.",
          "A calm place to read with no screen but the lesson.",
          "A parent who asks to hear the page, without needing to know Arabic.",
          "Sleep and a regular time. Lessons at 8 pm after a long day do not go as well as lessons at 4 pm.",
        ],
      },
      {
        h: "What makes it slower",
        p: [
          "Skipping weeks, changing teachers often, moving on before the page is clean, and long gaps over holidays. None of these is a disaster. They are the reasons a student is still on the same book after a year.",
        ],
      },
    ],
    courses: ["noorani-qaida", "quran-reading"],
    related: ["what-age-to-start-quran-classes", "learn-to-read-quran-as-an-adult"],
  },
  {
    slug: "learn-to-read-quran-as-an-adult",
    photo: "majlis-reading",
    title: "How to learn to read the Quran as an adult beginner",
    seoTitle: "Learn to Read the Quran as an Adult Beginner: A Practical Plan",
    description: "A plan for adults who never learned to read the Quran: where to start, how often to practice, what to expect and how to deal with embarrassment.",
    answer: "Adults learn to read the Quran by starting with the Arabic letters and sounds, one-to-one with a teacher, and practicing 10 to 15 minutes a day. Most adults who do this read short passages slowly within three months. It is never too late.",
    minutes: 5,
    blocks: [
      {
        h: "You are not the only one",
        p: [
          "Plenty of adult Muslims in Britain, Europe, America, Canada and Australia never learned to read the Quran as children, or learned it by ear and cannot read the page. Most keep it to themselves. The Prophet, peace be upon him, said that the one who recites the Quran and finds it difficult, stumbling over it, has two rewards (reported in Bukhari and Muslim). That is the situation of every adult who begins now.",
        ],
      },
      {
        h: "Where to start",
        p: [
          "Start with the letters, and do it with a teacher, not an app by yourself. An app will tell you a sound is right when it is not. A teacher hears the sound and stops you.",
        ],
        list: [
          "Weeks 1 to 4: the 28 letters, the three short vowels and the sounds that do not exist in English.",
          "Weeks 5 to 8: long vowels, sukoon and shaddah, and joining letters into words.",
          "Weeks 9 to 12: reading lines of short surahs, slowly, with the teacher stopping you at every mistake.",
        ],
        ordered: false,
      },
      {
        h: "How much to practice",
        p: [
          "Ten to fifteen minutes a day, every day. If you can do only five, do five. An adult who reads for ten minutes daily and has two lessons a week will usually pass someone who has four lessons and does nothing between them.",
          "Read aloud, not in your head. The mouth has to learn the sounds, and it only does that when it makes them.",
        ],
      },
      {
        h: "The embarrassment",
        p: [
          "It goes quickly. Your teacher has taught adults who are older than you, and who started with less. In a one-to-one lesson, no one else hears you. In a small group, everyone else is also starting.",
        ],
      },
    ],
    courses: ["noorani-qaida", "quran-reading", "tajweed"],
    related: ["how-long-does-it-take-to-learn-to-read-the-quran", "noorani-qaida-or-straight-to-the-quran", "how-to-choose-an-online-quran-teacher"],
  },
  {
    slug: "how-to-choose-an-online-quran-teacher",
    photo: "academy-lesson",
    title: "How to choose an online Quran teacher",
    seoTitle: "How to Choose an Online Quran Teacher: 8 Checks Before You Pay",
    description: "A checklist for parents choosing an online Quran teacher or academy: what to ask, what to watch in a trial lesson, and the warning signs.",
    answer: "Choose an online Quran teacher by taking a trial lesson and checking eight things: that they listen more than they talk, correct mistakes on the spot, are patient with a child, work in your time zone, give a written plan, tell you the price in writing, let you sit in, and follow clear child-safety rules.",
    minutes: 5,
    blocks: [
      {
        h: "Take the trial, and watch it",
        p: [
          "Do not decide from a website, including this one. Book the trial and sit in. Fifteen minutes will tell you more than any page.",
        ],
      },
      {
        h: "What to look for",
        p: ["These are the things we would check if we were the parent."],
        list: [
          "The teacher listens first. A good teacher lets the student read a line before saying anything.",
          "Mistakes are corrected in the moment, not saved for the end. A student who is told at the end that three words were wrong will not remember which.",
          "Patience. Your child may be shy on screen. A good teacher waits and tries again without sighing.",
          "Time zone. Ask what time the lesson will be in your own zone. A teacher who can only offer 5 am or 11 pm is not a good fit.",
          "A plan in writing: what course, how many lessons a week, what the first month will cover.",
          "A price in writing, in your currency, with no setup fee and no long contract.",
          "You can sit in. If a school objects to a parent in the room, walk away.",
          "Clear child-safety rules: a lesson link only, no private messages to children, and a clear way to report a concern.",
        ],
      },
      {
        h: "Warning signs",
        list: [
          "Promises of a fixed date for finishing the Quran or memorizing it.",
          "Pressure to pay a year in advance.",
          "A teacher who asks for your child's personal account on a chat app.",
          "A trial that is mostly a sales talk.",
          "No named teacher until after you have paid.",
        ],
      },
      {
        h: "Ask about credentials, but ask the right question",
        p: [
          "A certificate can mean a lot or nothing. Ask the teacher who taught them, how long they studied and what they can recite for you now. A teacher who can name their own teachers and recite on the spot is usually a better sign than a long list of certificates.",
        ],
      },
    ],
    courses: ["quran-reading"],
    related: ["online-quran-classes-safe-for-children", "what-age-to-start-quran-classes"],
  },
  {
    slug: "online-quran-classes-safe-for-children",
    photo: "child-keyboard",
    title: "Are online Quran classes safe for children?",
    seoTitle: "Are Online Quran Classes Safe for Children? What Parents Should Check",
    description: "What makes online Quran lessons safe for a child, the rules a good academy keeps, and what a parent can do to check.",
    answer: "Online Quran classes can be safe for children when an academy keeps a few firm rules: lessons only on a lesson link, a parent welcome in the room, no private messages to children and a way to report a concern. A parent can check each of these before the first lesson.",
    minutes: 4,
    blocks: [
      {
        h: "What can go wrong",
        p: [
          "Mostly the same as any online contact with an adult: a teacher who messages a child privately, asks them to move to a chat app, or is alone with them in a way a parent cannot see. A good academy has rules against all of these, and tells you what they are.",
        ],
      },
      {
        h: "Questions to ask the academy",
        list: [
          "Can I sit in on any lesson?",
          "Do teachers ever contact my child outside the lesson?",
          "Who else, besides the teacher, can join or see my child's lesson?",
          "What checks are made on teachers?",
          "How do I report a concern, and what happens afterwards?",
        ],
      },
      {
        h: "What you can do at home",
        list: [
          "Put the device in a shared room, not a bedroom. For children under 10, an adult should be nearby for the whole lesson.",
          "Stay nearby for the first few lessons and check in from time to time.",
          "Use the lesson link you were sent, not a personal account.",
          "Tell your child they can stop a lesson and come to you at any time, and that they will not be in trouble.",
        ],
      },
      {
        h: "Our own rules",
        p: [
          "They are on the Safeguarding page, and every teacher signs them. If an academy cannot show you theirs, do not book.",
        ],
      },
    ],
    courses: ["noorani-qaida", "quran-reading"],
    related: ["how-to-choose-an-online-quran-teacher", "what-age-to-start-quran-classes"],
  },
  {
    slug: "how-to-memorize-the-quran-with-a-busy-schedule",
    photo: "lap-quran",
    title: "How to start memorizing the Quran with a busy schedule",
    seoTitle: "How to Start Memorizing the Quran with a Busy Schedule: A Daily Plan",
    description: "A realistic daily routine for hifz that works around school or work: how much to memorize, how to revise and how to avoid losing what you learned.",
    answer: "Start memorizing the Quran with a fixed daily routine of about 30 to 45 minutes: a few new lines, a revision of the last few days, and a revision of older material. Memorizing a little each day and revising what you have already learned matters more than racing ahead.",
    minutes: 5,
    blocks: [
      {
        h: "The three parts of a day",
        p: ["Every memorization routine has three pieces, whatever it is called."],
        list: [
          "New lesson: a few lines. Beginners often start with three to five, and increase slowly.",
          "Recent revision: the lessons from the last several days, said from memory.",
          "Old revision: a part of everything memorized before, in a cycle, so nothing goes stale.",
        ],
      },
      {
        h: "Do the new lesson at the best time of day",
        p: [
          "When you are fresh. For many people that is right after fajr. For a child at school it may be before leaving or straight after coming home. Do not leave it for the last thing at night.",
        ],
      },
      {
        h: "Revision matters more than the new lesson",
        p: [
          "A student who adds a page a day and does not revise will have lost most of it in a month. A student who adds half a page and revises daily keeps it. When a student is behind, cut the new lesson, not the revision.",
        ],
      },
      {
        h: "Say it aloud, many times",
        p: [
          "Read the new lines over, then say them with the page closed. Repeat until the page is not needed, then say them again the next day. Saying a line twenty times in a day is not too many.",
        ],
      },
      {
        h: "Tajweed from the start",
        p: [
          "Memorizing a line wrongly and fixing it later is slower than learning it right. A teacher who listens to the new lesson can stop a wrong sound before it sets.",
        ],
      },
      {
        h: "A realistic goal",
        p: [
          "Many adults start with the last juz, or with the surahs they pray with. Children with a regular routine, a teacher and a parent who hears the revision often complete the Quran in a few years. We do not promise a date, and you should be careful of any school that does.",
        ],
      },
    ],
    courses: ["quran-hifz", "tajweed"],
    related: ["what-is-tajweed-and-do-you-need-it", "quran-lessons-during-ramadan"],
  },
  {
    slug: "quran-lessons-during-ramadan",
    photo: "mosque-ramadan",
    title: "Quran lessons during Ramadan: how to plan the month",
    seoTitle: "Quran Lessons During Ramadan: How to Plan Lessons, Revision and Rest",
    description: "How to plan Quran lessons in Ramadan: when to schedule them, what to do with a lighter timetable and how to keep progress without burning out.",
    answer: "In Ramadan, most families do better with lessons earlier in the day, a lighter schedule and a focus on recitation and revision, not new material. Lessons in the last hour before iftar, or late at night, are the ones most likely to be missed.",
    minutes: 4,
    blocks: [
      {
        h: "Ramadan moves, and so does the timetable",
        p: [
          "Ramadan comes about ten or eleven days earlier each year, so the same month falls in winter one decade and in summer a few years later. A fast in June in the UK, Canada or the northern states is long, and children, adults and teachers are tired in the afternoon.",
        ],
      },
      {
        h: "When lessons work",
        list: [
          "After fajr, if the student has gone back to bed or is awake anyway.",
          "In the early afternoon, for older students and adults who are not at work.",
          "After taraweeh, for adults. Not for children.",
          "Not in the hour before iftar. Energy is lowest and families are busy.",
        ],
      },
      {
        h: "What to do in the lessons",
        p: [
          "Many students pause new material in Ramadan and use the lessons to recite what they know, with the teacher listening. A hifz student revises. A reading student reads the same portion several times until it is clean. This keeps the month for recitation, and the new lesson can start again after Eid.",
        ],
      },
      {
        h: "Aiming to finish the Quran",
        p: [
          "Many Muslims try to complete a full reading of the Quran in Ramadan. Divided across thirty days it is about a juz a day. A student who is still learning to read may aim for a smaller target, such as a few pages a day, and a teacher can help set one.",
        ],
      },
      {
        h: "Eid and the days around it",
        p: [
          "Lessons around Eid are moved, not skipped. Tell us as soon as you know, and at least 12 hours before the lesson, and we will set a new time.",
        ],
      },
    ],
    courses: ["quran-reading", "quran-hifz"],
    related: ["how-to-memorize-the-quran-with-a-busy-schedule", "what-age-to-start-quran-classes"],
  },
  {
    slug: "how-to-set-up-for-an-online-quran-lesson",
    photo: "laptop-hand",
    title: "How to set up your home for an online Quran lesson",
    seoTitle: "How to Set Up for an Online Quran Lesson: Space, Device and Routine",
    description: "What you need for an online Quran lesson at home: the device, the screen, the sound, the space and a simple routine for the first week.",
    answer: "For an online Quran lesson you need a device with a camera and microphone, a steady internet connection, a quiet corner and a Quran or the page open on screen. Put the device on a stable surface at eye level and keep the sound clear.",
    minutes: 3,
    blocks: [
      {
        h: "The device",
        p: [
          "A laptop or a tablet is better than a phone, because the page is easier to read on a larger screen. A phone works if you have nothing else. Put it on a stand or lean it against something so it does not move.",
        ],
      },
      {
        h: "Sound",
        p: [
          "The teacher has to hear every letter. Close the door, turn off the television and mute other devices. A pair of earphones with a microphone helps in a busy home, though many students are fine without them.",
        ],
      },
      {
        h: "The space",
        list: [
          "A corner with a table, where the student can sit upright and look at the screen.",
          "A light in front of the student, not behind them.",
          "A copy of the Quran or the book the teacher asked for, a pencil and a notebook.",
          "Water, because reciting dries the throat.",
        ],
      },
      {
        h: "Five minutes before",
        p: [
          "Open the lesson link a few minutes early, check the camera and the sound, and say hello. Younger children settle better if they have a few minutes of quiet beforehand rather than coming straight from play.",
        ],
      },
      {
        h: "After the lesson",
        p: [
          "Read the note the teacher sends and practice the same page the next day, even for five minutes. The first week sets the habit.",
        ],
      },
    ],
    courses: ["noorani-qaida", "quran-reading"],
    related: ["online-quran-classes-safe-for-children", "what-age-to-start-quran-classes"],
  },
  {
    slug: "how-to-pray-first-steps-for-new-muslims",
    photo: "prayer-mat",
    title: "How to pray: first steps for new Muslims",
    seoTitle: "How to Pray for New Muslims: A Gentle First Week",
    description: "A calm first week for a new Muslim learning to pray: what to learn first, what you can leave until later and who to ask when you are not sure.",
    answer: "A new Muslim can start praying by learning the shortest correct form of the prayer first, with a teacher watching and correcting, and adding to it over the first weeks. Prayer is learned by doing it, so it is better to start with something small you can do than to wait until you know everything.",
    minutes: 4,
    blocks: [
      {
        h: "You do not need to know it all first",
        p: [
          "A lot of new Muslims wait to pray until they have learned everything and then do not start. Many teachers advise the opposite: learn the shortest correct version of the prayer and begin, then add to it each week.",
        ],
      },
      {
        h: "What to learn in what order",
        p: ["The usual order is below. Take the number of weeks that suits you."],
        list: [
          "Wudu, the washing before prayer, with its steps in order.",
          "The words of the opening chapter of the Quran, Al-Fatihah, and a short surah, learned a line at a time.",
          "The movements: standing, bowing, prostrating and sitting, and the words said in each.",
          "The ending of the prayer.",
          "The times of the five prayers and how to find them each day.",
        ],
        ordered: true,
      },
      {
        h: "Do not worry about the Arabic yet",
        p: [
          "Learn the Arabic words by ear, from a teacher, with their meaning in English next to them. Reading the script can come later. Many new Muslims learn the prayer by sound first and learn to read after.",
        ],
      },
      {
        h: "If you forget something",
        p: [
          "Keep going. A teacher will tell you what to do if you lose your place or leave something out, and it is covered in a lesson. It is not a reason to stop.",
        ],
      },
      {
        h: "Who to ask",
        p: [
          "A teacher, and your own questions, rather than a forum. Our Islam for New Muslims course goes at your pace, with the option of a teacher of the same gender. If a question needs a scholar's ruling, the teacher will say so.",
        ],
      },
    ],
    courses: ["islam-for-new-muslims", "salah"],
    related: ["learn-to-read-quran-as-an-adult", "how-to-choose-an-online-quran-teacher"],
  },
  {
    slug: "noorani-qaida-or-straight-to-the-quran",
    photo: "qaida-desk",
    title: "Noorani Qaida or straight to the Quran: where should a beginner start?",
    seoTitle: "Noorani Qaida or the Quran First? Where a Beginner Should Start",
    description: "Not sure whether to begin with Noorani Qaida or open the Quran? A short check you can do at home, who can skip the Qaida and what the first lessons are like.",
    answer: "If you cannot yet read Arabic words with their short vowels, begin with Noorani Qaida. If you already read the Quran slowly and mostly correctly, go straight to the Quran and fix the weak spots as you meet them. A teacher can usually tell within one trial lesson, and nobody should be put in the wrong book.",
    minutes: 4,
    blocks: [
      {
        h: "What the Qaida actually does",
        p: [
          "Noorani Qaida is a small book, not a course on Islam. It teaches three things: the shapes of the letters, the sounds they make and how the vowel marks change those sounds. By the last page a student can read a line of the Quran without spelling it out. That is all it is for.",
          "It is not only a children's book. Plenty of adults and new Muslims start here, and in a one-to-one lesson nobody can see the cover.",
        ],
      },
      {
        h: "A five-minute check you can do at home",
        p: ["Open a Quran to a short surah near the end, such as Al-Ikhlas, and ask the learner to read the first two lines aloud. Do not help them. Then see which of these fits."],
        list: [
          "They cannot name most of the letters: start the Qaida on the first page.",
          "They know the letters but read them one at a time and struggle to join the sounds: start the Qaida, and expect to move quickly through the early pages.",
          "They read the lines slowly, join the words and the sounds are mostly right: go to the Quran.",
          "They read smoothly but you are not sure the sounds are right: book a trial lesson and ask the teacher to listen.",
        ],
      },
      {
        h: "Why some people should still do the Qaida",
        p: [
          "Many people learned to read the Quran as children, years ago, and it shows. Letters that sound alike get swapped, long vowels are cut short and the stops fall in the wrong place. Reading on top of those habits makes them harder to shift. A few weeks in the Qaida with a teacher who is listening for exactly those things can save a year of correcting later.",
          "If that sounds like you, say so at the start. A good teacher will not be offended and will probably skip most of the book anyway.",
        ],
      },
      {
        h: "When to skip it",
        p: [
          "A student who reads the Quran slowly but accurately does not need the Qaida. Sending them back to the first page is a good way to lose them. The same goes for a child who finished a Qaida in a local class and simply needs to read more of the Quran.",
        ],
      },
      {
        h: "What the first lessons are like",
        p: [
          "Expect to hear more than you read. The teacher says a sound, the student says it back, and they do this for a few letters at a time. Most of the early work is on sounds English does not have: the heavy and light pairs of letters, and the h sounds that come from deep in the throat. Reading whole lines comes later, and when it does it tends to arrive quickly.",
          "Most students take a few months to get through the whole book. The guide on how long it takes to learn to read the Quran goes through that in more detail.",
        ],
      },
    ],
    courses: ["noorani-qaida", "quran-reading"],
    related: ["how-long-does-it-take-to-learn-to-read-the-quran", "learn-to-read-quran-as-an-adult"],
  },
  {
    slug: "what-is-tajweed-and-do-you-need-it",
    photo: "tajweed-page",
    title: "What is tajweed, and do you really need to learn it?",
    seoTitle: "What Is Tajweed? Do You Need to Learn It? A Plain Explanation",
    description: "A plain explanation of tajweed: what the rules cover, the difference between mistakes that change a word and finer points, and when a student should start.",
    answer: "Tajweed is the set of rules for reciting the Quran the way it has been passed down: where each letter is made in the mouth and throat, how long a vowel is held and what happens when sounds meet. Every reciter works to avoid the mistakes that change a word. The finer points are learned over time, by reciting to a teacher who corrects you.",
    minutes: 5,
    blocks: [
      {
        h: "In one sentence",
        p: [
          "The word comes from an Arabic root meaning to do something well. In recitation it means giving every letter its due: the right place in the mouth, the right length and the right sound next to the letter beside it. The rules are the written-down form of how the Quran has been passed on by ear, from teacher to student.",
        ],
      },
      {
        h: "What the rules cover",
        list: [
          "Where letters come from. Arabic has sounds English does not, and each one has a home in the throat, the tongue or the lips. Getting these right is most of the work.",
          "How long to hold a vowel. Some are short, some are held for two counts and some longer. A long vowel cut short can turn one word into another.",
          "What happens when sounds meet. Some blend into the next letter, some are softened and some stay clear. The nasal hum called ghunnah belongs here.",
          "Where to stop and how to start again. Stopping in the wrong place can cut a sentence in two.",
        ],
      },
      {
        h: "Mistakes that change a word, and mistakes of polish",
        p: [
          "Teachers usually sort errors into two kinds. The first changes a word or its meaning: one letter said for another, a short vowel for a long one, a vowel changed. Every reciter works to avoid these from the first day. The second kind is a loss of finish: a sound held a little short, or a hum that is not quite full. Those matter too, but they are worked out over months and years, and nobody is expected to have them all at the start.",
          "Where exactly the line falls for you, as an adult learning late for example, is a question for a teacher, not a web page.",
        ],
      },
      {
        h: "Can you learn it from a chart or an app?",
        p: [
          "You can learn what the rules are from a chart. You cannot learn how to do them. Tajweed is a skill of the mouth and the ear, and the only way to know you are making a sound correctly is to have someone listening who knows what it should be. Apps and videos are a good reminder between lessons. They do not correct you.",
        ],
      },
      {
        h: "When to start",
        p: [
          "For a child, tajweed begins in the first lessons, but only as correction: the teacher fixes a sound, and the rules arrive a few at a time. For an adult who can already read, a tajweed course is a good next step once you can get through a page without spelling out each word, because by then there is something to correct.",
          "If you are still on the letters, do not start tajweed yet. Finish the Qaida first, with a teacher who is already correcting your sounds.",
        ],
      },
      {
        h: "What a tajweed lesson is like",
        p: [
          "You recite. The teacher stops you, names the rule, shows you the sound and has you say it again. Then you carry on. After a few weeks you start to hear the same mistakes yourself before the teacher does, which is the sign it is working.",
        ],
      },
    ],
    courses: ["tajweed", "quran-reading"],
    related: ["noorani-qaida-or-straight-to-the-quran", "how-to-memorize-the-quran-with-a-busy-schedule"],
  },
  {
    slug: "how-to-understand-the-quran-if-you-do-not-speak-arabic",
    photo: "tafsir-volumes",
    title: "How to understand the Quran when you do not speak Arabic",
    seoTitle: "How to Understand the Quran Without Speaking Arabic: A Practical Start",
    description: "Practical ways to understand the Quran if you do not speak Arabic: how to read a translation, what tafsir adds and how a little Arabic goes a long way.",
    answer: "Read a translation beside the Arabic, a short passage at a time, add a tafsir so you know what the passage was about, and learn the most common Arabic words as you go. The translation gives you the meaning in outline. The tafsir gives you the setting and what scholars have said. Neither replaces a teacher when you are deciding what to do.",
    minutes: 5,
    blocks: [
      {
        h: "A translation is a start, not the whole thing",
        p: [
          "Every translation is one person's reading of the Arabic, and a single Arabic word can hold more than one shade of meaning. That is why three English versions of the same verse can look different. They are not necessarily wrong, they are each making a choice. Pick one translation you find clear, and if a verse puzzles you, check a second before you decide it says something odd.",
        ],
      },
      {
        h: "A way of reading that holds up",
        list: [
          "Choose a short surah you already know by sound, such as one you pray with.",
          "Listen to it or read it in Arabic, then read the translation one verse at a time.",
          "Read what a tafsir says about when and why the surah came down, then read it again.",
          "Say the Arabic once more, this time thinking of the meaning.",
          "Write one line about what struck you, and look at it again a week later.",
        ],
        ordered: true,
      },
      {
        h: "What tafsir adds",
        p: [
          "A translation tells you what the words mean. Tafsir tells you what was going on: why a verse was revealed, who it first spoke to, how it connects to the verses around it and what the early scholars understood from it. Many verses that seem strange on their own are plain in context. Use a tafsir written in English for ordinary readers, next to your translation, and ask a teacher to help you choose one that suits you.",
        ],
      },
      {
        h: "A little Arabic goes a long way",
        p: [
          "You do not need to speak Arabic to follow the Quran. A small part of the language does most of the work: the words that keep coming back, the way verbs change with who is acting and how a simple sentence is built. It also changes prayer, because you begin to know what you are saying.",
        ],
      },
      {
        h: "Where not to rely on a translation alone",
        p: [
          "What is allowed, what is forbidden and how to act on it are not settled by reading a translation and making up your mind. They need someone who knows the whole of the Quran and the Prophet's teaching, peace be upon him, which means a teacher or a scholar. Use the translation for reflection, and ask when you are deciding what to do.",
        ],
      },
      {
        h: "Little and often",
        p: [
          "Ten minutes a day on one passage will do more than an hour once a month. Keep a small notebook for the questions that come up and bring them to your next lesson.",
        ],
      },
    ],
    courses: ["tafsir", "arabic-for-the-quran"],
    related: ["what-is-tajweed-and-do-you-need-it", "how-to-pray-first-steps-for-new-muslims"],
  },
];

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
