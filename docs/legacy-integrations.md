# ANTE Studio legacy integrations

The Linhart institution preview runs independently of the ANTE Studio backend. The following settings apply only when an operator explicitly deploys the legacy services to a chosen Firebase project.

## Legacy administrator

Before deploying these changes to a legacy installation, a Firebase administrator must identify the designated staff account by its Firebase Auth UID and use a privileged Admin SDK session to add the boolean custom claim `platformAdmin: true` to that account's existing claims. Preserve the existing `role: "professor"` and other claims. Re-authenticate or refresh the ID token before testing the administrator account. This is separate from the institution-scoped admin role. Access to an institution must never grant the global claim.

Legacy administrative callables, account deletion, global AI settings changes and administrative media deletion require the global claim. Ordinary teachers retain their teaching permissions. The historical professor account retains read access to the shared media library when its Firebase token confirms the original email address, email verification and the professor role. The default `*.appspot.com` and `*.firebasestorage.app` Storage buckets of the active Firebase project are supported.

## Telegram

Each isolated test installation requires its own Telegram bot, its own Firebase project, and distinct values for `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` in that project's Secret Manager. The legacy frontend's bot link points to the original pilot bot. Use the test bot's own private chat when qualifying a sandbox. The staging institution UI has no Telegram entry point.

1. Generate a random secret for the webhook, for example 32 random bytes encoded in base64url. Store it as `TELEGRAM_WEBHOOK_SECRET`. Keep both secrets out of source control, deployment logs and URL parameters.
2. With the secrets configured, deploy the webhook only to the intended project. In a coordinated change window, use Telegram's `setWebhook` method for the matching bot. Supply the HTTPS function URL, the same value in the `secret_token` request body field, and `allowed_updates: ["message"]`. Registering a webhook replaces the current callback for that bot.
3. Confirm `getWebhookInfo` shows the intended hostname and a private-chat message reaches the test student account. Plan secret rotations as coordinated changes to Secret Manager, the function revision and `setWebhook`.

The endpoint returns HTTP 403 before processing any body when its configured secret or the matching Telegram secret header is missing. Private text messages continue through the existing account-linking, teacher messaging and lesson assistant flows. Account-linking tokens and Telegram chat IDs are server-managed fields. Existing legacy linking tokens may be consumed once. Resolve duplicate historical chat links administratively before using those records.

[Telegram Bot API webhook configuration](https://core.telegram.org/bots/api#setwebhook)

## Original cabinet lessons and live classes

Lesson writes and deletes in the original cabinet are restricted to the recorded owner. A student can read an assigned lesson after its author publishes it. The pre-existing verified library reader and platform administrators retain library read access. The cabinet presents other authors’ materials in that library as read-only. Publishing checks also apply when retrieving student lesson context for AI or Telegram. Existing document IDs and ownership fields are preserved. An owner can open old links whose ID was stored inside a differently named document.

Apply the original Firestore rules together with the corresponding Functions build in a separate Firebase project when testing authenticated accounts. The `leaveClass` callable in `europe-west1` synchronizes the group roster, canonical user profile and any existing historical student profile. The private cabinet preview uses its local account and document adapter.

The original cabinet still contains legacy collections with installation-wide access, including staff access to some pedagogical-practice and conversation records and authenticated access to legacy podcast objects in Storage. Their access model and the historical library permission differ from the separately scoped institution workspace. These changes do not certify organization-wide isolation for all legacy content.
