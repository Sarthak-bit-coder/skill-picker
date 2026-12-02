# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-02

### Added
- `/skill-picker`: manual-only skill that scans installed skills, inspects the project (and optionally the live
  site), recommends 3 to 6 skills, and waits for approval before using any.
- `inventory.mjs`: read-only skill inventory across user skills, enabled plugins, claude.ai-synced plugins and
  project skills, with word-prefix `--filter`, `--limit`, `--names`, `--json`, and tags for hooks, scripts,
  manual-only and overlaps. Honours `CLAUDE_CONFIG_DIR`; de-duplicates symlinked skills.
- `project-scan.mjs`: read-only project snapshot for JavaScript/TypeScript and Python stacks. Never opens `.env`.
- Plugin and marketplace manifests, MIT license, cross-platform CI, and a test suite.
