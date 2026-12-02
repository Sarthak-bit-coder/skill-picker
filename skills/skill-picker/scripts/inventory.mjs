#!/usr/bin/env node
// skill-picker / inventory.mjs
//
// Read-only. Lists the skills available to Claude Code on this machine: user skills, enabled plugin
// skills/commands, claude.ai-synced plugin skills, and project skills. Node built-ins only (Node 18+).
// Never writes files, never opens a network connection, never runs anything it finds.
//
//   node inventory.mjs                    full list, descriptions trimmed
//   node inventory.mjs --names            names only, grouped by source (cheap overview)
//   node inventory.mjs --filter a,b,c     only skills whose name/description has a WORD STARTING with a keyword,
//                                         ranked by number of keyword hits ("anim" hits "animation", "ui" does not hit "build")
//   node inventory.mjs --limit 40         cap the rows printed (default 60 with --filter, unlimited otherwise)
//   node inventory.mjs --desc 220         max description length (default 150)
//   node inventory.mjs --project <dir>    project folder whose .claude/skills and settings are included (default: cwd)
//   node inventory.mjs --json             machine-readable output
//   node inventory.mjs --help
//
// Honours CLAUDE_CONFIG_DIR (defaults to ~/.claude).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const argv = process.argv.slice(2);
const flag = (k) => argv.includes('--' + k);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };

if (flag('help') || flag('h')) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n'));
  process.exit(0);
}

const NAMES_ONLY = flag('names');
const AS_JSON = flag('json');
const MAXD = Math.max(40, parseInt(opt('desc', '150'), 10) || 150);
const KEYWORDS = String(opt('filter', '')).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const LIMIT = parseInt(opt('limit', KEYWORDS.length ? '60' : '0'), 10) || 0; // 0 = unlimited
const PROJECT = path.resolve(String(opt('project', process.cwd())));
const HOME = os.homedir();
const CLAUDE = path.resolve(process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude'));

const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
const readText = (p) => { try { return fs.readFileSync(p, 'utf8').replace(/^﻿/, ''); } catch { return null; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };   // follows symlinks
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };

// Third-party text ends up in the terminal and in the model's context: drop control characters (ANSI escapes etc.).
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤﻿]/g;
const clean = (s) => String(s == null ? '' : s).replace(CONTROL, ' ');
const clip = (s, n) => { s = clean(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// Minimal frontmatter reader: `key: value`, quoted values, folded/literal blocks (>-, |), nested blocks (presence only).
function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text || '');
  if (!m) return {};
  const lines = m[1].split(/\r?\n/);
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    const km = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(lines[i]);
    if (!km) continue;
    const key = km[1];
    let val = km[2].trim();
    if (/^[>|][+-]?$/.test(val)) {
      const parts = [];
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || lines[i + 1] === '')) parts.push(lines[++i].trim());
      val = parts.join(' ').replace(/\s+/g, ' ').trim();
    } else if (val === '') {
      val = '(block)';
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) i++;
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const seenReal = new Set(); // a skill reachable through several symlinks is listed once

function readSkillDir(dir, source, prefix) {
  const out = [];
  if (!isDir(dir)) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir); } catch { return out; }
  for (const name of entries.sort()) {
    const skillDir = path.join(dir, name);
    const file = path.join(skillDir, 'SKILL.md');
    if (!isDir(skillDir) || !isFile(file)) continue;
    const rp = real(skillDir);
    if (seenReal.has(rp)) continue;
    seenReal.add(rp);
    const fm = frontmatter(readText(file) || '');
    out.push({
      id: clean((prefix ? prefix + ':' : '') + (fm.name || name)).trim(),
      base: clean(fm.name || name).trim(),
      source,
      kind: 'skill',
      description: fm.description || '',
      manualOnly: String(fm['disable-model-invocation']).toLowerCase() === 'true',
      hasHooks: Object.prototype.hasOwnProperty.call(fm, 'hooks'),
      hasScripts: isDir(path.join(skillDir, 'scripts')),
      path: file,
    });
  }
  return out;
}

