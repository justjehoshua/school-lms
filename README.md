# School LMS

A learning management system for schools: teachers write lessons as slides and plan schemes of work, students read lessons, resume where they stopped and take exercises, administrators manage people, classes and subjects.

Stack: React, TypeScript, Vite, Tailwind CSS, React Router, React Hook Form, Zod, Supabase (Auth, PostgreSQL with Row Level Security, Storage, Edge Functions).

## Run it locally
```bash
npm install
cp .env.example .env     # add your Supabase URL and anon key
npm run dev
```

## Set up Supabase
1. Create a project.
2. In the SQL Editor run `supabase/migrations/001_...sql` to `008_...sql` in order.
3. Create the first admin: add a user under Authentication, then insert a school and a profile (see `supabase/seed.sql`).
4. Deploy `supabase/functions/admin-users/index.ts` as an Edge Function named `admin-users`.
5. Run `supabase/tests/security_checks.sql`, then `select * from run_security_checks();`.

## Scripts
- `npm run dev` development server
- `npm run typecheck` TypeScript check
- `npm run build` production build (runs the type check first)

## Roles
- **Admin:** accounts, classes, subjects, sessions and terms, assignments, school-wide lesson overview.
- **Teacher:** schemes of work, lessons, slide editor, exercises, publishing and scheduling, student progress.
- **Student:** subjects, released lessons as slides with resume, exercises, scheme of work, upcoming topics.

Security is enforced in the database (Row Level Security and server functions), not only in the interface. See `docs/DEPLOYMENT.md` and `docs/SCHOOL-GUIDE.md`.

## Security notes
- Only the anon key belongs in the frontend. The service-role key lives only inside the Edge Function.
- Students never receive unreleased lesson content or exercise answer keys.
