// The one look shared by every email the platform builds itself: the notices (class reminders, fees, receipts), the confirmation to a
// visitor who sent a request, the alert to the academy's staff and the welcome to a new student. The Supabase account emails (confirm,
// magic link, reset) are separate HTML files in supabase/email-templates and follow the same look by hand.
//
// Pure functions that return strings: no network, no environment, nothing that only runs on the server, so the look can be tested and
// previewed without sending anything. All layout is tables with inline styles because mail apps ignore most other CSS.

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const isColor = (v: string | null | undefined): v is string => !!v && /^#[0-9a-fA-F]{6}$/.test(v);
export const isEmail = (v: string | null | undefined): v is string => !!v && v.length <= 254 && /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(v);
export const isHttps = (v: string | null | undefined): v is string => !!v && /^https:\/\/[^\s"'<>\\]+$/.test(v);

/** White or near-black, whichever reads better on the given colour. */
export function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? "#1a1a1a" : "#ffffff";
}

/** The academy's own colours: deep teal and gold, the same as its logo, its website and its account emails. */
export const HOUSE = { color: "#0b5563", accent: "#f2b134", ink: "#14323a", page: "#f6f1e7", line: "#e6dfcf", muted: "#66726f", body: "#2b3a3f", tint: "#f4f8f8" } as const;

export type Brand = { name: string; color: string; logo: string | null; accent: string | null };

const SANS = "Arial,Helvetica,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";

/**
 * Builds the pieces of one email for a reading direction. `rtl` is true for Urdu and Arabic, where everything is right-aligned and the
 * spacing beside a button or a logo switches sides.
 */
export function kit(brand: Brand, rtl = false) {
  const align = rtl ? "right" : "left";
  const gap = rtl ? "left" : "right";
  const ink = readableOn(brand.color);

  const h1 = (text: string) => `<h1 style="margin:0 0 14px;font-family:${SERIF};font-size:25px;line-height:1.3;font-weight:bold;color:${HOUSE.ink};text-align:${align};">${esc(text)}</h1>`;
  const label = (text: string) => `<p style="margin:22px 0 8px;font-size:12px;line-height:1.4;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;color:${brand.color};text-align:${align};">${esc(text)}</p>`;
  const p = (text: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.65;color:${HOUSE.body};text-align:${align};">${esc(text).replace(/\r?\n/g, "<br>")}</p>`;
  /** A paragraph where the caller has already escaped what it put in (a link or a name in bold). */
  const pHtml = (html: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.65;color:${HOUSE.body};text-align:${align};">${html}</p>`;
  const small = (text: string) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:${HOUSE.muted};text-align:${align};">${esc(text)}</p>`;

  const button = (url: string, text: string, secondary = false) =>
    secondary
      ? `<a href="${esc(url)}" style="display:inline-block;background:#ffffff;color:${brand.color};text-decoration:none;font-weight:bold;font-size:15px;line-height:1.2;padding:12px 22px;border:2px solid ${brand.color};border-radius:8px;margin:0 ${rtl ? "0" : "10px"} 10px ${rtl ? "10px" : "0"};">${esc(text)}</a>`
      : `<a href="${esc(url)}" style="display:inline-block;background:${brand.color};color:${ink};text-decoration:none;font-weight:bold;font-size:15px;line-height:1.2;padding:14px 24px;border:2px solid ${brand.color};border-radius:8px;margin:0 ${rtl ? "0" : "10px"} 10px ${rtl ? "10px" : "0"};">${esc(text)}</a>`;
  const actions = (...buttons: string[]) => (buttons.length ? `<p style="margin:8px 0 18px;text-align:${align};">${buttons.join("")}</p>` : "");

  /** Label and value pairs in a tinted box (who asked, what they asked for). */
  const facts = (rows: [string, string][]) => rows.length === 0 ? "" :
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:${HOUSE.tint};border:1px solid ${HOUSE.line};border-radius:10px;"><tr><td style="padding:10px 16px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(([k, v]) =>
      `<tr><td style="padding:6px 12px 6px 0;width:38%;font-size:14px;line-height:1.5;color:${HOUSE.muted};vertical-align:top;text-align:${align};">${esc(k)}</td><td style="padding:6px 0;font-size:15px;line-height:1.5;font-weight:bold;color:${HOUSE.ink};vertical-align:top;text-align:${align};">${esc(v)}</td></tr>`).join("")}</table></td></tr></table>`;

  /** Lines shown exactly as written, one under the other, in the same tinted box. */
  const quote = (lines: string[]) => lines.length === 0 ? "" :
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;background:${HOUSE.tint};border:1px solid ${HOUSE.line};border-radius:10px;"><tr><td style="padding:12px 16px;font-size:15px;line-height:1.7;color:${HOUSE.ink};text-align:${align};">${lines.map(esc).join("<br>")}</td></tr></table>`;

  /** Numbered steps: a round number beside each sentence. */
  const steps = (items: string[]) => items.length === 0 ? "" :
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">${items.map((text, i) =>
      `<tr><td width="40" valign="top" style="padding:0 0 12px;${rtl ? "padding-left:12px;" : ""}"><div style="width:28px;height:28px;line-height:28px;border-radius:14px;background:${brand.color};color:${ink};text-align:center;font-weight:bold;font-size:14px;">${i + 1}</div></td><td valign="top" style="padding:3px 0 12px;font-size:16px;line-height:1.6;color:${HOUSE.body};text-align:${align};">${esc(text)}</td></tr>`).join("")}</table>`;

  const callout = (text: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;"><tr><td style="background:${HOUSE.tint};border-${align}:4px solid ${brand.accent ?? brand.color};border-radius:6px;padding:12px 16px;font-size:15px;line-height:1.6;color:${HOUSE.ink};text-align:${align};">${esc(text)}</td></tr></table>`;

  const signoff = (greeting: string, name: string) => `<p style="margin:18px 0 6px;font-size:16px;line-height:1.6;color:${HOUSE.body};text-align:${align};">${esc(greeting)}<br><strong style="color:${HOUSE.ink};">${esc(name)}</strong></p>`;

  return { align, gap, ink, h1, label, p, pHtml, small, button, actions, facts, quote, steps, callout, signoff };
}

