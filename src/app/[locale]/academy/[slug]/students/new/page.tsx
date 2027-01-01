import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { href, isLocale } from "@/lib/i18n/config";
import { Flash, flashFrom } from "@/components/admin/ui";
import { Page, PageHead, Panel, Pill } from "@/components/dash/ui";
import { can, getCourseOptions, requireScope } from "@/modules/academy-platform/data";
import { getBatches } from "@/modules/academy-platform/classroom";
import { getEnquiryInbox } from "@/modules/academy-platform/engagement";
import { ENQUIRY_KIND_LABEL, enquiryKind, parseRequest } from "@/modules/academy-platform/engagement-labels";
import { NO_FIELDS } from "@/modules/academy-platform/student-add";
import { AddStudentForm } from "./add-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add a student", robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AddStudentPage({ params, searchParams }: PageProps<"/[locale]/academy/[slug]/students/new">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { academy, access } = await requireScope(locale, slug, "students");
  const sp = await searchParams;
  const { error, notice } = flashFrom(sp);
  const back = href(locale, `/academy/${academy.slug}/students`);

  // Coming from a request: only its id is in the address (names and phone numbers do not belong in a link); the details are read here.
  const requestId = typeof sp.request === "string" && UUID.test(sp.request) ? sp.request : null;
  const inbox = requestId && can(access, "admissions") ? await getEnquiryInbox(academy.id) : null;
  const request = requestId ? inbox?.find((r) => r.id === requestId) ?? null : null;

  const putInBatch = can(access, "classes");
  const [courses, batches] = await Promise.all([getCourseOptions(academy.id), putInBatch ? getBatches(academy.id) : Promise.resolve(null)]);
  const openBatches = (batches ?? []).filter((b) => b.status !== "archived" && b.status !== "finished");

  // The answers on the request: shown beside the form, and the course they asked for is chosen when a course here has that name.
  const details = request ? parseRequest(request.message) : null;
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const wanted = details?.course ? courses.find((c) => norm(c.title) === norm(details.course ?? "")) ?? null : null;
  // When the form asked for the learner's own name, the name on the request is the person who asked; the student's name is the learner's
  // (the first one, for more than one child). Older requests have no learner name, so they keep the requester's name as before.
  const learnerNames = (details?.learnerName ?? "").split(",").map((n) => n.trim()).filter(Boolean);
  const several = learnerNames.length > 0 && /^more than one child/i.test(details?.learner ?? "");
  const studentName = learnerNames[0] ?? request?.full_name ?? "";
  const requestGender = details?.learnerGender === "male" || details?.learnerGender === "female" ? details.learnerGender : "";
  const genderWords = { male: "Brother (male)", female: "Sister (female)", both: "Boys and girls" } as const;
  const answers = details ? ([
    ["Learner", details.learner], ["Learner name", details.learnerName], ["Requested by", details.learnerName ? request?.full_name ?? null : null], ["Learner is", details.learnerGender ? genderWords[details.learnerGender] : null], ["Level", details.level], ["Wants", [details.course, details.format].filter(Boolean).join(", ") || null],
    ["Teacher", details.teacher], ["Time zone", details.zone], ["Days", details.days], ["Times", details.times], ["Note", details.note],
  ] as [string, string | null][]).filter((row): row is [string, string] => row[1] !== null) : [];
  const hints: string[] = [];
  if (request && !request.email) hints.push("They did not leave an email address. Ask them for one, because they sign in with it.");
  if (details?.learnerGender === "both") hints.push("The request says boys and girls. Add each child as their own student, and choose brother or sister for each one.");
  if (learnerNames.length > 0) {
    hints.push(several
      ? `The request names these children: ${learnerNames.join(", ")}. The first one is filled in above. Add each child as their own student.`
      : `The name above is the learner's own. The email and phone are from ${request?.full_name ?? "the person who asked"}, who made the request. The student signs in with the email, so change it if the learner has one of their own. If the learner shares that email with someone already here, keep it: the form will ask, and you can add them as their own student on it.`);
  } else if (details?.learner && !/^myself/i.test(details.learner)) hints.push(`The request is for: ${details.learner}. If the student is that person, change the name above, and use an email address they can sign in with.`);
  if (details?.course) hints.push(wanted ? `The course is chosen from what they asked for (${wanted.title}). Change it if you plan something different.` : `They asked about ${details.course}, but no course here has that name. Pick one below, or leave it empty.`);

  return (
    <Page narrow>
      <PageHead kicker="Students" title="Add a student"
        intro="Add one student by hand. If they already have an account they join your academy straight away. If they do not, they wait on a list and join the first time they sign in with this email address. Two people can share one email address, such as a parent and a child: if the address is already used here, you will be asked whether this is a different person."
        actions={<Link className="btn btn-ghost" href={back}>Back to students</Link>} />
      <Flash error={error} notice={notice} />

      <div className="mt-6 space-y-6">
        <Panel title="Student details" hint={request ? undefined : "Adding a whole class? Use Import students instead, which takes a list or a spreadsheet."}>
          {request && (
            <div className="mb-4 rounded-xl bg-paper-2 px-3.5 py-3 text-[0.88rem]">
              <p className="flex flex-wrap items-center gap-2">
                <Pill tone="gold">{ENQUIRY_KIND_LABEL[enquiryKind(request.message)]}</Pill>
                <span>From the request by <span className="font-semibold">{request.full_name}</span>. Check the details below, then add them.</span>
              </p>
              {answers.length > 0 && (
                <dl className="mt-3 grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1 text-[0.86rem]">
                  {answers.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-ink-soft">{label}</dt>
                      <dd className="min-w-0 whitespace-pre-line break-words font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {hints.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-[0.84rem] text-ink-soft">
                  {hints.map((h) => <li key={h}>{h}</li>)}
                </ul>
              )}
            </div>
          )}
          <AddStudentForm locale={locale} academyId={academy.id}
            initial={request ? { ...NO_FIELDS, name: studentName, email: request.email ?? "", phone: request.phone ?? "", gender: requestGender, course_id: wanted?.id ?? "" } : NO_FIELDS}
            courses={courses.map((c) => ({ id: c.id, label: c.status === "published" ? c.title : `${c.title} (${c.status})` }))}
            batches={batches ? openBatches.map((b) => ({ id: b.id, label: b.name })) : null}
            request={request ? { id: request.id, waiting: request.status === "new" } : null} />
        </Panel>

        <p className="text-[0.84rem] text-ink-soft">
          Have a whole class to add? <Link className="font-semibold text-primary underline" href={href(locale, `/academy/${academy.slug}/students/import`)}>Import students</Link> takes a list or a spreadsheet.
        </p>
      </div>
    </Page>
  );
}
