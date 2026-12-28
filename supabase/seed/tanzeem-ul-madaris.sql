-- Seed (data, not a migration): the Tanzeem-ul-Madaris board and its eight Dars-e-Nizami years.
-- Run once in the Supabase SQL editor. It is safe to run again: every insert skips rows that already exist, and nothing is deleted.
-- It changes no table, policy or function, so it is not part of the migration chain and not in the "is it applied" check.
--
-- What it adds
--   * Board  tanzeem-ul-madaris, published, listed after Kanz-ul-Madaris (sort_order 20).
--   * Eight levels, Aama to Alamiya with a first (Awal) and second (Dom) year each, named the same way as the Kanz-ul-Madaris levels
--     (English name, traditional darja name and school-system equivalent, Urdu name, Arabic name), so both boards read alike.
--     The board's own site names these stages: Aama, Khasa, Aaliya and Alamiya, each with a first and second year. It also lists a
--     Mutawassita level before them and Takhassus after them; those are not part of the eight years and are not added here.
--   * No subjects. The board publishes its own syllabus, separate from Kanz-ul-Madaris, so none are copied across. Each year shows
--     "Syllabus coming soon" until subjects are linked to it in Admin > Boards, one level at a time.
--   * Fills the Urdu and Arabic name of Kanz-ul-Madaris only where they are empty, so the board switcher on the home page does not mix
--     Latin and Urdu script in the Urdu view. A name already entered is never replaced.
-- Check the names against the board's current scheme before relying on them: https://www.tanzeemulmadaris.com/

insert into public.boards (slug, name_en, name_ur, name_ar, status, sort_order)
values ('tanzeem-ul-madaris', 'Tanzeem-ul-Madaris', 'تنظیم المدارس', 'تنظيم المدارس', 'published', 20)
on conflict (slug) do nothing;

insert into public.levels (board_id, slug, name_en, name_ur, name_ar, sort_order)
select b.id, v.slug, v.name_en, v.name_ur, v.name_ar, v.sort_order
from public.boards b
cross join (values
  ('aama-awal',     'Aama Awal - Darja Oola · Matric Part 1',        'عامہ سال اول',    'الشهادة الثانوية العامة - السنة الأولى',   1),
  ('aama-dom',      'Aama Dom - Darja Sania · Matric Part 2',        'عامہ سال دوم',    'الشهادة الثانوية العامة - السنة الثانية',  2),
  ('khassa-awal',   'Khassa Awal - Darja Salisa · F.A. Part 1',      'خاصہ سال اول',    'الشهادة الثانوية الخاصة - السنة الأولى',   3),
  ('khassa-dom',    'Khassa Dom - Darja Rabia · F.A. Part 2',        'خاصہ سال دوم',    'الشهادة الثانوية الخاصة - السنة الثانية',  4),
  ('aliya-awal',    'Aliya Awal - Darja Khamisa',                    'عالیہ سال اول',   'الشهادة العالية - السنة الأولى',          5),
  ('aliya-dom',     'Aliya Dom - Darja Sadisa',                      'عالیہ سال دوم',   'الشهادة العالية - السنة الثانية',         6),
  ('alamiya-awal',  'Alamiya Awal - Darja Sabia / Mauqoof Alaih',    'عالمیہ سال اول',  'الشهادة العالمية - السنة الأولى',         7),
  ('alamiya-dom',   'Alamiya Dom - Daura-e-Hadith',                  'عالمیہ سال دوم',  'الشهادة العالمية - السنة الثانية',        8)
) as v (slug, name_en, name_ur, name_ar, sort_order)
where b.slug = 'tanzeem-ul-madaris'
on conflict (board_id, slug) do nothing;

update public.boards
set name_ur = coalesce(name_ur, 'کنز المدارس'), name_ar = coalesce(name_ar, 'كنز المدارس')
where slug = 'kanz-ul-madaris' and (name_ur is null or name_ar is null);
