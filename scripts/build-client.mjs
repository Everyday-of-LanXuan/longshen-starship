/**
 * 编译前端 TS → public/js/client/main.js。
 *
 * 浏览器没有打包器：用 esbuild 把 `src/client/main.ts` 连同 zod 契约一起打成
 * 一个原生 ESM 文件。产物只有 `public/js/client/main.js`，index.html 的
 * `<script type="module" src="/js/client/main.js">` 不需要改。
 */
import { build } from 'esbuild';

await build({
  entryPoints: ['src/client/main.ts'],
  outfile: 'public/js/client/main.js',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  sourcemap: false,
  logLevel: 'info',
});
