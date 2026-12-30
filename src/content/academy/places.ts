/**
 * Country pages. Each one holds things that are true of that country only: its time zones, its currency, its school year and
 * the privacy law the academy handles data under. Nothing here says where the teachers live, because that is not decided yet.
 *
 * Fees in the questions are read from fees.ts, so a price changed there changes here too.
 */
import { GROUP_MAX, LESSON_MINUTES, SIBLING_DISCOUNT, money, price, type Currency } from "./fees";

export type Zone = { name: string; abbr: string; offset: string; example: string };

export type Place = {
  slug: "usa" | "uk" | "canada" | "australia" | "europe";
  name: string;
  short: string;
  currency: Currency;
  currencyName: string;
  intent: string;
  title: string;
  seoTitle: string;
  description: string;
  answer: string;
  zones: Zone[];
  clocks: string;
  /** When the clocks change here, for the side-by-side table on the index page. */
  change: string;
  /** Two short paragraphs under the hero: who these lessons are for in this country and how they fit the week. */
  intro: string[];
  windows: { h: string; p: string }[];
  /** How the lessons fit the local week: school, mosque classes, holidays, travel. */
  fit: { h: string; p: string }[];
  calendar: { h: string; p: string }[];
  /** One lesson time written out for every clock in the country, so a family with relatives elsewhere can see how the zones line up. */
  sameLesson: { lead: string; rows: { where: string; time: string }[]; note: string };
  /** Slugs of the courses and guides most useful to a family reading this page. */
  start: { courses: string[]; guides: string[] };
  law: { name: string; line: string };
  faq: { q: string; a: string }[];
};

const cost = (cur: Currency, where: string) => {
  const one = money(price("one", "core", 2, cur), cur);
  const group = money(price("group", "core", 2, cur), cur);
  return {
    q: `How much do online Quran classes cost in ${where}?`,
    a: `One-to-one lessons start at ${one} a month for two ${LESSON_MINUTES}-minute lessons a week, and a group of up to ${GROUP_MAX} starts at ${group} a month per student. Three, four and five lessons a week cost more. Each additional child in a family gets ${SIBLING_DISCOUNT}% off, and there is no setup fee. The fees page lists every plan.`,
  };
};

