import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const version = JSON.parse(await readFile(path.join(root, 'node_modules/nanoharness/package.json'), 'utf8')).version;
const license = (await readFile(path.join(root, 'node_modules/nanoharness/LICENSE'), 'utf8')).trim();

await build({
  entryPoints: [path.join(root, 'app/js/agent-entry.js')],
  outfile: path.join(root, 'app/vendor/nanoharness.bundle.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: false,
  legalComments: 'inline',
  banner: {
    js: `/*! Generated from nanoharness@${version} by scripts/build-agent.mjs. Do not edit by hand; run "npm run agent:build".\n${license.split('\n').map((line) => ` * ${line}`).join('\n')}\n */`,
  },
});

console.log(`Built app/vendor/nanoharness.bundle.js from nanoharness@${version} (${pkg.name} ${pkg.version})`);