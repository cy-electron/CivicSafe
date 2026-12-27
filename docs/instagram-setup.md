# Instagram @civicsafe | Setup and acceptance

## Account requirements

This integration uses the Facebook Login / Page-linked Instagram Graph API path. Confirm @civicsafe is a Business or Creator account, identify its linked Facebook Page, and have a Page administrator with access to the appropriate Meta Business portfolio. A public handle alone does not authorize reads.

1. In Meta for Developers create or select the business app, configure Instagram with Facebook Login and Webhooks, then authorize the linked Page and professional account. Configure the privacy policy and data deletion details in the Meta dashboard. Complete business verification and app review for the required access. Follow [Meta's current Instagram webhook requirements](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram) for permissions and Advanced Access, including instagram_manage_comments for mentions. Confirm the app can read mentioned_media for the intended account. Different login types have different permission names.
2. Obtain the Instagram professional account's numeric ID and the appropriate long-lived authorized Graph token. Enter secrets directly in the hosting environment. Never send a login password, 2FA code, app secret or token in chat.
3. Set META_APP_SECRET to the Meta application's secret, META_VERIFY_TOKEN to a new unique random challenge token, IG_ACCOUNT_ID to the numeric account ID, META_GRAPH_VERSION to the version selected in your app (format vNN.N), and IG_ACCESS_TOKEN to the authorized token. Redeploy. Set a reminder to refresh the token before expiration.
4. In Webhooks choose Instagram, callback https://YOUR-RENDER-HOST/api/social and the same META_VERIFY_TOKEN. Verify and save. Subscribe to mentions and activate the linked Page subscription for the app. Ensure the public service is running, intake is open and Meta has the required access for non-test users.
5. Test with an authorized test creator in a staging environment. Verify the task or pending report in /admin, then repeat the event and check deduplication. No automated reply is posted.

## What can be collected

A supported signed mention can create a private inbox reference. For a caption mention, if Graph returns an accessible single image or MP4 and an explicitly formatted pin, the server attempts to create a private report automatically. The public case still requires staff approval. If media or location is unavailable, check the private task and complete the report manually. A comment, place name, hashtag, story or photo tag alone is not a guaranteed source of precise location or downloadable media.

Use a caption like this only for a genuine public incident. Replace the coordinates with the actual issue site.

```
@civicsafe Garbage dumping pin: 19.119700, 72.846400
```

Supported categories are Garbage dumping, Overflowing bin, Construction debris and Plastic waste. Use 4–8 decimal places. Instagram captions are public. Never include a home location or personal information. The adapter discards the original caption and username. Visible faces, plates and source media still need review. A public source post can remain identifiable outside CivicSafe. Tags do not constitute consent to republish a photograph.

The adapter does not download arbitrary URLs or infer a location from a profile. It accepts supported Meta CDN hosts and media up to 20 MiB. Live Graph delivery and media availability must be tested with your account. Configure monitoring for provider failures and token expiry. The portal's share button is user-operated. Automatic social publishing is not enabled.
