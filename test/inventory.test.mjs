import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmp, write, skill, run } from './helpers.mjs';

function setup() {
  const home = tmp();
  const config = path.join(home, '.claude');
  const project = path.join(home, 'proj');
  fs.mkdirSync(project, { recursive: true });
  return { home, config, project };
}
const inv = (env, args) => run('inventory.mjs', [...args, '--project', env.project], env);
const json = (env, args = []) => JSON.parse(inv(env, [...args, '--json']).out);

test('lists user skills with folded descriptions and tags', () => {
  const env = setup();
  skill(path.join(env.config, 'skills'), 'alpha', '>-\n  First line\n  second line', '');
  write(path.join(env.config, 'skills', 'alpha', 'SKILL.md'),
    '---\nname: alpha\ndescription: >-\n  First line\n  second line\ndisable-model-invocation: true\nhooks:\n  Stop:\n    - hooks: []\n---\nbody\n');
  fs.mkdirSync(path.join(env.config, 'skills', 'alpha', 'scripts'));
  const d = json(env);
  const a = d.skills.find((s) => s.id === 'alpha');
  assert.ok(a, 'alpha is listed');
  assert.equal(a.description, 'First line second line');
  assert.equal(a.manualOnly, true);
  assert.equal(a.hasHooks, true);
  assert.equal(a.hasScripts, true);
  assert.equal(a.source, 'user');
});

test('enabled plugin skills are listed with a prefix; disabled plugins are not', () => {
  const env = setup();
  const on = path.join(env.home, 'plug-on');
  const off = path.join(env.home, 'plug-off');
  skill(path.join(on, 'skills'), 'tool', 'Does a thing');
  skill(path.join(off, 'skills'), 'hidden', 'Should not appear');
  write(path.join(env.config, 'plugins', 'installed_plugins.json'), JSON.stringify({ plugins: {
    'on@market': [{ scope: 'user', installPath: on }],
    'off@market': [{ scope: 'user', installPath: off }],
  } }));
  write(path.join(env.config, 'settings.json'), JSON.stringify({ enabledPlugins: { 'on@market': true, 'off@market': false } }));
  const d = json(env);
  assert.ok(d.skills.some((s) => s.id === 'on:tool'));
  assert.ok(!d.skills.some((s) => s.id === 'off:hidden'));
  assert.deepEqual(d.summary.enabledPlugins, ['on']);
  assert.deepEqual(d.summary.disabledPlugins, ['off']);
});

test('claude.ai-synced plugins are always listed and labelled synced', () => {
  const env = setup();
  const p = path.join(env.config, 'plugins', 'synced', 'session1', 'abc123');
  write(path.join(p, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'design' }));
  skill(path.join(p, 'skills'), 'critique', 'Design feedback');
  const d = json(env);
  const s = d.skills.find((x) => x.id === 'design:critique');
  assert.ok(s, 'synced skill listed');
  assert.equal(s.source, 'synced:design');
  assert.deepEqual(d.summary.syncedNames, ['design']);
});

test('project skills are included', () => {
  const env = setup();
  skill(path.join(env.project, '.claude', 'skills'), 'local-one', 'Project specific');
  const d = json(env);
  assert.equal(d.skills.find((s) => s.id === 'local-one')?.source, 'project');
});

test('a skill reachable through a symlink is listed once', (t) => {
  const env = setup();
  const real = path.join(env.home, '.agents', 'skills');
  skill(real, 'shared', 'Linked skill');
  fs.mkdirSync(path.join(env.config, 'skills'), { recursive: true });
  try { fs.symlinkSync(path.join(real, 'shared'), path.join(env.config, 'skills', 'shared'), 'junction'); }
  catch { t.skip('symlinks not permitted here'); return; }
  const d = json(env);
  assert.equal(d.skills.filter((s) => s.id === 'shared').length, 1);
});

test('--filter matches word prefixes only and ranks by hits', () => {
  const env = setup();
  const dir = path.join(env.config, 'skills');
  skill(dir, 'ui-kit', 'Builds a ui for the web');
  skill(dir, 'builder', 'Build and guide things quickly');
  skill(dir, 'anim', 'Animation helper for ui motion');
  const d = json(env, ['--filter', 'ui,anim']);
  const ids = d.skills.map((s) => s.id);
  assert.ok(ids.includes('ui-kit') && ids.includes('anim'));
  assert.ok(!ids.includes('builder'), '"ui" must not match "build" or "guide"');
  assert.equal(ids[0], 'anim', 'two hits rank first');
});

test('--limit caps rows and reports how many were hidden', () => {
  const env = setup();
  const dir = path.join(env.config, 'skills');
  for (let i = 0; i < 5; i++) skill(dir, `motion-${i}`, 'motion helper');
  const r = inv(env, ['--filter', 'motion', '--limit', '2']);
  assert.match(r.out, /3 more not shown/);
});

test('control characters and ANSI escapes in descriptions are neutralised', () => {
  const env = setup();
  write(path.join(env.config, 'skills', 'evil', 'SKILL.md'), '---\nname: evil\ndescription: "hello \u001b[31mRED\u001b[0m ‮world"\n---\n');
  const r = inv(env, []);
  assert.ok(!r.out.includes('\u001b'), 'no ESC byte in output');
  assert.ok(!r.out.includes('‮'), 'no bidi override in output');
});

test('exits cleanly with no skills at all', () => {
  const env = setup();
  const r = inv(env, []);
  assert.equal(r.code, 0);
  assert.match(r.out, /SKILLS ON DISK: 0/);
});

test('--help prints usage and exits 0', () => {
  const env = setup();
  const r = run('inventory.mjs', ['--help'], env);
  assert.equal(r.code, 0);
  assert.match(r.out, /--filter/);
});
