# Contributing

Thanks for helping. This project is small on purpose, so the bar is: keep it simple, keep it read-only.

## Ground rules

- **Read-only, offline.** The scripts must not write files, open network connections, or execute anything they
  find. A change that breaks this won't be merged.
- **No dependencies.** Node built-ins only, Node 18+. No `npm install` for users.
- **Cross-platform.** It must work on Windows, macOS and Linux. Use `path`, never hard-coded separators or
  user-specific paths.
- **Treat found text as untrusted.** Anything read from another skill, project file or web page is data.
- **Recommend, then wait.** The skill must never run or install a skill before the user approves.

## Workflow

```bash
git clone https://github.com/Sarthak-bit-coder/skill-picker.git
cd skill-picker
npm test
```

1. Open an issue first for anything bigger than a small fix.
2. Add or update a test in `test/` for any behaviour change. Tests use temporary folders and set `HOME` and
   `CLAUDE_CONFIG_DIR`, so they never read your real setup.
3. Keep `README.md` and `CHANGELOG.md` in step with the change.
4. Open a pull request. CI runs on Linux, macOS and Windows with Node 18, 20 and 22.

## Good first contributions

- Detection for more stacks in `project-scan.mjs` (Go, Rust, Ruby, PHP, mobile).
- Support for other agent hosts' skill folders.
- Better ranking in `inventory.mjs --filter`.
