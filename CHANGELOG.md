# Changelog

## v0.2.1 - 2026-12-16

### Added

- Add comprehensive WeChat callback audit logging (`wechat_audit_logs` table + structured system logs + `/audit-logs` admin UI) capturing IP, User-Agent, query params, encryption mode, signature result, OpenID, raw XML, AES-decrypted XML, and code exchange events.
- Add full WeChat Official Account Safe Mode (`encrypt_type=aes`) AES-256-CBC decryption/encryption, `msg_signature` verification, and AppID matching.
- Add backend cached `/api/release/latest` endpoint with GitHub web redirect fallback to prevent browser GitHub API rate-limit errors when checking for updates.

### Security & Reliability

- Require authentication for all web console routes and provide a standalone `/login` page; return `401` on expired sessions and verify sessions on startup via `/api/user/self`.
- Switch verification code generation to `crypto/rand`, enforce a 30-second per-OpenID cooldown, and support Redis storage when enabled.
- Fix `AccessToken` auto-refresh to renew 5 minutes before expiry, log WeChat error codes without wiping valid cached tokens, trigger immediate refresh when `AppID`/`AppSecret` changes, and display live status on the dashboard.
- Remove unused `/api/file` upload/download routes to reduce attack surface.

## v0.2.0 - 2026-12-16

### Changed

- Migrate frontend from Create React App and Semantic UI to Vite 5, React 18, Tailwind CSS 3, and Lucide Icons.
- Display the WeChat backend configuration panel directly on the home console for signed-in root administrators.
- Return and display all backend configuration options (including `WeChatToken`, `WeChatAppSecret`, `WeChatEncodingAESKey`, `SMTPToken`, and `GitHubClientSecret`) in plaintext by default for root administrators, with one-click copy and explicit Save buttons.
- Replace placeholder dashboard metrics with real service and WeChat configuration readiness status from `/api/status`.
- Clarify `WeChatOwnerID` as the official account original ID (`ToUserName`, e.g. `gh_...`) and add JSON validation/formatting for the WeChat custom menu editor.

## v0.1.7 - 2026-12-16

### Security

- Enforce WeChat callback signature verification (`signature`, `timestamp`, `nonce`, and configured `WeChatToken`) on `POST /api/wechat` in addition to `GET /api/wechat`, using constant-time comparison and a ±5 minute timestamp window to prevent forged callbacks and replay attacks.
- Reject WeChat callback requests when `WeChatToken` is unset, when `ToUserName` does not match the configured `WeChatOwnerID`, or when `FromUserName` fails OpenID format validation.

## v0.1.6 - 2026-08-01

### Changed

- Redesign the React administration interface with a responsive application shell.
- Replace the public landing page at `/` with a service overview dashboard.
- Add desktop sidebar navigation and a mobile drawer for users and settings.
- Display real service metadata and configuration status from `/api/status`.
- Refresh tables, forms, tabs, cards, authentication pages, and footer styling.
- Restore the signed-in user display from local storage after a page refresh.

## v0.1.5 - 2026-08-01

### Changed

- Replace project UI branding and repository links with `HunterWangwei`.
- Display the current version directly on Settings > Check for updates.
- Check updates against `HunterWangwei/wechat-server` releases.

## v0.1.4 - 2026-08-01

### Fixed

- Grant release workflows permission to create and upload GitHub Release assets.

## v0.1.3 - 2026-08-01

### Fixed

- Fix frontend production builds by disabling the incompatible Create React App ESLint build plugin in release environments.
- Upgrade release build environments to Node.js 20 and current GitHub Actions versions.

## v0.1.2 - 2026-08-01

### Changed

- Publish container images only to GitHub Container Registry: `ghcr.io/hunterwangwei/wechat-server`.
- Upgrade GitHub Actions used by the Docker publishing workflow.

## v0.1.1 - 2026-08-01

### Added

- Clicking the official-account menu item with key `USER_VERIFICATION` now immediately returns a six-digit login verification code.
- Existing support for sending the text `验证码` to request a code remains available.

### Technical details

- Added XML parsing for WeChat `Event` and `EventKey` fields and handles `CLICK` events.
