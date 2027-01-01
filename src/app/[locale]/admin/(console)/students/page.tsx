import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { requireSuperAdmin } from "@/lib/auth/session";
import { COUNTRIES, GENDERS, NEW_LEVEL_LABEL, UNSURE_LEVEL_LABEL } from "@/lib/auth/registration";
import { STAGES } from "@/content/site-pages";
import { STUDENT_COLUMNS, cleanStudentProfile, hasStudentProfile, studentFacts } from "@/lib/auth/student-profile";
import { Page, PageHead } from "@/components/dash/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Registered students | Admin", robots: { index: false, follow: false } };

const PAGE_SIZE = 50;
const BASE_COLUMNS = "id, full_name, gender, country, study_level, created_at";
type StudentRow = {
  id: string; full_name: string | null; gender: string | null; country: string | null; study_level: string | null; created_at: string;
} & Record<string, unknown>;
const FILTERS = { all: "Everyone", male: "Male", female: "Female", unknown: "Not given" } as const;
type FilterKey = keyof typeof FILTERS;

const COUNTRY_NAME = new Map<string, string>(COUNTRIES.map(([code, name]) => [code, name]));
const GENDER_NAME = new Map<string, string>(GENDERS.map(([value, name]) => [value, name]));
const levelName = (v: string | null) => {
  if (!v) return "Not given";
  if (v === "new") return NEW_LEVEL_LABEL;
  if (v === "unsure") return UNSURE_LEVEL_LABEL;
  const st = STAGES.find((s) => s.n === v);
  return st ? `${st.years}: ${st.title}` : v;
};

export default async function StudentsAdmin({ params, searchParams }: PageProps<"/[locale]/admin/students">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { supabase } = await requireSuperAdmin(locale);
  const sp = await searchParams;
  const key: FilterKey = typeof sp.show === "string" && sp.show in FILTERS ? (sp.show as FilterKey) : "all";
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);

  const head = () => supabase.from("profiles").select("id", { count: "exact", head: true });
  const [all, male, female] = await Promise.all([head(), head().eq("gender", "male"), head().eq("gender", "female")]);
  // A failed count means the gender column is not there yet, i.e. migration 24 has not been run.
  const migrated = !all.error && !male.error && !female.error;
  const total = all.count ?? 0;
  const counts = { all: total, male: male.count ?? 0, female: female.count ?? 0, unknown: Math.max(0, total - (male.count ?? 0) - (female.count ?? 0)) };

  const list = (columns: string) => {
    let q = supabase.from("profiles").select(columns, { count: "exact" })
      .order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    if (key === "male" || key === "female") q = q.eq("gender", key);
    if (key === "unknown") q = q.is("gender", null);
    return q;
  };
  // Ask for the "Your background" answers too; if migration 29 has not been run, those columns are missing and the plain list is used.
  let result = migrated ? await list(`${BASE_COLUMNS}, ${STUDENT_COLUMNS}`) : null;
  const background = !!result && !result.error;
  if (migrated && !background) result = await list(BASE_COLUMNS);
  const rows = (result?.data ?? []) as unknown as StudentRow[];
  const matching = result?.count ?? 0;
  const pages = Math.max(1, Math.ceil((matching ?? 0) / PAGE_SIZE));
  const link = (k: FilterKey, p = 1) => `${href(locale, "/admin/students")}?show=${k}${p > 1 ? `&page=${p}` : ""}`;
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" });

  return (
    <Page>
      <PageHead kicker="Learning" title="Registered students" intro={"Everyone who has created an account, newest first. Gender, country and study stage are what they chose on the sign-up form, and the Background column holds the optional answers about their education and goals. Email addresses stay in the sign-in account and are not shown here."} />

      {!migrated && (
        <p role="alert" className="mt-6 rounded-lg border border-danger/40 p-3 text-[0.95rem] text-danger">
          The registration details are not in the database yet. Run migration 24 (profile_registration_details) in the Supabase SQL editor, then reload this page.
        </p>
      )}

      <dl className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {(Object.keys(FILTERS) as FilterKey[]).map((k) => (
          <div key={k} className="rounded-2xl border border-line bg-sheet p-5 shadow-[0_1px_0_rgba(8,50,63,0.04)]">
            <dt className="text-[0.95rem] text-ink-soft">{k === "all" ? "Registered" : FILTERS[k]}</dt>
            <dd className="mt-1 font-display text-[2.6rem] leading-none text-primary-dark">{counts[k]}</dd>
          </div>
        ))}
      </dl>
      {migrated && counts.unknown > 0 && (
        <p className="mt-3 text-[0.95rem] text-ink-soft">{counts.unknown} account{counts.unknown === 1 ? "" : "s"} did not give a gender: they registered before it was asked. They can add it on My account.</p>
      )}

      <ul className="mt-8 flex flex-wrap gap-2 text-[0.95rem]">
        {(Object.keys(FILTERS) as FilterKey[]).map((k) => (
          <li key={k}><Link href={link(k)} className={`rounded-full border px-4 py-1.5 ${k === key ? "border-brand font-semibold text-brand" : "border-line text-ink-soft"}`}>{FILTERS[k]}</Link></li>
        ))}
      </ul>

      {migrated && rows.length === 0 && <p className="mt-6 text-ink-soft">Nobody here.</p>}
      {rows.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-sheet">
          <table className={`w-full ${background ? "min-w-[48rem]" : "min-w-[40rem]"} text-start text-[0.95rem]`}>
            <thead className="bg-paper-2 text-[0.85rem] uppercase tracking-wider text-ink-soft">
              <tr>{["Name", "Gender", "Country", "Study stage", ...(background ? ["Background"] : []), "Joined"].map((h) => <th key={h} scope="col" className="px-4 py-3 text-start font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                // Only students who filled in "Your background" get a disclosure; the answers are theirs and are shown to platform admins only.
                const facts = background && hasStudentProfile(cleanStudentProfile(r)) ? studentFacts(cleanStudentProfile(r)) : [];
                return (
                  <tr key={r.id} className="align-top">
                    <th scope="row" className="px-4 py-3 text-start font-medium" dir="auto">{r.full_name || "Unnamed"}</th>
                    <td className="px-4 py-3">{(r.gender && GENDER_NAME.get(r.gender)) || <span className="text-ink-soft">Not given</span>}</td>
                    <td className="px-4 py-3">{(r.country && COUNTRY_NAME.get(r.country)) || <span className="text-ink-soft">Not given</span>}</td>
                    <td className="px-4 py-3">{levelName(r.study_level)}</td>
                    {background && (
                      <td className="px-4 py-3">
                        {facts.length === 0 ? <span className="text-ink-soft">Not given</span> : (
                          <details className="group">
                            <summary className="cursor-pointer list-none font-semibold text-brand underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden">
                              {facts.length} answer{facts.length === 1 ? "" : "s"}
                            </summary>
                            <dl className="mt-2 min-w-[15rem] space-y-1.5 text-[0.92rem]">
                              {facts.map(([q, a]) => (
                                <div key={q}><dt className="text-[0.84rem] font-semibold uppercase tracking-wider text-ink-soft">{q}</dt><dd dir="auto">{a}</dd></div>
                              ))}
                            </dl>
                          </details>
                        )}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{fmt(r.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-[0.95rem]">
          {page > 1 ? <Link className="font-semibold text-brand underline" href={link(key, page - 1)}>Newer</Link> : <span />}
          <span className="text-ink-soft">Page {page} of {pages}</span>
          {page < pages ? <Link className="font-semibold text-brand underline" href={link(key, page + 1)}>Older</Link> : <span />}
        </nav>
      )}
    </Page>
  );
}