function readCommandDir(dir, source, prefix, seen) {
  const out = [];
  if (!isDir(dir)) return out;
  let entries = [];
  try { entries = fs.readdirSync(dir); } catch { return out; }
  for (const f of entries.sort()) {
    if (!f.endsWith('.md')) continue;
    const base = f.slice(0, -3);
    const id = prefix + ':' + base;
    if (seen.has(id)) continue; // a skill of the same name already covers it
    const fm = frontmatter(readText(path.join(dir, f)) || '');
    out.push({ id: clean(id), base: clean(base), source, kind: 'command', description: fm.description || '', manualOnly: false, hasHooks: false, hasScripts: false, path: path.join(dir, f) });
  }
  return out;
}

// ---- gather -----------------------------------------------------------------------------------
const all = [];

// 1. user skills: ~/.claude/skills and ~/.agents/skills (what `npx skills add` uses). Symlinks are followed.
all.push(...readSkillDir(path.join(CLAUDE, 'skills'), 'user', ''));
all.push(...readSkillDir(path.join(HOME, '.agents', 'skills'), 'user', ''));

// 2. project skills
for (const rel of [path.join('.claude', 'skills'), path.join('.agents', 'skills')]) {
  all.push(...readSkillDir(path.join(PROJECT, rel), 'project', ''));
}

// 3. enabled plugins only (user settings, then project settings; later files win)
const enabledMap = Object.assign({},
  readJson(path.join(CLAUDE, 'settings.json'))?.enabledPlugins,
  readJson(path.join(CLAUDE, 'settings.local.json'))?.enabledPlugins,
  readJson(path.join(PROJECT, '.claude', 'settings.json'))?.enabledPlugins,
  readJson(path.join(PROJECT, '.claude', 'settings.local.json'))?.enabledPlugins);
const installed = readJson(path.join(CLAUDE, 'plugins', 'installed_plugins.json'));
const pluginTable = (installed && (installed.plugins || installed)) || {};
const enabledPlugins = [];
const disabledPlugins = [];
for (const [key, installs] of Object.entries(pluginTable)) {
  const short = key.split('@')[0];
  if (enabledMap[key] !== true) { disabledPlugins.push(short); continue; }
  const list = Array.isArray(installs) ? installs : [installs];
  const root = list.map((x) => x && x.installPath).find((p) => p && isDir(p));
  if (!root) continue;
  enabledPlugins.push(short);
  const skills = readSkillDir(path.join(root, 'skills'), 'plugin:' + short, short);
  all.push(...skills);
  const seen = new Set(skills.map((s) => s.id));
  all.push(...readCommandDir(path.join(root, 'commands'), 'plugin:' + short, short, seen));
}

// 4. claude.ai-synced plugins (<config>/plugins/synced/<session>/<plugin>/skills). Their enabledPlugins flag is
//    unreliable (usable in a session while settings.json says false), so they are always listed and labelled
//    "synced"; the session's own skill list stays the authority on what is usable right now.
const syncedRoot = path.join(CLAUDE, 'plugins', 'synced');
const syncedNames = [];
if (isDir(syncedRoot)) {
  let sessions = [];
  try { sessions = fs.readdirSync(syncedRoot); } catch { sessions = []; }
  for (const sess of sessions) {
    const sessDir = path.join(syncedRoot, sess);
    if (!isDir(sessDir)) continue;
    let plugs = [];
    try { plugs = fs.readdirSync(sessDir); } catch { plugs = []; }
    for (const p of plugs) {
      const pdir = path.join(sessDir, p);
      if (!isDir(path.join(pdir, 'skills'))) continue;
      const meta = readJson(path.join(pdir, '.claude-plugin', 'plugin.json'));
      const pname = clean((meta && meta.name) || p).trim();
      if (enabledPlugins.includes(pname)) continue;                       // already counted above
      if (all.some((s) => s.source === 'synced:' + pname)) continue;      // same plugin synced twice
      syncedNames.push(pname);
      all.push(...readSkillDir(path.join(pdir, 'skills'), 'synced:' + pname, pname));
    }
  }
}

