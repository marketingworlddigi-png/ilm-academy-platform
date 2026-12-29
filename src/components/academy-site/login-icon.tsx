// The two small pictures beside "Student login" and "Teacher login": a person for the student's door, a board on a stand for the teacher's.
// Plain markup with no browser code, so the footer (drawn on the server) and the top bar (drawn in the browser) can both use it.
export function LoginIcon({ kind, size = 18 }: { kind: "student" | "teacher" | "staff"; size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {kind === "student" ? (
        <>
          <circle cx="12" cy="8" r="3.6" />
          <path d="M4.8 20c.6-3.6 3.4-5.6 7.2-5.6s6.6 2 7.2 5.6" />
        </>
      ) : kind === "staff" ? (
        <>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.4" />
        </>
      ) : (
        <>
          <rect x="3" y="4" width="18" height="12" rx="1.6" />
          <path d="M8 20h8M12 16v4" />
        </>
      )}
    </svg>
  );
}
