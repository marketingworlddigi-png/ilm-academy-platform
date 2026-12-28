import "server-only";
import type { requireUser } from "@/lib/auth/session";

// Stores a picture an academy uploads (logo, cover, signature, seal) in its own folder of the public academy-assets bucket.
// The file is read for what it really is, not what it is called, and nothing but PNG, JPG and WebP is kept.

const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_IMAGE = 2 * 1024 * 1024;

export type AcademyImageKind = "logo" | "cover" | "signature" | "signature2" | "seal";
const LABEL: Record<AcademyImageKind, string> = {
  logo: "logo", cover: "cover image", signature: "signature picture", signature2: "second signature picture", seal: "seal picture",
};

/** What the first bytes of the file really are, so a renamed file cannot pass as an image. */
function sniff(b: Uint8Array): string | null {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

type Supa = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Returns null when no file was chosen, the public address when it was stored, or a sentence saying what is wrong with the file. */
export async function storeImage(supabase: Supa, academyId: string, kind: AcademyImageKind, file: FormDataEntryValue | null): Promise<{ url?: string; error?: string } | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  const label = LABEL[kind];
  if (file.size > MAX_IMAGE) return { error: `The ${label} is larger than 2 MB. Choose a smaller picture.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const real = sniff(bytes);
  if (!real || !IMAGE_TYPES[real]) return { error: `The ${label} must be a PNG, JPG or WebP picture.` };
  const path = `${academyId}/${kind}-${Date.now()}.${IMAGE_TYPES[real]}`;
  const { error } = await supabase.storage.from("academy-assets").upload(path, bytes, { contentType: real, cacheControl: "31536000", upsert: false });
  if (error) return { error: `The ${label} could not be uploaded. Please try again.` };
  return { url: supabase.storage.from("academy-assets").getPublicUrl(path).data.publicUrl };
}
