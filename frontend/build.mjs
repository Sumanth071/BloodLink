import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');
const assetsDir = path.join(distDir, 'assets');
const watch = process.argv.includes('--watch');

fs.mkdirSync(assetsDir, { recursive: true });

const htmlTemplate = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const builtHtml = htmlTemplate.replace(
  '<script type="module" src="/src/main.jsx"></script>',
  '<link rel="stylesheet" href="/assets/main.css" />\n    <script type="module" src="/assets/main.js"></script>'
);
fs.writeFileSync(path.join(distDir, 'index.html'), builtHtml, 'utf8');

const buildOptions = {
  entryPoints: [path.join(__dirname, 'src', 'main.jsx')],
  bundle: true,
  minify: !watch,
  sourcemap: watch,
  format: 'esm',
  jsx: 'automatic',
  outfile: path.join(assetsDir, 'main.js'),
  define: {
    'process.env.NODE_ENV': watch ? '"development"' : '"production"',
  },
  loader: {
    '.js': 'jsx',
    '.jsx': 'jsx',
    '.css': 'css',
  },
};

if (watch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('BloodLink frontend watching & rebuilding into dist/...');
} else {
  await esbuild.build(buildOptions);
  console.log('BloodLink frontend built cleanly into frontend/dist/');
}
