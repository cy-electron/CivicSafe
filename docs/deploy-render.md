# CivicSafe deployment | Greater Mumbai

## What is already connected

The application is configured for the existing Mumbai Supabase project. All three migrations through 202612200003_community.sql ran as a single SQL Editor transaction. The six old reports were kept separate. Do **not** rerun those migrations on this database. SQL Editor execution does not populate Supabase CLI migration history. Reconcile that history before using db push in future. The local demo and its reviewer key are independent of production.

## 1. Prepare GitHub

Run PowerShell in the project folder. The current branch is new_view_pov. Confirm that the remote points to your CivicSafe repository and review the staged paths before pushing. The Render service must build the branch containing these changes.

```powershell
Set-Location D:\Ganesh\CivicSafe\civicsafe
git branch --show-current
git remote -v
git status --short
git add -- .gitignore app docs lib scripts tests next.config.ts package.json package-lock.json
git diff --cached --stat
git diff --cached --check
git ls-files '.env*' '.civicsafe*'
```

The final command should print nothing. Never upload .env.local, private keys, reviewer files, .next, screenshots or the local database. If you are happy with the changes, run:

```powershell
git commit -m "Connect CivicSafe to Supabase and prepare Instagram intake"
git push -u origin new_view_pov
```

## 2. Deploy a Node web service

Use [Render's Next.js web service setup](https://render.com/docs/deploy-nextjs-app). Choose an always-on instance for incoming webhook delivery. Free web services [sleep after inactivity](https://render.com/docs/free). Check current costs before confirming. Singapore is available in [Render regions](https://render.com/docs/regions). User data will pass through Singapore even though the database is in Mumbai. Check whether that fits your hosting needs.

1. In https://dashboard.render.com choose **New → Web Service**. Connect GitHub and authorize the CivicSafe repository. Select cy-electron/CivicSafe, branch new_view_pov.
2. Use a unique name such as civicsafe-mumbai. Region Singapore. Runtime Node. Leave Root Directory empty if package.json is at repository root.
3. Build command: `npm ci --include=dev && npm run build`
4. Start command: `npm start -- -H 0.0.0.0`. Next reads PORT from Render. Do not use npm run local.
5. Health check path: `/api/health`. Begin with manual deploys until the first acceptance run passes.
6. In Environment add these variables individually, without quotes. Copy credentials privately from your existing local .env.local or the matching Supabase project. Never paste them into chat.

| Name | Value |
|---|---|
| NODE_VERSION | 24 |
| NEXT_PUBLIC_SUPABASE_URL | Same project URL as .env.local |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Same public key as .env.local |
| SUPABASE_SERVICE_ROLE_KEY | Server-only secret. Replace it if historical logs exposed the old key. |
| PILOT_INTAKE | closed initially |

Leave CIVIC_LOCAL, CIVIC_KEY, CIVIC_SAMPLES and CIVIC_DATA unset. Only the two listed NEXT_PUBLIC variables may be exposed to browsers. Rebuild if either public variable changes.

7. Create the web service. Wait for Live. Copy the actual HTTPS origin Render assigns. In this document BASE means that origin, without a trailing slash. Check BASE/api/health for ready=true, mode=supabase, intake=false. Inspect BASE/api/report/stats for the real incident register.

## 3. Verify the reviewer before granting staff privileges

The first Auth account already exists. The application does not create accounts at sign-in. Never use the demo reviewer key on Render.

1. In the matching Supabase project, set Authentication → URL Configuration → Site URL to BASE. Enable email sign-in and require email confirmation. Disable new public signups if this project is used only for CivicSafe staff.
2. Configure [SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for real email delivery. The default sender is limited to project team addresses. Under Authentication → Email Templates, put the following code line in **both Confirm signup and Magic Link** templates, as described in [Supabase email OTP](https://supabase.com/docs/guides/auth/auth-email-passwordless). Preserve any other copy you need.

```html
<p>Your CivicSafe verification code is {{ .Token }}</p>
```

3. At BASE/admin enter the reviewer email you supplied, choose Email me a code, and enter the code from the inbox. The first successful verification will still report pending reviewer enrollment. Confirm the email is verified in Supabase Authentication → Users.
4. Open [verified-reviewer.sql](verified-reviewer.sql) in the project's SQL Editor. Replace the one placeholder with the exact verified address and run it once. The statement grants application reviewer privileges only when the email is verified. If no row is returned, check verification and existing membership. Do not use the earlier unsaved enrollment draft.
5. Sign in again at BASE/admin using a fresh code. Confirm the private review queue loads. Check an unsigned GET to BASE/api/admin returns 403.

## 4. Open intake deliberately

After checking the reviewer can access the queue, set PILOT_INTAKE=open and redeploy. Confirm BASE/api/health reports intake=true. Test a small photo and a permitted MP4 upload from mobile. Verify the actual host accepts the full multipart request. Use a private staging project for invented cases. Do not approve a fictitious production incident. Check receipts, staff claims, public pin privacy, duplicate handling, proof rejection, closure and dispute. To pause new submissions, set PILOT_INTAKE=closed and redeploy.

For a public launch, review previous service-key logs, legacy table policies, data retention and removal, video sanitization, map usage, available memory and backups. The current MP4 validation is basic. Rate limits are per application instance. Add upstream quotas for public traffic. The overview currently expects at most 1,000 cases and the staff queue shows 100 recent incidents. Resolve these capacity limits before expansion. Use the separate [Instagram guide](instagram-setup.md) to connect @civicsafe.
