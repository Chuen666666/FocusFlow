# FocusFlow

## Static app

- This Cloudflare site runs plain HTML, CSS, and JS. Use Traditional Chinese in the UI and user-facing docs, English in code and these instructions, and UTF-8 with LF.
- `theme.js` runs before styles. Keep the deferred load order of `app.js`, `cloud.js`, and the other browser scripts aligned with ESLint globals. `cloud.js` loads the separately pinned Firebase browser SDK using public settings from `config.js`.
- Prefer self-explanatory code. Add comments only to explain non-obvious constraints or decisions.
- Keep `.assetsignore`, `_headers`, and `sw.js` aligned with browser asset changes. Cache only the static shell. Verify Google login, Firestore, capture, offline reload, and `404` on repository-only paths.

## Workspace and authorization

- Keep guest data and legacy storage keys in the browser, separate from the account workspace. Preserve legacy task IDs and original data on parse errors. Switch back to guest state on sign-out, unsubscribe old listeners, and key pending uploads by account.
- Calculate focus time from real timestamps. Completion creates one record from the target snapshot. Resetting creates none. Reports use the completion's local date, excluding historical test records.
- Camera and display previews are local, audio-free and independent of each other and the timer. Start on a user gesture and release tracks on close, capture end, or late permission results.
- Account paths are `focusflowUsers/{uid}/tasks` and `records`. Verified Google users can manage their own tasks and create their own records. An upload retry may only write the same data under the same record ID.
- `focusflowInvitations/{id}` uses a two-email ID and a 30-second sender cooldown with an atomic reservation in `focusflowInvitationLimits/{uid}`. Pending invitations use an empty recipient UID. Keep legacy invitations manageable. Only the intended recipient may accept and create a share in one batch.
- `focusflowShares/{lowerUid}/partners/{higherUid}` grants reciprocal record reads. Tasks and writes remain private. Either participant revokes by deleting the invitation and share atomically.

## Checks and release

- Use Node.js 24, Java 17, `npm ci --ignore-scripts`, and `npm run hooks:install`. Run `npm run check` for ESLint, markdownlint, formatting, and W3C Nu. Use `npm run format` when needed. Keep HTML void elements free of trailing slashes.
- Test Firebase changes with the emulator or a test project. Exercise unverified and unrelated accounts, acceptance, reciprocal reads, private tasks and revocation. For timer, theme or device changes also check desktop/mobile, offline reload, and all affected capture combinations.
- Keep `main` protected and require `Lint, format, and W3C` before merging. Publish the Firestore rules before deploying the compatible front end via the Cloudflare Git integration, then verify the live app. See [Firebase setup](docs/firebase.md).
