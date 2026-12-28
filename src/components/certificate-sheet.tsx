/* eslint-disable @next/next/no-img-element -- logos, signatures and seals are small public pictures an academy uploads; they must print as they are */
import type { CSSProperties } from "react";
import { dirOf, htmlLangOf, type Locale } from "@/lib/i18n/config";
import { fmtDate } from "@/lib/i18n/format";
import { getT } from "@/lib/i18n/t";
import { LogoMark } from "@/components/logo";
import { readableOn, safeHex, type PrintableCertificate } from "@/modules/academy-platform/certificate-design";

// The certificate as it prints: A4 landscape, in the academy's colours, logo, signers and seal, in the language the academy chose
// (or the one the reader is using). Everything is sized from the width of the sheet (container units), so the page on a phone is a
// true small copy of the printed one, with a floor under the type so it stays readable. Three layouts share the same pieces.

type Tr = ReturnType<typeof getT>;
type Look = { c: string; a: string; on: string };

/** Type is sized from the sheet width, with a floor in rem so a phone still gets readable letters. */
const fs = (minRem: number, cq: number): CSSProperties => ({ fontSize: `max(${minRem}rem, ${cq}cqw)` });

function fontsFor(lang: Locale) {
  if (lang === "ur-pk") {
    return {
      display: { fontFamily: "var(--font-urdu), sans-serif", fontWeight: 700, lineHeight: 1.6, letterSpacing: 0 } as CSSProperties,
      body: { fontFamily: "var(--font-urdu), var(--font-sans-body), sans-serif", lineHeight: 1.85 } as CSSProperties,
    };
  }
  if (lang === "ar") {
    return {
      display: { fontFamily: "var(--font-amiri), serif", fontWeight: 700, lineHeight: 1.6, letterSpacing: 0 } as CSSProperties,
      body: { fontFamily: "var(--font-naskh), var(--font-amiri), var(--font-sans-body), sans-serif", lineHeight: 1.75 } as CSSProperties,
    };
  }
  return {
    display: { fontFamily: "var(--font-display)", fontWeight: 400, lineHeight: 1.12, letterSpacing: "-0.012em" } as CSSProperties,
    body: { fontFamily: "var(--font-sans)", lineHeight: 1.5 } as CSSProperties,
  };
}

type Ctx = {
  cert: PrintableCertificate; t: Tr; lang: Locale; look: Look; date: string; verifyUrl: string;
  display: CSSProperties; heading: string; statement: string;
};

// ------------------------------------------------------------------ pieces

/** The academy's logo, or its first letter on the brand colour when it has no logo. */
function Mark({ cert, look, size }: { cert: PrintableCertificate; look: Look; size: string }) {
  if (cert.logo_url) return <img src={cert.logo_url} alt="" className="object-contain" style={{ width: size, height: size }} />;
  return (
    <span aria-hidden="true" className="grid place-items-center rounded-full font-bold" style={{ width: size, height: size, background: look.c, color: look.on, fontSize: `calc(${size} * 0.46)` }}>
      {Array.from(cert.academy.trim())[0]?.toUpperCase() ?? "A"}
    </span>
  );
}

/** A scalloped rosette, used as the seal when the academy has not uploaded one. */
function Rosette({ look, letter, size }: { look: Look; letter: string; size: string }) {
  return (
    <svg aria-hidden="true" viewBox="-50 -50 100 100" style={{ width: size, height: size }}>
      {Array.from({ length: 24 }, (_, i) => <circle key={i} cx="0" cy="-41" r="8" fill={look.a} transform={`rotate(${i * 15})`} />)}
      <circle r="41" fill={look.a} />
      <circle r="35" fill="none" stroke={look.c} strokeWidth="1.6" />
      <circle r="30" fill={look.c} />
      <text textAnchor="middle" dominantBaseline="central" fontSize="30" fontWeight="700" fill={look.on} style={{ fontFamily: "inherit" }}>{letter}</text>
    </svg>
  );
}

function Seal({ cert, look, size }: { cert: PrintableCertificate; look: Look; size: string }) {
  if (!cert.design.show_seal) return null;
  if (cert.design.seal_url) return <img src={cert.design.seal_url} alt="" className="object-contain" style={{ width: size, height: size }} />;
  return <Rosette look={look} size={size} letter={Array.from(cert.academy.trim())[0]?.toUpperCase() ?? "A"} />;
}

function Signer({ name, title, signature, align }: { name: string | null; title: string | null; signature: string | null; align: "center" | "start" }) {
  if (!name) return null;
  return (
    <div className={`min-w-0 ${align === "center" ? "text-center" : "text-start"}`} style={{ width: "max(9rem, 21cqw)" }}>
      <div className={`flex items-end ${align === "center" ? "justify-center" : "justify-start"}`} style={{ height: "max(2.4rem, 6cqw)" }}>
        {signature && <img src={signature} alt="" className="max-h-full max-w-full object-contain" />}
      </div>
      <div className="h-px w-full bg-ink/70" />
      <p className="mt-[0.5em] font-semibold" style={{ ...fs(0.85, 1.35), lineHeight: 1.3 }}>{name}</p>
      {title && <p className="text-ink-soft" style={{ ...fs(0.75, 1.1), lineHeight: 1.3 }}>{title}</p>}
    </div>
  );
}

