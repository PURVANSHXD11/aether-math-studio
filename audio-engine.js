/* ============================================================================
 * AETHER Math Studio — Sound-Reactive Audio Engine (Web Audio API)
 * Created by Purvansh Lilhare · purvanshlilhare10@gmail.com
 * Supports 3 modes: 'off', 'synth' (zero-permission procedural beat + harmonic
 * ambient chord synth!), and 'mic' (live microphone FFT analyzer).
 * Exposes smoothed bass, mid, treble, amp (0..1), and 32-band spectrum array.
 * ============================================================================ */
(function (root) {
  'use strict';

  class AudioEngine {
    constructor() {
      this.mode = 'off'; // 'off' | 'synth' | 'mic'
      this.ctx = null;
      this.analyser = null;
      this.dataArray = null;
      this.micStream = null;
      this.synthNodes = [];
      this.synthTimer = null;
      this.beatPhase = 0;

      // Live smoothed metrics exposed to 2D & 3D renderers
      this.amp = 0;
      this.bass = 0;
      this.mid = 0;
      this.treble = 0;
      this.bands = new Float32Array(32);
    }

    async setMode(newMode) {
      if (this.mode === newMode) return this.mode;
      this.stop();
      this.mode = newMode;

      if (newMode === 'synth') {
        this._startSynth();
      } else if (newMode === 'mic') {
        const ok = await this._startMic();
        if (!ok) {
          this.mode = 'synth';
          this._startSynth();
          return 'fallback-synth';
        }
      }
      return this.mode;
    }

    stop() {
      if (this.synthTimer) {
        clearInterval(this.synthTimer);
        this.synthTimer = null;
      }
      this.synthNodes.forEach((n) => {
        try { n.stop && n.stop(); } catch (_) {}
        try { n.disconnect && n.disconnect(); } catch (_) {}
      });
      this.synthNodes = [];
      if (this.micStream) {
        this.micStream.getTracks().forEach((t) => t.stop());
        this.micStream = null;
      }
      if (this.ctx) {
        try { this.ctx.close(); } catch (_) {}
        this.ctx = null;
      }
      this.analyser = null;
      this.dataArray = null;
      this.amp = this.bass = this.mid = this.treble = 0;
      this.bands.fill(0);
    }

    _ensureCtx() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.8;
      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      return this.ctx;
    }

    _startSynth() {
      const ctx = this._ensureCtx();
      if (!ctx) return;

      // Subtle warm ambient pad + gentle rhythmic pulse routed through analyser
      const master = ctx.createGain();
      master.gain.value = 0.14;
      master.connect(this.analyser);
      this.analyser.connect(ctx.destination);
      this.synthNodes.push(master);

      const freqs = [110, 164.81, 220, 277.18]; // A minor-ish / dreamy cosmic chord
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.value = f;
        g.gain.value = idx === 0 ? 0.35 : 0.12;
        osc.connect(g);
        g.connect(master);
        osc.start();
        this.synthNodes.push(osc, g);
      });

      // Gentle rhythmic bass pulse every 480ms (~125 BPM)
      const kick = () => {
        if (!this.ctx || this.mode !== 'synth') return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
        g.gain.setValueAtTime(0.65, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 0.3);
      };
      kick();
      this.synthTimer = setInterval(kick, 480);
    }

    async _startMic() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.micStream = stream;
        const ctx = this._ensureCtx();
        if (!ctx) return false;
        const src = ctx.createMediaStreamSource(stream);
        src.connect(this.analyser);
        this.synthNodes.push(src);
        return true;
      } catch (_) {
        return false;
      }
    }

    sample(dt = 0.016) {
      if (this.mode === 'off') {
        this.amp *= 0.85;
        this.bass *= 0.85;
        this.mid *= 0.85;
        this.treble *= 0.85;
        for (let i = 0; i < this.bands.length; i++) this.bands[i] *= 0.85;
        return;
      }

      if (this.analyser && this.dataArray) {
        this.analyser.getByteFrequencyData(this.dataArray);
        const N = this.dataArray.length;
        let sum = 0, bSum = 0, mSum = 0, tSum = 0;
        const bEnd = Math.max(1, Math.floor(N * 0.22));
        const mEnd = Math.max(bEnd + 1, Math.floor(N * 0.6));

        for (let i = 0; i < N; i++) {
          const v = this.dataArray[i] / 255;
          sum += v;
          if (i < bEnd) bSum += v;
          else if (i < mEnd) mSum += v;
          else tSum += v;
        }
        const rawAmp = sum / N;
        const rawBass = bSum / bEnd;
        const rawMid = mSum / (mEnd - bEnd);
        const rawTreble = tSum / Math.max(1, N - mEnd);

        // Fallback procedural pulse if browser blocks audio context autoplay
        if (rawAmp < 0.005 && this.mode === 'synth') {
          this.beatPhase += dt * (Math.PI * 2 / 0.48);
          const pulse = Math.pow(Math.max(0, Math.sin(this.beatPhase)), 4);
          this.amp = 0.22 + 0.52 * pulse;
          this.bass = 0.25 + 0.65 * pulse;
          this.mid = 0.18 + 0.35 * (0.5 + 0.5 * Math.sin(this.beatPhase * 0.5));
          this.treble = 0.15 + 0.3 * (0.5 + 0.5 * Math.cos(this.beatPhase * 1.5));
          for (let i = 0; i < this.bands.length; i++) {
            const x = i / this.bands.length;
            this.bands[i] = Math.min(1, (0.2 + 0.65 * pulse) * (0.5 + 0.5 * Math.sin(this.beatPhase + x * 9)));
          }
          return;
        }

        const lerp = (a, b, f) => a + (b - a) * f;
        this.amp = lerp(this.amp, rawAmp * 1.6, 0.32);
        this.bass = lerp(this.bass, rawBass * 1.5, 0.35);
        this.mid = lerp(this.mid, rawMid * 1.8, 0.28);
        this.treble = lerp(this.treble, rawTreble * 2.2, 0.25);

        const step = Math.max(1, Math.floor(N / this.bands.length));
        for (let i = 0; i < this.bands.length; i++) {
          const val = (this.dataArray[Math.min(N - 1, i * step)] || 0) / 255;
          this.bands[i] = lerp(this.bands[i], val, 0.38);
        }
      }
    }
  }

  root.AudioEngine = AudioEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
