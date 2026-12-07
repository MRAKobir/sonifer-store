import * as esbuild from 'esbuild';
import fs from 'fs';
const V = Date.now().toString(36);
fs.rmSync('dist', { recursive: true, force: true }); fs.mkdirSync('dist');
await esbuild.build({ entryPoints: { app: 'src/main.js' }, bundle: true, splitting: true, format: 'esm', minify: true, outdir: 'dist', chunkNames: 'chunk-[hash]', target: ['es2020'], legalComments: 'none' });
await esbuild.build({ entryPoints: { app: 'src/styles.css' }, bundle: true, minify: true, outdir: 'dist', loader: { '.woff2': 'file', '.woff': 'file' }, assetNames: 'font-[hash]', external: [] });
for (const f of fs.readdirSync('public')) {
  let c = fs.readFileSync('public/' + f);
  if (/\.(html|js)$/.test(f)) c = c.toString().replaceAll('__V__', V);
  fs.writeFileSync('dist/' + f, c);
}
console.log('built', V);
