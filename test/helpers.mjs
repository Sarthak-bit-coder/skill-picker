import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SCRIPTS = path.join(here, '..', 'skills', 'skill-picker', 'scripts');

export function tmp(prefix = 'skill-picker-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

export function skill(dir, name, description, extra = '') {
  write(path.join(dir, name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${description}\n${extra}---\n\n# ${name}\n`);
}

// Runs a script with an isolated HOME and CLAUDE_CONFIG_DIR so a real setup is never read.
export function run(script, args, { home, config, cwd } = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: config };
  const r = spawnSync(process.execPath, [path.join(SCRIPTS, script), ...args], { env, cwd: cwd || home, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
