import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import {existsSync} from 'node:fs';

import {skyline} from './skyline.mjs';

const root = new URL('../', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');
const assets = {
  skyline:skyline(),
  css: await read('public/style.css'),
  js: await read('public/app.js'),
};
const registry = JSON.parse(await read('data/sources.json'));
const seed = JSON.parse(await read('data/seed.json'));
const prefix = `const ASSETS = ${JSON.stringify(assets)};\nconst SOURCES = ${JSON.stringify(registry)};\nconst SEED = ${JSON.stringify(seed)};\n`;
const modules = await Promise.all(['src/india-boards.mjs', 'src/markets.mjs', 'src/ingestion.mjs', 'src/tracker.mjs', 'src/views.mjs', 'src/worker.mjs'].map(read));
await mkdir(new URL('dist/server/', root), { recursive: true });
await writeFile(new URL('dist/server/index.js', root), prefix + modules.join('\n'));
// A standalone Cloudflare build needs no local Sites project metadata.
const siteConfig=new URL('.openai/hosting.json',root);
if(existsSync(siteConfig)) {
  await mkdir(new URL('dist/.openai/', root), { recursive: true });
  await copyFile(siteConfig, new URL('dist/.openai/hosting.json', root));
}
console.log(`Built ShieldRoles with ${registry.length} source entries and ${seed.length} indexed job links.`);
