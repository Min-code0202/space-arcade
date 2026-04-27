// 순수 Web Audio API 기반 SFX 생성기 — 외부 에셋/디펜던시 0.
// sfxr 식의 8-bit 게임잼 미감을 OscillatorNode + 짧은 envelope으로 구현.
//
// 사용:
//   const sm = new SoundManager();
//   sm.unlock();         // 첫 user gesture에서 호출 (브라우저 autoplay 정책)
//   sm.play('jump');
//   sm.setVolume(0.6);
//   sm.toggleMute();

const SFX = {
  jump: {
    // 짧은 상승 chirp — 점프 임펄스
    type: 'tone',
    wave: 'square',
    freqStart: 220,
    freqEnd:   440,
    duration:  0.10,
    volume:    0.35,
    sweep:     'exp',
  },
  coin: {
    // 2음 아르페지오 — 클래식 동전 픽업
    type: 'sequence',
    wave: 'sine',
    notes: [
      { freq: 880, duration: 0.05, volume: 0.30 },
      { freq: 1320, duration: 0.08, volume: 0.30 },
    ],
  },
  hit: {
    // 노이즈 버스트 — 피격
    type: 'noise',
    duration: 0.18,
    volume:   0.40,
    filter:   { type: 'lowpass', freq: 800 },
  },
  milestone: {
    // 4음 상승 아르페지오 — 콤보 마일스톤
    type: 'sequence',
    wave: 'square',
    notes: [
      { freq: 523,  duration: 0.07, volume: 0.32 }, // C5
      { freq: 659,  duration: 0.07, volume: 0.32 }, // E5
      { freq: 784,  duration: 0.07, volume: 0.32 }, // G5
      { freq: 1047, duration: 0.14, volume: 0.40 }, // C6
    ],
  },
  phase_transition: {
    // 긴 sweep up — 페이즈 전환 무드 시프트
    type: 'tone',
    wave: 'sawtooth',
    freqStart: 180,
    freqEnd:   720,
    duration:  0.50,
    volume:    0.28,
    sweep:     'exp',
  },
  clear: {
    // 트라이엄프 팡파레 — 클리어 5음
    type: 'sequence',
    wave: 'triangle',
    notes: [
      { freq: 523,  duration: 0.10, volume: 0.40 }, // C5
      { freq: 659,  duration: 0.10, volume: 0.40 }, // E5
      { freq: 784,  duration: 0.10, volume: 0.40 }, // G5
      { freq: 1047, duration: 0.10, volume: 0.45 }, // C6
      { freq: 1319, duration: 0.20, volume: 0.50 }, // E6
    ],
  },
};

export class SoundManager {
  constructor() {
    this.ctx     = null;
    this.master  = null;
    this.muted   = false;
    this.volume  = 0.7;
    this._noiseBuf = null;
  }

  /** user gesture 안에서 호출 — 브라우저 autoplay 정책 우회 */
  unlock() {
    if (this.ctx) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this._noiseBuf = this._buildNoiseBuffer(0.5);
    } catch (e) {
      console.warn('[SoundManager] AudioContext unavailable', e);
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && !this.muted) this.master.gain.value = this.volume;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    return this.muted;
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    const def = SFX[name];
    if (!def) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    if (def.type === 'tone')      this._playTone(def);
    else if (def.type === 'sequence') this._playSequence(def);
    else if (def.type === 'noise')    this._playNoise(def);
  }

  // ─────────── 내부 ───────────

  _playTone(def) {
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = def.wave;
    osc.frequency.setValueAtTime(def.freqStart, t0);
    if (def.sweep === 'exp') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, def.freqEnd), t0 + def.duration);
    } else {
      osc.frequency.linearRampToValueAtTime(def.freqEnd, t0 + def.duration);
    }
    this._envelope(gain.gain, t0, def.duration, def.volume);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + def.duration + 0.02);
  }

  _playSequence(def) {
    let t = this.ctx.currentTime;
    for (const note of def.notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = def.wave;
      osc.frequency.setValueAtTime(note.freq, t);
      this._envelope(gain.gain, t, note.duration, note.volume);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + note.duration + 0.02);
      t += note.duration;
    }
  }

  _playNoise(def) {
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const gain = this.ctx.createGain();
    this._envelope(gain.gain, t0, def.duration, def.volume);

    let last = gain;
    if (def.filter) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = def.filter.type;
      filter.frequency.value = def.filter.freq;
      gain.connect(filter);
      last = filter;
    }
    src.connect(gain);
    last.connect(this.master);
    src.start(t0);
    src.stop(t0 + def.duration + 0.02);
  }

  /** ADSR 단순화: 5ms attack + linear decay to 0 */
  _envelope(param, t0, duration, peak) {
    const attack = Math.min(0.005, duration * 0.1);
    param.setValueAtTime(0, t0);
    param.linearRampToValueAtTime(peak, t0 + attack);
    param.linearRampToValueAtTime(0, t0 + duration);
  }

  _buildNoiseBuffer(seconds) {
    const sampleRate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.floor(sampleRate * seconds), sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
}
