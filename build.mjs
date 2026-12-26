import { build } from 'esbuild';
const watch = process.argv.includes('--dev');
await build({ entryPoints: ['src/main.js'], bundle: true, outfile: 'game.js', format: 'iife', target: 'es2020', minify: !watch, sourcemap: watch ? 'inline' : false, legalComments: 'none', logLevel: 'info' });
