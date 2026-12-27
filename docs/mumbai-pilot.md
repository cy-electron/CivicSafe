# Mumbai pilot staging guide

The pilot uses separate tables. Existing reports, receipts and evidence are not imported. The owner confirmed that legacy records are dummy data. Leave them separate. The new pages cannot look up legacy CIV numbers.

## Run the working local preview

Run `npm run build` and then `npm run local` from the repository with dependencies installed. Open http://127.0.0.1:3000. Leave the server running. This command binds to loopback, enables intake and uses embedded PostgreSQL with local file storage. Keep just one local process per data folder. The default `npm run dev` is the separate Supabase configuration.

1. Open Report issue. Choose a test photo, describe the problem and mark a location inside Mumbai. Save the private receipt.
2. Open Reviewer sign-in and paste the contents of `.civicsafe/reviewer.txt` from the project folder. Keep this key private. Claim the report, check its evidence and create or link an incident.
3. Record a simulated handoff and response. A closure also requires a new geolocated photograph and reviewer approval. See [Community workflow](community-workflow.md). No outbound messages are sent. The provisional follow-up interval is seven days after logging the handoff. A late reply replaces the computed No response label.
4. Check Track report and the Public register. Test feedback appears in the review inbox.
5. Data and the reviewer key persist in the ignored `.civicsafe` folder. Local mode is for synthetic data on one computer. The shared local reviewer key is separate from production staff identities.

## Configure a separate staging project

1. Inspect the SQL under supabase/migrations. Apply 202612200001_pilot.sql, 202612200002_inbox.sql and 202612200003_community.sql in that order once on a fresh Supabase staging project with Auth and Storage. This creates four pilot tables, one private bucket and one staff-only workflow via server RPC. No anonymous or signed-in client has direct pilot table access.
2. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and the server-only SUPABASE_SERVICE_ROLE_KEY for staging. Check historical logs for exposure of the previous service key and rotate if exposed.
3. Set PILOT_INTAKE=open only on a prepared staging server. The service polygon covers Greater Mumbai. Restart after changing intake.
4. Create individual staff users in Supabase Auth. Add each approved user with a privileged database connection using INSERT INTO public.pilot_staff(id) VALUES ('replace-with-auth-user-uuid');. Remove the staff row to revoke access. Review active claims before removing a staff member.
5. With Node 22.18+ run npm ci, npm test, npm run lint, npx next build --webpack and node tests/smoke.mjs. Use npm run dev for local review. GPS requires localhost or HTTPS.

## Acceptance run using synthetic data

- Test a valid photo and MP4 separately, invalid and missing files, denied GPS with manual pin, out-of-area coordinates, mobile network retry and a lost response. Save each private receipt. Receipt possession grants status access.
- At /admin verify non-staff denial. Sign in as two different reviewers. Claim and approve one report. Link another to the same incident after comparing evidence. Verify the private bucket denies public downloads and that the signed preview expires.
- Simulate a manual handoff using a test office. Record a reference and time in private notes. No email is dispatched. Confirm that the register shows one incident, both private receipts track it, and only confirmed closure counts toward resolution. Test dispute and reopening.
- Disable intake by clearing PILOT_INTAKE and restarting. Preserve the database and private bucket during rollback. Restore the prior application only after reviewing its authorization and logging behavior.

## Before public launch

Define a retention and orphan cleanup process, delivery and follow-up ownership, privacy notice and monitored correction channel. Add rate limits and upload quotas at the gateway. Verify body-size limits on the target host. Photos are re-encoded. MP4 receives only basic container checks and may retain metadata. Add full media inspection and sanitization before public use. Keep media private. Confirm map provider suitability and boundary precision. Staff share one access level, sessions require re-login on expiry, and forwarding records do not prevent two people independently sending email. Add assignment for external handoffs.

The desk currently loads 100 pending reports and 100 recent incidents. The register refuses a partial result above 1,000 incidents. Implement pagination and database aggregation before expanding. Public totals describe distinct incidents. A disputed resolution leaves the confirmed series. Overdue status is computed on read. No automatic reminders are sent.


