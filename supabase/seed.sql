-- Seed lokalnej bazy (supabase db reset). Dane słownikowe, bez użytkowników.
--
-- Biblioteka bazowa jest WSTĘPNA: ćwiczenia z prototypu i planu (docs/plan-mvp.md).
-- Pełną listę z Excela trenera uzupełniamy przy imporcie (krok 4), który zgłosi nieznane nazwy.

insert into public.equipment (id, name, weight_step_kg, min_kg, max_kg) values
  ('00000000-0000-4000-8000-000000000101', 'Sztanga', 2.5, 20, null),
  ('00000000-0000-4000-8000-000000000102', 'Trap bar', 2.5, 25, null),
  ('00000000-0000-4000-8000-000000000103', 'Hantle', 2.5, 1, 60),
  ('00000000-0000-4000-8000-000000000104', 'Maszyna (stos)', 5, 5, 150),
  ('00000000-0000-4000-8000-000000000105', 'Wyciąg', 5, 5, 120),
  ('00000000-0000-4000-8000-000000000106', 'Kettlebell', 4, 4, 48),
  ('00000000-0000-4000-8000-000000000107', 'Obciążenie dodatkowe (pas)', 2.5, 0, 60);

insert into public.exercises
  (name, aliases, equipment_id, load_type, is_unilateral, muscle_groups) values
  ('Przysiad ze sztangą', '{"Przysiad", "Back squat"}',
    '00000000-0000-4000-8000-000000000101', 'weight_total', false, '{"czworogłowe", "pośladki"}'),
  ('Martwy ciąg', '{"Martwy ciąg klasyczny", "Deadlift"}',
    '00000000-0000-4000-8000-000000000101', 'weight_total', false, '{"dwugłowe uda", "pośladki", "plecy"}'),
  ('Martwy ciąg trap bar', '{"Martwy ciąg na trap barze", "Trap bar deadlift"}',
    '00000000-0000-4000-8000-000000000102', 'weight_total', false, '{"czworogłowe", "pośladki", "plecy"}'),
  ('Wyciskanie hantli na ławce skośnej', '{"Wyciskanie hantli skos", "Incline dumbbell press"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', false, '{"klatka", "barki", "triceps"}'),
  ('Wiosłowanie hantlem w opadzie', '{"Wiosłowanie jednorącz", "Wiosłowanie hantlem"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', true, '{"plecy", "biceps"}'),
  ('Wyprost kolan na maszynie', '{"Wyprost nóg na maszynie", "Leg extension"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"czworogłowe"}'),
  ('Przysiad bułgarski', '{"Bułgarski", "Bulgarian split squat"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', true, '{"czworogłowe", "pośladki"}'),
  ('Podciąganie', '{"Podciąganie na drążku", "Pull-up"}',
    '00000000-0000-4000-8000-000000000107', 'bodyweight_plus', false, '{"plecy", "biceps"}'),
  ('Żuraw', '{"Żurawie", "Nordic hamstring curl"}',
    null, 'bodyweight', false, '{"dwugłowe uda"}'),
  ('Plank', '{"Deska"}',
    null, 'time', false, '{"brzuch"}'),
  ('High plank', '{"Deska na wyprostowanych rękach"}',
    null, 'time', false, '{"brzuch", "barki"}');

-- Reguła systemowa. Parametry ustala krok 6 (silnik reguł).
insert into public.progression_rules (name, algorithm, params, is_default) values
  ('e1RM-autoreg', 'e1rm-autoreg', '{}', true);
