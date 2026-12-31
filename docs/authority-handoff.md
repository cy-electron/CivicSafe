# Sprint 4.1 · Filing Mumbai waste complaints

CivicSafe is an independent individual initiative. These are assisted workflows. An authorised reviewer determines jurisdiction, checks the portal rules, completes authentication and submits. CivicSafe does not represent BMC or any of the other agencies.

## Release

1. Apply [007](../supabase/migrations/202612200007_dispatch.sql) once to the intended Supabase project after migrations 001–006. Existing case history stays in place. Run npm run check:db and verify pilot_dispatches is private. Deploy the matching server and frontend together. The new staff API depends on 007.
2. Under Admin → Authorities → Directory add each destination you plan to use. Each button creates an office record only. Keep its official contact URL intact. Do not reuse office names for separate departments.
3. Test sign-in, refresh, read-only access and the case queue. The helper is optional and installs separately on reviewer computers. Keep the government account details in the government portal. Never paste OTPs, passwords or access tokens into notes.
4. Before wider rollout, observe a single legitimate complaint from submission through receipt lookup. If a rollback is needed, pause filing, keep 007, and reconcile all active reservations before letting an older client record handoffs.

## Choose a destination

| Asset | Destination | Check |
| --- | --- | --- |
| Municipal waste on BMC property | [MyBMC MARG](https://marg.mcgm.gov.in/MARG/welcomePage.html) | Confirm the ward and municipal ownership. The [BMC complaint service](https://dm.mcgm.gov.in/central-complaint-registration-system) also lists 1916. |
| Indian Railways station premises | [RailMadad station form](https://railmadad.indianrailways.gov.in/madad/final/ComplaintOnStation.jsp) | Verify station, date and platform. Avoid unsupported punctuation. Attachments up to 5 MB. |
| Eligible state department asset | [Aaple Sarkar](https://grievances.maharashtra.gov.in/en) | Check department availability, district and jurisdiction. Record the actual receiving department in the private note. This is a gateway, not evidence of a particular department's work. |
| Other / unclear | Check ownership manually | A nearby ward does not establish liability. Verify the operator, e.g. [MMRDA contact directory](https://mmrda.maharashtra.gov.in/en/contact-us). Use a verified office for phone, email or in-person handoffs. No direct metro, MMRDA or pollution-board submission adapter is enabled. |

## File once

1. Open Authorities → Forwarding queue, or File with authority from a verified case. Check the original evidence, coordinates, existing reports and alerts for nearby cases within 30 m. Do this for both website and Instagram cases. Link duplicates before starting a separate case.
2. Select the site owner, confirm the suggested destination or justify a change, then reserve the case. One active reservation per incident is enforced in the database. A reservation is not a receipt. Only the reserving reviewer should file.
3. Inspect the proposed description. The packet uses public incident fields and excludes raw submissions, private notes and reporter identifiers. Verify category, exact location and other details against the official form. Use an authorised team contact. Keep the reservation until you know the result.
4. To share a permitted still, load a supported JPEG, PNG or WebP. Cover identifying details, review and download the re-encoded JPEG copy. For video, prepare a reviewed still separately. Never share a raw video or photo without consent and review. Delete local files when finished.
5. Install the desktop [filing assistant](../tools/portal-helper/README.md) and refresh CivicSafe. Click Open and fill complaint in the reserved case. Complete login and check all fields. Submit once, then open the helper to return the receipt to the original case. No file exchange is needed for incident details. Manual copy remains available.
6. Enter the issued reference, source and result, confirm and save. IDs support 4–60 characters including a digit, letters, slash, hyphen or underscore. If an agency issues a different format, put the attempt on hold and retain the original securely. Never invent or shorten a receipt. Format and uniqueness checks cannot authenticate an ID with the agency.
7. If the network drops, save Uncertain. On refresh, recover the ID from portal history or support. Only release as Failed after confirming that nothing was filed. If a reservation is abandoned, coordinate with its owner. Takeover after 30 minutes places it on hold for verification. Never retry a complaint merely because CivicSafe failed to save. Separate cases and filings outside CivicSafe require manual duplicate checks.
8. Filter by Filed and search by complaint ID. Check the portal, re-enter the reference and record the observed status or No change. Earlier filings remain in Cases. Escalations and reminders are reviewer tasks, not automatic government notifications. A completion claim still needs the location-matched cleanup photo and reviewer decision.

## Local verification

Install the test browser with node node_modules/playwright-core/cli.js install chromium --no-shell. Run npm run build, npm run test:forwarding, npm run test:browser and npm run test:operations. Tests use isolated databases, dummy cases and intercepted pages with no upstream requests to government sites. Practice links and extension packets are disabled for live filing. Run npm run practice and visit http://127.0.0.1:3008/admin#authorities to rehearse.

## Reading the dashboard

CivicSafe is an independent individual initiative. All measures come from recorded case history. They do not represent an official municipal performance audit. Status changes must be entered by a reviewer.

* Residents can open Explore cases → Analysis → Authority performance. The current case filters also apply to the dashboard. Public details come from the existing public register.
* Municipal officers see their assigned wards. The comparison uses the full assigned scope and has its own filters. Case links open separately to preserve the officer session.
* Reviewers can open Analytics → Authority performance, or follow the shortcut in Authorities. Only the reviewer view uses the private journal, current office directory and follow-up schedule. Escalations count contact events, so one case can account for several escalations.

The first recorded handoff defines the reporting period. Months use Mumbai time. Rolling periods count elapsed days. Grouping by month compares outcomes to date for cases handed off in that month. Recent months have had less time to reach closure. The comparison uses the original office name, so offices sharing a public name are combined. A department reflects the current directory and can change after edits.

The response clock starts at handoff, ending at the first acknowledgement, in-progress update or reported resolution. The mean excludes cases with no response. A direct cleanup never implies a municipal reply. No reply after seven days covers open cases still at the forwarded stage. Verified percentage counts currently confirmed closures divided by all handoffs in the selection, regardless of who cleaned up. A dispute can reopen a case. Repeat locations follow the 30 metre and 90 day rule using earlier verified cases available in the view.

CSV downloads contain group totals for the selected filters. Metric cards narrow the case list only. Do not interpret a small cohort as a ranking. The dashboard itself uses existing case records. The Sprint 4 staff API requires migration 007.

### Local acceptance

Run npm run build, npm test and npm run test:usability. The isolated practice test starts with 14 incidents, 12 recorded handoffs, six confirmed closures after handoff, six open cases, one overdue first response, one repeat after handoff and one disputed case. Two incidents have no handoff and are excluded. The practice preview persists edits, so personal testing can change these totals.