## Coverage data and expansion

Street maps open on Greater Mumbai or the selected case. Navigation is limited to Maharashtra and nearby areas. Only locations inside the Greater Mumbai coverage polygon qualify for reporting.

The service layer lib/mumbai.json combines all 24 polygons of [BMC_Wards.geojson](https://github.com/datameet/Municipal_Spatial_Data/tree/master/Mumbai) by DataMeet Pune, dissolved and rounded to six decimal places. This adapted layer remains under [CC BY-SA 2.5 India](https://creativecommons.org/licenses/by-sa/2.5/in/). Verify current edge cases against municipal records before public deployment.

Add reviewed longitude-first WGS84 MultiPolygon data to the regions registry in lib/pilot.ts for expansion. Both browser and API use serviceRegion. Preserve stable area labels used for incident linking, test shared boundaries, update the city viewport and national markers, and assign authority contacts before opening new regions. Do not use the generalised national outline for intake checks.

The optional Chrome workflow test in tests/browser.mjs uses playwright-core and installed Chrome. Run after building with playwright-core installed locally. It uses a separate temporary .civicsafe-check folder and port 32187.

## Public map and photos

The Satellite toggle overlays the [ESA WorldCover Sentinel-2 2021 RGB composite](https://esa-worldcover.org/en/data-access) from Terrascope WMTS. The data is approximately 10 m per pixel. Zooming in enlarges the same historical image. Staff must use submitted photos and the incident coordinates for cleanup decisions. Street tiles remain visible while imagery loads. The hotspot layer uses filtered, unresolved public incidents only. The gradient changes with zoom and represents relative concentration.

For paired cleanup evidence, the optional before photo is a separate image from the cleanup contributor. The original report stays private. Together the files can be up to 20 MB. Private storage holds the after photo as `<uuid>.pair.jpg` and the before photo as `before-<uuid>.pair.jpg`. Review, consent and publication apply to both. Delete both storage objects together when fulfilling a removal request. Existing single photos keep their original paths. No database migration is needed for this change.

The public site is English only. The picker and cookie-based language selection are commented out in Navbar and the root layout. Translations remain available in the codebase.

## Municipal access and reporting

The municipal workspace at /municipal is read-only. Use separate identities for officers and reviewers. Officers see published cases for their assigned wards. Public pages remain public citywide. Officer access does not authorize a reviewer action or access to original reports.

1. In Supabase Authentication, provision a user for each authorised municipal email. The sign-in form never creates accounts. Use the same email OTP template as reviewer login.
2. Copy each user's Auth UID. Keep officer accounts out of pilot_staff. A reviewer identity is rejected by the officer API.
3. In the Render web service environment, set CIVIC_OFFICERS to a JSON object mapping Auth UIDs to comma-separated ward codes. For example, replace the placeholders in `{"<UID-one>":"A,K/W","<UID-two>":"H/W"}`. Use `"*"` for an explicitly authorised citywide account. This variable belongs only on the server. An empty object grants nobody access.
4. Save and deploy. Verify the ward heading and the report scope after email verification. To revoke access remove the UID and deploy the change. Local-only CIVIC_OFFICER_KEY and CIVIC_TEST_WARDS are for isolated tests. Never put those on Render.

Monthly scorecards use verification month in IST and show current outcomes for that cohort. Previous means the preceding month's verified volume. Counts may change when cases are closed or disputed. The public report follows the source selector and has independent month and ward controls. Downloaded files contain public fields only. Excel includes published coordinates and case IDs. Review the label before sharing reports with demo cases.

Repeat sites are screening flags. A new verified case must share the category, be within 30 metres and follow the prior confirmed cleanup by at most 90 days. The latest eligible prior cleanup is linked. Disputed closures and cross-source matches between demo and submitted cases are excluded. Do not automatically merge the cases.
