
-- Confirm emails for the two earlier-created QA users
UPDATE auth.users SET email_confirmed_at = COALESCE(email_confirmed_at, now())
WHERE email IN ('qa-alumno@kifit.test','qa-coach@kifit.test','qa-admin@kifit.test');

-- Assign roles
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'coach'::app_role FROM auth.users WHERE email = 'qa-coach@kifit.test'
ON CONFLICT (user_id, role) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::app_role FROM auth.users WHERE email = 'qa-admin@kifit.test'
ON CONFLICT (user_id, role) DO NOTHING;
