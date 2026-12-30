# TapTap Maker upstream runtime

- Repository: https://github.com/taptap/maker-mcp
- License: MIT; see `LICENSE` in this directory. The bundled `maker.js` third-party notices are in `THIRD_PARTY_NOTICES.md`.
- Last synchronized: 2026-12-30.
- Packages: `@taptap/maker-mcp@1.0.1` only. The legacy `@taptap/maker` and `@taptap/instant-games-open-mcp` packages from the retired `taptap/instant-games-open-mcp` repository are no longer distributed.
- Sync command: `pnpm --filter @kayingcode/kaying-for-taptap-plugin sync:vendor`（或在本包目录执行 `node scripts/sync-vendor.mjs`）.
- Local patches: the synchronized `maker.js` bundle removes the remote fetch/sync preflight
  (including `needs_pull` fast-forward and blocking remote sync checks). If TapTap rejects a
  normal push because remote history advanced, it fetches only that history and creates an
  `ours` merge commit, preserving the local file snapshot before retrying the push. Kaying-owned
  wrappers live under `apps/zcode-cli/packages/kaying-for-taptap-plugin/src`.

`vendor/instant-games-open-mcp/` is kept as a compatibility path for existing
`kaying-for-taptap-core` binaries and official plugin seed paths; it contains only the new
`@taptap/maker-mcp` bundle and metadata. Do not restore `server.js` or `proxy.js`: the new
package no longer ships the legacy TapTap Open API MCP/server/proxy content and the plugin does
not call it.

Pinned packages, tarball URLs, npm integrity values, and per-file SHA-512 digests are recorded in
`upstream-lock.json`. The sync script verifies each tarball with SHA-512 before extracting it,
applies the Maker push-policy patch, then rewrites `distSha512` for `verify-assets` and removes
stale dist files outside the lock.

`@taptap/maker-mcp@1.0.1` ships a formatted-header/single-line-body `maker.js` whose Canvas/UI
template media is downloaded on demand instead of embedded. Missing push-policy anchors fail the
sync. Tarballs are pinned to the official npm registry.

The generated `dist/` directory is intentionally ignored by Git and must be restored before
packaging via `sync:vendor`. CI and Electron `prebuild` run the sync explicitly.