// same base name in different sources = overlap worth flagging
const byBase = new Map();
for (const s of all) { if (!byBase.has(s.base)) byBase.set(s.base, []); byBase.get(s.base).push(s); }
for (const list of byBase.values()) {
  const sources = new Set(list.map((s) => s.source));
  if (list.length > 1 && sources.size > 1) for (const s of list) s.overlaps = list.filter((o) => o !== s).map((o) => o.id);
}

// ---- filter / rank ----------------------------------------------------------------------------
const kwRegexes = KEYWORDS.map((k) => new RegExp('(^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
let rows = all;
if (KEYWORDS.length) {
  rows = all.map((s) => {
    const hay = (s.id + ' ' + s.description).toLowerCase();
    return { s, hits: kwRegexes.reduce((n, re) => n + (re.test(hay) ? 1 : 0), 0) };
  }).filter((x) => x.hits > 0).sort((a, b) => b.hits - a.hits || a.s.id.localeCompare(b.s.id)).map((x) => ({ ...x.s, hits: x.hits }));
}
const matched = rows.length;
if (LIMIT > 0) rows = rows.slice(0, LIMIT);

const summary = {
  total: all.length,
  user: all.filter((s) => s.source === 'user').length,
  project: all.filter((s) => s.source === 'project').length,
  plugin: all.filter((s) => s.source.startsWith('plugin:')).length,
  synced: all.filter((s) => s.source.startsWith('synced:')).length,
  enabledPlugins, syncedNames, disabledPlugins, project_dir: PROJECT,
  matched, shown: rows.length, filter: KEYWORDS,
};

if (AS_JSON) {
  console.log(JSON.stringify({ summary, skills: rows.map((s) => ({ ...s, description: clip(s.description, MAXD) })) }, null, 1));
  process.exit(0);
}

const tags = (s) => [s.manualOnly ? 'manual-only' : '', s.hasHooks ? 'HOOKS' : '', s.hasScripts ? 'scripts' : '', s.kind === 'command' ? 'command' : '', s.overlaps ? 'overlaps:' + s.overlaps.join('|') : ''].filter(Boolean);

console.log(`SKILLS ON DISK: ${summary.total} (user ${summary.user}, project ${summary.project}, plugin ${summary.plugin}, synced ${summary.synced})`);
console.log(`enabled plugins: ${enabledPlugins.join(', ') || 'none'}`);
console.log(`synced (claude.ai) plugins, usable only if the session lists them: ${syncedNames.join(', ') || 'none'}`);
console.log(`disabled plugins (turned off in settings, ignore unless asked): ${disabledPlugins.join(', ') || 'none'}`);
console.log("NOTE: skills built into the app (e.g. code-review, security-review, anthropic-skills:*) are NOT on disk; take those from the session's skill list.");
console.log(`project dir: ${PROJECT}`);
if (KEYWORDS.length) console.log(`filter: ${KEYWORDS.join(', ')} -> ${matched} match(es), best first`);
console.log('');

if (NAMES_ONLY) {
  const groups = new Map();
  for (const s of rows) { if (!groups.has(s.source)) groups.set(s.source, []); groups.get(s.source).push(s.base + (s.hasHooks ? '*' : '')); }
  for (const [src, names] of groups) console.log(`## ${src} (${names.length})\n${names.join(', ')}\n`);
  console.log('(* = has hooks)');
} else if (KEYWORDS.length) {
  for (const s of rows) { const t = tags(s); console.log(`- ${s.id} [${s.source}]${t.length ? ' {' + t.join(', ') + '}' : ''} (${s.hits} hit${s.hits > 1 ? 's' : ''}): ${clip(s.description, MAXD)}`); }
} else {
  let cur = '';
  for (const s of rows) {
    if (s.source !== cur) { cur = s.source; console.log(`\n## ${cur}`); }
    const t = tags(s);
    console.log(`- ${s.id}${t.length ? ' {' + t.join(', ') + '}' : ''}: ${clip(s.description, MAXD)}`);
  }
}
if (matched > rows.length) console.log(`\n... ${matched - rows.length} more not shown (raise with --limit, or narrow --filter)`);
