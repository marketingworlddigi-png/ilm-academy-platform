import { CHILDREN_PHOTOS, PHOTOS, SUBJECT_PHOTOS, type PhotoKey } from "@/content/banners";
import type { Course, GroupId } from "./courses";

/**
 * How each course looks on the home page's poster gallery: which credited photograph sits behind its title, where the photograph is
 * cropped, and which colour wash each group of courses wears. The photographs are the free-licence set in banners.ts; the
 * /photo-credits page names every photographer in that set, so adding a course means choosing a photograph from it and nothing else.
 * The test in tests/unit/academy-posters.test.ts fails when a course has no poster.
 */
export const GROUP_TONE: Record<GroupId, { mid: string; deep: string }> = {
  reading: { mid: "#0c6a7a", deep: "#042a33" },
  memorizing: { mid: "#7b2d83", deep: "#2a0f31" },
  understanding: { mid: "#9a5a00", deep: "#341d00" },
  faith: { mid: "#b02a42", deep: "#3a0b15" },
};

/** `line` is the one sentence under the title on the card. It says only what the course page says, in fewer words, so it fits in three lines. */
export const POSTERS: Record<string, { photo: PhotoKey; pos: string; line: string }> = {
  "noorani-qaida": { photo: "bukhara", pos: "30% 40%", line: "The first book: the Arabic letters, their sounds, and how they join into words." },
  "quran-reading": { photo: "quran1697", pos: "50% 55%", line: "Reading the Quran from the page, line by line, with a teacher correcting pronunciation as you go." },
  tajweed: { photo: "mamluk", pos: "62% 48%", line: "The rules of correct recitation, learned by reciting to a teacher who corrects you." },
  "quran-hifz": { photo: "safavid", pos: "50% 50%", line: "A fixed daily routine of new lesson, recent revision and old revision, each one heard by a teacher." },
  "daily-duas": { photo: "prayerInCairo", pos: "50% 50%", line: "The short supplications for waking, eating, travelling and more, with their meaning." },
  "forty-hadith": { photo: "arbaeenLettering", pos: "50% 50%", line: "Forty well-known hadith, one at a time: the Arabic words, the meaning and the story behind each." },
  tafsir: { photo: "tafsir", pos: "40% 52%", line: "What the verses mean and why they were revealed, read with a teacher from the classical commentaries." },
  "arabic-for-the-quran": { photo: "wazirKhan", pos: "50% 60%", line: "The Arabic that appears most often in the Quran, so a student knows what they are reciting." },
  "arabic-language": { photo: "bukhara", pos: "72% 55%", line: "Modern Standard Arabic: reading, writing, listening and speaking with a live teacher." },
  seerah: { photo: "masjidAnNabawi", pos: "49% 50%", line: "The life of the Prophet, peace be upon him, told in order from the early sources." },
  salah: { photo: "mihrab", pos: "50% 45%", line: "The five daily prayers step by step, with the teacher watching the student pray on camera." },
  taharah: { photo: "wuduFountain", pos: "50% 55%", line: "Wudu, ghusl and tayammum: what makes each necessary and how to do it correctly." },
  "islamic-beliefs": { photo: "badshahiArch", pos: "50% 70%", line: "The six articles of faith in plain terms, with the verses and hadith they rest on." },
  "essentials-of-islam": { photo: "ulughBeg", pos: "68% 55%", line: "A four-month first course for children and beginners: belief, the five pillars, prayer, fasting and manners." },
  "islam-for-new-muslims": { photo: "sherDor", pos: "55% 45%", line: "For people who have recently become Muslim: prayer and belief first, at your own pace." },
  "everyday-manners": { photo: "tafsir", pos: "75% 40%", line: "The manners of the Sunnah for children: eating, greeting, speaking, and treating parents and teachers." },
  "islamic-studies-for-women": { photo: "mamluk", pos: "30% 55%", line: "Prayer and fasting rulings, modesty and family rights, taught by a female teacher." },
  "umrah-rulings": { photo: "masjidAlHaram", pos: "50% 55%", line: "The steps of Umrah in order, and the mistakes pilgrims commonly make." },
};

/**
 * The photograph behind the header of an inner page. A course page wears its own poster photograph; every other page takes a fixed
 * pick from the set, worked out from its path, so a page keeps the same picture on every visit and neighbouring pages differ.
 */
export function pagePhoto(path: string, own?: { photo: PhotoKey; pos: string }): { key: PhotoKey; pos: string } {
  const poster = own ?? (path.startsWith("/courses/") ? POSTERS[path.slice("/courses/".length)] : undefined);
  if (poster) return { key: poster.photo, pos: poster.pos };
  let h = 7;
  for (const ch of path) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const keys = (Object.keys(PHOTOS) as PhotoKey[]).filter((k) => !CHILDREN_PHOTOS.includes(k) && !SUBJECT_PHOTOS.includes(k));
  const key = keys[h % keys.length];
  return { key, pos: PHOTOS[key].pos };
}

/** The photograph a course added in the dashboard wears when its owner has not picked one: a calm, fitting picture for its group. */
export const GROUP_PHOTO: Record<GroupId, PhotoKey> = { reading: "quran1697", memorizing: "safavid", understanding: "tafsir", faith: "badshahiArch" };

/**
 * The poster of any course. A built-in course takes its entry from POSTERS; a course added in the dashboard carries its own (`poster`),
 * so a new course looks exactly like the others without anyone editing this file.
 */
export function posterOf(c: Pick<Course, "slug" | "group" | "poster">): { photo: PhotoKey; pos: string; line: string } {
  const own = c.poster ?? POSTERS[c.slug];
  if (own) return own;
  const photo = GROUP_PHOTO[c.group];
  return { photo, pos: PHOTOS[photo].pos, line: "" };
}

/** The one line a card shows under the title. A course with no written line falls back to the first sentence of its direct answer. */
export const cardLine = (c: Pick<Course, "slug" | "answer" | "poster">) => c.poster?.line || POSTERS[c.slug]?.line || c.answer.match(/^.*?[.!?](?=\s|$)/)?.[0] || c.answer;

/** The filters above the gallery. A course appears under its group and under each audience it suits. */
export const SHELF_TABS: { id: string; label: string }[] = [
  { id: "all", label: "All courses" },
  { id: "reading", label: "Read" },
  { id: "memorizing", label: "Memorize" },
  { id: "understanding", label: "Understand" },
  { id: "faith", label: "Faith and practice" },
  { id: "kids", label: "For kids" },
  { id: "sisters", label: "For sisters" },
  { id: "new-muslims", label: "For new Muslims" },
];

export const tabsFor = (c: Pick<Course, "group" | "kids" | "sisters" | "newMuslims">): string[] => [
  c.group,
  ...(c.kids ? ["kids"] : []),
  ...(c.sisters ? ["sisters"] : []),
  ...(c.newMuslims ? ["new-muslims"] : []),
];
