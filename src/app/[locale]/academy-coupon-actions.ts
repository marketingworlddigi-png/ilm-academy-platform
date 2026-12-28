"use server";
import { z } from "zod";
import { idSchema } from "@/modules/catalog/schemas";
import { NOT_FOUND_OR_DENIED } from "@/modules/catalog/errors";
import { platformErrorMessage } from "@/modules/academy-platform/errors";
import { finish, raw } from "./admin/action-utils";
import { academyCtx, firstIssue } from "./academy-ctx";

// The academy's discount codes. The database checks the fees scope and every rule about the code; these actions read the form and report.

const blank = (v: unknown) => (v === "" || v == null ? null : v);
const CODE = "The code must be 4 to 20 letters and numbers, with no spaces";
const LABEL = "Give the code a name of 2 to 80 characters";
const VALUE = "Enter how much the code takes off";

const schema = z.object({
  code: z.string().trim().transform((v) => v.toUpperCase().replace(/[\s-]/g, "")).pipe(z.string().regex(/^[A-Z0-9]{4,20}$/, CODE)),
  label: z.string().trim().min(2, LABEL).max(80, LABEL),
  kind: z.enum(["percent", "fixed"], { error: "Choose a percentage or a fixed amount" }),
  value: z.string().trim().min(1, VALUE),
  course_id: z.preprocess(blank, z.uuid("Choose a course from the list").nullable()),
  valid_until: z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the last day the code works").nullable()),
  max: z.preprocess(blank, z.coerce.number({ error: "Enter how many students can use it, or leave it empty" }).int("Enter how many students can use it, or leave it empty").min(1, "At least 1 student can use it").max(100000, "Up to 100,000 students can use one code").nullable()),
});

/** "10" for a percentage, "5" or "12.50" for US dollars. Returns the number the database stores (percent, or US cents), or an error sentence. */
function amount(kind: "percent" | "fixed", text: string): number | string {
  const s = text.replace(/[,\s]/g, "").replace(/^(usd|us\$|\$)/i, "").replace(/%$/, "");
  if (kind === "percent") {
    if (!/^\d{1,2}$/.test(s) || Number(s) < 1 || Number(s) > 99) return "A percentage must be a whole number from 1 to 99";
    return Number(s);
  }
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return "Enter the amount in US dollars, for example 5";
  const cents = Math.round(Number(s) * 100);
  return cents < 100 || cents > 1_000_000 ? "The amount must be between $1 and $10,000" : cents;
}

export async function createCoupon(fd: FormData) {
  const { l, supabase, academyId, base } = await academyCtx(fd);
  const here = `${base}/fees/coupons`;
  const parsed = schema.safeParse(raw(fd));
  if (!parsed.success) return finish(l, here, "error", firstIssue(parsed.error));
  const d = parsed.data;
  const value = amount(d.kind, d.value);
  if (typeof value === "string") return finish(l, here, "error", value);
  const { error } = await supabase.rpc("create_coupon", {
    p_academy: academyId, p_code: d.code, p_label: d.label, p_kind: d.kind, p_value: value, p_course: d.course_id, p_valid_until: d.valid_until, p_max: d.max,
  });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", `Code ${d.code} is ready. Give it to your students; they type it on their My fees page.`);
}

export async function setCouponActive(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/fees/coupons`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const on = fd.get("active") === "1";
  const { error } = await supabase.rpc("set_coupon_active", { p_coupon: id.data, p_active: on });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", on ? "The code is on again." : "The code is turned off. Nobody can use it until you turn it on.");
}

export async function deleteCoupon(fd: FormData) {
  const { l, supabase, base } = await academyCtx(fd);
  const here = `${base}/fees/coupons`;
  const id = idSchema.safeParse(fd.get("id"));
  if (!id.success) return finish(l, here, "error", NOT_FOUND_OR_DENIED);
  const { error } = await supabase.rpc("delete_coupon", { p_coupon: id.data });
  if (error) return finish(l, here, "error", platformErrorMessage(error));
  return finish(l, here, "notice", "The code was deleted.");
}