function Signers({ cert, align }: { cert: PrintableCertificate; align: "center" | "start" }) {
  const d = cert.design;
  if (!d.signer_name) return null;
  return (
    <div className={`flex flex-wrap items-end gap-x-[4cqw] gap-y-4 ${align === "center" ? "justify-center" : "justify-start"}`}>
      <Signer name={d.signer_name} title={d.signer_title} signature={d.signature_url} align={align} />
      <Signer name={d.second_signer_name} title={d.second_signer_title} signature={d.second_signature_url} align={align} />
    </div>
  );
}

/** Issue date, code and where to check it, then the academy's own closing line. */
function Meta({ x, align }: { x: Ctx; align: "center" | "start" }) {
  const { cert, t, date, verifyUrl } = x;
  const layout = align === "center" ? "justify-center text-center" : "justify-start";
  return (
    <div className="w-full text-ink-soft" style={fs(0.72, 1.05)}>
      <div className={`flex flex-wrap items-baseline gap-x-[2.4cqw] gap-y-1 ${layout}`}>
        <span>{t("Issued {date}", { date })}</span>
        <span>{t("Certificate code")} <strong className="font-mono font-semibold text-ink" dir="ltr">{cert.code}</strong></span>
        <span className="break-all" dir="ltr">{verifyUrl}</span>
      </div>
      {cert.design.footer_note && <p className={`mt-[0.6em] ${align === "center" ? "text-center" : ""}`}>{cert.design.footer_note}</p>}
      {!cert.hide_platform_brand && (
        <p className={`mt-[0.6em] inline-flex items-center gap-1.5 opacity-70 ${align === "center" ? "w-full justify-center" : ""}`} dir="ltr">
          <LogoMark size={14} /> <span>Ilm Academy</span>
        </p>
      )}
    </div>
  );
}

/** The sentence block shared by every layout: the line before the name, the name, what they did, the course and the academy. */
function Wording({ x, align, nameSize }: { x: Ctx; align: "center" | "start"; nameSize: [number, number] }) {
  const { cert, t, look, display, statement } = x;
  const a = align === "center" ? "text-center" : "text-start";
  return (
    <div className={a}>
      <p className="text-ink-soft" style={fs(0.9, 1.5)}>{t("This certifies that")}</p>
      <h1 className={`mt-[0.35em] break-words ${a}`} style={{ ...display, ...fs(nameSize[0], nameSize[1]), color: look.c }}>{cert.name}</h1>
      <div className={`my-[0.8em] h-[2px] w-[16cqw] ${align === "center" ? "mx-auto" : ""}`} style={{ background: look.a }} />
      <p className="text-ink-soft" style={fs(0.9, 1.5)}>{statement}</p>
      <h2 className={`mt-[0.35em] break-words ${a}`} style={{ ...display, ...fs(1.3, 2.7) }}>{cert.course}</h2>
      <p className="mt-[0.5em] text-ink-soft" style={fs(0.85, 1.4)}>{t("offered by {academy}", { academy: cert.academy })}</p>
    </div>
  );
}

// ------------------------------------------------------------------ layouts

function Classic({ x }: { x: Ctx }) {
  const { cert, look, heading } = x;
  return (
    <div className="grid p-[1.6cqw]">
      <div className="flex flex-col items-center justify-between gap-[2cqw] text-center" style={{ border: `max(4px, 0.55cqw) double ${look.c}`, padding: "max(1.1rem, 3.2cqw) max(1rem, 5cqw)" }}>
        <div className="flex flex-col items-center gap-[1.2cqw]">
          <Mark cert={cert} look={look} size="max(3rem, 7.5cqw)" />
          <p className="font-bold uppercase" style={{ ...fs(0.75, 1.2), letterSpacing: "0.24em", color: look.c }}>{heading}</p>
        </div>
        <Wording x={x} align="center" nameSize={[1.9, 5]} />
        <div className="flex w-full flex-col items-center gap-[2.4cqw]">
          <div className="flex w-full flex-wrap items-end justify-center gap-x-[5cqw] gap-y-4">
            <Signers cert={cert} align="center" />
            <Seal cert={cert} look={look} size="max(4rem, 9.5cqw)" />
          </div>
          <Meta x={x} align="center" />
        </div>
      </div>
    </div>
  );
}

