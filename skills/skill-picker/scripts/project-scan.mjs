#!/usr/bin/env node
// skill-picker / project-scan.mjs
//
// Read-only snapshot of a project so skills can be matched to it. Node built-ins only (Node 18+), no network.
// Reads: package.json, requirements.txt / pyproject.toml (dependency NAMES only), folder and file names.
// Never opens .env files or anything that looks like a credential; those are only reported as "present".
//
//   node project-scan.mjs [dir]      (default: current directory)
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : process.cwd());
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', '.svelte-kit', '.turbo', '.cache', 'coverage', '.venv', 'venv', 'env', '__pycache__', 'target', '.vercel', '.output', 'vendor']);

// eslint-disable-next-line no-control-regex
const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤﻿]/g, ' ');
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch { return null; } };
const readText = (p) => { try { return fs.readFileSync(p, 'utf8').replace(/^﻿/, ''); } catch { return null; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

if (!isDir(root)) { console.log(`PROJECT SCAN: ${clean(root)} is not a folder`); process.exit(0); }

let top = [];
try { top = fs.readdirSync(root, { withFileTypes: true }); } catch { /* unreadable */ }
const topNames = top.map((d) => d.name);
const has = (...names) => names.filter((n) => topNames.includes(n));

console.log(`PROJECT SCAN: ${clean(root)}`);

// ---- JavaScript / TypeScript stack from package.json ------------------------------------------
const pkg = readJson(path.join(root, 'package.json'));
const SIGNALS = {
  frameworks: ['next', 'nuxt', 'react', 'react-dom', 'vue', 'svelte', '@sveltejs/kit', 'astro', '@remix-run/react', 'solid-js', '@angular/core', 'vite', 'expo', 'react-native', 'electron', 'express', 'fastify', 'hono', '@nestjs/core'],
  styling: ['tailwindcss', 'styled-components', '@emotion/react', 'sass', '@radix-ui/react-slot', 'class-variance-authority'],
  motion3d: ['gsap', '@gsap/react', 'framer-motion', 'motion', 'three', '@react-three/fiber', '@react-three/drei', 'lenis', 'lottie-web', '@lottiefiles/dotlottie-react', 'animejs'],
  data: ['@supabase/supabase-js', 'prisma', '@prisma/client', 'drizzle-orm', 'mongoose', 'pg', 'firebase', 'stripe', 'next-auth', '@clerk/nextjs', 'zod', '@tanstack/react-query', '@trpc/server'],
  quality: ['typescript', 'eslint', 'prettier', 'vitest', 'jest', '@playwright/test', 'playwright', 'cypress', '@testing-library/react', 'storybook'],
};
if (pkg && typeof pkg === 'object') {
  const deps = Object.assign({}, pkg.dependencies, pkg.devDependencies);
  console.log(`\npackage.json: ${clean(pkg.name || '(unnamed)')}${pkg.version ? ' v' + clean(pkg.version) : ''}${pkg.type ? ' type=' + clean(pkg.type) : ''}`);
  for (const [group, list] of Object.entries(SIGNALS)) {
    const found = list.filter((d) => deps[d]).map((d) => `${d}@${clean(String(deps[d]).replace(/^[\^~]/, ''))}`);
    if (found.length) console.log(`  ${group}: ${found.join(', ')}`);
  }
  const scripts = Object.keys(pkg.scripts || {});
  if (scripts.length) console.log(`  scripts: ${scripts.slice(0, 15).map(clean).join(', ')}`);
  const devCmd = String((pkg.scripts || {}).dev || (pkg.scripts || {}).start || '');
  const portM = /(?:--port|-p)[ =](\d{2,5})/.exec(devCmd);
  const guess = portM ? portM[1] : deps.next ? '3000' : deps.vite ? '5173' : deps.astro ? '4321' : deps.nuxt ? '3000' : '';
  if (guess) console.log(`  likely dev URL (hint only, not verified running): http://localhost:${guess}`);
  console.log(`  deps total: ${Object.keys(deps).length}`);
}

// ---- Python stack (dependency names only) ------------------------------------------------------
const PY = ['flask', 'django', 'fastapi', 'starlette', 'sqlalchemy', 'alembic', 'celery', 'pydantic', 'pytest', 'numpy', 'pandas', 'scikit-learn', 'torch', 'tensorflow', 'transformers', 'langchain', 'streamlit', 'gradio', 'requests', 'httpx', 'beautifulsoup4', 'playwright', 'selenium', 'openai', 'anthropic'];
const pyNames = new Set();
const req = readText(path.join(root, 'requirements.txt'));
if (req) for (const line of req.split(/\r?\n/)) { const m = /^\s*([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(line.replace(/#.*/, '')); if (m) pyNames.add(m[1].toLowerCase().replace(/_/g, '-')); }
const pyproject = readText(path.join(root, 'pyproject.toml'));
if (pyproject) for (const m of pyproject.matchAll(/["']([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:[<>=~!\[;,"']|$)/g)) pyNames.add(m[1].toLowerCase().replace(/_/g, '-'));
const pyFound = PY.filter((p) => pyNames.has(p));
if (pyFound.length) console.log(`\npython: ${pyFound.join(', ')}`);

// ---- other ecosystems --------------------------------------------------------------------------
const manifests = has('requirements.txt', 'pyproject.toml', 'Pipfile', 'go.mod', 'Cargo.toml', 'composer.json', 'Gemfile', 'pom.xml', 'build.gradle', 'build.gradle.kts', 'pubspec.yaml', 'Package.swift', 'mix.exs');
if (manifests.length) console.log(`\nother manifests: ${manifests.join(', ')}`);
const lock = has('pnpm-lock.yaml', 'yarn.lock', 'package-lock.json', 'bun.lockb', 'bun.lock', 'uv.lock', 'poetry.lock');
if (lock.length) console.log(`lockfile: ${lock.join(', ')}`);

// ---- project signals ---------------------------------------------------------------------------
const sig = [];
const add = (label, cond) => { if (cond) sig.push(label); };
add('git repo', exists(path.join(root, '.git')));
add('CLAUDE.md', exists(path.join(root, 'CLAUDE.md')));
add('AGENTS.md', exists(path.join(root, 'AGENTS.md')));
add('.claude/ (project skills/settings)', isDir(path.join(root, '.claude')));
add('CI (.github/workflows)', isDir(path.join(root, '.github', 'workflows')));
add('Vercel config', exists(path.join(root, 'vercel.json')) || isDir(path.join(root, '.vercel')));
add('Docker', has('Dockerfile', 'docker-compose.yml', 'compose.yaml').length > 0);
add('Tailwind config', has('tailwind.config.js', 'tailwind.config.ts', 'tailwind.config.mjs', 'tailwind.config.cjs').length > 0);
add('shadcn (components.json)', exists(path.join(root, 'components.json')));
add('env file present (contents NOT read)', topNames.some((n) => n === '.env' || n.startsWith('.env.')));
add('Supabase folder', isDir(path.join(root, 'supabase')));
add('Prisma folder', isDir(path.join(root, 'prisma')));
add('DB migrations', isDir(path.join(root, 'migrations')) || isDir(path.join(root, 'alembic')) || exists(path.join(root, 'alembic.ini')));
add('tests folder', ['test', 'tests', '__tests__', 'e2e', 'cypress'].some((d) => isDir(path.join(root, d))));
add('DESIGN.md / design tokens', has('DESIGN.md', 'design-tokens.json', 'tokens.json').length > 0);
if (sig.length) console.log(`\nsignals: ${sig.join('; ')}`);

// ---- shallow file census (depth 3, capped) -----------------------------------------------------
const counts = {};
let scanned = 0;
const CAP = 4000;
function walk(dir, depth) {
  if (depth > 3 || scanned > CAP) return;
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (scanned > CAP) return;
    if (e.isDirectory()) { if (!SKIP.has(e.name) && !e.name.startsWith('.')) walk(path.join(dir, e.name), depth + 1); continue; }
    scanned++;
    const ext = path.extname(e.name).toLowerCase().replace('.', '') || '(none)';
    counts[ext] = (counts[ext] || 0) + 1;
  }
}
walk(root, 0);
const interesting = ['tsx', 'jsx', 'ts', 'js', 'vue', 'svelte', 'astro', 'html', 'css', 'scss', 'py', 'go', 'rs', 'php', 'rb', 'swift', 'kt', 'dart', 'sql', 'md', 'png', 'jpg', 'webp', 'svg', 'mp4', 'glb', 'gltf'];
const census = interesting.filter((x) => counts[x]).map((x) => `${x}:${counts[x]}`);
if (census.length) console.log(`file census (depth<=3${scanned > CAP ? ', capped' : ''}): ${census.join(' ')}`);

// ---- layout ------------------------------------------------------------------------------------
const shown = top.filter((d) => !SKIP.has(d.name) && !(d.name.startsWith('.') && !['.github', '.claude'].includes(d.name))).slice(0, 40);
console.log(`\ntop level: ${shown.map((d) => clean(d.name) + (d.isDirectory() ? '/' : '')).join('  ')}`);
for (const d of ['src', 'app', 'pages', 'components', 'public', 'static', 'templates', 'styles', 'lib']) {
  const p = path.join(root, d);
  if (isDir(p)) { try { console.log(`  ${d}/: ${fs.readdirSync(p).slice(0, 12).map(clean).join(', ')}`); } catch { /* unreadable */ } }
}
