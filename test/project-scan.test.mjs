import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmp, write, run } from './helpers.mjs';

const scan = (dir) => run('project-scan.mjs', [dir], { home: tmp(), config: tmp(), cwd: fs.existsSync(dir) ? dir : undefined });

test('detects a JS/TS stack, motion libraries and a dev URL hint', () => {
  const dir = tmp();
  write(path.join(dir, 'package.json'), JSON.stringify({
    name: 'demo', version: '1.2.3',
    scripts: { dev: 'vite --port 5199', build: 'vite build' },
    dependencies: { react: '^18.3.0', gsap: '^3.12.0' },
    devDependencies: { vite: '^5.0.0', tailwindcss: '^3.4.0', typescript: '^5.5.0' },
  }));
  write(path.join(dir, 'src', 'App.tsx'), '');
  const out = scan(dir).out;
  assert.match(out, /frameworks: react@18\.3\.0, vite@5\.0\.0/);
  assert.match(out, /motion3d: gsap@3\.12\.0/);
  assert.match(out, /styling: tailwindcss@3\.4\.0/);
  assert.match(out, /http:\/\/localhost:5199/);
});

test('detects Python frameworks from requirements.txt (names only)', () => {
  const dir = tmp();
  write(path.join(dir, 'requirements.txt'), 'Flask==3.0.0\nSQLAlchemy>=2.0 # orm\nalembic\n# comment\nrequests\n');
  const out = scan(dir).out;
  assert.match(out, /python: flask, sqlalchemy, alembic, requests/);
});

test('never prints the contents of .env files', () => {
  const dir = tmp();
  write(path.join(dir, '.env'), 'API_KEY=super-secret-value-123\n');
  write(path.join(dir, '.env.local'), 'TOKEN=another-secret-456\n');
  const out = scan(dir).out;
  assert.match(out, /env file present \(contents NOT read\)/);
  assert.ok(!out.includes('super-secret-value-123'));
  assert.ok(!out.includes('another-secret-456'));
});

test('ignores node_modules in the file census', () => {
  const dir = tmp();
  write(path.join(dir, 'package.json'), '{}');
  write(path.join(dir, 'index.html'), '');
  for (let i = 0; i < 20; i++) write(path.join(dir, 'node_modules', 'x', `f${i}.js`), '');
  const out = scan(dir).out;
  assert.match(out, /html:1/);
  assert.ok(!/js:\d+/.test(out), 'node_modules files are not counted');
});

test('handles an empty folder and a missing folder without crashing', () => {
  const empty = tmp();
  assert.equal(scan(empty).code, 0);
  const missing = path.join(empty, 'does-not-exist');
  const r = scan(missing);
  assert.equal(r.code, 0);
  assert.match(r.out, /is not a folder/);
});

test('survives malformed package.json', () => {
  const dir = tmp();
  write(path.join(dir, 'package.json'), '{ not json');
  const r = scan(dir);
  assert.equal(r.code, 0);
  assert.match(r.out, /PROJECT SCAN/);
});

test('flags framework signals like CI, tests and migrations', () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tests'));
  write(path.join(dir, 'alembic.ini'), '');
  const out = scan(dir).out;
  assert.match(out, /CI \(\.github\/workflows\)/);
  assert.match(out, /tests folder/);
  assert.match(out, /DB migrations/);
});
