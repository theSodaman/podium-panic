import { build } from 'esbuild';
import { createHash } from 'crypto';
import { readFileSync, writeFileSync } from 'fs';
const dev = process.argv.includes('--dev');
await build({ entryPoints: ['src/main.js'], bundle: true, outfile: 'game.js', format: 'iife', target: 'es2020', minify: !dev, sourcemap: dev ? 'inline' : false, legalComments: 'none', logLevel: 'info' });
// cache-bust the bundle so players always get the newest build
const hash = createHash('md5').update(readFileSync('game.js')).digest('hex').slice(0, 10);
writeFileSync('index.html', readFileSync('index.html', 'utf8').replace(/<script src="game\.js[^"]*"><\/script>/, `<script src="game.js?v=${hash}"></script>`));
console.log('build', hash);
