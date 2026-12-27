---
name: google-drive-conventions
description: Use when touching the Google Drive integration (src/lib/google-drive/, src/app/accounts/google-drive-actions.ts, google-drive-panel.tsx, src/app/api/google-drive/) — it is parked and not shown on any page. Covers OAuth, token refresh and reading a folder. For CSV import from disk, use statement-import.
---

# Google Drive conventions

**Status: parked.** The code can connect an account and import CSVs from a
folder, but no page renders `GoogleDrivePanel` and nothing links to it. Import
from disk replaced it (see `statement-import`). It's kept so that dialog can
later offer "Choose from Google Drive".

**To bring it back**: render the panel, load its `connected`, `email` and
`manualAccounts` props, and test the connection. If the page reads
`google_drive_tokens`, treat an error as "not connected" instead of throwing, so
a missing table can't break the page.

**Limits today**: `importAccountFolderFromDrive` accepts only accounts of type
`manual` and reads only the Contabilizei format; it doesn't use
`detectParser()`. Not built: finding each account's subfolder under one parent
folder, and an "Update accounts folders" button for all of them.

## Rules

- **Drive is read only when the user clicks.** No cron or webhook. The app is
  unverified at Google, so its access can expire; with a click that just means
  reconnecting, while a background job would fail unnoticed.
- **The scope is `drive.readonly` plus `userinfo.email`.** `drive.file` would
  avoid Google's sensitive-scope rules but needs Google's file picker, since the
  user creates the folders. This keeps the Google Cloud app in "Testing", with
  the user as a test user.
- **`src/lib/google-drive/client.ts` only calls Google**, with `fetch` and no
  `googleapis` package. Database work stays in `google-drive-actions.ts`.
- **Get tokens only through `getValidAccessToken()`**, which refreshes one with
  under 60 seconds left. There's one row per user in `google_drive_tokens`.
- `prompt=consent` makes Google send a refresh token on every connection. The
  callback treats a missing one as an error.
- **The redirect address comes from the request's own origin**, so the Google
  Cloud OAuth client (Web application type) must list
  `<origin>/api/google-drive/callback` for every origin in use:
  `http://localhost:3000` and the production URL. On `redirect_uri_mismatch`,
  check that first.
- Disconnecting tries to revoke access at Google, ignores a failure, then
  deletes the row.
- `extractDriveFolderId()` takes a folder id or link. `listDriveFilesInFolder()`
  reads all pages.
- `accounts.google_drive_folder_id` remembers each account's folder.
