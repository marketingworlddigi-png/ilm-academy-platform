/**
 * The photograph that goes with each guide. One photograph for each guide, so no two guides look alike and none of them borrows the
 * pictures used on the course pages. The files are in /public/images/guides: `<name>-960.webp` for phones and cards and
 * `<name>-large.webp` for wide screens. `bg` is the picture's average colour, shown while it loads.
 *
 * Pictures here show hands, books, rooms and learners seen from behind or from the side. None of them is a named teacher or student of
 * the academy, and the captions say only what the picture shows.
 */
export type GuidePhoto = {
  /** File name without the size, e.g. "boys-reading" for boys-reading-960.webp. */
  file: string;
  /** Pixel size of the large file. */
  w: number;
  h: number;
  bg: string;
  /** CSS object-position, so the part that matters stays in the frame when the box is cropped. */
  pos: string;
  /** What the picture shows, read aloud by screen readers. */
  caption: string;
};

export const GUIDE_PHOTOS = {
  "boys-reading": { file: "boys-reading", w: 1600, h: 1067, bg: "#9c999c", pos: "50% 40%", caption: "Boys reading from the Quran together, sitting along a step" },
  "quran-cover": { file: "quran-cover", w: 1600, h: 1067, bg: "#8f8176", pos: "50% 50%", caption: "A Quran with a green and gold cover" },
  "majlis-reading": { file: "majlis-reading", w: 1600, h: 1067, bg: "#686e63", pos: "50% 50%", caption: "Men reading the Quran together, seated on cushions" },
  "students-laptops": { file: "students-laptops", w: 1600, h: 1067, bg: "#61655e", pos: "50% 50%", caption: "Students working side by side at computers" },
  "child-keyboard": { file: "child-keyboard", w: 1600, h: 1067, bg: "#a5756e", pos: "50% 100%", caption: "A child's hands typing on a keyboard" },
  "lap-quran": { file: "lap-quran", w: 1600, h: 1067, bg: "#8e8984", pos: "50% 50%", caption: "An open Quran resting on a reader's lap" },
  "mosque-ramadan": { file: "mosque-ramadan", w: 1600, h: 1067, bg: "#7d7163", pos: "50% 50%", caption: "Readers sitting in a circle with the Quran in a mosque" },
  "laptop-hand": { file: "laptop-hand", w: 1280, h: 853, bg: "#394140", pos: "50% 50%", caption: "A hand on a laptop's touchpad" },
  "prayer-mat": { file: "prayer-mat", w: 1600, h: 1067, bg: "#817c70", pos: "50% 50%", caption: "An open Quran on a patterned green prayer mat" },
  "qaida-desk": { file: "qaida-desk", w: 1600, h: 1067, bg: "#999287", pos: "50% 50%", caption: "A Qaida chart and a Quran on a desk" },
  "tajweed-page": { file: "tajweed-page", w: 1600, h: 1067, bg: "#71695d", pos: "50% 50%", caption: "A printed page of tajweed rules, set out in a table" },
  "tafsir-session": { file: "tafsir-session", w: 1600, h: 1067, bg: "#c3a783", pos: "50% 50%", caption: "Two men at a table with copies of the Quran" },
} as const satisfies Record<string, GuidePhoto>;

export type GuidePhotoKey = keyof typeof GUIDE_PHOTOS;
