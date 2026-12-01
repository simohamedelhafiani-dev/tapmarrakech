BEGIN;

SELECT plan(11);

-- Fixture: 1 admin, 2 owner (responsible), 3 manager responsible, 4 staff, 5 other responsible.
CREATE TEMP TABLE agenda_users (rn integer PRIMARY KEY, id uuid NOT NULL) ON COMMIT DROP;
CREATE TEMP TABLE agenda_fixture (establishment_id uuid NOT NULL, resource_id uuid) ON COMMIT DROP;

WITH users AS (
  INSERT INTO auth.users (
    id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  SELECT gen_random_uuid(), 'authenticated', 'authenticated',
         'agenda-access-' || replace(gen_random_uuid()::text, '-', '') || '@test.invalid',
         '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  FROM generate_series(1, 5)
  RETURNING id
)
INSERT INTO agenda_users (rn, id)
SELECT row_number() OVER (ORDER BY id), id FROM users;

INSERT INTO public.profiles (id, email, name)
SELECT u.id, au.email, 'Agenda access fixture ' || u.rn
FROM agenda_users u JOIN auth.users au ON au.id = u.id
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name;

SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
UPDATE public.profiles p
SET role = CASE u.rn WHEN 1 THEN 'admin' WHEN 4 THEN 'employee' ELSE 'responsible' END
FROM agenda_users u WHERE p.id = u.id;
SELECT set_config('request.jwt.claims', '{}', true);

INSERT INTO public.establishments (user_id, name, slug)
SELECT u.id, 'Agenda access fixture', 'agenda-access-' || replace(gen_random_uuid()::text, '-', '')
FROM agenda_users u WHERE u.rn = 2;

INSERT INTO agenda_fixture (establishment_id)
SELECT e.id FROM public.establishments e
JOIN agenda_users u ON u.id = e.user_id AND u.rn = 2
ORDER BY e.created_at DESC LIMIT 1;

INSERT INTO public.establishment_staff (establishment_id, user_id, role, active)
SELECT f.establishment_id, u.id, CASE u.rn WHEN 3 THEN 'MANAGER' ELSE 'STAFF' END, true
FROM agenda_fixture f JOIN agenda_users u ON u.rn IN (3, 4);

GRANT SELECT, UPDATE ON agenda_fixture TO authenticated;
GRANT SELECT ON agenda_users TO authenticated;

SELECT ok(
  NOT has_function_privilege('anon', 'public.can_manage_agenda(uuid)', 'EXECUTE'),
  'anonymous clients cannot execute the agenda authorization helper'
);

SET LOCAL ROLE authenticated;

-- Manager responsible creates a resource and an appointment.
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT id FROM agenda_users WHERE rn = 3), 'role', 'authenticated')::text, true);
SELECT is(public.can_manage_agenda((SELECT establishment_id FROM agenda_fixture)), true,
  'active MANAGER responsible can manage the agenda');

WITH r AS (
  INSERT INTO public.agenda_resources (establishment_id, name)
  SELECT establishment_id, 'Cabine 1' FROM agenda_fixture
  RETURNING id
)
UPDATE agenda_fixture SET resource_id = (SELECT id FROM r);

SELECT lives_ok(
  $$INSERT INTO public.agenda_appointments (establishment_id, resource_id, service_name, customer_name, starts_at, ends_at)
    SELECT establishment_id, resource_id, 'Massage', 'Sara', '2030-01-07 10:00+01', '2030-01-07 11:00+01' FROM agenda_fixture$$,
  'responsible can book an appointment'
);

SELECT throws_ok(
  $$INSERT INTO public.agenda_appointments (establishment_id, resource_id, service_name, customer_name, starts_at, ends_at)
    SELECT establishment_id, resource_id, 'Massage', 'Nadia', '2030-01-07 10:30+01', '2030-01-07 11:30+01' FROM agenda_fixture$$,
  '23P01', NULL,
  'overlapping active appointments on the same resource are rejected'
);

SELECT lives_ok(
  $$INSERT INTO public.agenda_appointments (establishment_id, resource_id, service_name, customer_name, starts_at, ends_at)
    SELECT establishment_id, resource_id, 'Brushing', 'Nadia', '2030-01-07 11:00+01', '2030-01-07 11:30+01' FROM agenda_fixture$$,
  'back-to-back appointments are allowed'
);

SELECT is(
  (SELECT count(*)::integer FROM public.agenda_appointments a JOIN agenda_fixture f USING (establishment_id) WHERE a.source = 'manual'),
  2,
  'appointments written from the app are always tagged manual'
);

-- Owner account sees the agenda too.
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT id FROM agenda_users WHERE rn = 2), 'role', 'authenticated')::text, true);
SELECT is((SELECT count(*)::integer FROM public.agenda_appointments), 2, 'establishment owner reads the agenda');

-- Platform admin: no access at all.
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT id FROM agenda_users WHERE rn = 1), 'role', 'authenticated')::text, true);
SELECT is(public.can_manage_agenda((SELECT establishment_id FROM agenda_fixture)), false,
  'platform admin cannot manage a customer agenda');
SELECT is((SELECT count(*)::integer FROM public.agenda_appointments), 0,
  'platform admin cannot read any appointment');

-- Staff and other responsibles: no access.
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT id FROM agenda_users WHERE rn = 4), 'role', 'authenticated')::text, true);
SELECT is((SELECT count(*)::integer FROM public.agenda_appointments), 0, 'STAFF membership cannot read the agenda');

SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT id FROM agenda_users WHERE rn = 5), 'role', 'authenticated')::text, true);
SELECT is((SELECT count(*)::integer FROM public.agenda_appointments), 0,
  'a responsible of another establishment cannot read the agenda');

SELECT * FROM finish();
ROLLBACK;
