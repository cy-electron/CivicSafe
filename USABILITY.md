# CivicSafe usability review

The walkthrough used fictional Mumbai cases on a local production build. Chrome ran at 360 × 800 and 1360 × 900. These are layout measurements and automated task checks. No residents or municipal staff participated.

## Resident journeys

| Page | Problem observed | Change or check |
| --- | --- | --- |
| Home | Repeated actions competed with reporting and tracking | Simplified the main choices and kept a local case search. Escape closes the mobile menu and returns focus. |
| Report | A delayed GPS result could replace a manually placed pin. Errors could be missed above the map. | Protected manual placement, showed accuracy and moved submission feedback next to the action. Checked the denied-location fallback. |
| Track | Minor variations in a public ID made lookup harder | Accept spaces, missing hyphens and lowercase letters. Keep private receipts separate and explain recovery options. |
| Explore | Charts pushed the results section to 1,807 px on a phone and 1,099 px on desktop | Default to List with Map and Analysis alongside. Results now start at 576 px and 563 px respectively with the same sample set. Search accepts multiple words and ward matches are exact. |
| Case | A reported cleanup could be mistaken for a confirmed resolution | Explain the current state and give direct access to the map, history, participation and evidence. Checked open and resolved cases. |
| Contact | A warning alone allowed a private receipt into a message | Reject receipt UUIDs in the form and API. Use a public case ID for corrections. |
| About | Residents need to know who receives a submission | Checked the explanation of independent review, coverage and privacy. |

## Community participation

The community page lets groups narrow open work by area and by how they can help. Scheduled work and sites needing a cleanup photo are distinguishable. The gallery previously landed around 1,683 px below the phone viewport's top when opened directly. The gallery, help, proof and thank-you links all landed within 16 px of the top in the final run. Checked support, scheduling, moderation, photo review and the thank-you card. Practice pins are fictional and should never be visited.

## Reviewer and officer journeys

The review desk uses compact phone navigation and collapsible filters so queue items are easier to reach. Checked all ten tabs for phone overflow, including Messages, Analytics, Authorities, Escalations, Volunteers and Activity. Exercised duplicate investigation, follow-ups, concurrent updates, escalation and proof review in isolated test databases.

The read-only municipal workspace now supports ward, status and case search, a seven-day no-response shortcut and monthly exports. Public cases open separately to preserve the officer's place. Practice mode generates separate officer and reviewer keys in the ignored local data directory. Both roles signed in on port 3008.

## Repeat locally

Run from the project root with Chrome installed. Use the project Node environment and run the suites sequentially.

```sh
npm run lint
npm test
npm run build
npm run test:smoke
npm run test:browser
npm run test:citizen
npm run test:operations
npm run test:usability
```

The usability test starts a separate practice instance on port 32282 and prints the local folder containing both screenshot sheets. To start the interactive preview when port 3008 is free, run `node scripts/local.mjs 3008 --practice`.

## Remaining checks before rollout

Try a real phone camera, GPS and manual pin placement on a weak connection. Have residents find a nearby case and explain its status without prompting. Have a group locate a scheduled cleanup and an officer find a delayed case. Check screen reader navigation and Safari separately. The tests do not verify live Render, Supabase, external delivery or third-party map availability.
