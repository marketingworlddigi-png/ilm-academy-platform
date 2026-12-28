// Shared by the browser upload form and the server action (no server-only imports, so the client bundle stays small).
// A fee payment proof lives in the private "fee-proofs" bucket at <academy id>/<student id>/<fee id>/<random>.<ext>; the storage policy
// and submit_fee_payment both insist on the first two folders being the academy and the signed-in student.

export const FEE_PROOF_BUCKET = "fee-proofs";
export const FEE_PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const FEE_PROOF_MIMES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export function feeProofName(academyId: string, studentId: string, feeId: string, mime: string): string | null {
  const ext = FEE_PROOF_MIMES[mime];
  return ext ? `${academyId}/${studentId}/${feeId}/${crypto.randomUUID()}.${ext}` : null;
}

/** True when the path is one feeProofName could have made for this student and fee. */
export const FEE_PROOF_PREFIX_OK = (academyId: string, studentId: string, feeId: string, path: string): boolean =>
  path.startsWith(`${academyId}/${studentId}/${feeId}/`) && !path.includes("..") && /\.(jpg|png|webp|pdf)$/.test(path) && path.split("/").length === 4;
