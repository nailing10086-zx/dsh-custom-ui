# Changelog

All notable changes to this project are documented in this file.

## [0.1.0] - 2026-08-16

### Added

- **Balance meter**: DeepSeek account balance shown in the composer stats line. Reads the credential through the credentials seam (`credentialRef` from `@deepseek-ai/dsh-credentials`) so the API key never crosses the wire to the browser.
- **File tree sidebar**: right-side workspace file tree for quick navigation.
- **Workspace file open**: open files/folders with the system default application via the host-side route `GET /api/custom-ui/fs/open`.

### Host routes

- `GET /api/custom-ui/balance` — DeepSeek account balance (via `DEEPSEEK_API_KEY` through the credentials seam)
- `GET /api/custom-ui/fs/list` — directory listing (workspace-rooted)
- `GET /api/custom-ui/fs/open` — open a file/folder with the system default

### Security notes

- API key is resolved server-side only; the browser client never receives it.
- Path traversal is guarded by workspace-rooted resolution (`resolve` + prefix check against the workspace root).

## [0.1.0] - 2026-08-16 (final)

- Added path-traversal self-check (`npm run self-check`, 8 cases).
- Added screenshots directory note for storefront listings.
- Repository published to Gitee and GitHub; pending awesome-dsh-plugin listing.
