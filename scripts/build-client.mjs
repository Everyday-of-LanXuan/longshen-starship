import { build } from 'esbuild';

await build({
  entryPoints: ['src/client/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outfile: 'public/js/client/main.js',
  minify: true,
  sourcemap: false,
  logLevel: 'info',
});
