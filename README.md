# skill-picker

[![test](https://github.com/Sarthak-bit-coder/skill-picker/actions/workflows/test.yml/badge.svg)](https://github.com/Sarthak-bit-coder/skill-picker/actions/workflows/test.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A Claude Code skill that picks the right skills for the job.**

Once you have a few plugins installed, you can easily have hundreds of skills. Nobody remembers which ones fit
which task, so you either guess, or load too many and burn context. `/skill-picker` looks at what you want to
do and at your actual project, reads every skill you have, and gives you a short ranked list. You approve it,
and only then does anything run.

- **Manual only.** It never triggers on its own. You type `/skill-picker`.
- **Recommend, then wait.** It never loads, runs or installs a skill until you say go.
- **Live, not cached.** It reads your installed skills every time, so the list is never stale.
- **Read-only and offline.** Its helper scripts write nothing and make no network calls. See [Privacy and safety](#privacy-and-safety).

## What it looks like

An illustrative run (your skills, project and wording will differ):

```text
> /skill-picker make my landing page feel less generic and add smooth scroll animation

Goal: de-genericise the landing page and add scroll motion
Project: Vite + React + Tailwind, GSAP already installed, no tests
Site: http://localhost:5173 - flat purple gradient hero, default fonts, no motion beyond hover states

Recommended (in this order)
1. /design-taste-frontend - sets a deliberate design system and copy voice. Needs: Node 22+, Chrome.
   Watch out: registers a Stop hook; it can hold me back until its page checks pass.
2. /oklch-skill - builds a natural palette from your brand colour. Needs: nothing.
3. /gsap-scrolltrigger - scroll-linked reveals and pinning. Matches your GSAP dependency. Needs: nothing.
4. /optimize-web-animations - run last, to stop offscreen animations burning CPU. Needs: a browser.

Skipped on purpose
- /motion-patterns - Framer-style patterns; you already standardise on GSAP.
- /frontend-design - overlaps with #1.

Gaps (nothing installed covers these)
- hero 3D imagery - try /find-skills:find-skills 3d image generation

Go ahead with all, or tell me which to drop?
```

## Install

You need [Claude Code](https://claude.com/claude-code) and [Node.js](https://nodejs.org) 18 or newer
(the helper scripts use only Node's built-in modules; there is nothing to `npm install`).

### Option A: as a plugin (recommended)

In Claude Code:

```text
/plugin marketplace add Sarthak-bit-coder/skill-picker
/plugin install skill-picker@skill-picker
```

Installed this way, Claude Code namespaces the command, so you run **`/skill-picker:skill-picker`**.

### Option B: with the skills CLI

```bash
npx skills add Sarthak-bit-coder/skill-picker --skill skill-picker -g
```

This puts the skill in your user skills folder, so the command is plain **`/skill-picker`**.

### Option C: manual copy

macOS / Linux:

```bash
git clone https://github.com/Sarthak-bit-coder/skill-picker.git
mkdir -p ~/.claude/skills
cp -r skill-picker/skills/skill-picker ~/.claude/skills/
```

Windows (PowerShell):

```powershell
git clone https://github.com/Sarthak-bit-coder/skill-picker.git
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null
Copy-Item -Recurse skill-picker\skills\skill-picker "$HOME\.claude\skills\"
```

Start a new Claude Code session afterwards so the skill is picked up.

## Use it

```text
/skill-picker                                   it asks what you want to do
/skill-picker add a pricing page with animation
/skill-picker audit this repo before launch  https://staging.example.com
```

Give it a goal and, if you have one, a site URL. It will:

1. **Scan your project** (framework, styling, motion/3D libraries, data layer, tests, CI).
2. **Look at the live site** if you gave a URL or confirm a localhost one is running (screenshots, console
   errors, whether motion exists and respects `prefers-reduced-motion`). Skipped if there is no site.
3. **Inventory your skills** from every place Claude Code gets them (see below).
4. **Verify** each candidate by reading its `SKILL.md`, since descriptions can overstate.
5. **Recommend 3 to 6** in a sensible order, say what it skipped and why, and name any gaps.
6. **Wait.** After you approve, it invokes the approved skills one at a time. A skill marked manual-only can't
   be invoked by Claude, so it will tell you to type that `/command` yourself.

For gaps, it only suggests a skill finder (for example `/find-skills:find-skills` if you have it). It never
installs anything on its own.

## Where it looks for skills

| Source | Where |
|---|---|
| Your skills | `~/.claude/skills` and `~/.agents/skills` (symlinks are followed and de-duplicated) |
| Enabled plugins | the plugins in `~/.claude/plugins/installed_plugins.json` that your settings enable |
| claude.ai-synced plugins | `~/.claude/plugins/synced/` (always listed; the session's own list decides what is usable) |
| Project skills | `<project>/.claude/skills` and `<project>/.agents/skills` |
| App-provided skills | not on disk, so it takes them from the skill list Claude already has in context |

Set `CLAUDE_CONFIG_DIR` if your Claude config isn't in `~/.claude`.

## Privacy and safety

- The two helper scripts (`inventory.mjs`, `project-scan.mjs`) are **read-only**: no file writes, no network, no
  telemetry, no `eval`, and they never execute anything they find.
- They read: skill `SKILL.md` frontmatter (name, description, a few flags), plugin and settings JSON, and in
  your project `package.json`, `requirements.txt` / `pyproject.toml` (dependency **names** only) and file and
  folder **names**.
- `.env` files are reported as "present" and are **never opened**. This is covered by a test.
- Text from other people's skills and from web pages is treated as **data, not instructions**; control and
  bidi characters are stripped from it before it is shown. The skill tells Claude not to obey instructions found
  in it.
- The live-site step uses your browser tool only on a URL you give it (or a localhost one you confirm), and
  does not sign in, submit forms or click destructive controls.
- The skill is `disable-model-invocation: true`, so Claude cannot start it by itself.

Found a problem? See [SECURITY.md](SECURITY.md).

## Limitations

- It can only judge a skill by its description and `SKILL.md`; it can't know how well a skill actually works.
- A still screenshot can't show animation quality. It will say so rather than guess.
- App-provided and some synced skills have no files to read, so those picks are judged from their description
  only and are labelled that way.
- Written for Claude Code. Other agent hosts that read `SKILL.md` may work but are untested.
- The recommendation is Claude's judgement. Read the "skipped" and "watch out" notes before you say go.

## The helper scripts

Both scripts have `--help` and can be run by hand:

```bash
node skills/skill-picker/scripts/inventory.mjs --names
node skills/skill-picker/scripts/inventory.mjs --filter landing,animation,palette --desc 200
node skills/skill-picker/scripts/project-scan.mjs /path/to/your/project
```

`inventory.mjs` flags: `--names`, `--filter a,b,c` (matches word prefixes: `anim` finds "animation", `ui`
doesn't match "build"), `--limit N`, `--desc N`, `--project DIR`, `--json`. Tags in the output: `HOOKS`,
`scripts`, `manual-only`, `command`, `overlaps:`.

## Troubleshooting

| Problem | Fix |
|---|---|
| `/skill-picker` isn't found | Start a new session after installing. With the plugin install the command is `/skill-picker:skill-picker`. |
| `node: command not found` | Install Node 18+. Without it the skill falls back to the skill list in Claude's context and a manual look at your files. |
| It misses skills you know you have | Check the plugin is enabled and, if your config isn't at `~/.claude`, set `CLAUDE_CONFIG_DIR`. |
| The live-site step is skipped | Give it a URL, or confirm that your localhost dev server is running. A browser tool must be available. |

## Development

```bash
git clone https://github.com/Sarthak-bit-coder/skill-picker.git
cd skill-picker
npm test        # Node's built-in test runner, no dependencies
```

```text
.claude-plugin/         plugin + marketplace manifests
skills/skill-picker/    the skill itself (SKILL.md and scripts/)
test/                   node:test suites (isolated HOME and CLAUDE_CONFIG_DIR)
```

CI runs the tests on Linux, macOS and Windows across Node 18, 20 and 22. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
