import { fmtBytes, type StorageSummary } from "@/modules/academy-platform/library-labels";

/**
 * How much of the plan's storage the academy has used, split into library files and student recordings. The bar and the words say the same
 * thing, so the meaning never depends on colour alone.
 */
export function StorageMeter({ s }: { s: StorageSummary }) {
  const used = s.library_bytes + s.recitation_bytes;
  const pct = s.limit_bytes ? Math.min(100, (used / s.limit_bytes) * 100) : 0;
  const near = s.limit_bytes > 0 && used / s.limit_bytes >= 0.85;
  const lib = s.limit_bytes ? Math.min(100, (s.library_bytes / s.limit_bytes) * 100) : 0;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.85rem]">
        <span className="font-semibold">Storage</span>
        <span className="text-ink-soft">{fmtBytes(used)} of {fmtBytes(s.limit_bytes)} used</span>
      </div>
      <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-paper-2" role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
        <div className={`h-full ${near ? "bg-gold-deep" : "bg-primary"}`} style={{ width: `${used ? Math.max(lib, 2) : 0}%` }} />
        <div className="h-full bg-primary/45" style={{ width: `${Math.max(0, Math.min(pct, 100) - lib)}%` }} />
      </div>
      <p className="mt-1.5 text-[0.84rem] text-ink-soft">
        Library files {fmtBytes(s.library_bytes)} ({s.files.toLocaleString("en-PK")} {s.files === 1 ? "file" : "files"}), student recordings {fmtBytes(s.recitation_bytes)}.
        {near && " You are close to the limit. Delete files you no longer need, or ask us for a bigger plan."}
      </p>
    </div>
  );
}
