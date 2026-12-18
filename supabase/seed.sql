-- Local database seed (supabase db reset). Dictionary data only, no users.
--
-- The base exercise library covers the trainer's Excel plan (step 4). Aliases include the
-- spellings used in that file, typos included, so the import matches them exactly.

insert into public.equipment (id, name, weight_step_kg, min_kg, max_kg) values
  ('00000000-0000-4000-8000-000000000101', 'Sztanga', 2.5, 20, null),
  ('00000000-0000-4000-8000-000000000102', 'Trap bar', 2.5, 25, null),
  ('00000000-0000-4000-8000-000000000103', 'Hantle', 2.5, 1, 60),
  ('00000000-0000-4000-8000-000000000104', 'Maszyna (stos)', 5, 5, 150),
  ('00000000-0000-4000-8000-000000000105', 'Wyciąg', 5, 5, 120),
  ('00000000-0000-4000-8000-000000000106', 'Kettlebell', 4, 4, 48),
  ('00000000-0000-4000-8000-000000000107', 'Obciążenie dodatkowe (pas)', 2.5, 0, 60),
  ('00000000-0000-4000-8000-000000000108', 'Maszyna Smitha', 2.5, 0, null);

insert into public.exercises
  (name, aliases, equipment_id, load_type, is_unilateral, muscle_groups) values
  -- legs and hips
  ('Przysiad ze sztangą', '{"Przysiad", "Przysiad ze sztangą na plecach", "Back squat"}',
    '00000000-0000-4000-8000-000000000101', 'weight_total', false, '{"czworogłowe", "pośladki"}'),
  ('Przysiad na maszynie hack', '{"Przysiad na maszynie hacksquat", "Hack squat", "Hacksquat"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"czworogłowe", "pośladki"}'),
  ('Przysiad bułgarski', '{"Bułgarski", "Bulgarian split squat"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', true, '{"czworogłowe", "pośladki"}'),
  ('Wykroki chodzone', '{"Wykroki", "Walking lunges"}',
    null, 'bodyweight', false, '{"czworogłowe", "pośladki"}'),
  ('Martwy ciąg', '{"Martwy ciąg klasyczny", "Deadlift"}',
    '00000000-0000-4000-8000-000000000101', 'weight_total', false, '{"dwugłowe uda", "pośladki", "plecy"}'),
  ('Martwy ciąg trap bar', '{"Martwy ciąg na trap barze", "Trap bar deadlift"}',
    '00000000-0000-4000-8000-000000000102', 'weight_total', false, '{"czworogłowe", "pośladki", "plecy"}'),
  ('Hip thrust', '{"Hipthrusty", "Hip thrusty", "Wypychanie bioder"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"pośladki"}'),
  ('Wyprost kolan na maszynie', '{"Wyprost kolan na maszynie siedząc", "Wyprost nóg na maszynie", "Leg extension"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"czworogłowe"}'),
  ('Przyciąganie pięt do pośladków z piłką', '{"Uginanie nóg na piłce", "Stability ball leg curl"}',
    null, 'bodyweight', false, '{"dwugłowe uda"}'),
  ('Żuraw', '{"Żurawie", "Nordic hamstring curl"}',
    null, 'bodyweight', false, '{"dwugłowe uda"}'),
  -- chest and shoulders
  ('Wyciskanie hantli na ławce płaskiej', '{"Wyciskanie hantli płasko", "Dumbbell bench press"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', false, '{"klatka", "barki", "triceps"}'),
  ('Wyciskanie hantli na ławce skośnej', '{"Wyciskanie hantli skos", "Incline dumbbell press"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', false, '{"klatka", "barki", "triceps"}'),
  ('Wyciskanie na maszynie Smitha', '{"Wyciskanie na klatkę na Smith", "Wyciskanie na klatklę na SMITH", "Smith machine bench press"}',
    '00000000-0000-4000-8000-000000000108', 'weight_total', false, '{"klatka", "barki", "triceps"}'),
  ('Wyciskanie na maszynie siedząc', '{"Chest press", "Wyciskanie na klatkę na maszynie"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"klatka", "triceps"}'),
  ('Rozpiętki siedząc', '{"Rozpiętki na maszynie", "Pec deck"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"klatka"}'),
  ('Wyciskanie nad głowę siedząc', '{"Wyciskanie nad głowę na maszynie", "Shoulder press"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"barki", "triceps"}'),
  ('Wznosy ramion do boku', '{"Unoszenie ramion bokiem", "Lateral raise"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', false, '{"barki"}'),
  ('Odwrotne rozpiętki siedząc', '{"Odwrotne rozpiętki na maszynie", "Reverse pec deck"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"barki", "plecy"}'),
  -- back
  ('Podciąganie podchwytem', '{"Podciąganie na drążku podchwytem", "Podciąganie na drążku podchwytem z obciążeniem", "Chin-up"}',
    '00000000-0000-4000-8000-000000000107', 'bodyweight_plus', false, '{"plecy", "biceps"}'),
  ('Podciąganie nadchwytem', '{"Podciąganie na drążku nadchwytem", "Podciąganie", "Pull-up"}',
    '00000000-0000-4000-8000-000000000107', 'bodyweight_plus', false, '{"plecy", "biceps"}'),
  ('Ściąganie drążka wyciągu górnego wąsko', '{"Przyciąganie wyciągu górnego wąsko", "Close-grip lat pulldown"}',
    '00000000-0000-4000-8000-000000000105', 'weight_total', false, '{"plecy", "biceps"}'),
  ('Wiosłowanie hantlem w opadzie', '{"Wiosłowanie jednorącz", "Wiosłowanie jednorącz w oparciu o ławkę", "Wiosłowanie hantlem"}',
    '00000000-0000-4000-8000-000000000103', 'weight_per_hand', true, '{"plecy", "biceps"}'),
  ('Wiosłowanie wąskie na wyciągu dolnym', '{"Wiosłowanie na wyciągu dolnym", "Seated cable row"}',
    '00000000-0000-4000-8000-000000000105', 'weight_total', false, '{"plecy", "biceps"}'),
  ('Wiosłowanie jednorącz siedząc na wyciągu', '{"Wiosłowanie jednorącz siedząc", "Single-arm cable row"}',
    '00000000-0000-4000-8000-000000000105', 'weight_total', true, '{"plecy", "biceps"}'),
  -- arms
  ('Wyprost przedramion siedząc', '{"Wyprost przedramion na maszynie", "Triceps extension machine"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"triceps"}'),
  ('Uginanie przedramion siedząc', '{"Uginanie przedramion na maszynie", "Biceps curl machine"}',
    '00000000-0000-4000-8000-000000000104', 'weight_total', false, '{"biceps"}'),
  -- core
  ('Plank', '{"Deska"}',
    null, 'time', false, '{"brzuch"}'),
  ('High plank', '{"Deska na wyprostowanych rękach"}',
    null, 'time', false, '{"brzuch", "barki"}'),
  ('Plank bokiem', '{"Deska bokiem", "Side plank"}',
    null, 'time', true, '{"brzuch"}'),
  ('Toes to bar', '{"Unoszenie nóg do drążka"}',
    null, 'bodyweight', false, '{"brzuch"}'),
  ('Kółko do brzucha', '{"ABS roller", "Ab roller", "Ab wheel"}',
    null, 'bodyweight', false, '{"brzuch"}'),
  ('Allahy', '{"Allahy siedząc", "Allahy na wyciągu", "Cable crunch"}',
    '00000000-0000-4000-8000-000000000105', 'weight_total', false, '{"brzuch"}');

-- System example rule. Empty params use the defaults from src/lib/progression/e1rm-autoreg.ts.
insert into public.progression_rules (name, algorithm, params, is_default) values
  ('e1RM-autoreg', 'e1rm-autoreg', '{}', true);