export const PLACES: Place[] = [
  {
    slug: "usa", name: "the United States", short: "the USA", currency: "USD", currencyName: "US dollars",
    intent: "online quran classes usa",
    title: "Online Quran classes in the USA",
    seoTitle: "Online Quran Classes in the USA: Live Lessons in Your Time Zone",
    description: "Live online Quran and Islamic studies lessons for families in the USA, booked in your own time zone from Eastern to Pacific. Free trial class.",
    answer: "Families in the USA can book live one-to-one Quran lessons in their own time zone, from Eastern to Hawaii, priced in US dollars. Most students choose after-school evening slots or weekend mornings.",
    zones: [
      { name: "Eastern", abbr: "ET", offset: "UTC-5, or UTC-4 in summer", example: "New York, Atlanta, Miami" },
      { name: "Central", abbr: "CT", offset: "UTC-6, or UTC-5 in summer", example: "Chicago, Dallas, Houston" },
      { name: "Mountain", abbr: "MT", offset: "UTC-7, or UTC-6 in summer", example: "Denver, Salt Lake City, Phoenix (no summer change)" },
      { name: "Pacific", abbr: "PT", offset: "UTC-8, or UTC-7 in summer", example: "Los Angeles, Seattle, San Jose" },
      { name: "Alaska and Hawaii", abbr: "AKT / HST", offset: "UTC-9 and UTC-10", example: "Anchorage, Honolulu" },
    ],
    clocks: "The clocks go forward on the second Sunday in March and back on the first Sunday in November. Arizona, except the Navajo Nation, and Hawaii do not change. Your lesson stays at the same local time all year unless you ask for a change.",
    change: "Second Sunday in March to first Sunday in November",
    intro: [
      "A lot of American Muslim families already have a Quran class somewhere in the week: a weekend school at the mosque, a Sunday halaqa, a tutor on a video call. What they often lack is a lesson where the child reads aloud for most of the time and a teacher hears each mistake as it happens. That is what a one-to-one online lesson gives, and it works beside a weekend school as well as in place of one.",
      `Each lesson is live on video with one teacher and lasts ${LESSON_MINUTES} minutes. You book in your own time zone, from Eastern to Hawaii, and every time you see is on your own clock. The first lesson is a free trial with no card, and the teacher writes a short plan afterwards so you can see what the first months would cover.`,
    ],
    windows: [
      { h: "After school, 4 to 8 pm", p: "This is the busiest window on weekdays. It fills first, so if your child needs a set slot, book the trial early in the school year." },
      { h: "Weekend mornings", p: "Saturday and Sunday mornings are the most open, and suit families whose children are at weekend school or sport in the afternoon." },
      { h: "Early mornings", p: "Some adults and homeschooling families take lessons before work or between 8 and 10 am, before the school day has properly begun." },
    ],
    fit: [
      { h: "Next to weekend Islamic school", p: "A weekend class is usually large, and each child may read aloud for only a few minutes. A midweek lesson gives that child a full turn. Tell the teacher what the weekend school is covering so the two support each other and do not repeat the same page." },
      { h: "Homeschooling", p: "The daytime slots are open, so a homeschooling family can fit the lesson between subjects instead of at the end of a long day. A good habit is to give it its own notebook and a regular place at the table, the way you would for math." },
      { h: "Two homes, or a lot of travel", p: "Lessons are booked in one time zone. If your family moves, or spends part of the year elsewhere, send the new zone before you travel and the lesson is set to the local time there." },
      { h: "Summer", p: "With no school day in the way, summer is when families add lessons. Ask for a block of four or five a week from June to August, then settle back to a smaller number when school restarts." },
    ],
    calendar: [
      { h: "The school year", p: "Most American schools run from late August or early September to early June, with a long summer break. Many families raise lessons to four or five a week over the summer to cover more ground." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year. We move lessons around Eid, and many students take a lighter or a recitation-only schedule in Ramadan. Tell us in advance and we will plan it with you." },
      { h: "Homeschooling", p: "Homeschooling families can use the daytime. Daytime slots are the easiest to fill because fewer people want them." },
    ],
    sameLesson: {
      lead: "Say your lesson is at 5 pm in New York. This is the same lesson on every other clock in the country, in the winter months from November to March.",
      rows: [
        { where: "New York, Atlanta, Miami (Eastern)", time: "5 pm" },
        { where: "Chicago, Dallas, Houston (Central)", time: "4 pm" },
        { where: "Denver, Salt Lake City (Mountain)", time: "3 pm" },
        { where: "Phoenix (Arizona)", time: "3 pm in winter, 2 pm in summer" },
        { where: "Los Angeles, Seattle (Pacific)", time: "2 pm" },
        { where: "Anchorage (Alaska)", time: "1 pm" },
        { where: "Honolulu (Hawaii)", time: "12 noon in winter, 11 am in summer" },
      ],
      note: "Every zone except Arizona and Hawaii changes its clocks together, so the gaps between them stay the same all year. Arizona and Hawaii keep one clock all year, so their gap with the rest of the country moves by an hour in March and again in November.",
    },
    start: {
      courses: ["noorani-qaida", "quran-reading", "quran-hifz"],
      guides: ["what-age-to-start-quran-classes", "how-to-choose-an-online-quran-teacher", "online-quran-classes-safe-for-children"],
    },
    law: { name: "COPPA", line: "For students under 13, we follow the Children's Online Privacy Protection Rule: a parent or guardian makes the booking, and we collect only what is needed to teach the child." },
    faq: [
      cost("USD", "the USA"),
      { q: "Do you teach families in every US state?", a: "Yes. Lessons are live on video, so you can book from any state, from Maine to Hawaii. The booking form asks for your time zone and shows lesson times in it." },
      { q: "Which time zone are the lessons in?", a: "Yours. You choose your zone when you book, and every time we send you is on your own clock. The lesson stays at the same local time all year, including when the clocks change in March and November, unless you ask for a different time." },
      { q: "How young can a child start online Quran lessons?", a: `There is no fixed minimum age. A child who can sit with a teacher and follow a short lesson is welcome, and that includes children under five. The free trial shows quickly whether the time is right, and for a very young child the lesson can be shorter than ${LESSON_MINUTES} minutes.` },
      { q: "Can a parent sit in on the lesson?", a: "Yes, at any time. For children under ten we ask that a parent or another adult is nearby. Teachers use the lesson link only and never message children privately." },
      { q: "Is online learning enough, or should my child also go to a mosque class?", a: "Both help. A weekend class gives a child the company of other children and a place in the community, and a one-to-one lesson gives more time reading aloud than a large class usually can. Families can do both, and the teacher will ask what the other class covers so the lessons support it." },
      { q: "How many lessons a week does a child need?", a: "Three or four lessons a week gives steady progress, and two works when time is short. Most families fit them on weekday evenings after school, with one on a weekend morning. After the trial, the teacher's written plan says what pace suits your child." },
      { q: "What do we need to start?", a: `A laptop, tablet or phone and a steady internet connection. We email you a lesson link that opens in a browser, so there is nothing to install. The first lesson is a free ${LESSON_MINUTES}-minute trial, and no card is needed.` },
    ],
  },
  {
    slug: "uk", name: "the United Kingdom", short: "the UK", currency: "GBP", currencyName: "pounds sterling",
    intent: "online quran classes uk",
    title: "Online Quran classes in the UK",
    seoTitle: "Online Quran Classes UK: Live Lessons for Children and Adults",
    description: "Live online Quran lessons for families across the UK, booked in UK time, with the fee in pounds. One-to-one or in a small group. Free trial class.",
    answer: "Families in the UK can book live Quran lessons in UK time, priced in pounds, for after school, weekends or school holidays. Lessons are one-to-one or in a group of at most four.",
    zones: [
      { name: "Greenwich Mean Time and British Summer Time", abbr: "GMT / BST", offset: "UTC+0, or UTC+1 in summer", example: "London, Birmingham, Manchester, Glasgow, Cardiff, Belfast" },
    ],
    clocks: "The clocks go forward on the last Sunday in March and back on the last Sunday in October. The United States and Canada change on different dates, so for a few weeks each spring and again each autumn the gap with them is an hour different from normal. If you have a family overseas learning with us, we confirm the time in writing at the change.",
    change: "Last Sunday in March to last Sunday in October",
    intro: [
      "Many Muslim families in the UK already fit a Quran class into the week: a mosque after school, a weekend school, or a tutor who comes to the house. Online lessons help the families for whom none of those work well, because the class is across town, the group is too big for a child to be heard, or the evenings are already full of homework and clubs.",
      `Each lesson is live on video with one teacher, ${LESSON_MINUTES} minutes long, taught in English with Arabic for the Quran. Times are shown in UK time and the fee is in pounds. The first lesson is a free trial with no card, and the teacher sends a short written plan afterwards.`,
    ],
    windows: [
      { h: "After school, 4.30 to 8 pm", p: "Many families in the UK already send their children to a mosque or a supplementary school after school. Online lessons can replace that or sit beside it. The weekday evening slots are the first to go." },
      { h: "Weekends", p: "Saturday and Sunday are open for more of the day, and suit families with a busy school week." },
      { h: "Before work or school", p: "Adults and teenagers often take a lesson at 6 or 7 am, before the working day. Early slots are easier to arrange." },
    ],
    fit: [
      { h: "Beside the mosque class, or instead of it", p: "Mosque classes often start straight after school, and a child who has been in lessons since morning can be tired by the end. If your child already goes, a weekend morning lesson is easier to keep up. If the class is too large for your child to be heard, a one-to-one lesson can take its place." },
      { h: "Four nations, different holidays", p: "Scotland's schools go back in mid-August and break up in late June, Northern Ireland's break up at the end of June, and England and Wales run into late July. Half terms differ too. Send your term dates and we plan the lessons around them, with extra lessons in the long break if you want them." },
      { h: "GCSE, A level and exam weeks", p: "In the weeks before exams, many families want fewer lessons, then more once the papers are done. Tell the teacher the dates early and a lighter schedule can be planned, so Quran lessons do not compete with revision." },
      { h: "Brothers and sisters", p: `Brothers and sisters can share a small group of up to ${GROUP_MAX}, or each have their own one-to-one lesson. Each additional child gets ${SIBLING_DISCOUNT}% off.` },
    ],
    calendar: [
      { h: "Terms and half terms", p: "Most state schools in England and Wales have three terms and a week off in the middle of each. Families often take more lessons in the half terms and over the long summer, and fewer in the busy weeks before exams." },
      { h: "Summer evenings", p: "In June and July the last prayer of the day is very late, and a student can be tired by then. We suggest lessons before the evening so a child is not reading at ten at night." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year, and can fall on a school day. Eid is not a school holiday in most of the UK, and schools usually allow a day for religious observance if you tell them beforehand, so ask early. Lessons around Eid are moved, not lost, and you can book a lighter schedule for Ramadan." },
    ],
    sameLesson: {
      lead: "Say your lesson is at 5 pm in London. This is the same lesson on other clocks, for a family with relatives in Europe, the United States or Canada.",
      rows: [
        { where: "London, Birmingham, Glasgow, Belfast, Dublin", time: "5 pm" },
        { where: "Paris, Berlin, Madrid, Rome (Central Europe)", time: "6 pm" },
        { where: "Athens, Helsinki (Eastern Europe)", time: "7 pm" },
        { where: "New York, Toronto (Eastern)", time: "12 noon" },
        { where: "Chicago, Winnipeg (Central)", time: "11 am" },
        { where: "Los Angeles, Vancouver (Pacific)", time: "9 am" },
      ],
      note: "The European rows hold all year, because those countries change their clocks on the same day as the UK. The United States and Canada change earlier in March and later in the autumn, so for a few weeks in March and a week or two around the end of October the gap is an hour smaller, and noon in New York becomes 1 pm.",
    },
    start: {
      courses: ["noorani-qaida", "tajweed", "daily-duas"],
      guides: ["how-to-set-up-for-an-online-quran-lesson", "quran-lessons-during-ramadan", "how-to-choose-an-online-quran-teacher"],
    },
    law: { name: "UK GDPR", line: "We handle personal data under UK GDPR and the Data Protection Act 2018, collect only what is needed to teach, and do not sell or share it for advertising. The privacy page gives the details." },
    faq: [
      cost("GBP", "the UK"),
      { q: "Are lessons booked in UK time?", a: "Yes. The booking form asks for your time zone, and every time we send you is in it. The lesson stays at the same time on your clock when the clocks change in March and October, unless you ask for another time." },
      { q: "Do you teach in Scotland, Wales and Northern Ireland?", a: "Yes. Lessons are live online, so there is no difference by nation. School dates do differ, so send us your term dates and the lessons are planned around them." },
      { q: "Can my child have lessons after school on weekdays?", a: "Yes. Weekday evenings from about 4.30 pm are the busiest slots and fill first, so book the trial early in the term if your child needs a set time. Weekend mornings are more open." },
      { q: "What age can a child start Quran lessons online?", a: `There is no fixed minimum age. A child who can follow a short lesson with a teacher is welcome, including children under five, and a very young child can start with a lesson shorter than ${LESSON_MINUTES} minutes. A parent or another adult stays nearby for children under ten.` },
      { q: "Is online Quran teaching safe for my child?", a: "A parent can sit in on any lesson, teachers use the lesson link only and never message children privately, and for children under ten a parent or another adult is nearby. We handle your data under UK GDPR and collect only what is needed to teach." },
      { q: "Can my child learn with a brother, sister or friend?", a: `Yes. A small group has up to ${GROUP_MAX} students at a similar level and costs less per student than one-to-one. Brothers and sisters also get ${SIBLING_DISCOUNT}% off each additional child.` },
      { q: "Will lessons fit around GCSE or A level revision?", a: "Yes. Tell the teacher your exam dates early and a lighter schedule can be planned for those weeks, then picked up again afterwards. Fees are monthly with no contract." },
    ],
  },
  {
    slug: "canada", name: "Canada", short: "Canada", currency: "CAD", currencyName: "Canadian dollars",
    intent: "online quran classes canada",
    title: "Online Quran classes in Canada",
    seoTitle: "Online Quran Classes in Canada: Live Lessons Across Every Province",
    description: "Live online Quran lessons for Canadian families, booked in your own time zone from Newfoundland to British Columbia, priced in Canadian dollars.",
    answer: "Canadian families can book live Quran lessons in their own time zone, from Newfoundland to British Columbia, priced in Canadian dollars. Lessons are taught in English, one-to-one or in a group of at most four.",
    zones: [
      { name: "Pacific", abbr: "PT", offset: "UTC-8, or UTC-7 in summer", example: "Vancouver, Victoria" },
      { name: "Mountain", abbr: "MT", offset: "UTC-7, or UTC-6 in summer", example: "Calgary, Edmonton" },
      { name: "Central", abbr: "CT", offset: "UTC-6, or UTC-5 in summer", example: "Winnipeg; Regina does not change" },
      { name: "Eastern", abbr: "ET", offset: "UTC-5, or UTC-4 in summer", example: "Toronto, Ottawa, Montreal" },
      { name: "Atlantic", abbr: "AT", offset: "UTC-4, or UTC-3 in summer", example: "Halifax, Moncton" },
      { name: "Newfoundland", abbr: "NT", offset: "UTC-3:30, or UTC-2:30 in summer", example: "St. John's" },
    ],
    clocks: "The clocks go forward on the second Sunday in March and back on the first Sunday in November. Saskatchewan does not change, so it sits an hour ahead of Alberta in winter and an hour behind Manitoba in summer. We show you the time in your own zone.",
    change: "Second Sunday in March to first Sunday in November",
    intro: [
      "A lesson at 5 pm in Toronto is 2 pm in Vancouver and 6:30 pm in St. John's, which is why Canadian families need a booking that works on their own clock. You give your time zone once, and every time you are shown is in it. In a big city with several mosques or in a small town with none, the lesson reaches your home the same way.",
      `Lessons are live on video with one teacher, ${LESSON_MINUTES} minutes long, taught in English with Arabic for the Quran, and the fee is in Canadian dollars. The first lesson is a free trial with no card, and the teacher writes a short plan afterwards.`,
    ],
    windows: [
      { h: "After school, 4 to 8 pm", p: "The busiest weekday window. In the winter, it is dark by the time a lesson starts in much of the country, and many families prefer the lesson straight after school." },
      { h: "Weekend mornings", p: "Open for more of the day, and good for children who are tired after a school week." },
      { h: "Before work", p: "Some adults take an early slot. Early slots are the easiest to arrange." },
    ],
    fit: [
      { h: "Dark afternoons in winter", p: "In much of the country it is dark by late afternoon from November to February. Many families like a lesson straight after school, before the evening routine begins and before everyone is tired." },
      { h: "School calendars set by province", p: "Each province, and often each school board, sets its own calendar, so spring break and teacher-training days land on different dates for different families. Send us your dates and we plan the lessons around them." },
      { h: "French at school, English at the lesson", p: "Children in French-language schools in Quebec, or in French immersion elsewhere, already carry a lot of language. Lessons are in English with Arabic for the Quran, and the teacher explains new words as they come up, so a child does not need to be fluent in English to follow." },
      { h: "Snow days", p: "A storm that closes the school does not have to close the lesson, as long as the power and internet are on. If either goes out, tell the teacher as soon as you can." },
    ],
    calendar: [
      { h: "The school year", p: "Most Canadian schools run from early September to late June, with a winter break and, in many provinces, a spring break. Families often take extra lessons over the winter break and in July and August." },
      { h: "Long winter evenings", p: "In winter, the last prayers of the day come early, which makes weekday evenings easier. In summer, they come late, so lessons are set earlier in the day." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year. We rearrange lessons around Eid and lighten the schedule in Ramadan if you ask." },
    ],
    sameLesson: {
      lead: "Say your lesson is at 5 pm in Toronto. This is the same lesson on every other clock in the country, in the winter months from November to March.",
      rows: [
        { where: "Toronto, Ottawa, Montreal (Eastern)", time: "5 pm" },
        { where: "Halifax, Moncton (Atlantic)", time: "6 pm" },
        { where: "St. John's (Newfoundland)", time: "6:30 pm" },
        { where: "Winnipeg (Central)", time: "4 pm" },
        { where: "Regina, Saskatoon (Saskatchewan)", time: "4 pm in winter, 3 pm in summer" },
        { where: "Calgary, Edmonton (Mountain)", time: "3 pm" },
        { where: "Vancouver, Victoria (Pacific)", time: "2 pm" },
      ],
      note: "Nearly all of Canada changes its clocks on the same days, so those gaps stay the same all year. Saskatchewan keeps one clock all year, so it sits level with Winnipeg in winter and level with Calgary in summer.",
    },
    start: {
      courses: ["quran-reading", "arabic-for-the-quran", "essentials-of-islam"],
      guides: ["learn-to-read-quran-as-an-adult", "how-long-does-it-take-to-learn-to-read-the-quran", "quran-lessons-during-ramadan"],
    },
    law: { name: "PIPEDA", line: "We handle personal information in line with Canada's federal privacy law, PIPEDA, and with the provincial privacy laws that apply to families in British Columbia, Alberta and Quebec. We collect only what we need to teach." },
    faq: [
      cost("CAD", "Canada"),
      { q: "Do you teach in every province and territory?", a: "Yes. Lessons are live on video, so you can book from British Columbia to Newfoundland and Labrador, and from the three territories. The booking form asks for your time zone and shows lesson times in it." },
      { q: "Which time zone are the lessons in, with six across Canada?", a: "Yours. You choose your zone when you book, and every time we send you is on your own clock. Saskatchewan does not change its clocks, so a family there sees the gap with Alberta and Manitoba move by an hour in March and November. The lesson itself stays at the same local time unless you ask for a change." },
      { q: "Are lessons available in French?", a: "No. Lessons are taught in English, with Arabic for the Quran. Families in Quebec and children in French immersion are welcome to book, and the teacher explains new words in English as they come up." },
      { q: "How is my child's information handled?", a: "We follow Canada's federal privacy law, PIPEDA, and the provincial laws that apply in British Columbia, Alberta and Quebec. A parent or guardian makes the booking for a child, and we collect only what we need to teach." },
      { q: "How young can a child start online Quran lessons?", a: `There is no fixed minimum age. A child who can follow a short lesson with a teacher is welcome, including children under five, and a very young child can start with a lesson shorter than ${LESSON_MINUTES} minutes. A parent or another adult stays nearby for children under ten.` },
      { q: "How many lessons a week does a child need?", a: "Three or four lessons a week gives steady progress, and two works when time is short. In winter, many families choose the lesson straight after school, and use weekend mornings for the extra one." },
    ],
  },
  {
    slug: "australia", name: "Australia", short: "Australia", currency: "AUD", currencyName: "Australian dollars",
    intent: "online quran classes australia",
    title: "Online Quran classes in Australia",
    seoTitle: "Online Quran Classes in Australia: Live Lessons in Your Time Zone",
    description: "Live online Quran lessons for Australian families, booked in your own time zone from Sydney to Perth, priced in Australian dollars. Free trial class.",
    answer: "Australian families can book live Quran lessons in their own time zone, from Sydney and Melbourne to Adelaide, Darwin and Perth, priced in Australian dollars. Lessons are taught in English, one-to-one or in a group of at most four.",
    zones: [
      { name: "Eastern", abbr: "AEST / AEDT", offset: "UTC+10, or UTC+11 in summer", example: "Sydney, Melbourne, Canberra, Hobart" },
      { name: "Queensland", abbr: "AEST", offset: "UTC+10, no summer change", example: "Brisbane, Gold Coast, Cairns" },
      { name: "South Australia", abbr: "ACST / ACDT", offset: "UTC+9:30, or UTC+10:30 in summer", example: "Adelaide" },
      { name: "Northern Territory", abbr: "ACST", offset: "UTC+9:30, no summer change", example: "Darwin, Alice Springs" },
      { name: "Western", abbr: "AWST", offset: "UTC+8, no summer change", example: "Perth" },
    ],
    clocks: "In the states that use daylight saving, the clocks go forward on the first Sunday in October and back on the first Sunday in April. Queensland, the Northern Territory and Western Australia do not change, so the gap between Sydney and Brisbane grows to an hour for half the year. Your lesson stays at the same local time unless you ask for a change, and every time we send you is in your own zone.",
    change: "First Sunday in October to first Sunday in April, except in Queensland, the Northern Territory and Western Australia",
    intro: [
      "School days in Australia finish early and fill up with sport, tutoring and other classes, so the question is rarely whether there is time. It is which half hour. Online lessons let a family choose that half hour, after school, on a Saturday morning or before work, without driving anywhere.",
      `Each lesson is live on video with one teacher, ${LESSON_MINUTES} minutes long, taught in English with Arabic for the Quran. Times are booked in your own zone, from Sydney to Perth, and fees are in Australian dollars. The first lesson is a free trial with no card, and the teacher writes a short plan afterwards.`,
    ],
    windows: [
      { h: "After school, 4 to 7.30 pm", p: "Most Australian schools finish around 3 pm, so the late afternoon and early evening is the busiest weekday window. It fills first, so book the trial early in the term if your child needs a set slot." },
      { h: "Weekends", p: "Saturday and Sunday are open for more of the day, and suit families whose children play sport or go to another class during the week." },
      { h: "Before school or work", p: "Some adults and teenagers take a lesson at 6 or 7 am. Early slots are easy to arrange and leave the evening free." },
    ],
    fit: [
      { h: "Four terms, set by each state", p: "Each state sets its own dates for the four terms, with a break of about two weeks between most of them. Send your dates and we plan the lessons around them. Many families add lessons in the holidays and keep a lighter pattern in term." },
      { h: "Daylight saving in some states and not others", p: "Sydney, Melbourne, Adelaide and Hobart move their clocks, while Brisbane, Darwin and Perth do not. Your lesson stays at the same time on your own clock all year, and we confirm the time in writing when the clocks change." },
      { h: "Regional and remote families", p: "Outside the capital cities, the nearest Quran class can be a long drive away, or there may not be one. An online lesson gives a family in a regional town the same lesson on the same terms as a family in the city." },
      { h: "The long summer break", p: "From mid-December to late January the school routine stops. Many families use those weeks to add lessons, then settle back to a smaller number when the new year starts." },
    ],
    calendar: [
      { h: "The school year", p: "The school year starts in late January or early February and ends in mid-December, in four terms with a break of about two weeks between most of them. The dates differ from state to state. Many families take extra lessons in the long summer break." },
      { h: "Seasons are the other way round", p: "In December and January the last prayer of the day comes late, so we suggest lessons earlier in the evening. In June and July it comes early, and a weekday evening lesson is easy to fit in." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year, and can fall in a school term or in the holidays. We move lessons around Eid, and you can book a lighter schedule for Ramadan." },
    ],
    sameLesson: {
      lead: "Say your lesson is at 5 pm in Sydney. This is the same lesson on every other clock in the country. Summer here means October to April, when the south-east has its clocks forward.",
      rows: [
        { where: "Sydney, Melbourne, Canberra, Hobart", time: "5 pm" },
        { where: "Brisbane, Gold Coast, Cairns", time: "5 pm in winter, 4 pm in summer" },
        { where: "Adelaide", time: "4:30 pm all year" },
        { where: "Darwin, Alice Springs", time: "4:30 pm in winter, 3:30 pm in summer" },
        { where: "Perth", time: "3 pm in winter, 2 pm in summer" },
      ],
      note: "Queensland, the Northern Territory and Western Australia keep one clock all year, so their gap with the south-east grows by an hour when the clocks go forward in October and shrinks again in April.",
    },
    start: {
      courses: ["noorani-qaida", "quran-hifz", "daily-duas"],
      guides: ["how-long-does-it-take-to-learn-to-read-the-quran", "what-is-tajweed-and-do-you-need-it", "how-to-set-up-for-an-online-quran-lesson"],
    },
    law: { name: "Privacy Act 1988", line: "We handle personal information in line with the Australian Privacy Act 1988 and the Australian Privacy Principles, collect only what is needed to teach, and do not sell or share it for advertising. A parent or guardian makes the booking for a child." },
    faq: [
      cost("AUD", "Australia"),
      { q: "Do you teach in every state and territory?", a: "Yes. Lessons are live on video, so you can book from any state or territory. The booking form asks for your time zone and shows lesson times in it." },
      { q: "Which time zone are the lessons in, with so many across Australia?", a: "Yours. You choose your zone when you book, and every time we send you is on your own clock. The lesson stays at the same local time all year, including when the clocks change in the south-east, unless you ask for a different time." },
      { q: "Can my child have a lesson before or after school?", a: "Yes. The late afternoon, from about 4 pm, is the busiest weekday window and fills first, so book the trial early in the term if you need a set slot. Weekend mornings are more open, and early slots before school are easy to arrange." },
      { q: "How young can a child start online Quran lessons?", a: `There is no fixed minimum age. A child who can follow a short lesson with a teacher is welcome, including children under five, and a very young child can start with a lesson shorter than ${LESSON_MINUTES} minutes. A parent or another adult stays nearby for children under ten.` },
      { q: "Are the lessons in English?", a: "Yes. Lessons are taught in English, with Arabic for the Quran and the words being learned. A child who speaks another language at home can still follow, because the teacher explains new words as they come up." },
      { q: "How are my family's details protected?", a: "We follow the Australian Privacy Act 1988 and the Australian Privacy Principles. A parent or guardian makes the booking for a child, we collect only what is needed to teach, and we do not sell or share it for advertising." },
    ],
  },
  {
    slug: "europe", name: "Europe", short: "Europe", currency: "EUR", currencyName: "euros",
    intent: "online quran classes europe",
    title: "Online Quran classes in Europe",
    seoTitle: "Online Quran Classes in Europe: Live Lessons for Families in the EU",
    description: "Live online Quran lessons for families across Europe, booked in your own time zone, with the fee in euros. One-to-one or in a small group. Free trial class.",
    answer: "Families in Europe can book live Quran lessons in their own time zone, from Ireland and Portugal to Greece and Finland, priced in euros. Lessons are taught in English, one-to-one or in a group of at most four.",
    zones: [
      { name: "Western European Time", abbr: "WET / WEST", offset: "UTC+0, or UTC+1 in summer", example: "Dublin, Lisbon" },
      { name: "Central European Time", abbr: "CET / CEST", offset: "UTC+1, or UTC+2 in summer", example: "Paris, Berlin, Rome, Madrid, Amsterdam, Brussels, Vienna, Stockholm, Copenhagen" },
      { name: "Eastern European Time", abbr: "EET / EEST", offset: "UTC+2, or UTC+3 in summer", example: "Athens, Helsinki, Bucharest, Sofia, Vilnius" },
    ],
    clocks: "Across the European Union the clocks go forward on the last Sunday in March and back on the last Sunday in October, all at the same moment. The United States and Canada change on different dates, so for a few weeks each spring and autumn the gap with them is an hour different from normal. Every time we send you is in your own zone.",
    change: "Last Sunday in March to last Sunday in October",
    intro: [
      "Families across Europe often live a long way from a mosque with a Quran class taught in a language their child follows, or from any class at all. Online lessons in English, with Arabic for the Quran, close that gap. The child gets one teacher, a lesson that fits the school day, and a time shown in your own time zone.",
      `Each lesson is live on video and ${LESSON_MINUTES} minutes long. Fees are in euros, and if your country uses another currency we quote you in that currency in writing before you pay. The first lesson is a free trial with no card, and the teacher writes a short plan afterwards.`,
    ],
    windows: [
      { h: "After school", p: "School ends early in the afternoon in several countries, including Germany and Austria, so a lesson at 3 or 4 pm is possible on most weekdays. Where the school day runs later, the early evening works better." },
      { h: "Weekends", p: "Saturday and Sunday are open for more of the day, and suit families with a full school week or a long trip home." },
      { h: "Before school or work", p: "Adults and teenagers sometimes take a lesson at 6 or 7 am. Early slots are the easiest to arrange." },
    ],
    fit: [
      { h: "School hours differ by country", p: "In some countries school finishes early in the afternoon and in others it runs into the evening, so the right time for a lesson is not the same everywhere. Tell us when your child finishes and we suggest a slot." },
      { h: "A third language", p: "Many children here speak one language at home, another at school, and are now meeting Arabic for the Quran. Lessons are in English, the teacher explains new words as they come up, and a child does not need to be fluent in English to follow." },
      { h: "No class nearby", p: "In a smaller town there may be no Quran class at all, or none that fits a school timetable. A weekly online lesson can be the one regular class a child has, and the written note after every lesson shows a parent what was covered." },
      { h: "Children of different ages", p: `Two or three children at different levels can each have their own lesson, or a younger pair can share a small group of up to ${GROUP_MAX}. Each additional child gets ${SIBLING_DISCOUNT}% off.` },
    ],
    calendar: [
      { h: "Terms and holidays", p: "School terms and holidays are set country by country, and in Germany, the Netherlands and France they also change by region. Tell us your school's dates and we plan the lessons around them, with extra lessons in the long breaks if you want them." },
      { h: "Long summer days", p: "In June and July the last prayer of the day comes very late in northern Europe, and in the far north the night barely falls. We suggest lessons earlier in the day so a child is not reading late in the evening." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year, and can fall on a school day. Lessons around Eid are moved, not lost, and you can book a lighter schedule for Ramadan." },
    ],
    sameLesson: {
      lead: "Say your lesson is at 5 pm in Paris or Berlin. This is the same lesson on other clocks in and around Europe.",
      rows: [
        { where: "London, Dublin, Lisbon", time: "4 pm" },
        { where: "Paris, Berlin, Rome, Madrid, Amsterdam, Stockholm (Central)", time: "5 pm" },
        { where: "Athens, Helsinki, Bucharest (Eastern)", time: "6 pm" },
        { where: "Reykjavik", time: "4 pm in winter, 3 pm in summer" },
        { where: "Istanbul", time: "7 pm in winter, 6 pm in summer" },
      ],
      note: "The countries of the European Union, the UK, Switzerland and Norway change their clocks on the same days, so the gaps between them stay the same all year. Iceland and Turkey keep one clock all year, so their gap moves by an hour in spring and again in autumn.",
    },
    start: {
      courses: ["quran-reading", "arabic-for-the-quran", "islam-for-new-muslims"],
      guides: ["how-to-understand-the-quran-if-you-do-not-speak-arabic", "noorani-qaida-or-straight-to-the-quran", "learn-to-read-quran-as-an-adult"],
    },
    law: { name: "EU GDPR", line: "We handle personal data under the EU General Data Protection Regulation, collect only what is needed to teach, and do not sell or share it for advertising. A parent or guardian makes the booking for a child. The privacy page gives the details." },
    faq: [
      cost("EUR", "Europe"),
      { q: "Which countries in Europe do you teach in?", a: "Any of them. Lessons are live on video, so you can book from any country. The booking form asks for your time zone and shows lesson times in it." },
      { q: "What if my country does not use the euro?", a: "Fees are listed in euros, per month, per student. If your country uses another currency, we quote you in that currency in writing before you pay anything." },
      { q: "Are lessons available in German, French or another language?", a: "No. Lessons are taught in English, with Arabic for the Quran. Your child does not need to be fluent, and the teacher explains new words as they come up." },
      { q: "Which time zone are the lessons in?", a: "Yours. Europe spans three zones, and you choose yours when you book. Every time we send you is on your own clock, and the lesson stays at the same local time all year, including when the clocks change, unless you ask for a different time." },
      { q: "How young can a child start online Quran lessons?", a: `There is no fixed minimum age. A child who can follow a short lesson with a teacher is welcome, including children under five, and a very young child can start with a lesson shorter than ${LESSON_MINUTES} minutes. A parent or another adult stays nearby for children under ten.` },
      { q: "Is my family's data protected under GDPR?", a: "Yes. We handle personal data under the EU General Data Protection Regulation and collect only what is needed to teach. A parent or guardian makes the booking for a child, and we do not sell or share the data for advertising." },
      { q: "Can lessons follow my region's school holidays?", a: "Yes. Send your school's dates and we plan the lessons around them, with extra lessons in the long breaks if you want them." },
    ],
  },
];

export const placeBySlug = (slug: string) => PLACES.find((p) => p.slug === slug);

/** Questions that apply in every country, shown on the index page. */
export const PLACES_FAQ: { q: string; a: string }[] = [
  { q: "Which countries do you teach in?", a: "Families in the USA, the UK, Canada, Australia and Europe. Lessons are live on video, so what matters is that a lesson time suits your time zone. The booking form asks for your zone and shows lesson times in it." },
  { q: "Is the lesson the same in every country?", a: `Yes. The courses, the ${LESSON_MINUTES}-minute lesson, the free trial and the written note after every lesson are the same everywhere. What changes is the clock, the currency and the privacy law the academy follows.` },
  { q: "How do I pay from my country?", a: "Fees are listed in your own currency: US dollars, pounds, Canadian dollars, Australian dollars or euros. They are paid a month in advance by Payoneer or international bank transfer. We send the payment details by email and confirm the fee in writing before you pay." },
  { q: "What if my family lives in two countries?", a: "Book in the time zone where the child will be for most of the lessons. If you move or travel, tell the teacher before you go and the lesson is set to the local time there." },
  { q: "How do clock changes affect my lesson?", a: "Your lesson stays at the same time on your own clock all year. Countries change their clocks on different dates, so the gap between your clock and a relative's overseas can move by an hour for a few weeks. Each country page has a table showing how the clocks line up." },
];
