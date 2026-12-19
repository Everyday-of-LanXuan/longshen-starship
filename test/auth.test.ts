/**
 * 账号密码：PBKDF2-SHA256 派生与常数时间验证（只依赖 Web Crypto，不依赖 DOM）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { hashPassword, verifyPassword } from '../src/server/auth.ts';

test('密码哈希：随机盐 PBKDF2，可验证且不存明文', async () => {
  const first = await hashPassword('douluo-123');
  assert.match(first.salt, /^[0-9a-f]{32}$/);
  assert.match(first.hash, /^[0-9a-f]{64}$/);
  assert.equal(first.hash.includes('douluo'), false);
  assert.equal(await verifyPassword('douluo-123', first.salt, first.hash), true);
  assert.equal(await verifyPassword('douluo-124', first.salt, first.hash), false);

  // 同一密码两次哈希 → 盐不同 → 哈希也不同
  const second = await hashPassword('douluo-123');
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.equal(await verifyPassword('douluo-123', second.salt, second.hash), true);
});

test('密码验证：坏格式 / 坏哈希一律返回 false（不抛异常）', async () => {
  assert.equal(await verifyPassword('x', 'zz', '00'), false);
  assert.equal(await verifyPassword('x', '', ''), false);
  assert.equal(await verifyPassword('x', '00'.repeat(16), '00'.repeat(32)), false);
  assert.equal(await verifyPassword('x', 'abcd', '00'.repeat(32)), false);
});
