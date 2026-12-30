# Third-party notices

This official plugin redistributes the following locked TapTap runtime artifact:

- `@taptap/maker-mcp` 1.0.1 (`vendor/instant-games-open-mcp/dist/maker.js`)

The upstream package metadata, source locations, npm integrity values and per-file SHA-512
digests are recorded in `vendor/instant-games-open-mcp/upstream-lock.json`. The upstream MIT
license is included at `vendor/instant-games-open-mcp/LICENSE`, and the bundled `three` /
`yoga-layout` notices are included at `vendor/instant-games-open-mcp/THIRD_PARTY_NOTICES.md`.

The legacy `@taptap/maker` and `@taptap/instant-games-open-mcp` artifacts are no longer
redistributed; the upstream `taptap/instant-games-open-mcp` repository is retired and Maker MCP
is published from `taptap/maker-mcp` as `@taptap/maker-mcp`.

The Rust runtimes' dependency versions and checksums are pinned by `native/core/Cargo.lock` and
`native/threejs-to-taptapmaker/Cargo.lock`. The transcription runtime uses the MIT-licensed Rust
`image`, `serde` and `serde_json` crates recorded in that lockfile.
