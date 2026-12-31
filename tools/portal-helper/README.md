# CivicSafe filing assistant 2.0

## Install or upgrade

Use a dedicated desktop Chrome profile for an authorised reviewer. Open chrome://extensions, enable Developer mode and choose Load unpacked. Select the folder containing this manifest. If the old extension already uses this folder, reload it and review the new site permissions. Pin the extension and refresh any open CivicSafe tabs. The desk works without an extension via manual copy.

The worker accepts live handoffs only from https://civicsafe-kcix.onrender.com/admin. A change of host requires updates in both manifest.json and worker.js followed by reinstallation. Localhost and 127.0.0.1 over HTTP can only open the bundled practice page. Never change these checks to enable live filing from practice data.

## Rehearse locally

1. With the practice server running, go to http://127.0.0.1:3008/admin#authorities/queue. Sign in with the local reviewer key. Add the relevant preset from Directory if needed.
2. Select a verified case, check its jurisdiction, record the reason and reserve it.
3. Choose Open practice form. Check that the appropriate form opens with the incident fields filled, while the optional comments remain blank.
4. Return the sample receipt. Review the proposed ID in the original tab. Confirm and save only if you want to mark that practice case forwarded. A returned ID alone does not change its status.

## Live use

* Only use form assistance if permitted by the portal. Independently verify the site owner and access rights. From the reserved case choose Open and fill complaint. Leave the original desk tab open. Complete authentication manually. The extension watches the matching portal tab for form fields, including controls loaded after login.
* Check the result in the extension. Only uniquely matched, empty, required incident fields are eligible. Standard dropdowns require an exact option. The extension skips unknown controls, existing values and frames. Use Fill remaining blank fields for a fresh pass, or use the desk’s copy controls for unsupported fields. Check all fields before proceeding.
* Optional profile: enter your own authorised filing name, mobile and email once per browser session in My authorised filing details. Save, then explicitly select Use my details on this form and confirm on the intended destination. Keep your credentials, OTPs and reporter details out of the profile. Use Clear profile before handing over a shared workstation.
* Attach only an authorised reviewed copy. Complete CAPTCHA, OTP and final submission on the portal. Never use real portals for practice.
* On the receipt screen open the extension. It suggests a single clearly labelled ID or selected receipt text. Correct the ID if necessary and choose Return ID for review. Compare with the official acknowledgement, add the private note and confirm Save filing. This is a human check, not an agency API lookup.
* A connection lasts 15 minutes. Closing a connected tab, returning an ID or choosing Disconnect case ends the connection. The extension keeps one active handoff in browser session storage. The optional profile is separate and remains until cleared or the browser session ends. No case file is exchanged. If interrupted, check for an existing receipt first and use Uncertain when needed. Never resubmit just because a connection ended.

## Testing

Run npm run build, node node_modules/playwright-core/cli.js install chromium --no-shell and npm run test:forwarding. The suite loads the unpacked extension in a temporary Chromium profile. It intercepts government and hosted CivicSafe requests with static mock pages and separately tests the actual local practice server. It does not establish real portal compatibility. Verify each destination with a permitted genuine case before wider use.
