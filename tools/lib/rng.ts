/**
 * 固定种子的伪随机数（mulberry32）：素材脚本可复现。
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** [0, 1) */
  random(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** [start, stop) 整数 */
  randrange(start: number, stop?: number): number {
    let a = start;
    let b = stop;
    if (b === undefined) {
      b = a;
      a = 0;
    }
    return a + Math.floor(this.random() * (b - a));
  }

  choice<T>(list: readonly T[]): T {
    const item = list[Math.floor(this.random() * list.length)];
    if (item === undefined) throw new Error('choice on empty list');
    return item;
  }

  uniform(a: number, b: number): number {
    return a + (b - a) * this.random();
  }
}
