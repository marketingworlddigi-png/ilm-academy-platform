import { msg } from "@/lib/i18n/format";

/**
 * Photographs for the sliding banner sections, stored in public/images/banners as <slug>-1920.webp and <slug>-960.webp.
 * The sliders show no credit line on the pictures; every photograph's author, licence and source are kept here with it.
 */
export type Photo = {
  slug: string;
  w: number;
  h: number;
  /** Average colour, shown while the image loads. */
  bg: string;
  /** object-position of the full-bleed background. */
  pos: string;
  /** object-position of the arched window beside the text (desktop). */
  win: string;
  caption: string;
  /** Empty when the work is in the public domain and has no credit line to give. */
  author: string;
  licence: string;
  /** Commons file page: author, licence and original upload. */
  source: string;
  /** Artwork drawn for this site: it has no Commons page, so it is left out of the credits lists and never offered as a course photo. */
  own?: true;
};

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

/** The Creative Commons deed for each licence named above, so the credits page can link to the terms. Public domain has none. */
const CC = "https://creativecommons.org";
const LICENCE_DEEDS: Record<string, string> = {
  CC0: `${CC}/publicdomain/zero/1.0/`,
  "CC BY 2.0": `${CC}/licenses/by/2.0/`,
  "CC BY-SA 3.0": `${CC}/licenses/by-sa/3.0/`,
  "CC BY-SA 4.0": `${CC}/licenses/by-sa/4.0/`,
};
export const licenceDeed = (licence: string): string | undefined => LICENCE_DEEDS[licence];

