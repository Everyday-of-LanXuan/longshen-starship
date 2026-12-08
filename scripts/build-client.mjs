#!/usr/bin/env node
/**
 * 编译前端 TS → public/js。
 * protocol.ts 只含类型，编译出的空模块无人引用，这里顺手删掉。
 */
import { execFileSync } from 'node:child_process';
import { rmSync, existsSync } from 'node:fs';

execFileSync('tsc', ['-p', 'tsconfig.client.json'], { stdio: 'inherit' });

const empty = 'public/js/src/protocol.js';
if (existsSync(empty)) rmSync(empty);
