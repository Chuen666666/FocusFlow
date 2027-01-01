# FocusFlow project instructions

## Scope

- Keep the application static and runnable with plain HTML, CSS, and JavaScript. Production is served from Cloudflare. Node.js and Java are development tools and are unnecessary at runtime. [Production site](https://focusflow.chuen666666.com/)
- Use Traditional Chinese in the interface and developer-facing documentation, and English in agent instructions, code and code comments.
- Keep numbered course milestones in this guide if needed for internal reference. Refer to product features by name in the README, the app, and GitHub About.
- Keep UTF-8 with LF and a final newline. Follow the portable formatting configuration rather than a developer's absolute VS Code extension paths. Keep credentials, private fixtures and service account keys out of Git.

## Static entry points

| Path | Responsibility |
| --- | --- |
| `index.html`, `style.css` | Semantic layout, responsive cards, accessible controls, and shared theme tokens |
| `theme.js` | Set the first-paint theme from a saved preference or the system, then wire the toggle |
| `app.js` | Workspace state, task CRUD, countdown, record rendering, and daily reporting |
| `device.js` | Independent local preview lifecycle for the camera and display |
| `pwa.js`, `sw.js`, `manifest.webmanifest`, `icons/` | Installation affordances, offline shell, and icons |
| `config.js`, `cloud.js` | Public Firebase configuration, Google authentication, and account-scoped Firestore connections |
| `firestore.rules`, `firebase.json` | Authorization logic and Firebase CLI rule deployment |
| `.assetsignore`, `_headers` | Public static assets and Cloudflare response headers |
| `scripts/format.mjs`, `eslint.config.mjs`, `.github/workflows/validate.yml` | Shared local and CI validation |

The browser loads `theme.js` before applying styles. The remaining scripts use `defer` in document order. `cloud.js` consumes the browser script bindings exported by `app.js` and loads the pinned Firebase browser SDK only after public configuration is available. Keep the ESLint globals and the loading order aligned if that interface changes.

## Workspace, timer and media invariants

- Guest task and focus-record writes use browser storage exclusively. Signing in opens the account workspace and leaves guest data in the browser. Signing out restores the guest workspace.
- Preserve the current guest storage keys and legacy numeric task IDs when changing the local format. Preserve original storage on parse failures. Exclude historical test records from the report and recent records.
- The timer uses real timestamps and tracks active segments across pause and resume. A natural completion creates one record using the target snapshot even if another device changed its task. Resetting never creates a record. Reports use the local date of the completion timestamp.
- Configured durations are whole seconds from 1 through 10,800, with a default of 30 minutes. Read the legacy minute preference when no seconds preference exists. Keep the editor's range aligned with the Firestore record validator and publish any compatible rules change before deploying a client that uses the expanded range.
- The camera and screen controls request permission from a user gesture and keep audio off. Previews stay local and run independently of the countdown. Request the front and rear cameras separately and keep screen sharing independent. A browser may reject or interrupt one camera when another opens. Report the resulting state and release a camera that stays muted during dual capture. Closing a preview, ending capture from the browser, or leaving the page releases the relevant tracks, including streams returned late by a pending browser prompt.
- Picture-in-picture displays existing preview streams only. Allow browsers to initiate it for live cameras through the Media Session handler, and unregister the handler when the cameras close. Manual picture-in-picture works per preview wherever the browser exposes the API.
- Precache the static app shell and make changes to cacheable files and `sw.js` together. Keep authentication responses, Firestore data and captured media out of service worker caches.
- Update the Cloudflare asset allowlist when adding a browser file. Verify that the live security headers permit Google sign-in, Firestore, offline caching, and local capture. In addition to checking the app, verify that repository-only paths return 404.

## Firebase storage and access

- Account tasks and records live under `focusflowUsers/{uid}/tasks` and `focusflowUsers/{uid}/records`. The rules require a verified Google identity. The owner controls tasks and can write their own records. Retrying a record upload may only write identical data under the same record ID.
- `focusflowInvitations/{id}` stores the sender UID and email, the intended recipient email, and the recipient UID after acceptance. A pending recipient UID is the empty string and the inbox query must use that same value.
- A sorted UID pair identifies one shared access document, `focusflowShares/{lowerUid}/partners/{higherUid}`. Only the intended recipient may atomically accept an invitation and create the share. Either participant can revoke access by atomically deleting both documents. Sharing grants record reads in both directions and never grants task access or record writes.
- Unsubscribe old listeners when changing accounts or record scope. Treat server responses as authoritative for friend records. Keep pending record uploads keyed by account so a reconnect or account switch cannot mix owners.
- After changing Firebase paths, queries or access rules, validate them together using the emulator or a test Firebase project. Cover unverified and unrelated accounts, pending invitations, reciprocal reads after acceptance, private task lists, and denial after revocation. Publish the rules and configure authorized domains before relying on live Google sign-in. [Firebase setup](./docs/firebase.md)
- The browser SDK is pinned in `cloud.js`. Review that version separately when updating Firebase. Dependabot watches the npm tooling and GitHub Actions manifests.

## Checks and GitHub release policy

- Install checks with Node.js 24, Java 17 and `npm ci --ignore-scripts`. Install the tracked local pre-push hook once per clone with `npm run hooks:install`.
- Run `npm run check` before pushing. It runs ESLint, markdownlint, the formatter check, and the W3C Nu Checker for HTML and CSS. Run `npm run format` when formatting needs changes. JavaScript, HTML and JSON follow the project's VS Code Prettier settings. HTML void elements omit the trailing slash. CSS uses the VS Code CSS language service and Markdown follows the workspace's markdownlint rules.
- The `Lint, format, and W3C` GitHub Actions check runs on every pull request to `main` and on pushes to `main`. Keep that job name stable or update the corresponding required check when intentionally renaming it.
- Once the initial workflow is green on the default branch, keep `main` protected. Require pull requests, passing checks against the latest `main`, and block force pushes and branch deletion. Apply the protection to repository administrators. Use focused commits and preserve the existing branch protection when working on the repository.
- Commit each completed change as a focused commit. Once the full update is validated, push the working branch, open a pull request, and merge after required checks pass. Use the Cloudflare Git integration to deploy from `main`. Confirm the production build and verify the affected behavior at the live URL.
- Keep Dependabot alerts and security updates enabled. The default-branch `.github/dependabot.yml` schedules weekly npm and GitHub Actions version checks. Dependency updates follow the same checks and pull request policy.

## Behavior checks

When changing app behavior, verify the system theme and persisted override, small and desktop widths, an offline reload, and the relevant task and countdown transitions. When touching capture, check front-only, rear-only, both cameras, display-only, mixed capture, all-off and the case where the browser rejects or interrupts a second camera. For security and sharing changes, use the Firebase checks above. Report what ran and identify any environment configuration still required.
