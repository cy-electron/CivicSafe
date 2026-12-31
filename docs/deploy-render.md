# CivicSafe deployment | Greater Mumbai

## What is already connected

The application is configured for the existing Mumbai Supabase project. All three migrations through 202612200003_community.sql ran as a single SQL Editor transaction. The six old reports were kept separate. Do **not** rerun those migrations on this database. SQL Editor execution does not populate Supabase CLI migration history. Reconcile that history before using db push in future. The local demo and its reviewer key are independent of production.

## Sprint 4.1 release gate

The new reviewer desk requires migration 007. Confirm the intended Supabase project and apply [007](../supabase/migrations/202612200007_dispatch.sql) once if absent. If already present but missing from the API, refresh the API schema cache instead of rerunning SQL. Run npm run check:db before deploying. Confirm the new desk loads after sign-in and install the [desktop extension](../tools/portal-helper/README.md) separately on reviewer computers. The server update alone cannot install it. No additional extension secrets or Render environment variables are needed. Do not run a dummy submission on a live government portal.

## 1. Update the existing service

Use the existing civicsafe-india web service at https://civicsafe-kcix.onrender.com. There is one Next.js server for both the frontend and the API. Before deploying the sprint updates, follow [the migration checklist](../OPERATIONS.md). Check for existing tables first, then apply only missing migrations 004, 005, 006 and 007 in order. Run `npm run check:db` before deployment.

In Render Settings, check the linked repository and branch. For a controlled release, set Auto-Deploy to Off before pushing. Keep the working deployment available. Note its commit for rollback. Check the environment in section 2 before deploying.

## Prepare GitHub

Run PowerShell in the project folder. The current branch is new_view_pov. Confirm that the remote points to your CivicSafe repository and review the staged paths before pushing. The Render service must build the branch containing these changes.

```powershell
Set-Location D:\Ganesh\CivicSafe\civicsafe
git branch --show-current
git remote -v
git status --short
git fetch origin
git status -sb
# Stop if behind or diverged. Review changes before proceeding.
git add -- .gitignore app docs lib scripts tests tools/portal-helper supabase/migrations OPERATIONS.md USABILITY.md proxy.ts next.config.ts package.json package-lock.json
git diff --cached --stat
git diff --cached --check
git ls-files '.env*' '.civicsafe*'
```

The final command should print nothing. Never upload .env.local, private keys, reviewer files, .next, screenshots or the local database. If you are happy with the changes, run:

```powershell
git commit -m "Release Mumbai reports, community and municipal dashboards with request protection and SEO"
git push origin new_view_pov
git rev-parse --short HEAD
```

## 2. Configure the existing Node web service

Use [Render's Next.js web service setup](https://render.com/docs/deploy-nextjs-app). Keep the free web service for this pilot. [Free web services](https://render.com/docs/free) sleep after inactivity. Check the current region in Render before enabling any later webhook integrations.

1. In [Render](https://dashboard.render.com), open civicsafe-india. Under Settings check repository cy-electron/CivicSafe and branch new_view_pov.
2. Keep the Node runtime and leave Root Directory blank. Keep the existing region and instance type.
3. Build command: `npm ci --include=dev && npm run build`
4. Start command: `npm start -- -H 0.0.0.0`. Next reads PORT from Render. Do not use npm run local.
5. Health check path: `/api/health`. Begin with manual deploys until the first acceptance run passes.
6. In Environment add these variables individually, without quotes. Copy credentials privately from your existing local .env.local or the matching Supabase project. Never paste them into chat.

| Name | Value |
|---|---|
| NODE_VERSION | 24 |
| SITE_URL | https://civicsafe-kcix.onrender.com |
| NEXT_PUBLIC_SUPABASE_URL | Same project URL as .env.local |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Same public key as .env.local |
| SUPABASE_SERVICE_ROLE_KEY | Server-only secret. Replace it if historical logs exposed the old key. |
| PILOT_INTAKE | closed initially |

Leave CIVIC_LOCAL, CIVIC_PRACTICE, CIVIC_KEY, CIVIC_SAMPLES, CIVIC_OFFICER_KEY, CIVIC_TEST_WARDS and CIVIC_DATA unset. CIVIC_OFFICERS is optional and defaults to no municipal accounts. Only the two listed NEXT_PUBLIC variables may be exposed to browsers. Rebuild if either public variable changes.

7. Use Save only for variable changes if offered, then Manual Deploy → Deploy latest commit. If saving already started a build of the right commit, wait for it. Verify the commit in Events and wait for Live. BASE means the HTTPS origin in SITE_URL.
8. Run this read-only check from the repository after deployment.

```powershell
node scripts/verify-live.mjs https://civicsafe-kcix.onrender.com closed
```

If it fails, keep intake closed, check the deployment logs and environment and redeploy. For a regression use the previous successful deploy's rollback option. Recheck the environment after a rollback.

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

For a public launch, review previous service-key logs, legacy table policies, data retention and removal, video sanitization, map usage, available memory and backups. The current MP4 validation is basic. Rate limits are per application instance. Add upstream quotas for public traffic. The public register pages database reads and caches successful snapshots for five seconds per process. It still sends all public cases to each client. Staff lists show up to 100 recent incidents and 100 pending reports. The duplicate filter resets on restart. Add distributed limits and server-side pagination before a larger rollout. Use the separate [Instagram guide](instagram-setup.md) to connect @civicsafe.

After opening intake, run `node scripts/verify-live.mjs https://civicsafe-kcix.onrender.com open`. Check one genuine report with consent before public promotion. Keep the public sitemap at /sitemap.xml. Submit it in Search Console once the domain is verified. Never publish the local demo or a private receipt.