function Formal({ x }: { x: Ctx }) {
  const { cert, look, display, heading } = x;
  return (
    <div className="grid sm:grid-cols-[29%_1fr]">
      <aside className="flex flex-col items-center justify-between gap-[3cqw] text-center" style={{ background: look.c, color: look.on, padding: "max(1.2rem, 2.8cqw) max(1rem, 2cqw)" }}>
        <div className="grid place-items-center rounded-[0.8cqw] bg-white" style={{ width: "max(4.5rem, 11cqw)", height: "max(4.5rem, 11cqw)" }}>
          <Mark cert={cert} look={look} size="max(3.4rem, 8.6cqw)" />
        </div>
        <p className="break-words font-semibold" style={{ ...display, ...fs(1.05, 2) }}>{cert.academy}</p>
        {cert.city && <p style={{ ...fs(0.78, 1.15), opacity: 0.8 }}>{cert.city}</p>}
        <div className="mt-auto">
          <Seal cert={cert} look={{ c: look.on, a: look.a, on: look.c }} size="max(4.5rem, 12cqw)" />
        </div>
      </aside>
      <div className="flex flex-col justify-between gap-[2.4cqw] bg-white text-start" style={{ padding: "max(1.2rem, 3.4cqw) max(1.1rem, 4.4cqw)" }}>
        <div>
          <p className="font-bold uppercase" style={{ ...fs(0.78, 1.3), letterSpacing: "0.22em", color: look.c }}>{heading}</p>
          <div className="mt-[0.7em] h-[3px] w-[8cqw]" style={{ background: look.a }} />
        </div>
        <Wording x={x} align="start" nameSize={[1.9, 4.8]} />
        <div className="flex flex-col gap-[2.4cqw]">
          <Signers cert={cert} align="start" />
          <Meta x={x} align="start" />
        </div>
      </div>
    </div>
  );
}

function Minimal({ x }: { x: Ctx }) {
  const { cert, look, heading } = x;
  return (
    <div className="flex flex-col justify-between gap-[3cqw] bg-white text-start" style={{ padding: "max(1.3rem, 4.4cqw) max(1.2rem, 6cqw)" }}>
      <div>
        <div className="mb-[2.2cqw] flex gap-[0.6cqw]" aria-hidden="true">
          <span className="h-[0.7cqw] w-[9cqw]" style={{ background: look.c, minHeight: 4 }} />
          <span className="h-[0.7cqw] w-[3cqw]" style={{ background: look.a, minHeight: 4 }} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <p className="font-bold uppercase" style={{ ...fs(0.78, 1.25), letterSpacing: "0.2em", color: look.c }}>{heading}</p>
          <Mark cert={cert} look={look} size="max(2.6rem, 5.4cqw)" />
        </div>
      </div>
      <Wording x={x} align="start" nameSize={[2, 5.4]} />
      <div className="flex flex-col gap-[2.4cqw]">
        <div className="flex flex-wrap items-end justify-between gap-x-[4cqw] gap-y-4">
          <Signers cert={cert} align="start" />
          <Seal cert={cert} look={look} size="max(3.6rem, 8cqw)" />
        </div>
        <div className="border-t border-line pt-[1.2cqw]"><Meta x={x} align="start" /></div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the sheet

/**
 * `lang` is the reader's language; the academy's own choice (`design.language`) wins when it set one.
 * `forPrint` adds the page rule that makes the browser print the sheet alone on an A4 landscape page with no margin.
 */
export function CertificateSheet({ cert, lang, verifyUrl, forPrint = false }: { cert: PrintableCertificate; lang: Locale; verifyUrl: string; forPrint?: boolean }) {
  const shown: Locale = cert.design.language ?? lang;
  const t = getT(shown);
  const c = safeHex(cert.brand_color, "#08323f");
  const a = safeHex(cert.accent_color, "#f5a623");
  const look: Look = { c, a, on: readableOn(c) };
  const { display, body } = fontsFor(shown);
  const x: Ctx = {
    cert, t, lang: shown, look, display, verifyUrl,
    date: fmtDate(shown, cert.issued_at, "long"),
    heading: cert.design.heading ?? t("Certificate of completion"),
    statement: cert.design.statement ?? t("has completed every lesson and passed every quiz in"),
  };
  const Layout = cert.design.layout === "formal" ? Formal : cert.design.layout === "minimal" ? Minimal : Classic;

  return (
    <div className="mx-auto w-full max-w-[1123px] [container-type:inline-size] print:w-[297mm] print:max-w-none">
      {forPrint && <style>{"@page { size: A4 landscape; margin: 0; }"}</style>}
      <section
        aria-label={t("Certificate of completion")}
        dir={dirOf(shown)} lang={htmlLangOf(shown)}
        className="grid aspect-[297/210] w-full border border-line bg-white text-ink shadow-sm print:aspect-auto print:h-[209mm] print:overflow-hidden print:border-0 print:shadow-none"
        style={{ ...body, WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" } as CSSProperties}
      >
        <Layout x={x} />
      </section>
    </div>
  );
}