export type Frame = { lang: string; rtl?: boolean; title: string; preheader?: string; brand: Brand; body: string; footer: string };

/** The whole page: a coloured header with the logo and the academy's name, the body in a white card, a quiet footer. */
export function frame(f: Frame): string {
  const rtl = f.rtl ?? false;
  const align = rtl ? "right" : "left";
  const ink = readableOn(f.brand.color);
  const mark = f.brand.logo ? `<td width="52" valign="middle" style="width:52px;padding:0;"><img src="${esc(f.brand.logo)}" alt="" width="40" height="40" style="display:block;border-radius:9px;border:0;"></td>` : "";
  return `<!doctype html>
<html lang="${esc(f.lang)}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(f.title)}</title></head>
<body style="margin:0;padding:0;background:${HOUSE.page};font-family:${SANS};color:${HOUSE.body};">
${f.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">${esc(f.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${HOUSE.page};"><tr><td align="center" style="padding:24px 12px 32px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid ${HOUSE.line};">
<tr><td style="background:${f.brand.color};color:${ink};padding:20px 28px;text-align:${align};"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${mark}<td valign="middle" style="padding:0;font-family:${SERIF};font-size:20px;line-height:1.3;font-weight:bold;color:${ink};text-align:${align};">${esc(f.brand.name)}</td></tr></table></td></tr>
${f.brand.accent ? `<tr><td style="background:${f.brand.accent};height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>` : ""}
<tr><td style="padding:30px 28px 14px;text-align:${align};">
${f.body}
</td></tr>
<tr><td style="padding:18px 28px 24px;border-top:1px solid ${HOUSE.line};text-align:${align};font-size:12px;line-height:1.7;color:${HOUSE.muted};">${f.footer}</td></tr>
</table></td></tr></table></body></html>`;
}

/** A link inside a footer, in the footer's own colour. */
export const footLink = (url: string, text: string) => `<a href="${esc(url)}" style="color:${HOUSE.muted};text-decoration:underline;">${esc(text)}</a>`;
