/**
 * 账号密码：PBKDF2-SHA256（10 万次迭代）+ 16 字节随机盐（Web Crypto，Workers 原生）。
 * 只保存派生哈希与盐，不保存 / 不记录明文密码；旧式令牌存档没有这两个字段。
 */
const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

export type PasswordDigest = { salt: string; hash: string };

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

/** 生成随机盐并派生密码哈希（首次注册 / 设置密码时调用）。 */
export async function hashPassword(password: string): Promise<PasswordDigest> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt);
  return { salt: toHex(salt), hash: toHex(hash) };
}

/** 常数时间比较；格式异常 / 派生失败一律视为不匹配。 */
export async function verifyPassword(password: string, salt: string, expectedHash: string): Promise<boolean> {
  const saltBytes = fromHex(salt);
  const expected = fromHex(expectedHash);
  if (!saltBytes || !expected || expected.length !== HASH_BITS / 8) return false;
  try {
    const actual = await derive(password, saltBytes);
    let diff = 0;
    for (let i = 0; i < actual.length; i += 1) diff |= (actual[i] ?? 0) ^ (expected[i] ?? 0);
    return diff === 0;
  } catch {
    return false;
  }
}
