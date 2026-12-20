# CivicSafe community workflow

CivicSafe documents issues and makes outcomes visible. A listing does not assign cleanup work, guarantee a response or give permission to enter a site.

## Try the local preview

- Use /transparency for the map, ward totals, categories and status filters. The 12 example incidents are fictional, even though their coordinates are real. Never visit a demo pin. Select Submitted only for non-demo counts. The chart and response summary include all sources in preview mode.
- Open a pin to get its case page. Share the public case link with a group. A localhost URL only works on the computer running CivicSafe. Use a public HTTPS host before sharing real cases.
- Submit an issue with a private receipt at /report. Staff use /admin to review, claim and approve or link a duplicate. Only approve an incident pin after confirming it shows the public issue site, not the reporter's home or live position. Pre-existing cases without a reviewed public pin are intentionally not backfilled.
- Each approved incident starts at 20 m. A second report must be linked by a reviewer to the same category and area within 20 m of the first pin. The pin remains fixed and the cleanup radius becomes 30 m, even if more reports arrive. Similar issues across a ward boundary require manual investigation.
- A resident or group can submit an after photo from the site. GPS distance is checked by the browser, API and database. GPS shows the device location at submission time. It does not authenticate when or where an uploaded file was captured. Review the scene and landmarks before approval. Reject misleading, unsafe or inconclusive submissions.
- Confirmation requires a staff decision. An authority's claim alone never closes the case. Only a consented photo that staff clear for publication may be shared. The JPEG is re-encoded and metadata is removed. People, names, number plates and other identifiers visible in the photo still need human review. Disputing closure withdraws public proof and requires a new submission.
- For local use, npm run local seeds examples once. CIVIC_SAMPLES=no disables seeding on fresh databases. Never seed a public deployment. Local proof, inbox and report files remain on disk. Configure retention and deletion procedures before taking real reports.

## Receiving social reports

The preview does not connect to live accounts. Configure application secrets in a private server environment, never in the browser. Account permissions, webhook subscriptions and public HTTPS hosting are separate deployment steps.

| Source | Implemented entry point | Required setup |
|---|---|---|
| Instagram and Facebook | GET and POST /api/social accept a verification challenge and signed mention events containing a supported media, post or comment reference | META_VERIFY_TOKEN, META_APP_SECRET and eligible subscribed accounts. Test each event with the actual provider. |
| Telegram | POST /api/social?network=telegram receives bot photo, video or location update references | TELEGRAM_WEBHOOK_SECRET and bot webhook with the same secret. An update ID is a reference, not a downloadable media file. |
| X | Staff can request the most recent 100 mentions from /api/social?network=x | X_ACCOUNT_ID, X_BEARER_TOKEN and approved read access. There is no background polling. |
| Other networks | Review desk import or authenticated multipart connector | An authorized operator or provider-specific adapter with access to the tagged content. |

Native notifications add a private task, not a public case. Only the network and object reference enter the inbox. Use the provider account to verify the media and precise incident location. In the review desk choose Import a post from social media. Enter the same post reference, sanitized description, category, media and pin. Reload imported cases, then mark the notification handled. Never infer a pin from a reporter's profile. If a tag has no evidence or precise location, request the missing information privately.

An approved connector can submit a complete report directly to POST /api/report with Authorization Bearer using a dedicated SOCIAL_INGEST_TOKEN of at least 32 random characters. Use multipart form data with source, postId, receipt (fresh UUID v4), description (8–1000 characters), category, latitude, longitude and media (JPEG, WebP, PNG or MP4 up to 20 MB). The source names are listed in lib/community.ts. Send no username, avatar, reporter location, profile link or raw caption. Store the receipt privately in the connector if private tracking is required. Duplicate source and post ID pairs return 409. New submissions enter the same private review queue as web reports. There is no automatic public posting.

## Before connecting live accounts

Apply all three migrations to staging first. Verify current API permissions and media usage rights per provider. Configure upload quotas, retention, abuse controls, private storage access and reviewer identity. Test notifications, missing-location handling, duplicate post delivery, conflicting evidence and withdrawal. Keep the local reviewer key off the public deployment.
