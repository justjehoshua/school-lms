# Deployment guide

The app is a static website (Vercel) talking to your Supabase project. Nothing secret lives in the website.

## 1. Before deploying
- `npm run typecheck` and `npm run build` both finish with no errors.
- All migrations `001` to `008` have been run in the Supabase SQL Editor, in order.
- `supabase/tests/security_checks.sql` has been run and every row says PASS.
- The `admin-users` Edge Function is deployed.

## 2. Supabase settings (Authentication)
| Setting | Value | Why |
|---|---|---|
| Sign In / Providers > Allow new users to sign up | **Off** | Only the administrator creates accounts. |
| Sign In / Providers > Email > Minimum password length | **8** | Matches the app. |
| URL Configuration > Site URL | your live address, for example `https://school-lms.vercel.app` | Password-reset links point here. |
| URL Configuration > Redirect URLs | add `https://your-address/reset-password` | Lets reset links work. |
| Email > SMTP | your own provider (recommended) | Supabase's built-in email is heavily rate-limited. |

Students sign in with a registration number, so they cannot receive reset emails. The administrator resets student passwords from the Students page.

## 3. Deploy on Vercel
1. vercel.com > sign in with GitHub > Add New > Project > import `school-lms`.
2. Framework preset: Vite (detected automatically).
3. Environment variables (Settings > Environment Variables):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_STUDENT_EMAIL_DOMAIN` (same value as in your local `.env`)
4. Deploy. Every `git push` to `main` redeploys automatically.

Never add the service-role key to Vercel or to any `VITE_` variable.

## 4. After deploying
- Open the live address and sign in as admin, teacher and student once each.
- Press F12 > Console while using the app. Messages starting "Content Security Policy" show anything the browser would block.
  If there are none after a full tour, rename `Content-Security-Policy-Report-Only` to `Content-Security-Policy` in `vercel.json` and push.

## 5. Running it for real
- **Supabase free projects pause after about a week without activity.** A school system needs the Pro plan, which also provides daily backups.
- Keep the repository private. Rotate keys in Supabase if one is ever exposed.
- Student data is personal data about children. Give admin accounts only to people who need them and follow your local data-protection rules.
