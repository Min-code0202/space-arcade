// 순수 Web Audio API 기반 SFX 생성기 — DASH SoundManager 패턴.
// HEX는 BGM(AudioManager)과 별개로 동작. BGM 위에 살짝 얹히는 미니멀 톤.

const SFX = {
  pass: {
    // 매우 짧은 high-pitched click — 벽 통과 (자주 울려서 절제됨)
    type: 'tone',
    wave: 'sine',
    freqStart: 1400,
    freqEnd:   1400,
    duration:  0.04,
    volume:    0.12,
  },
  close_call: {
    // close-call 보상 — 부드러운 chime 2음
    type: 'sequence',
    wave: 'sine',
    notes: [
      { freq: 1175, duration: 0.06, volume: 0.30 }, // D6
      { freq: 1568, duration: 0.10, volume: 0.30 }, // G6
    ],
  },
  hit: {
    // 노이즈 + low boom — 피격
    type: 'noise',
    duration: 0.20,
    volume:   0.45,
    filter:   { type: 'lowpass', freq: 600 },
  },
  milestone: {
    // 4음 상승 chord — 콤보 마일스톤 (DASH와 다른 키로)
    type: 'sequence',
    wave: 'triangle',
    notes: [
      { freq: 587,  duration: 0.06, volume: 0.32 }, // D5
      { freq: 740,  duration: 0.06, volume: 0.32 }, // F#5
      { freq: 880,  duration: 0.06, volume: 0.32 }, // A5
      { freq: 1175, duration: 0.14, volume: 0.42 }, // D6
    ],
  },
  phase_transition: {
    // 짧은 sweep + reverb-like — 페이즈 점프
    type: 'tone',
    wave: 'sawtooth',
    freqStart: 220,
    freqEnd:   880,
    duration:  0.40,
    volume:    0.25,
    sweep:     'exp',
  },
  clear: {
    // 5음 상승 fanfare — 60초 생존 클리어
    type: 'sequence',
    wave: 'triangle',
    notes: [
      { freq: 587,  duration: 0.10, volume: 0.40 }, // D5
      { freq: 740,  duration: 0.10, volume: 0.40 }, // F#5
      { freq: 880,  duration: 0.10, volume: 0.40 }, // A5
      { freq: 1175, duration: 0.10, volume: 0.45 }, // D6
      { freq: 1480, duration: 0.22, volume: 0.50 }, // F#6
    ],
  },
};

export class SoundManager {
  constructor() {
    this.ctx     = null;
    this.master  = null;
    this.muted   = false;
    this.volume  = 0.6;
    this._noiseBuf = null;
  }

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
      console.warn('[HEX SoundManager] AudioContext unavailable', e);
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

    if (def.type === 'tone')          this._playTone(def);
    else if (def.type === 'sequence') this._playSequence(def);
    else if (def.type === 'noise')    this._playNoise(def);
  }

  // ── 내부 ──

  _playTone(def) {
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = def.wave;
    osc.frequency.setValueAtTime(def.freqStart, t0);
    if (def.sweep === 'exp') {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, def.freqEnd), t0 + def.duration);
    } else if (def.freqStart !== def.freqEnd) {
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
