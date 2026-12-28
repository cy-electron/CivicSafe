# CivicSafe review desk

## Local practice

From the project folder, run `npm run build` and then `npm run practice`. Open [the desk](http://127.0.0.1:3008/admin) and paste the contents of `.civicsafe/practice/reviewer.txt`. This key stays on your machine. The practice server binds to the loopback interface and uses local PGlite storage. Keep all test submissions fictional.

The initial practice dataset has 14 cases spanning seven stages, seven pending reports, two cleanup submissions, one message and two reviewers. Four fictional offices and a past contact are provided for investigation practice. Changes persist across restarts. Only the first reviewer signs in. The other reviewer is a fictional assignment target. For repeatable checks that leave practice data intact, run the following separately after building.

- `npm test`
- `npm run lint`
- `npm run test:smoke`
- `npm run test:browser`
- `npm run test:operations`
- `npm run test:citizen`

The browser tests use local Chrome and create isolated, ignored test folders. They do not require live reviewer credentials.

## Reviewer workflow

1. Check **Overview** for reports older than 24 hours and cases needing attention. The six bars cover consecutive seven-day periods ending today in Mumbai. Cleanup counts record confirmation events. The resolution rate counts cases currently confirmed resolved divided by all cases.
2. Open **Report inbox**, filter by channel or owner and inspect the media and coordinates. Claim a report before accepting, rejecting or linking it. Check the location for private information before creating a public case.
3. In **Cases**, expand a row to choose the responsible reviewer and priority. Save the assignment. If another reviewer saved first, refresh and review the latest values. The owner coordinates work. Enrolled reviewers can still collaborate on a case.
4. Record real handoffs and status updates with private notes. The desk flags forwarded cases after seven days without a recorded response. No outside messages are sent.
5. In **Verification**, compare the submitted cleanup photo to the contributor's before image or the private original report when available. Reject uncertain evidence. Confirm only after checking the same location and actual cleanup. Publication is separate and requires contributor consent. The original report remains private.
6. Use **Messages** to clear enquiries and **Activity** to check decisions. Use **Analytics** for city trends. Refresh the desk to see other reviewers' changes.

## Investigation practice

- In Report inbox, select Possible case matches and search for crossing. Compare the Fort report with CS-D30C0000 before claiming and linking it. Open cases of the same category within 20 m are ranked by distance (55%), overlapping unique words (30%) and proximity in time (15%). Only matching area labels can be linked. These are suggestions, not probabilities. Neighboring pending reports are flagged separately. The database checks distance and category again on link. Linking expands the cleanup radius to 30 m. The original pin remains unchanged.
- Under Authorities, create or edit the public office name, ward, department, contact and level. Use All for citywide coverage. Archive inactive offices to preserve references. Only active offices can receive new handoff records. Office edits require the latest version.
- In Cases, inspect the location, compare report origins and cleanup decisions, add a private note or open the investigation timeline. Search by a recorded reference to retrieve a case. Only record a handoff after contact was completed. An authority name becomes public at handoff. Contact details, reference and notes stay internal. Review drafts before manually sharing them.
- Under Escalations, view reminders, escalations or upcoming actions. The schedule is an internal pilot policy. Forwarded, acknowledged and in-progress cases get seven days per status. Disputes get 24 hours. A completed reminder or escalation schedules another escalation in 72 hours. Escalations require a supervisor or city office. A new status starts a fresh cycle when applicable. A reported resolution moves to proof review. No messages are sent automatically.
- The dashboard checks elapsed time every minute while open. Refresh for changes made by other reviewers. Practice contacts use the reserved example.invalid domain.

## Community participation

Open the homepage and search for CS-D30C0000. The practice dataset starts with eight supporters on that fictional Fort case and one group plan in Colaba. Do not visit fictional locations. On the report form, a location within 20 m of an open case in the same category offers a comparison while retaining the report draft. A receipt can be downloaded and reloaded on Track report. Anyone with the receipt can use it, so keep the file private.

Support saves a public case on the same browser. One first-party browser token can support a case once. Counts do not verify identities. No token is required to submit or privately track a report. The participation cookie is HttpOnly and lasts up to 90 days after the last change. Removing participation data deletes the alias, active plan and support. Clearing cookies loses access. Inactive volunteer profiles are removed on subsequent successful participation changes after 90 days. Anonymous support totals remain until withdrawn.

Volunteers register a private alias or group name. A plan is for one Mumbai calendar day, from today through six days ahead. A site and volunteer can each hold one active plan. The public sees the date. Reviewers can release a plan with a private reason under Volunteers. Cleanup proof still requires separate location and reviewer verification. Submitting proof does not close the plan. A confirmed closure removes it. Stale plans stop displaying after their selected day.

The report inbox has an Instagram setup check under Import a post from social media. It checks configuration presence only. For the existing signed webhook at /api/social, the settings are META_VERIFY_TOKEN, META_APP_SECRET, IG_ACCOUNT_ID, IG_ACCESS_TOKEN and META_GRAPH_VERSION. Never put credentials in the browser. Verify actual delivery and permissions before promoting tagged reports. Incomplete mentions are review tasks. Keep social testing isolated with synthetic notifications.

## Hosted rollout

After the first three pilot migrations, apply `supabase/migrations/202612200004_operations.sql`, `supabase/migrations/202612200005_investigation.sql` and `supabase/migrations/202612200006_participation.sql` in the intended Supabase project **before deploying this code**. Skip migrations already applied. Populate Authorities with verified offices before recording handoffs. The migrations add private assignment history, reviewer display names, the directory, journal, schedule and service-only functions. No practice records are inserted. Run `npm run check:db` from the project with the intended Supabase environment configured. Verify the private table checks pass. Optionally set unique staff display names in `pilot_staff.display_name` for easier assignment.

Push the reviewed files and deploy the matching commit on Render. Keep CIVIC_LOCAL, CIVIC_SAMPLES, CIVIC_PRACTICE and CIVIC_KEY unset there. PILOT_INTAKE controls public intake independently. CIVIC_REVIEWER_PASSWORD_LOGIN=yes exposes password sign-in alongside email codes. Set the password from a verified reviewer session. Hiding this UI does not revoke an existing Supabase password.

Validate login, assignment, refresh and sign-out with an enrolled reviewer on the hosted build. If necessary, redeploy the previous app version. The migration is additive and can remain installed.

The pilot retrieves a complete private queue snapshot per refresh and renders results in batches of 12. Evidence loads on demand. Before materially expanding beyond the pilot, measure snapshot size and query latency, then move filtering, totals and pagination into the database as needed.
