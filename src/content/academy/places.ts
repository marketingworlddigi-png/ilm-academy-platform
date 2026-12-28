/**
 * Country pages. Each one holds things that are true of that country only: its time zones, its currency, its school year and
 * the privacy law the academy handles data under. Nothing here says where the teachers live, because that is not decided yet.
 */
import type { Currency } from "./fees";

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
  windows: { h: string; p: string }[];
  calendar: { h: string; p: string }[];
  law: { name: string; line: string };
  faq: { q: string; a: string }[];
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
    windows: [
      { h: "After school, 4 to 8 pm", p: "This is the busiest window on weekdays. It fills first, so if your child needs a set slot, book the trial early in the school year." },
      { h: "Weekend mornings", p: "Saturday and Sunday mornings are the most open, and suit families whose children are at weekend school or sport in the afternoon." },
      { h: "Early mornings", p: "Some adults and homeschooling families take lessons before work or between 8 and 10 am, once the school day has not yet begun." },
    ],
    calendar: [
      { h: "The school year", p: "Most American schools run from late August or early September to early June, with a long summer break. Many families raise lessons to four or five a week over the summer to cover more ground." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year. We move lessons around Eid, and many students take a lighter or a recitation-only schedule in Ramadan. Tell us in advance and we will plan it with you." },
      { h: "Homeschooling", p: "Homeschooling families can use the daytime. Daytime slots are the easiest to fill because fewer people want them." },
    ],
    law: { name: "COPPA", line: "For students under 13, we follow the Children's Online Privacy Protection Rule: a parent or guardian makes the booking, and we collect only what is needed to teach the child." },
    faq: [
      { q: "Do you teach families in every US state?", a: "Yes. Lessons are live on video, so you can book from any state. The booking form asks for your time zone and shows lesson times in it." },
      { q: "Is the price in US dollars?", a: "Yes, fees are listed in US dollars, per month, per student. There is no setup fee." },
      { q: "Are the lessons in English?", a: "Yes. Lessons are taught in English, with Arabic for the Quran and the words being learned." },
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
    windows: [
      { h: "After school, 4.30 to 8 pm", p: "Many families in the UK already send their children to a mosque or a supplementary school after school. Online lessons can replace that or sit beside it. The weekday evening slots are the first to go." },
      { h: "Weekends", p: "Saturday and Sunday are open for more of the day, and suit families with a busy school week." },
      { h: "Before work or school", p: "Adults and teenagers often take a lesson at 6 or 7 am, before the working day. Early slots are easier to arrange." },
    ],
    calendar: [
      { h: "Terms and half terms", p: "Most state schools in England and Wales have three terms and a week off in the middle of each. Families often take more lessons in the half terms and over the long summer, and fewer in the busy weeks before exams." },
      { h: "Summer evenings", p: "In June and July the last prayer of the day is very late, and a student can be tired by then. We suggest lessons before the evening so a child is not reading at ten at night." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year, and can fall on a school day. Lessons around Eid are moved, not lost, and you can book a lighter schedule for Ramadan." },
    ],
    law: { name: "UK GDPR", line: "We handle personal data under UK GDPR and the Data Protection Act 2018, collect only what is needed to teach, and do not sell or share it for advertising. The privacy page gives the details." },
    faq: [
      { q: "Are lessons booked in UK time?", a: "Yes. The booking form asks for your time zone, and every time shown is in it." },
      { q: "Is the fee in pounds?", a: "Yes, fees are listed in pounds sterling, per month, per student." },
      { q: "Do you teach in Scotland, Wales and Northern Ireland?", a: "Yes. Lessons are online, so there is no difference by nation." },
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
    windows: [
      { h: "After school, 4 to 8 pm", p: "The busiest weekday window. In the winter, it is dark by the time a lesson starts in much of the country, and many families prefer the lesson straight after school." },
      { h: "Weekend mornings", p: "Open for more of the day, and good for children who are tired after a school week." },
      { h: "Before work", p: "Some adults take an early slot. Early slots are the easiest to arrange." },
    ],
    calendar: [
      { h: "The school year", p: "Most Canadian schools run from early September to late June, with a winter break and, in many provinces, a spring break. Families often take extra lessons over the winter break and in July and August." },
      { h: "Long winter evenings", p: "In winter, the last prayers of the day come early, which makes weekday evenings easier. In summer, they come late, so lessons are set earlier in the day." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year. We rearrange lessons around Eid and lighten the schedule in Ramadan if you ask." },
    ],
    law: { name: "PIPEDA", line: "We handle personal information in line with Canada's federal privacy law, PIPEDA, and with the provincial privacy laws that apply to families in British Columbia, Alberta and Quebec. We collect only what we need to teach." },
    faq: [
      { q: "Are lessons available in French?", a: "No. Lessons are taught in English, with Arabic for the Quran. If you live in Quebec, you are welcome to book in English." },
      { q: "Is the price in Canadian dollars?", a: "Yes, fees are listed in Canadian dollars, per month, per student." },
      { q: "Do you teach in every province?", a: "Yes. Lessons are live on video, so you can book from any province or territory." },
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
    windows: [
      { h: "After school, 4 to 7.30 pm", p: "Most Australian schools finish around 3 pm, so the late afternoon and early evening is the busiest weekday window. It fills first, so book the trial early in the term if your child needs a set slot." },
      { h: "Weekends", p: "Saturday and Sunday are open for more of the day, and suit families whose children play sport or go to another class during the week." },
      { h: "Before school or work", p: "Some adults and teenagers take a lesson at 6 or 7 am. Early slots are easy to arrange and leave the evening free." },
    ],
    calendar: [
      { h: "The school year", p: "The school year starts in late January or early February and ends in mid-December, in four terms with a break of about two weeks between most of them. The dates differ from state to state. Many families take extra lessons in the long summer break." },
      { h: "Seasons are the other way round", p: "In December and January the last prayer of the day comes late, so we suggest lessons earlier in the evening. In June and July it comes early, and a weekday evening lesson is easy to fit in." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year, and can fall in a school term or in the holidays. We move lessons around Eid, and you can book a lighter schedule for Ramadan." },
    ],
    law: { name: "Privacy Act 1988", line: "We handle personal information in line with the Australian Privacy Act 1988 and the Australian Privacy Principles, collect only what is needed to teach, and do not sell or share it for advertising. A parent or guardian makes the booking for a child." },
    faq: [
      { q: "Do you teach in every state and territory?", a: "Yes. Lessons are live on video, so you can book from any state or territory. The booking form asks for your time zone and shows lesson times in it." },
      { q: "Is the price in Australian dollars?", a: "Yes, fees are listed in Australian dollars, per month, per student. There is no setup fee." },
      { q: "Are the lessons in English?", a: "Yes. Lessons are taught in English, with Arabic for the Quran and the words being learned." },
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
    windows: [
      { h: "After school", p: "School ends early in the afternoon in several countries, including Germany and Austria, so a lesson at 3 or 4 pm is possible on most weekdays. Where the school day runs later, the early evening works better." },
      { h: "Weekends", p: "Saturday and Sunday are open for more of the day, and suit families with a full school week or a long trip home." },
      { h: "Before school or work", p: "Adults and teenagers sometimes take a lesson at 6 or 7 am. Early slots are the easiest to arrange." },
    ],
    calendar: [
      { h: "Terms and holidays", p: "School terms and holidays are set country by country, and in Germany, the Netherlands and France they also change by region. Tell us your school's dates and we plan the lessons around them, with extra lessons in the long breaks if you want them." },
      { h: "Long summer days", p: "In June and July the last prayer of the day comes very late in northern Europe, and in the far north the night barely falls. We suggest lessons earlier in the day so a child is not reading late in the evening." },
      { h: "Ramadan and Eid", p: "Ramadan and Eid move back about ten or eleven days each year, and can fall on a school day. Lessons around Eid are moved, not lost, and you can book a lighter schedule for Ramadan." },
    ],
    law: { name: "EU GDPR", line: "We handle personal data under the EU General Data Protection Regulation, collect only what is needed to teach, and do not sell or share it for advertising. A parent or guardian makes the booking for a child. The privacy page gives the details." },
    faq: [
      { q: "Which countries in Europe do you teach in?", a: "Any of them. Lessons are live on video, so you can book from any country. The booking form asks for your time zone and shows lesson times in it." },
      { q: "Is the price in euros?", a: "Fees are listed in euros, per month, per student. If your country uses another currency, we quote you in that currency in writing before you pay anything." },
      { q: "Are lessons available in German, French or another language?", a: "No. Lessons are taught in English, with Arabic for the Quran. Your child does not need to be fluent, and the teacher explains new words as they come up." },
    ],
  },
];

export const placeBySlug = (slug: string) => PLACES.find((p) => p.slug === slug);
