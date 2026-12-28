/**
 * The "who is it for" pages: kids, adults, sisters, new Muslims. Each one answers a different search, so the text is not shared.
 * The course lists come from the flags on each course in courses.ts.
 */
export type AudienceId = "kids" | "adults" | "sisters" | "new-muslims";

export type Audience = {
  id: AudienceId;
  slug: string;
  name: string;
  intent: string;
  title: string;
  seoTitle: string;
  description: string;
  answer: string;
  heading: string;
  why: { h: string; p: string }[];
  start: string;
  teacher: string;
  parents: string[];
  faq: { q: string; a: string }[];
  flag: "kids" | "adults" | "sisters" | "newMuslims";
};

export const AUDIENCES: Audience[] = [
  {
    id: "kids", slug: "kids", flag: "kids", name: "Kids",
    intent: "online quran classes for kids",
    title: "Online Quran classes for kids",
    seoTitle: "Online Quran Classes for Kids: Live One-to-One Lessons with a Teacher",
    description: "Live Quran lessons for children, including under-fives who can follow, one-to-one or in a group of four, with patient teachers and a monthly parent report.",
    answer: "Children learn the Quran online best in short, live, one-to-one lessons with a teacher who keeps the class moving. Ours are 30 minutes, take children younger than five if they can follow a lesson, and come with a written note after each lesson so parents know what to practice.",
    heading: "Quran lessons built around a child's attention",
    why: [
      { h: "Thirty minutes, not an hour", p: "Most children cannot hold one task for an hour. Lessons are 30 minutes, and a younger child can start with two shorter lessons in a week instead of four." },
      { h: "The same teacher each time", p: "A child reads better for someone they know. We keep the same teacher unless the family asks for a change, and we will make one without any fuss." },
      { h: "A note after each lesson", p: "After every lesson the parent gets a few lines: what was read, what went wrong and what to practice. You do not have to sit in, and you can if you like." },
      { h: "Lessons at your time", p: "Lessons run around school, homework and weekend sport. After-school slots fill first, so ask for the trial early if you need one." },
    ],
    start: "Most children start with Noorani Qaida or, if they read Arabic already, with Quran reading. A child who knows only some of the letters is placed after a short listen in the free trial.",
    teacher: "Parents can choose a male or a female teacher. Girls are always offered a female teacher, and many parents of boys choose one too for the first years.",
    parents: [
      "A parent or another adult can stay in the room, and for children under 10 we ask for one to be nearby.",
      "Lessons are on a normal video call. We do not ask a child to install anything on their own.",
    ],
    faq: [
      { q: "What is the best age to start Quran classes?", a: "Many children start between five and seven, when they can sit for a short lesson and read a little. A younger child can begin with the duas and the sounds of the letters. A trial class will tell you whether to start now or wait." },
      { q: "How often should a child have lessons?", a: "Three or four 30-minute lessons a week works for most children. Two a week is enough for a child who also goes to weekend school, and it is a fair place to start." },
      { q: "Will my child stay interested online?", a: "A child stays interested when the lesson is short, the teacher is patient and something new happens every time. If your child is bored after a month, tell us and we will change the teacher or the plan." },
    ],
  },
  {
    id: "adults", slug: "adults", flag: "adults", name: "Adults",
    intent: "online quran classes for adults",
    title: "Online Quran classes for adults",
    seoTitle: "Online Quran Classes for Adults: Learn to Read from Scratch",
    description: "Quran lessons for adult beginners and returning students, one-to-one and private. Learn the letters, read the Quran and correct your recitation.",
    answer: "Adults can learn to read the Quran from the beginning, one-to-one and at their own pace, with no one else watching. Most adult students start with the letters or with a recitation check, and have lessons two to four times a week, around work.",
    heading: "Learn at any age, in private",
    why: [
      { h: "No one else in the class", p: "Adult beginners often feel embarrassed in a group. Lessons are one-to-one, so you can read the same line ten times if you need to." },
      { h: "Early mornings, evenings and weekends", p: "Most adult students have lessons before work or after the children are in bed. Tell us your free hours and we match a teacher to them." },
      { h: "Starting from where you are", p: "Some adults know the letters and cannot read quickly. Others know nothing. The trial lesson finds out which, so you do not repeat what you already know." },
      { h: "Tajweed when you are ready", p: "Correct recitation comes in as you read, a rule at a time, once the reading is steady. It is not a separate exam you have to pass first." },
    ],
    start: "Adults with no Arabic start with Noorani Qaida, which usually takes a few months. Adults who can read start with Quran reading or Tajweed.",
    teacher: "Men and women can both choose the gender of their teacher. Women are always offered a female teacher.",
    parents: [],
    faq: [
      { q: "I am 40 and have never read Arabic. Is it too late?", a: "No. Adults learn the letters and sounds more slowly than children at first, then catch up in reading, because they understand what is being asked. Plan on a few months for the basics." },
      { q: "How many lessons a week should an adult take?", a: "Two or three, with ten to fifteen minutes of practice on the other days, is more useful than five lessons and no practice." },
    ],
  },
  {
    id: "sisters", slug: "sisters", flag: "sisters", name: "Sisters",
    intent: "online quran classes for women",
    title: "Online Quran classes for women and girls",
    seoTitle: "Online Quran Classes for Women and Girls: Female Teachers",
    description: "Quran and Islamic studies for women and girls, with female teachers and flexible times. One-to-one, or in a small group of women.",
    answer: "Women and girls can take every course here with a female teacher. Lessons are one-to-one or in a small group of women, on video, at times that fit around work, school and family.",
    heading: "Female teachers, flexible times",
    why: [
      { h: "A teacher you are comfortable with", p: "Sisters and girls are always offered a female teacher, and we do not charge more for it." },
      { h: "Questions you can ask", p: "Some questions are easier to ask another woman. The rulings on purity, prayer, fasting and family life are covered in a course for women only." },
      { h: "Women-only groups", p: "A small group of four women can learn together, which is good for a mother and her daughters, or for friends. Ask us about it in the trial." },
      { h: "Around school and children", p: "Lessons can be set for after school, naps and school holidays, and moved with 12 hours' notice if the day changes." },
    ],
    start: "Most sisters begin with the free trial, then pick Quran reading, Tajweed, or Islamic Studies for Women. Girls start where a child of their level would.",
    teacher: "Every lesson for a woman or girl is with a female teacher unless she asks otherwise.",
    parents: [
      "For girls under 14, a parent can sit in or stay nearby.",
      "Teachers use a normal video call and never ask for personal details.",
    ],
    faq: [
      { q: "Can my daughter learn with a female teacher?", a: "Yes. Every girl is offered a female teacher, and the trial class is with one too." },
      { q: "Is there a course on the rulings that are specific to women?", a: "Yes, Islamic Studies for Women covers worship, modesty, marriage and family, and the questions women bring." },
    ],
  },
  {
    id: "new-muslims", slug: "new-muslims", flag: "newMuslims", name: "New Muslims",
    intent: "learning islam for new muslims",
    title: "Classes for new Muslims",
    seoTitle: "Classes for New Muslims: Learn to Pray and Read the Quran, Online",
    description: "A private, unhurried course for new Muslims: how to pray, the basic beliefs, reading the Quran and answers to your questions.",
    answer: "New Muslims can start with one-to-one lessons at their own pace: how to pray, the basic beliefs and the first steps in reading the Quran. There is no pressure and no set timetable, and you can ask anything.",
    heading: "Learn at your own pace, with no pressure",
    why: [
      { h: "Start with the prayer", p: "Most people begin with how to pray, since it is what you will do five times a day. We teach the shortest version you can do correctly, then add the rest." },
      { h: "Questions are the lesson", p: "Some things worry people in the first year: family, work, food, friends. If you bring a question, the lesson is about that." },
      { h: "A teacher of your choice", p: "You can have a male or a female teacher, and you can change at any time." },
      { h: "No Arabic needed to begin", p: "You can start in English and add Arabic reading when you want to. Many people do." },
    ],
    start: "Most people begin with Islam for New Muslims and Learn to Pray, then add Noorani Qaida when they want to read the Quran in Arabic.",
    teacher: "You can ask for a male or a female teacher. Some new Muslims prefer someone who has been through the same thing, and we will say honestly whether we have one.",
    parents: [],
    faq: [
      { q: "What should a new Muslim learn first?", a: "Most teachers start with how to pray and the basic beliefs, then the Quran. Learn the prayer in the shortest correct form first, and add to it as you go." },
      { q: "Can my family sit in?", a: "Yes. Some people bring a spouse or a parent, and it can help." },
      { q: "Do I have to decide anything right now?", a: "No. The trial lesson is free. If you are still deciding whether to become Muslim, you can ask us anything." },
    ],
  },
];

export const audienceBySlug = (slug: string) => AUDIENCES.find((a) => a.slug === slug);
