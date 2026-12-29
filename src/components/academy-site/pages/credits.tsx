import { JsonLd } from "@/components/json-ld";
import { PHOTOS, licenceDeed, type PhotoKey } from "@/content/banners";
import { academyPageLd } from "@/lib/academy-schema";
import { Section, SectionHead, Top } from "../bits";
import { Callout, PhotoFill, TONE, type Tone } from "../blocks";
import { ArrowIcon, InfoIcon } from "../icons";

export const CREDITS_META = {
  title: "Photo Credits: Who Took the Pictures on This Site",
  description: "The photographer, licence and original Wikimedia Commons page for every photograph shown on this site.",
};

const TONES: Tone[] = ["teal", "gold", "rose", "plum"];

/** The credits for every photograph in PHOTOS, which is what the home page, the course posters and the page headers draw from. A new photograph goes into banners.ts and appears here. */
export function AcademyPhotoCredits() {
  const photos = (Object.keys(PHOTOS) as PhotoKey[]).filter((key) => !("own" in PHOTOS[key])).map((key) => ({ key, p: PHOTOS[key] }));
  return (
    <>
      <Top
        crumbs={[{ label: "Photo credits", path: "/photo-credits" }]}
        eyebrow="Credits"
        title="Photo credits"
        answer="Every photograph on the site, with its photographer, its licence and a link to the original."
      />
      <Section className="acad-warm">
        <div className="grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:items-start lg:gap-12">
          <div>
            <SectionHead eyebrow="With thanks" title="The photographers behind the pictures" />
            <p className="mt-5 text-lg leading-[1.8] text-ink">
              The photographs of historic mosques, schools and Quran manuscripts on this site are free-licence images from Wikimedia Commons. We are grateful to the photographers who shared them. Each one is listed here with its photographer, the licence it was shared under and a link to the original.
            </p>
            <p className="mt-4 text-lg leading-[1.8] text-ink">
              Three of the photographs show children learning the Quran: two in mosque classrooms and one following an online lesson on a
              laptop. They were taken by the photographers named below, elsewhere in the world. The children in them are not students of
              this academy, and we do not know their names. We use the pictures only to show what a Quran lesson looks like.
            </p>
            <p className="mt-4 text-lg leading-[1.8] text-ink">
              The three drawings beside the photograph at the top of the home page were made for this site. They show a live lesson, one
              lesson time in three time zones and a lesson note, and nobody in them is a real student or teacher. The Arabic lettering
              on the Forty Hadith course was drawn for this site too.
            </p>
          </div>
          <Callout icon={<InfoIcon className="h-5 w-5" />} tone="gold" title="What we changed">
            The photographs have been converted to WebP and resized, and cropped to fit the page. Some sit under a colour wash or a darker layer, with a pattern or text laid over them, so that the words stay readable. Nothing else has been changed. The lesson window further down the home page is a drawing, not a photograph, and nobody in it is a real student or teacher.
          </Callout>
        </div>

        <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {photos.map(({ key, p }, i) => {
            const deed = licenceDeed(p.licence);
            const tone = TONES[i % TONES.length];
            return (
              <li key={p.slug} className="flex">
                <article className="relative flex w-full flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-line shadow-[0_22px_44px_-28px_rgba(8,50,63,.55)]">
                  <PhotoFill photo={key} className="aspect-[4/3] w-full" />
                  <span aria-hidden="true" className={`h-1.5 w-full bg-gradient-to-r ${TONE[tone].bar}`} />
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <h2 className="font-display text-xl leading-snug text-primary-dark">{p.caption}</h2>
                    <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm leading-6">
                      {p.author && (
                        <>
                          <dt className="text-muted">Photographer</dt>
                          <dd className="min-w-0 break-words font-medium text-ink" dir="auto">{p.author}</dd>
                        </>
                      )}
                      <dt className="text-muted">Licence</dt>
                      <dd className="font-medium text-ink">
                        {deed ? (
                          <a href={deed} target="_blank" rel="noopener noreferrer" className="underline decoration-gold-deep underline-offset-4 hover:text-primary">{p.licence}</a>
                        ) : p.licence}
                      </dd>
                    </dl>
                    <a href={p.source} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-semibold text-primary hover:text-primary-dark">
                      View original on Wikimedia Commons <ArrowIcon className="h-4 w-4" />
                    </a>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      </Section>
      <JsonLd data={academyPageLd({ path: "/photo-credits", name: "Photo credits", description: CREDITS_META.description })} />
    </>
  );
}
