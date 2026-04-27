export class SeededRandom {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
  }

  next() {
    let x = this.state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return (x >>> 0) / 0xFFFFFFFF;
  }

  nextInt(min, max) {
    return Math.floor(this.next() * (max - min)) + min;
  }

  nextRange(min, max) {
    return this.next() * (max - min) + min;
  }

  pick(arr) {
    return arr[this.nextInt(0, arr.length)];
  }
}
