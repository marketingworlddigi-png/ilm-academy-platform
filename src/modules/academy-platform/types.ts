// Shapes returned by the migration 25 functions. The database is the source of truth; these only describe it for the pages.

export type BillingState = "trial" | "active" | "grace" | "lapsed";

export type PlanLimits = {
  id: string; code: string; name: string; price_paisa: number;
  max_courses: number | null; max_teachers: number | null; max_students: number | null; white_label: boolean;
};

export type Billing = {
  state: BillingState; status: "trialing" | "active"; trial_ends_at: string | null; paid_through: string | null;
  plan: PlanLimits;
  usage: { courses: number; teachers: number; students: number };
  invoice: null | {
    id: string; code: string; status: "open" | "submitted"; amount_paisa: number; plan_name: string;
    period_start: string; period_end: string; review_note: string | null;
  };
};

export type SeriesPoint = { day: string; n: number };

export type AcademyOverview = {
  students: number; students_suspended: number; teachers: number; courses_published: number; courses_draft: number;
  enrollments: number; active_learners_7d: number; lessons_done_30d: number; certificates: number;
  admissions_new: number; submissions_waiting: number; questions_waiting: number; series: SeriesPoint[];
};

export type CourseStat = {
  course_id: string; slug: string; title: string; status: "draft" | "published" | "archived"; enrollment_mode: "open" | "admission";
  fee_paisa: number; fee_period: "one_time" | "monthly"; seats: number | null; lesson_count: number; enrolled: number;
  certificate_count: number; pending_admissions: number;
};

export type StudentRow = {
  user_id: string; full_name: string | null; email: string | null; gender: string | null; country: string | null; phone: string | null;
  status: "pending" | "active" | "suspended" | "removed"; joined_at: string; course_count: number; lessons_done: number; last_active: string | null;
  /** The student's roll number, for example AHQA-0042 (migration 71). Absent or null until that is run. */
  roll_code?: string | null;
  /** Set for someone the academy added on a family's shared email address; `email` is then that family's address, not a login. */
  family?: { relation: string } | null;
};

export type ActivityRow = { happened_at: string; kind: string; academy_id: string; academy_name: string; summary: string };

export type Storefront = {
  id: string; slug: string; name: string; tagline: string | null; description: string | null; welcome_message: string | null;
  logo_url: string | null; cover_url: string | null; brand_color: string | null; accent_color: string | null;
  contact_email: string | null; contact_whatsapp: string | null; website_url: string | null;
  facebook_url: string | null; youtube_url: string | null; instagram_url: string | null; city: string | null; country: string | null;
  /** Name under the home-screen icon; absent until migrations 35 and 37 are run. */
  app_short_name?: string | null;
  accepting: boolean; show_brand: boolean; courses: number; students: number; teachers: number;
};

export type PlatformOverview = {
  academies: { total: number; active: number; pending: number; new_30d: number };
  billing: { trial: number; paying: number; lapsed: number; mrr_paisa: number; collected_30d_paisa: number; awaiting_review: number; unpaid_paisa: number };
  learning: { students: number; enrollments: number; courses_published: number; admissions_new: number; certificates: number };
  series: SeriesPoint[];
};

export type PlatformAcademy = {
  id: string; slug: string; name: string; status: "pending" | "needs_info" | "active" | "rejected" | "suspended"; created_at: string;
  owner_name: string | null; owner_email: string | null; city: string | null; country: string | null;
  plan_code: string | null; plan_name: string | null; plan_price_paisa: number | null; billing_state: BillingState | null;
  trial_ends_at: string | null; paid_through: string | null; students: number; teachers: number; courses_published: number;
  courses_total: number; enrollments: number; admissions_new: number; last_active: string | null;
  /** The owner's own academy (migration 49). It has no plan, trial or billing and is left out of every partner count and money figure. */
  is_house: boolean;
};

/** The owner's own academy as the Overview shows it (migration 49, platform_house()). */
export type PlatformHouse = {
  id: string; slug: string; name: string; status: PlatformAcademy["status"];
  students: number; teachers: number; courses_published: number; enrollments: number; requests_new: number;
};

export type AdmissionRow = {
  id: string; academy_id: string; course_id: string | null; user_id: string; full_name: string; phone: string; message: string | null;
  status: "new" | "contacted" | "approved" | "rejected" | "withdrawn"; staff_note: string | null; created_at: string; decided_at: string | null;
  courses: { title: string; slug: string } | null;
  details: AdmissionDetails; whatsapp_verified: boolean;
};

/** The guided answers the application wizard stores (migration 26). Every key is optional: older applications have none. */
export type AdmissionDetails = {
  father_name?: string; gender?: "male" | "female"; date_of_birth?: string; country?: string; city?: string; language?: string;
  class_days?: string[]; preferred_time?: string; profession?: string; fee_choice?: "agree" | "group_class" | "discuss";
};

export type TeamRow = {
  user_id: string; full_name: string | null; email: string | null; role: "academy_owner" | "academy_admin" | "instructor";
  status: "active" | "suspended"; joined_at: string;
  /** Null on an owner, a teacher and a full administrator; the areas a limited helper may use otherwise (migration 36). */
  scopes?: string[] | null; staff_title?: string | null;
};

export type InviteRow = {
  id: string; email: string; role: "instructor" | "academy_admin"; status: "pending" | "accepted" | "revoked"; expires_at: string; created_at: string;
  scopes?: string[] | null; staff_title?: string | null;
  /** True for a place held by the "Add them now" form (migration 63): they join at their first sign-in, there is no link to send. */
  direct?: boolean;
  /** When the team email for this place was last sent from the Team page (migration 65). Missing before that migration, or when none was sent. */
  emailed_at?: string | null;
};

export type PlanRow = {
  id: string; code: string; name: string; description: string | null; price_paisa: number;
  max_courses: number | null; max_teachers: number | null; max_students: number | null; white_label: boolean;
  /** Only present once the own-web-address database update (migration 35) has been run. */
  custom_domain?: boolean;
  /** Only present once the parent-view database update (migration 39) has been run. */
  parent_view?: boolean;
  /** Only present once the class-library database update (migration 45) has been run. */
  storage_mb?: number;
  trial_days: number; is_default: boolean; is_active: boolean; sort_order: number;
};

export type PaymentMethod = { code: string; label: string; account_title: string | null; account_number: string | null; instructions: string | null };

export type AnnouncementRow = {
  id: string; title: string; body: string; pinned: boolean; course_id: string | null; created_at: string;
  courses: { title: string } | null;
};

export type InvoiceRow = {
  id: string; code: string; academy_id: string; plan_name: string; amount_paisa: number; period_start: string; period_end: string;
  status: "open" | "submitted" | "paid" | "void"; method_code: string | null; reference: string | null; payer_note: string | null;
  review_note: string | null; created_at: string; paid_at: string | null; submitted_at: string | null;
};