export const PHOTOS = {
  ulughBeg: { slug: "samarkand-ulugh-beg", w: 1920, h: 1292, bg: "#afb3b9", pos: "68% 55%", win: "68% 48%", caption: msg("Ulugh Beg Madrasa, Samarkand"), author: "Bgag", licence: "CC0", source: commons("Ulugh_Beg_Madrasa,_Samarkand.jpg") },
  quran1697: { slug: "quran-manuscript-1697", w: 1920, h: 1280, bg: "#382e25", pos: "50% 55%", win: "50% 52%", caption: msg("Qur'an manuscript from Iran, 1697"), author: "Fred Cherrygarden", licence: "CC BY-SA 4.0", source: commons("Quran_Manuscript_1697.jpg") },
  wazirKhan: { slug: "lahore-wazir-khan", w: 1920, h: 1280, bg: "#6c5d61", pos: "50% 62%", win: "50% 58%", caption: msg("Wazir Khan Mosque, Lahore"), author: "Umair Khan", licence: "CC BY 2.0", source: commons("Wazir_Mosque,_Lahore.jpg") },
  tafsir: { slug: "tafsir-manuscript", w: 1920, h: 1280, bg: "#908868", pos: "42% 55%", win: "42% 50%", caption: msg("A tafsir manuscript, 1700"), author: "A.Aida88", licence: "CC0", source: commons("Interpretation_of_the_Quran.jpg") },
  badshahiEvening: { slug: "lahore-badshahi-evening", w: 1920, h: 1282, bg: "#958f92", pos: "50% 34%", win: "50% 30%", caption: msg("Badshahi Mosque, Lahore, in the evening"), author: "Aizads", licence: "CC BY-SA 4.0", source: commons("Badshahi_Mosque_in_the_evening.jpg") },
  mamluk: { slug: "mamluk-quran-doha", w: 1920, h: 1502, bg: "#87705d", pos: "60% 55%", win: "60% 52%", caption: msg("Qur'an manuscript, Mamluk Egypt, 14th century"), author: "Richard Mortel", licence: "CC BY 2.0", source: commons("Part_of_a_30-volume_Qur'an_manuscript,_Mamluk_era,_Egypt,_14th_cent.;_Museum_of_Islamic_Art,_Doha,_Qatar.jpg") },
  bukhara: { slug: "bukhara-tile-calligraphy", w: 1920, h: 1280, bg: "#7a7d85", pos: "45% 38%", win: "45% 34%", caption: msg("Tile calligraphy, Mir-i-Arab Madrasa, Bukhara"), author: "Faqscl", licence: "CC BY-SA 3.0", source: commons("Bukhara_Mir-i-Arab_madrasa_outside_entrance_detail.JPG") },
  safavid: { slug: "safavid-quran-pages", w: 1600, h: 1232, bg: "#b2a697", pos: "50% 50%", win: "50% 46%", caption: msg("Double page of a Safavid Qur'an manuscript, Shiraz"), author: "", licence: "Public domain", source: commons("Double-page_from_the_Safavid_Qur'an_manuscript_(TIEM_247).jpg") },
  badshahiArch: { slug: "lahore-badshahi-arch", w: 1920, h: 1280, bg: "#744f45", pos: "50% 45%", win: "52% 42%", caption: msg("Badshahi Mosque, Lahore, seen through an arch"), author: "AliGhalib12345", licence: "CC BY-SA 3.0", source: commons("Badshahi_Mosque_courtyard_1.jpg") },
  childrenLesson: { slug: "children-quran-lesson-mosque", w: 1920, h: 1280, bg: "#6d6462", pos: "35% 45%", win: "11% 42%", caption: msg("Children at a Quran lesson in a mosque, with their teacher"), author: "Galeri ega", licence: "CC BY-SA 4.0", source: commons("Belajar_Mengaji_Dan_Membaca_Al-Quran.jpg") },
  childrenClass: { slug: "children-quran-class-blackboard", w: 1920, h: 1278, bg: "#929190", pos: "55% 55%", win: "55% 55%", caption: msg("A children's Quran class in a mosque, with the Arabic letters on a blackboard"), author: "AMISOM Public Information", licence: "CC0", source: commons("2015_06_16_Ramadan_Preparations-10_(18704259928).jpg") },
  girlOnline: { slug: "girl-online-quran-lesson", w: 1920, h: 1280, bg: "#665a33", pos: "40% 50%", win: "36% 50%", caption: msg("A girl follows a Quran lesson on a laptop"), author: "Emrancitrok", licence: "CC BY-SA 4.0", source: commons("In_a_remote_village,_learning_the_Quran_digitally.jpg") },
  sherDor: { slug: "samarkand-sher-dor", w: 1920, h: 1372, bg: "#9eabba", pos: "55% 45%", win: "55% 42%", caption: msg("Sher-Dor Madrasa, Samarkand"), author: "Bgag", licence: "CC0", source: commons("Sher-Dor_Madrasa_02.jpg") },
  masjidAlHaram: { slug: "masjid-al-haram", w: 1920, h: 1200, bg: "#585753", pos: "50% 55%", win: "50% 55%", caption: msg("Masjid al-Haram, Makkah"), author: "Bjelica", licence: "CC0", source: commons("Kaaba_at_night_in_2024.jpg") },
  masjidAnNabawi: { slug: "masjid-an-nabawi", w: 1920, h: 1200, bg: "#666b76", pos: "49% 50%", win: "49% 50%", caption: msg("Al-Masjid an-Nabawi, Madinah"), author: "Wurzelgnohm", licence: "CC0", source: commons("MasjidNabawi.jpg") },
  wuduFountain: { slug: "wudu-fountain", w: 1920, h: 1280, bg: "#807d6b", pos: "50% 55%", win: "50% 55%", caption: msg("Ablution fountain with taps, Jerusalem"), author: "Mark A. Wilson", licence: "Public domain", source: commons("TM_washing.JPG") },
  mihrab: { slug: "mihrab-isfahan", w: 1920, h: 1280, bg: "#5f6a6d", pos: "50% 45%", win: "50% 45%", caption: msg("Tiled mihrab (prayer niche), Iran"), author: "The Metropolitan Museum of Art", licence: "CC0", source: commons("Mihrab_(Prayer_Niche)_MET_DP235035.jpg") },
  prayerInCairo: { slug: "prayer-in-cairo-gerome", w: 1920, h: 1164, bg: "#897e5d", pos: "50% 50%", win: "42% 50%", caption: msg("Prayer in Cairo, painting by Jean-Léon Gérôme, 1865"), author: "Jean-Léon Gérôme", licence: "Public domain", source: commons("Prayer_in_Cairo_1865.jpg") },
  arbaeenLettering: { slug: "arbaeen-lettering", w: 1920, h: 1280, bg: "#154f3a", pos: "50% 50%", win: "50% 50%", caption: msg("Arabic lettering drawn for this site"), author: "", licence: "Drawn for this site", source: "", own: true },
} satisfies Record<string, Photo>;

export type PhotoKey = keyof typeof PHOTOS;

/**
 * Photographs with children in them. They are shown only where they are the point (the home page hero) and are never picked
 * at random as the backdrop of another page, so no child's face turns up behind an unrelated page such as fees or privacy.
 */
export const CHILDREN_PHOTOS: readonly PhotoKey[] = ["childrenLesson", "childrenClass", "girlOnline"];

/**
 * Photographs that belong to one subject and are used only where that subject is the point (the Umrah Rulings, Seerah, Taharah and Salah
 * courses). They are never picked at random as the backdrop of another page, so the Kaaba, the Prophet's Mosque, an ablution fountain or a
 * prayer niche does not turn up behind fees or privacy.
 */
