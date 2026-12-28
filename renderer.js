/* ============================================================================
 * AETHER Math Studio — High-DPI Glowing 2D Canvas & SVG Renderer
 * Created by Purvansh Lilhare · purvanshlilhare10@gmail.com
 * Features: 4 themes (Obsidian, Aurora, Pookie, Daylight), neon bloom glow,
 * animated curve draw-in reveal, definite integral shading, derivative overlay,
 * marching squares implicit contours, polar/π grids, POIs, SVG & PNG export.
 * ============================================================================ */
(function (root) {
  'use strict';

  const THEMES = {
    obsidian: {
      bg: '#070a12',
      bgAura: 'rgba(34, 211, 238, 0.08)',
      bgAura2: 'rgba(168, 85, 247, 0.07)',
      gridMinor: 'rgba(148, 163, 184, 0.055)',
      gridMajor: 'rgba(148, 163, 184, 0.13)',
      axis: 'rgba(226, 232, 240, 0.72)',
      label: '#94a3b8',
      labelHalo: 'rgba(7, 10, 18, 0.9)',
      poiFill: '#64748b',
      poiHover: '#22d3ee',
      poiStroke: '#070a12',
      tooltipBg: '#0f172a',
      tooltipBorder: 'rgba(34, 211, 238, 0.4)',
      tooltipText: '#f8fafc',
      polarRing: 'rgba(34, 211, 238, 0.12)',
      polarSpoke: 'rgba(148, 163, 184, 0.10)',
      crosshair: 'rgba(34, 211, 238, 0.18)',
      isDark: true
    },
    aurora: {
      bg: '#0c081b',
      bgAura: 'rgba(168, 85, 247, 0.12)',
      bgAura2: 'rgba(236, 72, 153, 0.08)',
      gridMinor: 'rgba(196, 181, 253, 0.055)',
      gridMajor: 'rgba(196, 181, 253, 0.13)',
      axis: 'rgba(237, 233, 254, 0.75)',
      label: '#c4b5fd',
      labelHalo: 'rgba(12, 8, 27, 0.9)',
      poiFill: '#a78bfa',
      poiHover: '#f472b6',
      poiStroke: '#0c081b',
      tooltipBg: '#1e1639',
      tooltipBorder: 'rgba(168, 85, 247, 0.48)',
      tooltipText: '#f5f3ff',
      polarRing: 'rgba(168, 85, 247, 0.14)',
      polarSpoke: 'rgba(196, 181, 253, 0.11)',
      crosshair: 'rgba(244, 114, 182, 0.18)',
      isDark: true
    },
    pookie: {
      bg: '#fff5fa',
      bgAura: 'rgba(244, 114, 182, 0.14)',
      bgAura2: 'rgba(167, 139, 250, 0.14)',
      gridMinor: 'rgba(219, 39, 119, 0.055)',
      gridMajor: 'rgba(168, 85, 247, 0.13)',
      axis: '#831843',
      label: '#9d174d',
      labelHalo: 'rgba(255, 245, 250, 0.92)',
      poiFill: '#f472b6',
      poiHover: '#7c3aed',
      poiStroke: '#fff5fa',
      tooltipBg: '#ffffff',
      tooltipBorder: 'rgba(236, 72, 153, 0.45)',
      tooltipText: '#500724',
      polarRing: 'rgba(236, 72, 153, 0.14)',
      polarSpoke: 'rgba(167, 139, 250, 0.14)',
      crosshair: 'rgba(236, 72, 153, 0.22)',
      isDark: false
    },
    daylight: {
      bg: '#ffffff',
      bgAura: 'rgba(45, 112, 179, 0.03)',
      bgAura2: 'rgba(99, 102, 241, 0.02)',
      gridMinor: 'rgba(15, 23, 42, 0.055)',
      gridMajor: 'rgba(15, 23, 42, 0.12)',
      axis: '#1f2937',
      label: '#334155',
      labelHalo: 'rgba(255, 255, 255, 0.9)',
      poiFill: '#8b95a5',
      poiHover: '#0f172a',
      poiStroke: '#ffffff',
      tooltipBg: '#ffffff',
      tooltipBorder: 'rgba(15, 23, 42, 0.16)',
      tooltipText: '#0f172a',
      polarRing: 'rgba(15, 23, 42, 0.10)',
      polarSpoke: 'rgba(15, 23, 42, 0.09)',
      crosshair: 'rgba(45, 112, 179, 0.16)',
      isDark: false
    }
  };

  function hexToRgba(hex, alpha) {
    let h = String(hex || '#22d3ee').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16) || 0;
    const g = parseInt(h.slice(2, 4), 16) || 0;
    const b = parseInt(h.slice(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function hexToRgb(hex) {
    let h = String(hex || '#22d3ee').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [
      parseInt(h.slice(0, 2), 16) || 0,
      parseInt(h.slice(2, 4), 16) || 0,
      parseInt(h.slice(4, 6), 16) || 0
    ];
  }

  function niceStep(rawStep) {
    const exp = Math.floor(Math.log10(rawStep));
    const frac = rawStep / Math.pow(10, exp);
    let nice;
    if (frac <= 1.5) nice = 1;
    else if (frac <= 3.2) nice = 2;
    else if (frac <= 7.0) nice = 5;
    else nice = 10;
    return nice * Math.pow(10, exp);
  }

  function nicePiStep(rawStep) {
    const candidates = [
      Math.PI / 12, Math.PI / 6, Math.PI / 4, Math.PI / 2, Math.PI,
      2 * Math.PI, 4 * Math.PI, 10 * Math.PI
    ];
    for (const c of candidates) {
      if (c >= rawStep * 0.85) return c;
    }
    return niceStep(rawStep / Math.PI) * Math.PI;
  }

  function formatPiLabel(val) {
    if (Math.abs(val) < 1e-10) return '0';
    const ratio = val / Math.PI;
    const denoms = [1, 2, 3, 4, 6, 12];
    for (const d of denoms) {
      const n = Math.round(ratio * d);
      if (Math.abs(ratio - n / d) < 1e-6) {
        if (n === 0) return '0';
        const sign = n < 0 ? '−' : '';
        const an = Math.abs(n);
        if (d === 1) return an === 1 ? `${sign}π` : `${sign}${an}π`;
        return an === 1 ? `${sign}π/${d}` : `${sign}${an}π/${d}`;
      }
    }
    return formatTick(val);
  }

  function formatTick(val) {
    if (Math.abs(val) < 1e-10) return '0';
    const abs = Math.abs(val);
    let s;
    if (abs >= 1e6 || abs < 1e-4) {
      s = val.toExponential(2).replace(/\.?0+e/, 'e');
    } else {
      s = Number(val.toPrecision(6)).toString();
    }
    return s.replace('-', '−');
  }

  function formatCoord(val) {
    if (!Number.isFinite(val)) return 'undef';
    if (Math.abs(val) < 1e-9) return '0';
    if (Math.abs(val) >= 1e6 || Math.abs(val) < 1e-3) {
      return val.toExponential(2).replace(/\.?0+e/, 'e');
    }
    return Number(val.toFixed(3)).toString().replace('-', '−');
  }

  class GraphRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 800;
      this.height = 600;
      this.dpr = 1;

      this.viewport = { xMin: -7.5, xMax: 7.5, yMin: -4.8, yMax: 4.8 };
      this.settings = {
        gridMode: 'cartesian',
        showGrid: true,
        showMinorGrid: true,
        showAxes: true,
        showLabels: true,
        showArrows: true,
        piStep: false,
        angleMode: 'rad',
        theme: 'obsidian',
        projectorMode: false,
        glow: true,
        animateDraw: true,
        showCrosshair: true,
        lockAspect: true
      };

      this.revealProgress = 1; // 0..1 curve draw-in animation
      this.integralSpec = null; // { itemId, a, b, enabled }
      this.pointer = null;
      this.hoverTrace = null;
      this.hoverPOI = null;
      this.pinnedPOI = null;
      this.pois = [];
      this.selectedItemId = null;

      this.ineqCanvas = document.createElement('canvas');
      this.ineqCtx = this.ineqCanvas.getContext('2d');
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

    matchAspectRatio() {
      const v = this.viewport;
      const xSpan = v.xMax - v.xMin;
      const yCenter = (v.yMin + v.yMax) / 2;
      const ySpan = (xSpan * this.height) / this.width;
      v.yMin = yCenter - ySpan / 2;
      v.yMax = yCenter + ySpan / 2;
    }

    toScreenX(x) {
      return ((x - this.viewport.xMin) / (this.viewport.xMax - this.viewport.xMin)) * this.width;
    }
    toScreenY(y) {
      return ((this.viewport.yMax - y) / (this.viewport.yMax - this.viewport.yMin)) * this.height;
    }
    toMathX(px) {
      return this.viewport.xMin + (px / this.width) * (this.viewport.xMax - this.viewport.xMin);
    }
    toMathY(py) {
      return this.viewport.yMax - (py / this.height) * (this.viewport.yMax - this.viewport.yMin);
    }

    panByPixels(dx, dy) {
      const v = this.viewport;
      const mx = (dx / this.width) * (v.xMax - v.xMin);
      const my = (dy / this.height) * (v.yMax - v.yMin);
      v.xMin -= mx;
      v.xMax -= mx;
      v.yMin += my;
      v.yMax += my;
    }

    zoomAtPixel(factor, px, py) {
      const v = this.viewport;
      const anchorX = this.toMathX(px);
      const anchorY = this.toMathY(py);
      const newXSpan = (v.xMax - v.xMin) * factor;
      const newYSpan = (v.yMax - v.yMin) * factor;
      if (newXSpan < 1e-6 || newXSpan > 1e8 || newYSpan < 1e-6 || newYSpan > 1e8) return;
      const rx = px / this.width;
      const ry = py / this.height;
      v.xMin = anchorX - rx * newXSpan;
      v.xMax = v.xMin + newXSpan;
      v.yMax = anchorY + ry * newYSpan;
      v.yMin = v.yMax - newYSpan;
    }

    getLineDash(style, width) {
      if (style === 'dashed') return [Math.max(8, width * 3.4), Math.max(5, width * 2.2)];
      if (style === 'dotted') return [Math.max(1.5, width * 0.7), Math.max(5.5, width * 2.4)];
      return [];
    }

    applyGlow(ctx, color, strength = 1) {
      if (!this.settings.glow) {
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        return;
      }
      const theme = THEMES[this.settings.theme] || THEMES.obsidian;
      ctx.shadowColor = color;
      ctx.shadowBlur = (theme.isDark ? 12 : 6) * strength;
    }

    render(items, evalEnv, evalCtx) {
      const ctx = this.ctx;
      const theme = THEMES[this.settings.theme] || THEMES.obsidian;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Cosmic radial background
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, this.width, this.height);

      const g1 = ctx.createRadialGradient(
        this.width * 0.25, this.height * 0.2, 10,
        this.width * 0.25, this.height * 0.2, Math.max(this.width, this.height) * 0.7
      );
      g1.addColorStop(0, theme.bgAura);
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, this.width, this.height);

      const g2 = ctx.createRadialGradient(
        this.width * 0.82, this.height * 0.78, 10,
        this.width * 0.82, this.height * 0.78, Math.max(this.width, this.height) * 0.65
      );
      g2.addColorStop(0, theme.bgAura2);
      g2.addColorStop(1, 'transparent');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, this.width, this.height);

      // Grid & Axes
      if (this.settings.showGrid) {
        if (this.settings.gridMode === 'polar') this.drawPolarGrid(ctx, theme);
        else this.drawCartesianGrid(ctx, theme);
      }
      if (this.settings.showAxes) this.drawAxes(ctx, theme);

      // Subtle crosshair following pointer
      if (this.settings.showCrosshair && this.pointer && !this.hoverTrace && !this.hoverPOI) {
        ctx.save();
        ctx.strokeStyle = theme.crosshair;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(this.pointer.px, 0);
        ctx.lineTo(this.pointer.px, this.height);
        ctx.moveTo(0, this.pointer.py);
        ctx.lineTo(this.width, this.pointer.py);
        ctx.stroke();
        ctx.restore();
      }

      // Layer 0: Definite Integral Shading
      if (this.integralSpec && this.integralSpec.enabled) {
        this.drawIntegralArea(ctx, items, evalEnv, evalCtx, theme);
      }

      // Layer 1: Shaded Inequalities
      for (const item of items) {
        if (!item.visible || item.type !== 'expr' || !item.compiled) continue;
        const c = item.compiled;
        if (c.kind === 'ineq_y' || c.kind === 'ineq_x') {
          this.drawExplicitInequality(ctx, item, evalEnv, evalCtx);
        } else if (c.kind === 'ineq_implicit') {
          this.drawImplicitInequality(ctx, item, evalEnv, evalCtx);
        }
      }

      // Layer 2: Curves, Derivative Overlays & Regression Curves
      for (const item of items) {
        if (!item.visible) continue;
        const isSelected = item.id === this.selectedItemId;
        const isHoveredCurve = this.hoverTrace && this.hoverTrace.itemId === item.id;
        const boost = (this.settings.projectorMode ? 1.4 : 1) * (isSelected || isHoveredCurve ? 1.2 : 1);

        if (item.type === 'table') {
          this.drawTable(ctx, item, theme, boost);
          continue;
        }
        if (item.type !== 'expr' || !item.compiled) continue;
        const c = item.compiled;

        if (c.kind === 'explicit_y' || c.kind === 'ineq_y') {
          this.drawExplicitY(ctx, item, c, evalEnv, evalCtx, boost);
          if (item.showDeriv && c.kind === 'explicit_y') {
            this.drawDerivativeOverlay(ctx, item, (x, env) => {
              env.x = x;
              return c.fn(env, evalCtx, 0);
            }, evalEnv, boost);
          }
        } else if (c.kind === 'funcdef' && c.plottable1D) {
          this.drawFuncDef1D(ctx, item, c, evalEnv, evalCtx, boost);
          if (item.showDeriv) {
            const pn = c.params[0];
            this.drawDerivativeOverlay(ctx, item, (x, env) => {
              env[pn] = x;
              return c.fn(env, evalCtx, 0);
            }, evalEnv, boost);
          }
        } else if (c.kind === 'explicit_x' || c.kind === 'ineq_x') {
          this.drawExplicitX(ctx, item, c, evalEnv, evalCtx, boost);
        } else if (c.kind === 'implicit' || c.kind === 'ineq_implicit') {
          this.drawImplicitCurve(ctx, item, c, evalEnv, evalCtx, boost);
        } else if (c.kind === 'polar') {
          this.drawPolarCurve(ctx, item, c, evalEnv, evalCtx, boost);
        } else if (c.kind === 'parametric') {
          this.drawParametricCurve(ctx, item, c, evalEnv, evalCtx, boost);
        }
      }

      // Layer 3: Points
      for (const item of items) {
        if (!item.visible || item.type !== 'expr' || !item.compiled) continue;
        if (item.compiled.kind === 'point') {
          this.drawPoint(ctx, item, evalEnv, evalCtx, theme);
        }
      }

      // Layer 4: POIs
      this.drawPOIs(ctx, theme);

      // Layer 5: Hover trace dot & tooltip
      this.drawHoverAndTooltips(ctx, theme);

      // Layer 6: Audio-reactive spectrum bars (when enabled)
      if (this.audio && this.audio.mode !== 'off' && this.audio.bands) {
        const bands = this.audio.bands;
        const bw = 6, gap = 3;
        const totalW = bands.length * (bw + gap);
        const sx0 = this.width - totalW - 18;
        const sy0 = this.height - 44;
        ctx.save();
        const g = ctx.createLinearGradient(sx0, sy0 - 80, sx0 + totalW, sy0);
        g.addColorStop(0, '#22d3ee');
        g.addColorStop(0.5, '#a855f7');
        g.addColorStop(1, '#ec4899');
        ctx.fillStyle = g;
        if (this.settings.glow) { ctx.shadowColor = '#a855f7'; ctx.shadowBlur = 10; }
        for (let i = 0; i < bands.length; i++) {
          const h = Math.max(3, bands[i] * 76);
          ctx.globalAlpha = 0.82;
          ctx.fillRect(sx0 + i * (bw + gap), sy0 - h, bw, h);
        }
        ctx.restore();
      }

      ctx.restore();
    }

    drawIntegralArea(ctx, items, evalEnv, evalCtx, theme) {
      const spec = this.integralSpec;
      const item = items.find((it) => it.id === spec.itemId && it.visible && it.type === 'expr' && it.compiled);
      if (!item) return;
      const c = item.compiled;
      const fn = c.kind === 'explicit_y'
        ? (x) => c.fn(Object.assign({}, evalEnv, { x }), evalCtx, 0)
        : (c.kind === 'funcdef' && c.plottable1D
          ? (x) => c.fn(Object.assign({}, evalEnv, { [c.params[0]]: x }), evalCtx, 0)
          : null);
      if (!fn) return;

      const lo = Math.min(spec.a, spec.b);
      const hi = Math.max(spec.a, spec.b);
      if (!Number.isFinite(lo) || !Number.isFinite(hi) || Math.abs(hi - lo) < 1e-6) return;

      const steps = 160;
      const basePy = this.toScreenY(0);
      const color = item.color || '#22d3ee';

      ctx.save();
      const grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, hexToRgba(color, theme.isDark ? 0.34 : 0.28));
      grad.addColorStop(1, hexToRgba(color, 0.08));
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(this.toScreenX(lo), basePy);
      for (let i = 0; i <= steps; i++) {
        const x = lo + (i / steps) * (hi - lo);
        const y = fn(x);
        if (Number.isFinite(y)) {
          ctx.lineTo(this.toScreenX(x), this.toScreenY(y));
        }
      }
      ctx.lineTo(this.toScreenX(hi), basePy);
      ctx.closePath();
      ctx.fill();

      // Vertical glowing boundary lines at a and b
      ctx.strokeStyle = hexToRgba(color, 0.85);
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      [lo, hi].forEach((bx) => {
        const px = this.toScreenX(bx);
        const by = fn(bx);
        if (Number.isFinite(by)) {
          ctx.beginPath();
          ctx.moveTo(px, basePy);
          ctx.lineTo(px, this.toScreenY(by));
          ctx.stroke();
        }
      });
      ctx.restore();
    }

    drawDerivativeOverlay(ctx, item, evalAt, evalEnv, boost) {
      const h = (this.viewport.xMax - this.viewport.xMin) * 1e-4;
      const derivColor = item.color;
      this._strokeExplicitYFn(
        ctx,
        (x, env) => (evalAt(x + h, env) - evalAt(x - h, env)) / (2 * h),
        { color: derivColor, width: Math.max(1.5, (item.width || 2.5) * 0.68), opacity: 0.58, style: 'dotted' },
        evalEnv,
        boost,
        'dotted',
        false
      );
    }

    drawCartesianGrid(ctx, theme) {
      const v = this.viewport;
      const xSpan = v.xMax - v.xMin;
      const ySpan = v.yMax - v.yMin;
      const targetPx = 92;

      const xMajor = this.settings.piStep
        ? nicePiStep((xSpan * targetPx) / this.width)
        : niceStep((xSpan * targetPx) / this.width);
      const yMajor = niceStep((ySpan * targetPx) / this.height);

      const xSub = this.settings.piStep ? 4 : 5;
      const ySub = 5;

      if (this.settings.showMinorGrid) {
        ctx.beginPath();
        ctx.strokeStyle = theme.gridMinor;
        ctx.lineWidth = 1;
        const xMinor = xMajor / xSub;
        const yMinor = yMajor / ySub;
        let x = Math.floor(v.xMin / xMinor) * xMinor;
        for (let g = 0; x <= v.xMax && g < 600; x += xMinor, g++) {
          const px = Math.round(this.toScreenX(x)) + 0.5;
          ctx.moveTo(px, 0);
          ctx.lineTo(px, this.height);
        }
        let y = Math.floor(v.yMin / yMinor) * yMinor;
        for (let g = 0; y <= v.yMax && g < 600; y += yMinor, g++) {
          const py = Math.round(this.toScreenY(y)) + 0.5;
          ctx.moveTo(0, py);
          ctx.lineTo(this.width, py);
        }
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.strokeStyle = theme.gridMajor;
      ctx.lineWidth = this.settings.projectorMode ? 1.5 : 1;
      let x = Math.floor(v.xMin / xMajor) * xMajor;
      for (let g = 0; x <= v.xMax && g < 200; x += xMajor, g++) {
        const px = Math.round(this.toScreenX(x)) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, this.height);
      }
      let y = Math.floor(v.yMin / yMajor) * yMajor;
      for (let g = 0; y <= v.yMax && g < 200; y += yMajor, g++) {
        const py = Math.round(this.toScreenY(y)) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(this.width, py);
      }
      ctx.stroke();

      if (this.settings.showLabels) {
        ctx.font = `${this.settings.projectorMode ? 13 : 11}px "Inter", system-ui, sans-serif`;
        const originX = this.toScreenX(0);
        const originY = this.toScreenY(0);
        const labelY = Math.max(18, Math.min(this.height - 10, originY + 16));
        const labelX = Math.max(8, Math.min(this.width - 42, originX - 8));

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        let lx = Math.floor(v.xMin / xMajor) * xMajor;
        for (let g = 0; lx <= v.xMax && g < 120; lx += xMajor, g++) {
          if (Math.abs(lx) < xMajor * 1e-4) continue;
          const px = this.toScreenX(lx);
          if (px < 18 || px > this.width - 18) continue;
          const text = this.settings.piStep ? formatPiLabel(lx) : formatTick(lx);
          const yPos = Math.min(this.height - 18, labelY - 12);
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = theme.labelHalo;
          ctx.strokeText(text, px, yPos);
          ctx.fillStyle = theme.label;
          ctx.fillText(text, px, yPos);
        }

        ctx.textAlign = originX < 42 ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        const lxAnchor = originX < 42 ? Math.max(8, originX + 7) : labelX;
        let ly = Math.floor(v.yMin / yMajor) * yMajor;
        for (let g = 0; ly <= v.yMax && g < 120; ly += yMajor, g++) {
          if (Math.abs(ly) < yMajor * 1e-4) continue;
          const py = this.toScreenY(ly);
          if (py < 18 || py > this.height - 18) continue;
          const text = formatTick(ly);
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = theme.labelHalo;
          ctx.strokeText(text, lxAnchor, py);
          ctx.fillStyle = theme.label;
          ctx.fillText(text, lxAnchor, py);
        }
      }
    }

    drawPolarGrid(ctx, theme) {
      const v = this.viewport;
      const ox = this.toScreenX(0);
      const oy = this.toScreenY(0);
      const pxPerUnitX = this.width / (v.xMax - v.xMin);
      const pxPerUnitY = this.height / (v.yMax - v.yMin);
      const maxR = Math.hypot(
        Math.max(Math.abs(v.xMin), Math.abs(v.xMax)),
        Math.max(Math.abs(v.yMin), Math.abs(v.yMax))
      );
      const rStep = niceStep(((v.xMax - v.xMin) * 85) / this.width);

      ctx.beginPath();
      ctx.strokeStyle = theme.polarRing;
      ctx.lineWidth = 1;
      for (let r = rStep; r <= maxR * 1.05; r += rStep) {
        ctx.moveTo(ox + r * pxPerUnitX, oy);
        ctx.ellipse(ox, oy, r * pxPerUnitX, r * pxPerUnitY, 0, 0, Math.PI * 2);
      }
      ctx.stroke();

      ctx.beginPath();
      ctx.strokeStyle = theme.polarSpoke;
      for (let k = 0; k < 12; k++) {
        const angle = (k * Math.PI) / 6;
        ctx.moveTo(ox, oy);
        ctx.lineTo(this.toScreenX(maxR * Math.cos(angle)), this.toScreenY(maxR * Math.sin(angle)));
      }
      ctx.stroke();

      if (this.settings.showLabels) {
        ctx.font = '11px "Inter", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let r = rStep; r <= maxR; r += rStep) {
          const px = this.toScreenX(r);
          if (px > 16 && px < this.width - 16 && oy > -20 && oy < this.height - 16) {
            const text = formatTick(r);
            ctx.lineWidth = 3;
            ctx.strokeStyle = theme.labelHalo;
            ctx.strokeText(text, px, Math.max(6, oy + 5));
            ctx.fillStyle = theme.label;
            ctx.fillText(text, px, Math.max(6, oy + 5));
          }
        }
      }
    }

    drawAxes(ctx, theme) {
      const ox = this.toScreenX(0);
      const oy = this.toScreenY(0);
      ctx.save();
      ctx.strokeStyle = theme.axis;
      ctx.fillStyle = theme.axis;
      ctx.lineWidth = this.settings.projectorMode ? 2.2 : 1.5;

      if (oy >= -2 && oy <= this.height + 2) {
        ctx.beginPath();
        ctx.moveTo(0, oy);
        ctx.lineTo(this.width, oy);
        ctx.stroke();
        if (this.settings.showArrows) {
          ctx.beginPath();
          ctx.moveTo(this.width - 8, oy - 4.5);
          ctx.lineTo(this.width - 1, oy);
          ctx.lineTo(this.width - 8, oy + 4.5);
          ctx.stroke();
        }
        if (this.settings.showLabels) {
          ctx.font = 'italic 600 13px "Georgia", serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillText('x', this.width - 10, Math.max(18, oy - 7));
        }
      }

      if (ox >= -2 && ox <= this.width + 2) {
        ctx.beginPath();
        ctx.moveTo(ox, 0);
        ctx.lineTo(ox, this.height);
        ctx.stroke();
        if (this.settings.showArrows) {
          ctx.beginPath();
          ctx.moveTo(ox - 4.5, 8);
          ctx.lineTo(ox, 1);
          ctx.lineTo(ox + 4.5, 8);
          ctx.stroke();
        }
        if (this.settings.showLabels) {
          ctx.font = 'italic 600 13px "Georgia", serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText('y', Math.min(this.width - 18, ox + 9), 8);
        }
      }

      if (this.settings.showLabels && ox >= 16 && ox <= this.width - 16 && oy >= 12 && oy <= this.height - 20) {
        ctx.font = '11px "Inter", system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.lineWidth = 3;
        ctx.strokeStyle = theme.labelHalo;
        ctx.strokeText('0', ox - 6, oy + 5);
        ctx.fillStyle = theme.label;
        ctx.fillText('0', ox - 6, oy + 5);
      }
      ctx.restore();
    }

    drawExplicitInequality(ctx, item, evalEnv, evalCtx) {
      const c = item.compiled;
      const isY = c.kind === 'ineq_y';
      const isGreater = c.op === '>' || c.op === '>=';
      const fillColor = hexToRgba(item.color, 0.19 * (item.opacity ?? 1));
      const steps = Math.min(800, Math.max(240, Math.floor((isY ? this.width : this.height) * 0.8)));

      ctx.save();
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      if (isY) {
        const edgePy = isGreater ? 0 : this.height;
        const env = Object.assign({}, evalEnv);
        let inSeg = false, startPx = 0, lastPx = 0;
        for (let i = 0; i <= steps; i++) {
          const px = (i / steps) * this.width;
          env.x = this.toMathX(px);
          const y = c.fn(env, evalCtx, 0);
          if (Number.isFinite(y)) {
            const py = Math.max(-5000, Math.min(this.height + 5000, this.toScreenY(y)));
            if (!inSeg) { ctx.moveTo(px, edgePy); ctx.lineTo(px, py); startPx = px; inSeg = true; }
            else ctx.lineTo(px, py);
            lastPx = px;
          } else if (inSeg) {
            ctx.lineTo(lastPx, edgePy); ctx.lineTo(startPx, edgePy); ctx.closePath(); inSeg = false;
          }
        }
        if (inSeg) { ctx.lineTo(lastPx, edgePy); ctx.lineTo(startPx, edgePy); ctx.closePath(); }
      } else {
        const edgePx = isGreater ? this.width : 0;
        const env = Object.assign({}, evalEnv);
        let inSeg = false, startPy = 0, lastPy = 0;
        for (let i = 0; i <= steps; i++) {
          const py = (i / steps) * this.height;
          env.y = this.toMathY(py);
          const x = c.fn(env, evalCtx, 0);
          if (Number.isFinite(x)) {
            const px = Math.max(-5000, Math.min(this.width + 5000, this.toScreenX(x)));
            if (!inSeg) { ctx.moveTo(edgePx, py); ctx.lineTo(px, py); startPy = py; inSeg = true; }
            else ctx.lineTo(px, py);
            lastPy = py;
          } else if (inSeg) {
            ctx.lineTo(edgePx, lastPy); ctx.lineTo(edgePx, startPy); ctx.closePath(); inSeg = false;
          }
        }
        if (inSeg) { ctx.lineTo(edgePx, lastPy); ctx.lineTo(edgePx, startPy); ctx.closePath(); }
      }
      ctx.fill();
      ctx.restore();
    }

    drawExplicitY(ctx, item, c, evalEnv, evalCtx, boost) {
      this._strokeExplicitYFn(
        ctx,
        (x, env) => { env.x = x; return c.fn(env, evalCtx, 0); },
        item, evalEnv, boost,
        c.op === '<' || c.op === '>' ? 'dashed' : item.style,
        true
      );
    }

    drawFuncDef1D(ctx, item, c, evalEnv, evalCtx, boost) {
      const pn = c.params[0];
      this._strokeExplicitYFn(
        ctx,
        (x, env) => { env[pn] = x; return c.fn(env, evalCtx, 0); },
        item, evalEnv, boost, item.style, true
      );
    }

    _strokeExplicitYFn(ctx, evalAt, item, evalEnv, boost, styleOverride, allowReveal = true) {
      const v = this.viewport;
      const samples = Math.min(1800, Math.max(500, Math.floor(this.width * 1.5)));
      const maxI = allowReveal ? Math.floor(samples * this.revealProgress) : samples;
      const ySpan = v.yMax - v.yMin;
      const width = (item.width || 2.6) * boost;
      const env = Object.assign({}, evalEnv);

      ctx.save();
      ctx.strokeStyle = hexToRgba(item.color, item.opacity ?? 1);
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(this.getLineDash(styleOverride, width));
      if (allowReveal) this.applyGlow(ctx, hexToRgba(item.color, 0.72), 1);

      ctx.beginPath();
      let prevX = NaN, prevY = NaN, prevPy = NaN, penDown = false;
      let headPx = null, headPy = null;

      for (let i = 0; i <= maxI; i++) {
        const px = (i / samples) * this.width;
        const x = this.toMathX(px);
        const y = evalAt(x, env);

        if (!Number.isFinite(y) || Math.abs(y) > 1e12) {
          penDown = false; prevY = NaN; continue;
        }
        const py = this.toScreenY(y);
        const clampedPy = Math.max(-this.height * 4, Math.min(this.height * 5, py));

        if (penDown && Number.isFinite(prevY)) {
          const jump = Math.abs(y - prevY);
          const screenJump = Math.abs(py - prevPy);
          if (screenJump > this.height * 0.65 && jump > ySpan * 0.65) {
            const midY = evalAt((prevX + x) * 0.5, env);
            if (!Number.isFinite(midY) || (Math.abs(midY - prevY) > jump * 0.45 && Math.abs(midY - y) > jump * 0.45)) {
              penDown = false;
            } else if ((prevY > v.yMax && y < v.yMin) || (prevY < v.yMin && y > v.yMax)) {
              penDown = false;
            }
          }
        }
        if (!penDown) { ctx.moveTo(px, clampedPy); penDown = true; }
        else ctx.lineTo(px, clampedPy);

        prevX = x; prevY = y; prevPy = py;
        headPx = px; headPy = clampedPy;
      }

      ctx.stroke();

      // Leading glowing spark during animated curve draw-in
      if (allowReveal && this.revealProgress < 0.99 && headPx !== null && headPy >= -10 && headPy <= this.height + 10) {
        ctx.shadowColor = item.color;
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(headPx, headPy, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawExplicitX(ctx, item, c, evalEnv, evalCtx, boost) {
      const v = this.viewport;
      const samples = Math.min(1600, Math.max(450, Math.floor(this.height * 1.5)));
      const xSpan = v.xMax - v.xMin;
      const width = (item.width || 2.6) * boost;
      const style = c.op === '<' || c.op === '>' ? 'dashed' : item.style;
      const env = Object.assign({}, evalEnv);

      ctx.save();
      ctx.strokeStyle = hexToRgba(item.color, item.opacity ?? 1);
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(this.getLineDash(style, width));
      this.applyGlow(ctx, hexToRgba(item.color, 0.72), 1);

      ctx.beginPath();
      let prevX = NaN, prevPx = NaN, penDown = false;
      for (let i = 0; i <= samples; i++) {
        const py = (i / samples) * this.height;
        env.y = this.toMathY(py);
        const x = c.fn(env, evalCtx, 0);
        if (!Number.isFinite(x) || Math.abs(x) > 1e12) { penDown = false; prevX = NaN; continue; }
        const px = this.toScreenX(x);
        const clampedPx = Math.max(-this.width * 4, Math.min(this.width * 5, px));
        if (penDown && Number.isFinite(prevX) && Math.abs(px - prevPx) > this.width * 0.65 && Math.abs(x - prevX) > xSpan * 0.65) {
          penDown = false;
        }
        if (!penDown) { ctx.moveTo(clampedPx, py); penDown = true; }
        else ctx.lineTo(clampedPx, py);
        prevX = x; prevPx = px;
      }
      ctx.stroke();
      ctx.restore();
    }

    drawImplicitInequality(ctx, item, evalEnv, evalCtx) {
      const c = item.compiled;
      const cellPx = 4;
      const iw = Math.ceil(this.width / cellPx);
      const ih = Math.ceil(this.height / cellPx);
      this.ineqCanvas.width = iw;
      this.ineqCanvas.height = ih;
      const img = this.ineqCtx.createImageData(iw, ih);
      const data = img.data;
      const [r, g, b] = hexToRgb(item.color);
      const alpha = Math.round(58 * (item.opacity ?? 1));
      const op = c.op;
      const env = Object.assign({}, evalEnv);

      for (let iy = 0; iy < ih; iy++) {
        env.y = this.toMathY((iy + 0.5) * cellPx);
        for (let ix = 0; ix < iw; ix++) {
          env.x = this.toMathX((ix + 0.5) * cellPx);
          const val = c.fn(env, evalCtx, 0);
          if (!Number.isFinite(val)) continue;
          const inside =
            op === '<' ? val < 0 :
            op === '<=' ? val <= 0 :
            op === '>' ? val > 0 : val >= 0;
          if (inside) {
            const idx = (iy * iw + ix) * 4;
            data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = alpha;
          }
        }
      }
      this.ineqCtx.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.ineqCanvas, 0, 0, this.width, this.height);
      ctx.restore();
    }

    drawImplicitCurve(ctx, item, c, evalEnv, evalCtx, boost) {
      const cellPx = 6;
      const cols = Math.min(220, Math.max(80, Math.ceil(this.width / cellPx)));
      const rows = Math.min(180, Math.max(60, Math.ceil(this.height / cellPx)));
      const dx = (this.viewport.xMax - this.viewport.xMin) / cols;
      const dy = (this.viewport.yMax - this.viewport.yMin) / rows;
      const grid = new Float64Array((cols + 1) * (rows + 1));
      const env = Object.assign({}, evalEnv);

      for (let j = 0; j <= rows; j++) {
        env.y = this.viewport.yMax - j * dy;
        const rowOff = j * (cols + 1);
        for (let i = 0; i <= cols; i++) {
          env.x = this.viewport.xMin + i * dx;
          grid[rowOff + i] = c.fn(env, evalCtx, 0);
        }
      }

      const refine = (x1, y1, v1, x2, y2, v2) => {
        let ax = x1, ay = y1, av = v1, bx = x2, by = y2, bv = v2;
        if (!Number.isFinite(av) || !Number.isFinite(bv)) return null;
        for (let it = 0; it < 3; it++) {
          const denom = bv - av;
          let t = Math.abs(denom) > 1e-12 ? -av / denom : 0.5;
          if (t < 0 || t > 1) t = 0.5;
          const mx = ax + (bx - ax) * t, my = ay + (by - ay) * t;
          env.x = mx; env.y = my;
          const mv = c.fn(env, evalCtx, 0);
          if (!Number.isFinite(mv)) break;
          if (Math.abs(mv) < 1e-9) return [mx, my];
          if ((av < 0 && mv < 0) || (av > 0 && mv > 0)) { ax = mx; ay = my; av = mv; }
          else { bx = mx; by = my; bv = mv; }
        }
        const denom = bv - av;
        const t = Math.abs(denom) > 1e-12 ? Math.max(0, Math.min(1, -av / denom)) : 0.5;
        return [ax + (bx - ax) * t, ay + (by - ay) * t];
      };

      const TABLE = [
        [], [[3, 2]], [[2, 1]], [[3, 1]],
        [[0, 1]], [[3, 0], [2, 1]], [[0, 2]], [[3, 0]],
        [[3, 0]], [[0, 2]], [[3, 2], [0, 1]], [[0, 1]],
        [[3, 1]], [[2, 1]], [[3, 2]], []
      ];

      const width = (item.width || 2.6) * boost;
      const style = c.op === '<' || c.op === '>' ? 'dashed' : item.style;
      ctx.save();
      ctx.strokeStyle = hexToRgba(item.color, item.opacity ?? 1);
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.setLineDash(this.getLineDash(style, width));
      this.applyGlow(ctx, hexToRgba(item.color, 0.72), 1);
      ctx.beginPath();

      for (let j = 0; j < rows; j++) {
        const yTop = this.viewport.yMax - j * dy;
        const yBot = yTop - dy;
        const r0 = j * (cols + 1);
        const r1 = r0 + (cols + 1);
        for (let i = 0; i < cols; i++) {
          const v0 = grid[r0 + i], v1 = grid[r0 + i + 1], v2 = grid[r1 + i + 1], v3 = grid[r1 + i];
          if (!Number.isFinite(v0) || !Number.isFinite(v1) || !Number.isFinite(v2) || !Number.isFinite(v3)) continue;
          let idx = 0;
          if (v0 > 0) idx |= 8;
          if (v1 > 0) idx |= 4;
          if (v2 > 0) idx |= 2;
          if (v3 > 0) idx |= 1;
          const segs = TABLE[idx];
          if (!segs.length) continue;
          const xL = this.viewport.xMin + i * dx, xR = xL + dx;
          const getPt = (e) => e === 0 ? refine(xL, yTop, v0, xR, yTop, v1)
            : e === 1 ? refine(xR, yTop, v1, xR, yBot, v2)
            : e === 2 ? refine(xL, yBot, v3, xR, yBot, v2)
            : refine(xL, yTop, v0, xL, yBot, v3);
          for (const [a, b] of segs) {
            const pA = getPt(a), pB = getPt(b);
            if (!pA || !pB) continue;
            ctx.moveTo(this.toScreenX(pA[0]), this.toScreenY(pA[1]));
            ctx.lineTo(this.toScreenX(pB[0]), this.toScreenY(pB[1]));
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    drawPolarCurve(ctx, item, c, evalEnv, evalCtx, boost) {
      const tMin = Number.isFinite(item.tMin) ? item.tMin : 0;
      const tMax = Number.isFinite(item.tMax) ? item.tMax : Math.PI * 2;
      const steps = Math.max(400, Math.min(2400, Math.ceil(Math.abs(tMax - tMin) * 180)));
      const maxI = Math.floor(steps * this.revealProgress);
      const width = (item.width || 2.6) * boost;
      const env = Object.assign({}, evalEnv);

      ctx.save();
      ctx.strokeStyle = hexToRgba(item.color, item.opacity ?? 1);
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(this.getLineDash(item.style, width));
      this.applyGlow(ctx, hexToRgba(item.color, 0.72), 1);
      ctx.beginPath();

      let penDown = false, headPx = null, headPy = null;
      for (let i = 0; i <= maxI; i++) {
        const theta = tMin + (i / steps) * (tMax - tMin);
        env.theta = theta; env.t = theta;
        const r = c.fn(env, evalCtx, 0);
        if (!Number.isFinite(r) || Math.abs(r) > 1e6) { penDown = false; continue; }
        const ang = this.settings.angleMode === 'deg' ? (theta * Math.PI) / 180 : theta;
        const px = this.toScreenX(r * Math.cos(ang));
        const py = this.toScreenY(r * Math.sin(ang));
        if (!penDown) { ctx.moveTo(px, py); penDown = true; }
        else ctx.lineTo(px, py);
        headPx = px; headPy = py;
      }
      ctx.stroke();

      if (this.revealProgress < 0.99 && headPx !== null) {
        ctx.shadowColor = item.color; ctx.shadowBlur = 16; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(headPx, headPy, 3.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    drawParametricCurve(ctx, item, c, evalEnv, evalCtx, boost) {
      const tMin = Number.isFinite(item.tMin) ? item.tMin : 0;
      const tMax = Number.isFinite(item.tMax) ? item.tMax : Math.PI * 2;
      const steps = Math.max(480, Math.min(2800, Math.ceil(Math.abs(tMax - tMin) * 190)));
      const maxI = Math.floor(steps * this.revealProgress);
      const width = (item.width || 2.6) * boost;
      const env = Object.assign({}, evalEnv);

      ctx.save();
      ctx.strokeStyle = hexToRgba(item.color, item.opacity ?? 1);
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(this.getLineDash(item.style, width));
      this.applyGlow(ctx, hexToRgba(item.color, 0.72), 1);
      ctx.beginPath();

      let penDown = false, headPx = null, headPy = null;
      for (let i = 0; i <= maxI; i++) {
        const t = tMin + (i / steps) * (tMax - tMin);
        env.t = t;
        const x = c.fx(env, evalCtx, 0);
        const y = c.fy(env, evalCtx, 0);
        if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e8 || Math.abs(y) > 1e8) {
          penDown = false; continue;
        }
        const px = this.toScreenX(x), py = this.toScreenY(y);
        if (!penDown) { ctx.moveTo(px, py); penDown = true; }
        else ctx.lineTo(px, py);
        headPx = px; headPy = py;
      }
      ctx.stroke();

      if (this.revealProgress < 0.99 && headPx !== null) {
        ctx.shadowColor = item.color; ctx.shadowBlur = 16; ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(headPx, headPy, 3.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    drawPoint(ctx, item, evalEnv, evalCtx, theme) {
      const c = item.compiled;
      const x = c.fx(evalEnv, evalCtx, 0);
      const y = c.fy(evalEnv, evalCtx, 0);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const px = this.toScreenX(x), py = this.toScreenY(y);
      const isSelected = item.id === this.selectedItemId;
      const rad = (this.settings.projectorMode ? 7 : 5.5) + (isSelected ? 1.5 : 0);

      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, rad + 5, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(item.color, 0.22);
      ctx.fill();

      this.applyGlow(ctx, item.color, 1.2);
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.bg;
      ctx.stroke();

      if (item.showLabel) {
        const txt = item.label
          ? `${item.label} (${formatCoord(x)}, ${formatCoord(y)})`
          : `(${formatCoord(x)}, ${formatCoord(y)})`;
        ctx.font = '600 12px "Inter", system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = theme.labelHalo;
        ctx.strokeText(txt, px + rad + 7, py - 2);
        ctx.fillStyle = item.color;
        ctx.fillText(txt, px + rad + 7, py - 2);
      }
      ctx.restore();
    }

    drawTable(ctx, item, theme, boost) {
      const pts = [];
      for (const row of item.rows || []) {
        const x = parseFloat(row.x), y = parseFloat(row.y);
        if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y });
      }
      if (!pts.length) return;

      // Regression curve (supports Linear, Quadratic & Exponential!)
      if (item.showRegression && item.regression && item.regression.predict) {
        const samples = 240;
        ctx.save();
        ctx.strokeStyle = hexToRgba(item.color, 0.8);
        ctx.lineWidth = 2.2 * boost;
        ctx.setLineDash([7, 5]);
        this.applyGlow(ctx, hexToRgba(item.color, 0.55), 0.8);
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i <= samples; i++) {
          const x = this.viewport.xMin + (i / samples) * (this.viewport.xMax - this.viewport.xMin);
          const y = item.regression.predict(x);
          if (!Number.isFinite(y) || Math.abs(y) > 1e8) { pen = false; continue; }
          const px = this.toScreenX(x), py = this.toScreenY(y);
          if (!pen) { ctx.moveTo(px, py); pen = true; }
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      if (item.showLine && pts.length > 1) {
        const sorted = pts.slice().sort((a, b) => a.x - b.x);
        ctx.save();
        ctx.strokeStyle = hexToRgba(item.color, 0.85);
        ctx.lineWidth = 2 * boost;
        ctx.beginPath();
        sorted.forEach((p, idx) => {
          const px = this.toScreenX(p.x), py = this.toScreenY(p.y);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      this.applyGlow(ctx, item.color, 0.9);
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(this.toScreenX(p.x), this.toScreenY(p.y), 5 * boost, 0, Math.PI * 2);
        ctx.fillStyle = item.color;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = theme.bg;
        ctx.stroke();
      }
      ctx.restore();
    }

    computePOIs(items, evalEnv, evalCtx) {
      this.pois = [];
      const active = items.find((it) => it.id === this.selectedItemId && it.visible && it.type === 'expr' && it.compiled);
      if (!active) return;

      const makeEval = (item) => {
        const c = item.compiled;
        if (c.kind === 'explicit_y' || c.kind === 'ineq_y') return (x) => c.fn(Object.assign({}, evalEnv, { x }), evalCtx, 0);
        if (c.kind === 'funcdef' && c.plottable1D) {
          const pn = c.params[0];
          return (x) => c.fn(Object.assign({}, evalEnv, { [pn]: x }), evalCtx, 0);
        }
        return null;
      };
      const f = makeEval(active);
      if (!f) return;

      const v = this.viewport;
      const samples = 360;
      const dx = (v.xMax - v.xMin) / samples;
      const found = [];

      const bisect = (fn, a, b) => {
        let fa = fn(a), fb = fn(b);
        if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
        if (Math.abs(fa) < 1e-10) return a;
        if (Math.abs(fb) < 1e-10) return b;
        if (fa * fb > 0) return null;
        for (let i = 0; i < 24; i++) {
          const m = (a + b) * 0.5, fm = fn(m);
          if (!Number.isFinite(fm)) return null;
          if (Math.abs(fm) < 1e-10) return m;
          if ((fa < 0 && fm < 0) || (fa > 0 && fm > 0)) { a = m; fa = fm; }
          else { b = m; fb = fm; }
        }
        const m = (a + b) * 0.5;
        return Math.abs(fn(m)) < 1e-2 ? m : null;
      };

      const pushUnique = (poi) => {
        if (!Number.isFinite(poi.x) || !Number.isFinite(poi.y)) return;
        if (poi.x < v.xMin || poi.x > v.xMax || poi.y < v.yMin || poi.y > v.yMax) return;
        const px = this.toScreenX(poi.x), py = this.toScreenY(poi.y);
        for (const ex of found) if (Math.hypot(ex.px - px, ex.py - py) < 10) return;
        found.push(Object.assign(poi, { px, py }));
      };

      if (v.xMin <= 0 && v.xMax >= 0) {
        const y0 = f(0);
        if (Number.isFinite(y0)) pushUnique({ x: 0, y: y0, kind: 'y-intercept', color: active.color });
      }

      const h = dx * 0.05;
      let prevX = v.xMin, prevY = f(prevX);
      let prevD = (f(prevX + h) - f(prevX - h)) / (2 * h);
      for (let i = 1; i <= samples; i++) {
        const x = v.xMin + i * dx, y = f(x);
        const d = (f(x + h) - f(x - h)) / (2 * h);
        if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y <= 0 && Math.abs(y - prevY) < (v.yMax - v.yMin) * 2) {
          const rx = bisect(f, prevX, x);
          if (rx !== null) pushUnique({ x: rx, y: 0, kind: 'root', color: active.color });
        }
        if (Number.isFinite(prevD) && Number.isFinite(d) && prevD * d < 0) {
          const ex = bisect((t) => (f(t + h) - f(t - h)) / (2 * h), prevX, x);
          if (ex !== null) {
            const ey = f(ex);
            if (Number.isFinite(ey)) pushUnique({ x: ex, y: ey, kind: prevD > 0 ? 'maximum' : 'minimum', color: active.color });
          }
        }
        prevX = x; prevY = y; prevD = d;
      }

      for (const other of items) {
        if (other.id === active.id || !other.visible || other.type !== 'expr' || !other.compiled) continue;
        const g = makeEval(other);
        if (!g) continue;
        const diff = (t) => f(t) - g(t);
        let px0 = v.xMin, pd0 = diff(px0);
        for (let i = 1; i <= samples; i++) {
          const x = v.xMin + i * dx, dv = diff(x);
          if (Number.isFinite(pd0) && Number.isFinite(dv) && pd0 * dv <= 0 && Math.abs(dv - pd0) < (v.yMax - v.yMin) * 2) {
            const ix = bisect(diff, px0, x);
            if (ix !== null) {
              const iy = f(ix);
              if (Number.isFinite(iy)) pushUnique({ x: ix, y: iy, kind: 'intersection', color: active.color });
            }
          }
          px0 = x; pd0 = dv;
        }
      }
      this.pois = found.slice(0, 40);
    }

    drawPOIs(ctx, theme) {
      if (!this.pois.length) return;
      ctx.save();
      for (const poi of this.pois) {
        const px = this.toScreenX(poi.x), py = this.toScreenY(poi.y);
        poi.px = px; poi.py = py;
        const isActive =
          (this.hoverPOI && Math.hypot(this.hoverPOI.x - poi.x, this.hoverPOI.y - poi.y) < 1e-6) ||
          (this.pinnedPOI && Math.hypot(this.pinnedPOI.x - poi.x, this.pinnedPOI.y - poi.y) < 1e-6);
        if (isActive && this.settings.glow) { ctx.shadowColor = theme.poiHover; ctx.shadowBlur = 12; }
        else ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(px, py, isActive ? 5.8 : 4.2, 0, Math.PI * 2);
        ctx.fillStyle = isActive ? theme.poiHover : theme.poiFill;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = theme.poiStroke;
        ctx.stroke();
      }
      ctx.restore();
    }

    drawPill(ctx, px, py, text, theme, accentColor) {
      ctx.save();
      ctx.font = '600 12px "Inter", system-ui, sans-serif';
      const padX = 9, h = 25, w = ctx.measureText(text).width + padX * 2;
      let bx = px + 11, by = py - h - 9;
      if (bx + w > this.width - 8) bx = px - w - 11;
      if (by < 8) by = py + 12;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = theme.tooltipBg;
      ctx.strokeStyle = accentColor || theme.tooltipBorder;
      ctx.lineWidth = 1.25;
      const r = 7;
      ctx.beginPath();
      ctx.moveTo(bx + r, by);
      ctx.lineTo(bx + w - r, by);
      ctx.quadraticCurveTo(bx + w, by, bx + w, by + r);
      ctx.lineTo(bx + w, by + h - r);
      ctx.quadraticCurveTo(bx + w, by + h, bx + w - r, by + h);
      ctx.lineTo(bx + r, by + h);
      ctx.quadraticCurveTo(bx, by + h, bx, by + h - r);
      ctx.lineTo(bx, by + r);
      ctx.quadraticCurveTo(bx, by, bx + r, by);
      ctx.closePath();
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();
      ctx.fillStyle = theme.tooltipText;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + padX, by + h / 2 + 0.5);
      ctx.restore();
    }

    drawHoverAndTooltips(ctx, theme) {
      const targetPOI = this.hoverPOI || this.pinnedPOI;
      if (targetPOI) {
        const px = this.toScreenX(targetPOI.x), py = this.toScreenY(targetPOI.y);
        this.drawPill(ctx, px, py, `${targetPOI.kind}: (${formatCoord(targetPOI.x)}, ${formatCoord(targetPOI.y)})`, theme, theme.poiHover);
        return;
      }
      if (this.hoverTrace) {
        const t = this.hoverTrace;
        ctx.save();
        ctx.beginPath();
        ctx.arc(t.px, t.py, 8, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(t.color, 0.24);
        ctx.fill();
        this.applyGlow(ctx, t.color, 1.2);
        ctx.beginPath();
        ctx.arc(t.px, t.py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = t.color;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = theme.bg;
        ctx.stroke();
        ctx.restore();
        this.drawPill(ctx, t.px, t.py, `(${formatCoord(t.x)}, ${formatCoord(t.y)})`, theme, hexToRgba(t.color, 0.72));
      }
    }

    hitTestPOI(px, py) {
      let best = null, bestD = 12;
      for (const poi of this.pois) {
        const d = Math.hypot(this.toScreenX(poi.x) - px, this.toScreenY(poi.y) - py);
        if (d < bestD) { bestD = d; best = poi; }
      }
      return best;
    }

    hitTestCurve(px, py, items, evalEnv, evalCtx) {
      const mx = this.toMathX(px);
      let best = null, bestDist = 14;
      for (const item of items) {
        if (!item.visible || item.type !== 'expr' || !item.compiled) continue;
        const c = item.compiled;
        if (c.kind === 'explicit_y' || c.kind === 'ineq_y' || (c.kind === 'funcdef' && c.plottable1D)) {
          const env = Object.assign({}, evalEnv);
          if (c.kind === 'funcdef') env[c.params[0]] = mx;
          else env.x = mx;
          const y = c.fn(env, evalCtx, 0);
          if (Number.isFinite(y)) {
            const spy = this.toScreenY(y), dist = Math.abs(spy - py);
            if (dist < bestDist) { bestDist = dist; best = { itemId: item.id, x: mx, y, px, py: spy, color: item.color }; }
          }
        } else if (c.kind === 'point') {
          const x = c.fx(evalEnv, evalCtx, 0), y = c.fy(evalEnv, evalCtx, 0);
          if (Number.isFinite(x) && Number.isFinite(y)) {
            const spx = this.toScreenX(x), spy = this.toScreenY(y), dist = Math.hypot(spx - px, spy - py);
            if (dist < bestDist) { bestDist = dist; best = { itemId: item.id, x, y, px: spx, py: spy, color: item.color, isPoint: true }; }
          }
        } else if (c.kind === 'explicit_x' || c.kind === 'ineq_x') {
          const my = this.toMathY(py);
          const x = c.fn(Object.assign({}, evalEnv, { y: my }), evalCtx, 0);
          if (Number.isFinite(x)) {
            const spx = this.toScreenX(x), dist = Math.abs(spx - px);
            if (dist < bestDist) { bestDist = dist; best = { itemId: item.id, x, y: my, px: spx, py, color: item.color }; }
          }
        }
      }
      return best;
    }

    exportPNG(watermark = 'AETHER · Made by Purvansh Lilhare') {
      const out = document.createElement('canvas');
      out.width = this.canvas.width;
      out.height = this.canvas.height;
      const octx = out.getContext('2d');
      octx.drawImage(this.canvas, 0, 0);
      if (watermark) {
        const theme = THEMES[this.settings.theme] || THEMES.obsidian;
        octx.save();
        octx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        octx.font = '600 11px "Inter", system-ui, sans-serif';
        octx.fillStyle = theme.isDark ? 'rgba(226,232,240,0.45)' : 'rgba(15,23,42,0.42)';
        octx.textAlign = 'right';
        octx.textBaseline = 'bottom';
        octx.fillText(watermark, this.width - 14, this.height - 12);
        octx.restore();
      }
      return out.toDataURL('image/png');
    }

    exportSVG(items, evalEnv, evalCtx) {
      const theme = THEMES[this.settings.theme] || THEMES.obsidian;
      const w = this.width, h = this.height;
      const parts = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`,
        `<rect width="100%" height="100%" fill="${theme.bg}"/>`
      ];
      if (this.settings.showAxes) {
        const ox = this.toScreenX(0), oy = this.toScreenY(0);
        parts.push(`<line x1="0" y1="${oy}" x2="${w}" y2="${oy}" stroke="${theme.axis}" stroke-width="1.5"/>`);
        parts.push(`<line x1="${ox}" y1="0" x2="${ox}" y2="${h}" stroke="${theme.axis}" stroke-width="1.5"/>`);
      }
      const samples = 600;
      for (const item of items) {
        if (!item.visible || item.type !== 'expr' || !item.compiled) continue;
        const c = item.compiled;
        if (c.kind !== 'explicit_y' && !(c.kind === 'funcdef' && c.plottable1D)) continue;
        const env = Object.assign({}, evalEnv);
        const segs = [];
        let cur = [];
        for (let i = 0; i <= samples; i++) {
          const px = (i / samples) * w, x = this.toMathX(px);
          if (c.kind === 'funcdef') env[c.params[0]] = x; else env.x = x;
          const y = c.fn(env, evalCtx, 0);
          if (!Number.isFinite(y) || Math.abs(y) > 1e6) { if (cur.length > 1) segs.push(cur); cur = []; continue; }
          const py = this.toScreenY(y);
          if (py < -h || py > h * 2) { if (cur.length > 1) segs.push(cur); cur = []; continue; }
          cur.push(`${px.toFixed(1)},${py.toFixed(1)}`);
        }
        if (cur.length > 1) segs.push(cur);
        for (const s of segs) {
          parts.push(`<polyline fill="none" stroke="${item.color}" stroke-width="${item.width || 2.5}" stroke-linecap="round" points="${s.join(' ')}"/>`);
        }
      }
      parts.push(`<text x="${w - 12}" y="${h - 10}" text-anchor="end" font-family="Inter, sans-serif" font-size="11" fill="${theme.label}" opacity="0.55">AETHER · Made by Purvansh Lilhare</text>`);
      parts.push('</svg>');
      return parts.join('\n');
    }
  }

  root.GraphRenderer = GraphRenderer;
  root.GraphRendererThemes = THEMES;
  root.GraphRendererUtil = { formatCoord, formatTick, hexToRgba };
})(typeof globalThis !== 'undefined' ? globalThis : window);
