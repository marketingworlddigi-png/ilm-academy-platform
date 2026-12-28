# Storage and File Permissions

| Bucket | Public | Who reads | Who writes |
|---|---|---|---|
| resources-private | no | anyone for whom `can_access_resource(id,'view')` is true (signed-in users, and, since migration 23, visitors who are not signed in for free books), plus staff 'review' | super admin / owning academy staff |
| copyright-evidence | no | super admin / owning academy staff | same |
| covers-public | yes | everyone | super admin (academy covers in Phase 3) |
| recitations | no | the student who recorded it, and the academy's `classes`-scope staff | the student, into `<academy id>/<student id>/` only; student or staff may delete |
| academy-library | no | the academy's `classes`-scope staff; its students and teachers for files marked visible (and, for a course file, only students enrolled in that course); platform admins | `classes`-scope staff, into `<academy id>/` only, while the subscription is live and the plan has room; staff may delete |

Object names in `resources-private` are `<resource_id>/<filename>`, so the storage policy resolves the resource and applies the same function as server code. Signed URLs live 60 seconds. Because storage policy re-checks, a free user cannot open a premium file through a guessed URL.

`academy-library` (migration 45) names objects `<academy id>/<random>.<ext>`. Read access is decided by `academy_library_can_read(name)`, which looks the file up in `academy_files` and applies the same rule as the `my_library` page function, so a signed link only works for someone who may read the file. Upload is decided by `academy_library_can_upload(academy)`: class staff, an active academy, a live subscription and storage left under the plan. The database refuses a file whose type, extension or size does not match, and the action removes the upload if registering it fails. A file uploaded but never registered (the browser closed in between) stays in the bucket unseen; only class staff of that academy can create one. Quotas count library files and recordings together.

Visitors who are not signed in: the `resources_private_read_free` policy (role `anon`) asks the same function, which for them answers yes only to `view` on a free, published book whose record grants online viewing. Downloading, premium books and academy books always need a signed-in account.

Limit: "view only" cannot stop an authorised viewer from saving what their browser displays. It stops unauthorised access. Download is a separate flag and a separate decision.

Tested against a PGlite stand-in for `storage.objects`. Must be re-verified against real Supabase Storage after the first deploy (signed-URL creation honours the SELECT policy only for the user-scoped client).