export const SUBJECT_PHOTOS: readonly PhotoKey[] = ["masjidAlHaram", "masjidAnNabawi", "wuduFountain", "mihrab", "prayerInCairo", "arbaeenLettering"];

export type SlideDef = {
  photo: PhotoKey;
  /** Short label for the tab and eyebrow. Reuses site-wide section names. */
  tab: string;
  /** *asterisks* mark the emphasised phrase. */
  title: string;
  text: string;
  cta: string;
  /** Path without locale, e.g. "/library". */
  to: string;
};

/**
 * The photographs in the home page hero's arched window, in order: two photographs of children at Quran lessons in mosques, a
 * madrasa facade, a courtyard, a manuscript and tile calligraphy. The children are strangers photographed by others, not students of
 * the academy, and every caption and the credits page say so; nothing may caption them as the academy's own pupils or name them.
 */
export const HERO_PHOTOS: PhotoKey[] = ["childrenLesson", "sherDor", "childrenClass", "badshahiArch", "mamluk", "bukhara"];

export type BannerSet = "home" | "library" | "courses";

/** Every claim below restates something already on the pages it links to; nothing here is a statistic. */
export const BANNER_SETS: Record<BannerSet, SlideDef[]> = {
  home: [
    { photo: "quran1697", tab: msg("Course topics"), title: msg("From the first Qur'an lesson *to the Aalim course.*"), text: msg("Qur'an and Tajweed, Hifz, Arabic, hadith, fiqh, tafsir and the Darse Nizami: pick a topic to see what it covers, who it suits and how long it takes."), cta: msg("Explore course topics"), to: "/programs" },
    { photo: "ulughBeg", tab: msg("The Darse Nizami"), title: msg("Eight years of study, *laid out year by year.*"), text: msg("Follow the full eight-year syllabus by board and darja, from the first language foundations to the great texts of the final years."), cta: msg("See the eight years"), to: "/darse-nizami" },
    { photo: "tafsir", tab: msg("The library"), title: msg("Books and notes, *filed by board, darja and subject.*"), text: msg("Browse by board, darja and subject. Each title shows its access level, and books are read in the browser reader."), cta: msg("Browse the library"), to: "/library" },
    { photo: "wazirKhan", tab: msg("Courses"), title: msg("Lessons that *build step by step.*"), text: msg("Each lesson has notes, a quiz and a place to ask questions. Finishing a course can earn you a certificate anyone can verify online."), cta: msg("Browse courses"), to: "/courses" },
    { photo: "badshahiEvening", tab: msg("For academies"), title: msg("Run your academy's classes *online.*"), text: msg("Register your academy, publish lesson-by-lesson courses with quizzes and assignments, answer student questions and issue verifiable completion certificates."), cta: msg("Register your academy"), to: "/for-academies" },
  ],
  library: [
    { photo: "mamluk", tab: msg("Study guides"), title: msg("Read the guide, *then open the book.*"), text: msg("Plain-language guides on matn, sharh and hashiya, reading a kitab and planning a part-time week, to read before you open the text."), cta: msg("Read the guides"), to: "/guides" },
    { photo: "bukhara", tab: msg("The ten subjects"), title: msg("Ten subjects, *each one explained.*"), text: msg("From nahw to faraid, see what each subject covers and the books and notes filed under it."), cta: msg("Explore the subjects"), to: "/subjects" },
    { photo: "safavid", tab: msg("Glossary"), title: msg("The words of the classroom, *in plain language.*"), text: msg("Look up terms such as matn, sharh, hashiya and i'rab, each with a short, clear definition."), cta: msg("Open the glossary"), to: "/glossary" },
  ],
  courses: [
    { photo: "badshahiArch", tab: msg("Inside a lesson"), title: msg("Notes, a quiz and *a place to ask.*"), text: msg("Every lesson pairs a video or reading with notes and a short quiz, so you can see what has stuck."), cta: msg("How it works"), to: "/how-it-works" },
    { photo: "sherDor", tab: msg("Certificates"), title: msg("A certificate *anyone can verify.*"), text: msg("Finishing a course can issue a certificate with a code that anyone can verify."), cta: msg("Read the FAQ"), to: "/faq" },
    { photo: "wazirKhan", tab: msg("For academies"), title: msg("Teach on *Ilm Academy.*"), text: msg("Add lessons in order. Attach a video or reading, write the notes, and set a quiz or assignment where it helps."), cta: msg("Register your academy"), to: "/for-academies" },
  ],
};
