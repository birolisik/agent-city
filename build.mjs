// Bundles src/ into dist/. Only needed if you change the source: npm ci --ignore-scripts && npm run build
import { rolldown } from 'rolldown';
import fs from 'node:fs';

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist');
const b = await rolldown({ input: 'src/main.js', platform: 'browser' });
await b.write({ file: 'dist/app.js', format: 'esm', minify: true });
await b.close();
fs.copyFileSync('src/style.css', 'dist/style.css');
fs.copyFileSync('src/index.html', 'dist/index.html');
console.log('dist ready:', fs.readdirSync('dist').join(', '));
