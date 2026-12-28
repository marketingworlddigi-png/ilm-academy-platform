import { PHOTOS } from "@/content/banners";
import { HeroSlider, type HeroSlide } from "@/components/hero-slider";

/**
 * The picture in the home page hero, seen through a pointed arch. The academy teaches online, so every slide shows online learning:
 * one real photograph of a girl following a Quran lesson on a laptop (a free-licence image from Wikimedia Commons, credited by name on
 * the photo credits page) and three drawings made for this site (a live one-to-one lesson, one lesson time shown in three time zones,
 * and the lesson note that follows a class). The drawings are static SVG files in public/images/hero.
 *
 * The girl in the photograph is a stranger photographed by someone else; she is not a student of this academy. So her caption only
 * says what the picture shows, the photo credits page (linked from the footer) says plainly that she is not our student, and a
 * photograph of a child may never be captioned as one of ours or given a name. Every drawing's caption begins "Drawing:" so a
 * screen reader never takes it for a recording or for real people. The captions are not shown on the page (the owner asked for the
 * lines under the picture to go) and there is no note under the slider on purpose; they remain as hidden text for screen readers
 * and as the names of the timer segments. When the academy has its own pictures, taken with the parents' written consent, they
 * replace the photograph.
 *
 * The earlier slides (mosque courtyards, madrasa tilework, manuscripts, children in a mosque classroom) were left out because they
 * showed buildings and in-person classes, not online learning. They stay in PHOTOS for the poster backdrops and the credits page.
 */
const DRAWN = (file: string, caption: string, bg: string): Pick<HeroSlide, "src" | "src960" | "w" | "h" | "bg" | "win" | "caption"> => ({
  src: `/images/hero/${file}.svg`,
  src960: `/images/hero/${file}.svg`,
  w: 1200,
  h: 1200,
  bg,
  win: "50% 50%",
  caption,
});

export function HeroPhotos() {
  const girl = PHOTOS.girlOnline;
  const slides: HeroSlide[] = [
    {
      id: "hero-0",
      src: `/images/banners/${girl.slug}-1920.webp`,
      src960: `/images/banners/${girl.slug}-960.webp`,
      w: girl.w,
      h: girl.h,
      bg: girl.bg,
      win: girl.win,
      caption: girl.caption,
    },
    { id: "hero-1", ...DRAWN("online-lesson", "Drawing: a live one-to-one lesson on a laptop", "#0b5563") },
    { id: "hero-2", ...DRAWN("online-timezones", "Drawing: one lesson time shown in three time zones", "#4a1d56") },
    { id: "hero-3", ...DRAWN("online-notes", "Drawing: the lesson note that follows a class", "#7c2438") },
  ];
  return <HeroSlider label="Pictures of online Quran lessons" slides={slides} labels={{ choose: "Choose a picture", slideOf: "Picture {n} of {total}" }} showCaptions={false} />;
}
