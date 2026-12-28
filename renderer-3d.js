/* ============================================================================
 * AETHER Math Studio — Unified 3D Canvas Engine
 * Created by Purvansh Lilhare · purvanshlilhare10@gmail.com
 * Modes:
 *   1. 'cartesian'  — z = f(x, y, t) shaded surface mesh
 *   2. 'polar'      — cylindrical z = f(r, θ, t) OR spherical r = f(θ, φ, t)
 *   3. 'parametric' — glowing 3D curve (x(t), y(t), z(t)) with energy spark
 * Plus live audio-reactive pulse modulation & spectrum overlay!
 * ============================================================================ */
(function (root) {
  'use strict';

  const COLORMAPS = {
    cyber: [[15, 23, 42], [14, 116, 144], [34, 211, 238], [168, 85, 247], [244, 114, 182]],
    aurora: [[17, 10, 40], [76, 29, 149], [168, 85, 247], [45, 212, 191], [250, 204, 21]],
    rose: [[88, 28, 135], [190, 24, 93], [244, 114, 182], [251, 207, 232], [255, 255, 255]],
    emerald: [[6, 32, 32], [5, 150, 105], [52, 211, 153], [125, 211, 252], [240, 253, 250]],
    plasma: [[13, 8, 135], [126, 3, 168], [204, 71, 120], [248, 149, 64], [240, 249, 33]]
  };

  function sampleColormap(name, t) {
    const stops = COLORMAPS[name] || COLORMAPS.cyber;
    const clamped = Math.max(0, Math.min(1, t));
    const scaled = clamped * (stops.length - 1);
    const i = Math.floor(scaled);
    const frac = scaled - i;
    const a = stops[i];
    const b = stops[Math.min(stops.length - 1, i + 1)];
    return [
      Math.round(a[0] + (b[0] - a[0]) * frac),
      Math.round(a[1] + (b[1] - a[1]) * frac),
      Math.round(a[2] + (b[2] - a[2]) * frac)
    ];
  }

  class Surface3DRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 800;
      this.height = 600;
      this.dpr = 1;

      this.subMode = 'cartesian'; // 'cartesian' | 'polar' | 'parametric'
      this.polarKind = 'cylindrical'; // 'cylindrical' | 'spherical'

      this.yaw = -0.68;
      this.pitch = 0.56;
      this.velYaw = 0;
      this.velPitch = 0;
      this.distance = 15.5;
      this.range = 5;
      this.resolution = 32;
      this.colormap = 'cyber';
      this.showWireframe = true;
      this.autoRotate = true;
      this.time = 0;
      this.theme = 'obsidian';

      // Expressions
      this.expr = '1.8 * sin(x * 0.7) * cos(y * 0.7) + 0.25 * cos(sqrt(x^2+y^2) - t)';
      this.polarExpr = '2.1 * cos(5 * theta) * sin(r * 0.8) * exp(-0.08*r^2) + 0.45*cos(r*1.8 - t)';
      this.pxExpr = '(2.2 + 0.9*cos(3*t))*cos(2*t)';
      this.pyExpr = '(2.2 + 0.9*cos(3*t))*sin(2*t)';
      this.pzExpr = '1.6*sin(3*t)';
      this.tMin = 0;
      this.tMax = Math.PI * 2;

      this.compiled = null;
      this.compiledPolar = null;
      this.compiledPx = null;
      this.compiledPy = null;
      this.compiledPz = null;
      this.error = null;

      this.compile(this.expr);
      this.compilePolar(this.polarExpr, this.polarKind);
      this.compileParametric(this.pxExpr, this.pyExpr, this.pzExpr);
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(100, Math.floor(rect.width));
      this.height = Math.max(100, Math.floor(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
    }

    _safeCompile(str, allowedVars) {
      let clean = String(str || '').trim();
      const eq = clean.match(/^[zr]\s*=\s*(.+)$/i);
      if (eq) clean = eq[1].trim();
      if (!clean) throw new Error('Expression cannot be empty');
      const normalized = window.MathEngine.normalizeInput(clean);
      return window.MathEngine.parseSubExpr(normalized, new Set(allowedVars), new Set()).fn;
    }

    compile(exprStr) {
      this.expr = exprStr;
      try {
        this.compiled = this._safeCompile(exprStr, ['x', 'y', 't', 'amp', 'bass', 'mid', 'treble']);
        if (this.subMode === 'cartesian') this.error = null;
      } catch (err) {
        this.compiled = null;
        if (this.subMode === 'cartesian') this.error = err.message || 'Invalid 3D expression';
      }
    }

    compilePolar(exprStr, kind = this.polarKind) {
      this.polarExpr = exprStr;
      this.polarKind = kind;
      try {
        this.compiledPolar = this._safeCompile(exprStr, ['r', 'theta', 'phi', 't', 'amp', 'bass', 'mid', 'treble']);
        if (this.subMode === 'polar') this.error = null;
      } catch (err) {
        this.compiledPolar = null;
        if (this.subMode === 'polar') this.error = err.message || 'Invalid polar 3D expression';
      }
    }

    compileParametric(px, py, pz) {
      this.pxExpr = px;
      this.pyExpr = py;
      this.pzExpr = pz;
      try {
        this.compiledPx = this._safeCompile(px, ['t', 'amp', 'bass', 'mid', 'treble']);
        this.compiledPy = this._safeCompile(py, ['t', 'amp', 'bass', 'mid', 'treble']);
        this.compiledPz = this._safeCompile(pz, ['t', 'amp', 'bass', 'mid', 'treble']);
        if (this.subMode === 'parametric') this.error = null;
      } catch (err) {
        if (this.subMode === 'parametric') this.error = err.message || 'Invalid parametric 3D expression';
      }
    }

    project(x, y, z) {
      const cosY = Math.cos(this.yaw), sinY = Math.sin(this.yaw);
      const cosP = Math.cos(this.pitch), sinP = Math.sin(this.pitch);
      const rx = x * cosY - y * sinY;
      const ry = x * sinY + y * cosY;
      const py = ry * cosP - z * sinP;
      const pz = ry * sinP + z * cosP;
      const depth = this.distance + py;
      const scale = (Math.min(this.width, this.height) * 0.9) / Math.max(1.2, depth);
      return { sx: this.width * 0.5 + rx * scale, sy: this.height * 0.5 - pz * scale, depth };
    }

    step(dt) {
      if (this.autoRotate) this.yaw += dt * 0.3;
      this.yaw += this.velYaw * dt;
      this.pitch = Math.max(-1.3, Math.min(1.4, this.pitch + this.velPitch * dt));
      this.velYaw *= Math.pow(0.06, dt);
      this.velPitch *= Math.pow(0.06, dt);
      this.time += dt * 2.1;
    }

    _drawQuads(ctx, quads, theme) {
      quads.sort((a, b) => b.avgDepth - a.avgDepth);
      for (const q of quads) {
        const [r, g, b] = sampleColormap(this.colormap, q.t);
        const cr = Math.min(255, Math.round(r * q.shade));
        const cg = Math.min(255, Math.round(g * q.shade));
        const cb = Math.min(255, Math.round(b * q.shade));

        ctx.beginPath();
        ctx.moveTo(q.p0.p.sx, q.p0.p.sy);
        ctx.lineTo(q.p1.p.sx, q.p1.p.sy);
        ctx.lineTo(q.p2.p.sx, q.p2.p.sy);
        ctx.lineTo(q.p3.p.sx, q.p3.p.sy);
        ctx.closePath();
        ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, 0.88)`;
        ctx.fill();

        if (this.showWireframe) {
          ctx.strokeStyle = theme.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.13)';
          ctx.lineWidth = 0.65;
          ctx.stroke();
        }
      }
    }

    _buildGridQuads(pts, rows, cols, valMin, valSpan) {
      const quads = [];
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const p0 = pts[i][j], p1 = pts[i + 1][j], p2 = pts[i + 1][j + 1], p3 = pts[i][j + 1];
          const avgDepth = (p0.p.depth + p1.p.depth + p2.p.depth + p3.p.depth) * 0.25;
          const avgVal = (p0.val + p1.val + p2.val + p3.val) * 0.25;

          const ux = p1.x - p0.x, uy = p1.y - p0.y, uz = p1.z - p0.z;
          const vx = p3.x - p0.x, vy = p3.y - p0.y, vz = p3.z - p0.z;
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          const light = Math.abs((nx * 0.35 - ny * 0.45 + nz * 0.82) / nLen);

          quads.push({
            p0, p1, p2, p3, avgDepth,
            t: (avgVal - valMin) / Math.max(0.001, valSpan),
            shade: 0.48 + 0.58 * light
          });
        }
      }
      return quads;
    }

    render(extraEnv = {}, evalCtx = { angleMode: 'rad', funcs: {} }, audio = null) {
      const ctx = this.ctx;
      const themes = window.GraphRendererThemes || {};
      const theme = themes[this.theme] || themes.obsidian || { bg: '#070a12', isDark: true };
      const audioBoost = audio && audio.mode !== 'off' ? (1 + audio.bass * 0.65) : 1;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Cosmic radial aura
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, this.width, this.height);
      const aura = ctx.createRadialGradient(
        this.width * 0.5, this.height * 0.48, 20,
        this.width * 0.5, this.height * 0.48, Math.max(this.width, this.height) * 0.6
      );
      aura.addColorStop(0, theme.bgAura || 'rgba(34,211,238,0.1)');
      aura.addColorStop(1, 'transparent');
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, this.width, this.height);

      // Subtle floor grid
      const R = this.range;
      ctx.strokeStyle = theme.isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.11)';
      ctx.lineWidth = 1;
      for (let i = -R; i <= R; i += Math.max(1, Math.round(R / 5))) {
        const a = this.project(i, -R, -2.6), b = this.project(i, R, -2.6);
        ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
        const c = this.project(-R, i, -2.6), d = this.project(R, i, -2.6);
        ctx.beginPath(); ctx.moveTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy); ctx.stroke();
      }

      const env = Object.assign({}, extraEnv, {
        t: this.time,
        amp: audio ? audio.amp : 0,
        bass: audio ? audio.bass : 0,
        mid: audio ? audio.mid : 0,
        treble: audio ? audio.treble : 0
      });

      if (this.subMode === 'cartesian' && this.compiled) {
        const N = this.resolution;
        const step = (R * 2) / N;
        const pts = new Array(N + 1);
        let vMin = Infinity, vMax = -Infinity;
        for (let i = 0; i <= N; i++) {
          const x = -R + i * step; env.x = x;
          pts[i] = new Array(N + 1);
          for (let j = 0; j <= N; j++) {
            const y = -R + j * step; env.y = y;
            let z = this.compiled(env, evalCtx, 0) * audioBoost;
            if (!Number.isFinite(z)) z = 0;
            z = Math.max(-8, Math.min(8, z));
            if (z < vMin) vMin = z;
            if (z > vMax) vMax = z;
            pts[i][j] = { x, y, z, val: z, p: this.project(x, y, z) };
          }
        }
        this._drawQuads(ctx, this._buildGridQuads(pts, N, N, vMin, vMax - vMin), theme);
      } else if (this.subMode === 'polar' && this.compiledPolar) {
        const Nr = Math.max(16, Math.min(36, Math.round(this.resolution * 0.85)));
        const Nt = Math.max(24, Math.min(54, Math.round(this.resolution * 1.25)));
        const pts = new Array(Nr + 1);
        let vMin = Infinity, vMax = -Infinity;

        if (this.polarKind === 'spherical') {
          for (let i = 0; i <= Nr; i++) {
            const phi = (i / Nr) * Math.PI; env.phi = phi;
            pts[i] = new Array(Nt + 1);
            for (let j = 0; j <= Nt; j++) {
              const theta = (j / Nt) * Math.PI * 2; env.theta = theta;
              let rad = this.compiledPolar(env, evalCtx, 0) * audioBoost;
              if (!Number.isFinite(rad)) rad = 0;
              rad = Math.max(0, Math.min(7, rad));
              const x = rad * Math.sin(phi) * Math.cos(theta);
              const y = rad * Math.sin(phi) * Math.sin(theta);
              const z = rad * Math.cos(phi);
              if (rad < vMin) vMin = rad;
              if (rad > vMax) vMax = rad;
              pts[i][j] = { x, y, z, val: rad, p: this.project(x, y, z) };
            }
          }
        } else {
          for (let i = 0; i <= Nr; i++) {
            const r = (i / Nr) * R; env.r = r;
            pts[i] = new Array(Nt + 1);
            for (let j = 0; j <= Nt; j++) {
              const theta = (j / Nt) * Math.PI * 2; env.theta = theta;
              const x = r * Math.cos(theta), y = r * Math.sin(theta);
              env.x = x; env.y = y;
              let z = this.compiledPolar(env, evalCtx, 0) * audioBoost;
              if (!Number.isFinite(z)) z = 0;
              z = Math.max(-7, Math.min(7, z));
              if (z < vMin) vMin = z;
              if (z > vMax) vMax = z;
              pts[i][j] = { x, y, z, val: z, p: this.project(x, y, z) };
            }
          }
        }
        this._drawQuads(ctx, this._buildGridQuads(pts, Nr, Nt, vMin, vMax - vMin), theme);
      } else if (this.subMode === 'parametric' && this.compiledPx && this.compiledPy && this.compiledPz) {
        const steps = 320;
        const tSpan = this.tMax - this.tMin;
        const samples = [];
        for (let i = 0; i <= steps; i++) {
          const t = this.tMin + (i / steps) * tSpan;
          env.t = t;
          const x = this.compiledPx(env, evalCtx, 0) * audioBoost;
          const y = this.compiledPy(env, evalCtx, 0) * audioBoost;
          const z = this.compiledPz(env, evalCtx, 0) * audioBoost;
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
          samples.push({ x, y, z, u: i / steps, p: this.project(x, y, z) });
        }

        // Depth-sorted glowing parametric segments
        const segs = [];
        for (let i = 1; i < samples.length; i++) {
          const a = samples[i - 1], b = samples[i];
          segs.push({ a, b, depth: (a.p.depth + b.p.depth) * 0.5, u: a.u });
        }
        segs.sort((a, b) => b.depth - a.depth);

        ctx.save();
        ctx.lineCap = 'round';
        for (const s of segs) {
          const [r, g, b] = sampleColormap(this.colormap, s.u);
          ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.lineWidth = 4.2;
          ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.75)`;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(s.a.p.sx, s.a.p.sy);
          ctx.lineTo(s.b.p.sx, s.b.p.sy);
          ctx.stroke();
        }
        // Traveling bright energy spark dot along curve
        if (samples.length > 0) {
          const idx = Math.floor(((this.time * 0.16) % 1) * (samples.length - 1));
          const pt = samples[idx].p;
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 22;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw crisp X, Y, Z axes
      const o = this.project(0, 0, 0);
      const axes = [
        { p: this.project(R + 0.7, 0, 0), label: 'X', color: '#f43f5e' },
        { p: this.project(0, R + 0.7, 0), label: 'Y', color: '#10b981' },
        { p: this.project(0, 0, 3.8), label: 'Z', color: '#22d3ee' }
      ];
      ctx.font = '700 12px "Inter", system-ui, sans-serif';
      axes.forEach((ax) => {
        ctx.strokeStyle = ax.color; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(o.sx, o.sy); ctx.lineTo(ax.p.sx, ax.p.sy); ctx.stroke();
        ctx.fillStyle = ax.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(ax.label, ax.p.sx + (ax.p.sx - o.sx) * 0.09, ax.p.sy + (ax.p.sy - o.sy) * 0.09);
      });

      // Live audio spectrum bars along bottom-right edge
      if (audio && audio.mode !== 'off' && audio.bands) {
        const bw = 6, gap = 3;
        const totalW = audio.bands.length * (bw + gap);
        const sx0 = this.width - totalW - 18;
        const sy0 = this.height - 16;
        ctx.save();
        for (let i = 0; i < audio.bands.length; i++) {
          const h = Math.max(3, audio.bands[i] * 78);
          const [r, g, b] = sampleColormap(this.colormap, i / audio.bands.length);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.85)`;
          ctx.fillRect(sx0 + i * (bw + gap), sy0 - h, bw, h);
        }
        ctx.restore();
      }

      ctx.restore();
    }
  }

  root.Surface3DRenderer = Surface3DRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
