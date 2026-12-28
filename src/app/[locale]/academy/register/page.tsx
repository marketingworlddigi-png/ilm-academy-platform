import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { getT } from "@/lib/i18n/t";
import { rich } from "@/lib/i18n/rich";
import { requireUser } from "@/lib/auth/session";
import { siteUrl } from "@/lib/site";
import { flashFrom } from "@/components/admin/ui";
import { AuthShell } from "@/components/auth/auth-shell";
import { AcademyRegisterForm } from "@/components/auth/academy-register-form";
import { readPending } from "@/modules/academy-platform/pending";
import { registerAcademy } from "../../academy-actions";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: PageProps<"/[locale]/academy/register">): Promise<Metadata> {
  const { locale } = await params;
  return { title: getT(isLocale(locale) ? locale : "en-pk")("Register an academy"), robots: { index: false, follow: false } };
}

export default async function RegisterAcademyPage({ params, searchParams }: PageProps<"/[locale]/academy/register">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getT(locale);
  const { supabase, user } = await requireUser(locale);
  // Registered from the sign-up page but the address was taken (or something else failed): the form comes back filled in.
  const pending = readPending(user.user_metadata);
  const { error, notice } = flashFrom(await searchParams);
  // Someone who already runs an academy does not have to type their WhatsApp number again: it is on their owner membership.
  const { data: mine } = pending?.whatsapp ? { data: null } : await supabase.from("memberships").select("phone")
    .eq("user_id", user.id).eq("role", "academy_owner").not("phone", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const defaults = pending ?? (mine?.phone ? { whatsapp: mine.phone as string } : null);
  const prefix = `${siteUrl().replace(/^https?:\/\//, "")}/${locale}/a/`;
  return (
    <AuthShell follow
      eyebrow={t("New academy registration")} native="نئے ادارے کا اندراج"
      title={rich(t("Run your whole academy *from one dashboard.*"), "gold-shimmer pe-2")}
      lead={t("Admissions, students, teachers and courses in one place, with your own page and your own branding. Setting up takes about three minutes.")}
      points={[
        t("A page and link of your own to share with students and parents."),
        t("Take admissions with a guided form and a WhatsApp check."),
        t("Manage courses, students, teachers and announcements from one screen."),
        t("Add your logo and colours. Plans with white label also hide our name."),
      ]}
      note={t("Students pay your academy directly. You pay only a monthly plan for the software.")}
    >
      <p className="mb-5 text-sm"><Link className="text-ink-soft underline" href={href(locale, "/academy")}>{t("My academies")}</Link></p>
      <h2 className="font-display text-3xl font-semibold">{t("Register an academy")}</h2>
      <p className="mt-2 text-sm text-ink-soft">{t("A platform administrator reviews every academy before it goes live. You will be its owner and can invite administrators and teachers later.")}</p>
      {error && <p role="alert" className="mt-5 rounded-lg border border-danger/40 p-3 text-sm text-danger">{t(error)}</p>}
      {notice && <p role="status" className="mt-5 rounded-lg border border-line bg-paper-2 p-3 text-sm">{t(notice)}</p>}
      <AcademyRegisterForm t={t} locale={locale} mode="signed-in" action={registerAcademy} prefix={prefix} defaults={defaults} error={error} />
    </AuthShell>
  );
}
