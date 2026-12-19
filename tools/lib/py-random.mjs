/**
 * 与 Python `random` 模块（CPython 3.12）一致的伪随机数生成器（MT19937 + init_by_array）。
 * 仅用于需要与原 Python 生成脚本保持逐像素一致的素材脚本：固定 seed 可复现。
 */
const N = 624;
const M = 397;
const MATRIX_A = 0x9908b0df;
const UPPER_MASK = 0x80000000;
const LOWER_MASK = 0x7fffffff;

export class PyRandom {
  constructor(seed) {
    this.mt = new Uint32Array(N);
    this.mti = N + 1;
    this.seed(seed);
  }

  seed(n) {
    let a = Math.abs(Math.trunc(n));
    const key = [];
    while (a > 0) {
      key.push(a >>> 0);
      a = Math.floor(a / 0x100000000);
    }
    if (key.length === 0) key.push(0);
    this._initByArray(key);
  }

  _initGenrand(s) {
    this.mt[0] = s >>> 0;
    for (let i = 1; i < N; i += 1) {
      const prev = this.mt[i - 1];
      this.mt[i] = (Math.imul(1812433253, prev ^ (prev >>> 30)) + i) >>> 0;
    }
  }

  _initByArray(key) {
    this._initGenrand(19650218);
    let i = 1;
    let j = 0;
    let k = Math.max(N, key.length);
    for (; k > 0; k -= 1) {
      const prev = this.mt[i - 1];
      this.mt[i] = ((this.mt[i] ^ Math.imul(prev ^ (prev >>> 30), 1664525)) + key[j] + j) >>> 0;
      i += 1;
      j += 1;
      if (i >= N) {
        this.mt[0] = this.mt[N - 1];
        i = 1;
      }
      if (j >= key.length) j = 0;
    }
    for (k = N - 1; k > 0; k -= 1) {
      const prev = this.mt[i - 1];
      this.mt[i] = ((this.mt[i] ^ Math.imul(prev ^ (prev >>> 30), 1566083941)) - i) >>> 0;
      i += 1;
      if (i >= N) {
        this.mt[0] = this.mt[N - 1];
        i = 1;
      }
    }
    this.mt[0] = 0x80000000;
  }

  _genrandUint32() {
    if (this.mti >= N) {
      for (let kk = 0; kk < N - M; kk += 1) {
        const y = (this.mt[kk] & UPPER_MASK) | (this.mt[kk + 1] & LOWER_MASK);
        this.mt[kk] = this.mt[kk + M] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0);
      }
      for (let kk = N - M; kk < N - 1; kk += 1) {
        const y = (this.mt[kk] & UPPER_MASK) | (this.mt[kk + 1] & LOWER_MASK);
        this.mt[kk] = this.mt[kk + (M - N)] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0);
      }
      const y = (this.mt[N - 1] & UPPER_MASK) | (this.mt[0] & LOWER_MASK);
      this.mt[N - 1] = this.mt[M - 1] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0);
      this.mti = 0;
    }
    let y = this.mt[this.mti];
    this.mti += 1;
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  random() {
    const a = this._genrandUint32() >>> 5;
    const b = this._genrandUint32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  }

  getrandbits(k) {
    if (k <= 0) return 0;
    if (k <= 32) return this._genrandUint32() >>> (32 - k);
    // 多字拼接（小端）
    let result = 0;
    let shift = 0;
    let remaining = k;
    while (remaining > 0) {
      const r = this._genrandUint32();
      result += r * 2 ** shift;
      shift += 32;
      remaining -= 32;
    }
    return result % 2 ** k;
  }

  _randbelow(n) {
    const k = n.toString(2).length;
    let r = this.getrandbits(k);
    while (r >= n) r = this.getrandbits(k);
    return r;
  }

  randrange(start, stop, step = 1) {
    if (stop === undefined) {
      stop = start;
      start = 0;
    }
    const width = stop - start;
    if (step === 1) return start + this._randbelow(width);
    const n = Math.ceil(width / step);
    return start + this._randbelow(n) * step;
  }

  randint(a, b) {
    return this.randrange(a, b + 1);
  }

  choice(seq) {
    return seq[this._randbelow(seq.length)];
  }

  uniform(a, b) {
    return a + (b - a) * this.random();
  }
}
