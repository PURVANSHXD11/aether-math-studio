/* ============================================================================
 * AETHER Math Studio — Application Controller
 * Made by Purvansh Lilhare · purvanshlilhare10@gmail.com
 * Smooth 2D/3D switching, eased camera zoom, curve draw-in animation,
 * Calculus Lab, Command Palette (Ctrl+K), multi-model regression, glow,
 * 4 vibe themes, SVG/PNG/JSON export, auto-save, and undo/redo.
 * ============================================================================ */
(function () {
  'use strict';

  const {
    parseExpression, toLatex, linearRegression, quadraticRegression, exponentialRegression,
    numericIntegral, numericArcLength, formatNumber
  } = window.MathEngine;
  const { CREATOR, PALETTE, THEME_OPTIONS, PRESETS, QUICK_TEMPLATES } = window.GraphPresets;
  const STORAGE_KEY = 'aether_math_studio_v2';

  const $ = (id) => document.getElementById(id);
  const canvas2D = $('graph-canvas');
  const canvas3D = $('surface-canvas');
  const renderer = new window.GraphRenderer(canvas2D);
  const renderer3D = new window.Surface3DRenderer(canvas3D);
  const audio = new window.AudioEngine();
  renderer.audio = audio;

  const exprListEl = $('expr-list');
  const newRowNumEl = $('new-row-num');
  const titleInput = $('graph-title');
  const sidebar = $('sidebar');
  const resizer = $('sidebar-resizer');
  const btnExpandSidebar = $('btn-expand-sidebar');
  const keypad = $('math-keypad');
  const toastEl = $('toast');

  // State
  let nextId = 1;
  let currentMode = '2d'; // '2d' | '3d'
  let state = { title: 'Cyber Harmonics', items: [] };
  let undoStack = [];
  let redoStack = [];
  let colorCursor = 0;
  let lastFocusedInput = null;
  let styleTargetId = null;
  let toastTimer = null;
  let dragItemId = null;
  let saveTimer = null;

  let evalEnv = {};
  let evalCtx = { angleMode: 'rad', funcs: {} };

  // Smooth animation state
  let drawAnimStart = 0;
  let drawAnimActive = false;
  let viewportAnim = null; // { from, to, start, dur }
  let rafId = null;
  let lastFrameTime = 0;

  function makeId() { return `item_${nextId++}`; }
  function nextColor() {
    const c = PALETTE[colorCursor % PALETTE.length].hex;
    colorCursor++;
    return c;
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  // ── Serialization, Auto-save & Undo/Redo ─────────────────────────────────
  function serializeCore() {
    return JSON.stringify({
      title: state.title,
      mode: currentMode,
      viewport: renderer.viewport,
      settings: renderer.settings,
      surface3D: {
        expr: renderer3D.expr,
        colormap: renderer3D.colormap,
        showWireframe: renderer3D.showWireframe,
        autoRotate: renderer3D.autoRotate,
        resolution: renderer3D.resolution
      },
      items: state.items.map((it) => {
        const copy = Object.assign({}, it);
        delete copy.compiled;
        delete copy.regression;
        delete copy.evalValue;
        return copy;
      })
    });
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, serializeCore()); } catch (_) {}
    }, 500);
  }

  function pushUndo() {
    const snap = serializeCore();
    if (undoStack.length && undoStack[undoStack.length - 1] === snap) return;
    undoStack.push(snap);
    if (undoStack.length > 60) undoStack.shift();
    redoStack = [];
    updateHistoryButtons();
  }

  function restoreSnapshot(snap) {
    try {
      const data = JSON.parse(snap);
      state.title = data.title || 'Untitled Graph';
      titleInput.value = state.title;
      if (data.viewport) Object.assign(renderer.viewport, data.viewport);
      if (data.settings) Object.assign(renderer.settings, data.settings);
      if (data.surface3D) {
        renderer3D.colormap = data.surface3D.colormap || 'cyber';
        renderer3D.showWireframe = data.surface3D.showWireframe ?? true;
        renderer3D.autoRotate = data.surface3D.autoRotate ?? true;
        renderer3D.resolution = data.surface3D.resolution || 32;
        if (data.surface3D.expr) {
          renderer3D.compile(data.surface3D.expr);
          $('input-3d-expr').value = data.surface3D.expr;
        }
      }
      state.items = (data.items || []).map((it) => Object.assign({}, it));
      applyThemeAndSettingsUI();
      setMode(data.mode === '3d' ? '3d' : '2d', true);
      recompileAll();
      renderSidebar();
      refreshCalcLab();
      renderActiveCanvas();
    } catch (_) {}
  }

  function updateHistoryButtons() {
    $('btn-undo').disabled = undoStack.length === 0;
    $('btn-redo').disabled = redoStack.length === 0;
  }

  // ── Mode Switching (2D ↔ 3D) ─────────────────────────────────────────────
  function setMode(mode, skipResize = false) {
    currentMode = mode;
    $('mode-2d').classList.toggle('active', mode === '2d');
    $('mode-2d').setAttribute('aria-selected', String(mode === '2d'));
    $('mode-3d').classList.toggle('active', mode === '3d');
    $('mode-3d').setAttribute('aria-selected', String(mode === '3d'));

    const is3D = mode === '3d';
    canvas2D.hidden = is3D;
    canvas3D.hidden = !is3D;
    $('controls-2d').hidden = is3D;
    $('hud-2d').hidden = is3D || !keypad.hidden;
    $('panel-3d').hidden = !is3D;
    if (is3D) {
      $('calc-lab-panel').hidden = true;
      $('settings-popover').hidden = true;
      renderer3D.theme = renderer.settings.theme;
      if (!skipResize) renderer3D.resize();
      ensureMasterLoop();
    } else {
      if (!skipResize) {
        renderer.resize();
        renderer.matchAspectRatio();
      }
      renderer.render(state.items, evalEnv, evalCtx);
    }
    sync3DPanelUI();
    scheduleSave();
  }

  function sync3DPanelUI() {
    $('opt-3d-wire').checked = renderer3D.showWireframe;
    $('opt-3d-rotate').checked = renderer3D.autoRotate;
    $('range-3d-res').value = renderer3D.resolution;
    $('error-3d').hidden = !renderer3D.error;
    if (renderer3D.error) $('error-3d').textContent = renderer3D.error;
    document.querySelectorAll('#colormap-pills button').forEach((b) => {
      b.classList.toggle('active', b.dataset.cmap === renderer3D.colormap);
    });
    const sub = renderer3D.subMode || 'cartesian';
    $('inputs-3d-cartesian').hidden = sub !== 'cartesian';
    $('inputs-3d-polar').hidden = sub !== 'polar';
    $('inputs-3d-parametric').hidden = sub !== 'parametric';
    document.querySelectorAll('#tabs-3d-submode button').forEach((b) => b.classList.toggle('active', b.dataset.sub3d === sub));
    document.querySelectorAll('#tabs-polar-kind button').forEach((b) => b.classList.toggle('active', b.dataset.pk === renderer3D.polarKind));
    $('badge-3d-mode').textContent = sub === 'parametric'
      ? '(x(t), y(t), z(t))'
      : sub === 'polar'
        ? (renderer3D.polarKind === 'spherical' ? 'r = f(θ, φ, t)' : 'z = f(r, θ, t)')
        : 'z = f(x, y, t)';
  }

  // ── Compilation & Evaluation ─────────────────────────────────────────────
  function computeRegression(item) {
    const pts = (item.rows || []).map((r) => ({ x: parseFloat(r.x), y: parseFloat(r.y) }));
    const model = item.fitModel || 'linear';
    if (model === 'quadratic') return quadraticRegression(pts) || linearRegression(pts);
    if (model === 'exponential') return exponentialRegression(pts) || linearRegression(pts);
    return linearRegression(pts);
  }

  function recompileAll() {
    evalCtx = { angleMode: renderer.settings.angleMode, funcs: {} };
    evalEnv = {};

    const knownNames = new Set();
    const knownFuncs = new Set();
    for (const item of state.items) {
      if (item.type !== 'expr') continue;
      const t = (item.text || '').trim();
      const fnM = t.match(/^([a-zA-Z][a-zA-Z0-9_]*)\s*\(([^)]+)\)\s*=/);
      if (fnM) { knownFuncs.add(fnM[1]); knownNames.add(fnM[1]); continue; }
      const varM = t.match(/^([a-zA-Z][a-zA-Z0-9_]*)\s*=/);
      if (varM && !['x', 'y', 'r', 't', 'theta'].includes(varM[1])) knownNames.add(varM[1]);
    }

    for (const item of state.items) {
      if (item.type === 'table') {
        item.regression = computeRegression(item);
        continue;
      }
      if (item.type !== 'expr') continue;
      item.compiled = parseExpression(item.text || '', knownNames, knownFuncs);
      item.evalValue = undefined;
    }

    for (const item of state.items) {
      if (item.type !== 'expr' || !item.compiled || item.compiled.kind !== 'funcdef') continue;
      const c = item.compiled;
      evalCtx.funcs[c.name] = {
        params: c.params,
        call: (args, ctx, depth) => {
          const localEnv = Object.assign({}, evalEnv);
          for (let i = 0; i < c.params.length; i++) localEnv[c.params[i]] = args[i];
          return c.fn(localEnv, ctx, depth);
        }
      };
    }

    for (let pass = 0; pass < 2; pass++) {
      for (const item of state.items) {
        if (item.type !== 'expr' || !item.compiled || item.compiled.kind !== 'assign') continue;
        const c = item.compiled;
        const val = c.fn(evalEnv, evalCtx, 0);
        if (Number.isFinite(val)) {
          evalEnv[c.name] = val;
          item.evalValue = val;
          if (item.min === undefined) item.min = val >= -10 && val <= 10 ? -10 : Math.floor(val - 10);
          if (item.max === undefined) item.max = val >= -10 && val <= 10 ? 10 : Math.ceil(val + 10);
          if (item.step === undefined) item.step = 0.1;
          if (item.speed === undefined) item.speed = 1;
          if (!item.loopMode) item.loopMode = 'oscillate';
          if (item.animDir === undefined) item.animDir = 1;
        }
      }
    }

    for (const item of state.items) {
      if (item.type !== 'expr' || !item.compiled || item.compiled.kind !== 'scalar') continue;
      item.evalValue = item.compiled.fn(evalEnv, evalCtx, 0);
    }

    renderer.computePOIs(state.items, evalEnv, evalCtx);
  }

  function getMissingVars(item) {
    if (!item || item.type !== 'expr' || !item.compiled || !item.compiled.freeVars) return [];
    const defined = new Set(Object.keys(evalEnv));
    const missing = [];
    for (const v of item.compiled.freeVars) {
      if (!defined.has(v) && !missing.includes(v)) missing.push(v);
    }
    return missing;
  }

  function renderActiveCanvas() {
    if (currentMode === '3d') {
      renderer3D.theme = renderer.settings.theme;
      renderer3D.render(evalEnv, evalCtx);
    } else {
      renderer.render(state.items, evalEnv, evalCtx);
      syncBoundsInputs();
    }
  }

  function syncBoundsInputs() {
    const v = renderer.viewport;
    if (document.activeElement !== $('bound-xmin')) $('bound-xmin').value = Number(v.xMin.toFixed(3));
    if (document.activeElement !== $('bound-xmax')) $('bound-xmax').value = Number(v.xMax.toFixed(3));
    if (document.activeElement !== $('bound-ymin')) $('bound-ymin').value = Number(v.yMin.toFixed(3));
    if (document.activeElement !== $('bound-ymax')) $('bound-ymax').value = Number(v.yMax.toFixed(3));
  }

  // ── Animations: Draw-In, Smooth Zoom, Sliders & 3D Orbit ─────────────────
  function triggerDrawInAnimation() {
    if (currentMode !== '2d') return;
    renderer.revealProgress = 0.01;
    drawAnimStart = performance.now();
    drawAnimActive = true;
    ensureMasterLoop();
  }

  function animateViewportTo(targetVp, dur = 320) {
    viewportAnim = {
      from: Object.assign({}, renderer.viewport),
      to: Object.assign({}, targetVp),
      start: performance.now(),
      dur
    };
    ensureMasterLoop();
  }

  function ensureMasterLoop() {
    if (rafId) return;
    lastFrameTime = performance.now();
    rafId = requestAnimationFrame(masterLoop);
  }

  function masterLoop(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    let keepGoing = false;
    let need2DRender = false;

    // 1. Curve draw-in animation (smooth ease-out cubic)
    if (drawAnimActive) {
      const t = Math.min(1, (now - drawAnimStart) / 900);
      renderer.revealProgress = 1 - Math.pow(1 - t, 3);
      need2DRender = true;
      if (t < 1) keepGoing = true;
      else drawAnimActive = false;
    }

    // 2. Smooth eased viewport zoom/home
    if (viewportAnim) {
      const t = Math.min(1, (now - viewportAnim.start) / viewportAnim.dur);
      const ease = 1 - Math.pow(1 - t, 3);
      const f = viewportAnim.from, to = viewportAnim.to;
      renderer.viewport.xMin = f.xMin + (to.xMin - f.xMin) * ease;
      renderer.viewport.xMax = f.xMax + (to.xMax - f.xMax) * ease;
      renderer.viewport.yMin = f.yMin + (to.yMin - f.yMin) * ease;
      renderer.viewport.yMax = f.yMax + (to.yMax - f.yMax) * ease;
      need2DRender = true;
      if (t < 1) keepGoing = true;
      else {
        viewportAnim = null;
        renderer.computePOIs(state.items, evalEnv, evalCtx);
      }
    }

    // 3. Slider animations
    let anySliderPlaying = false;
    for (const item of state.items) {
      if (!item.playing || item.type !== 'expr' || !item.compiled || item.compiled.kind !== 'assign') continue;
      anySliderPlaying = true;
      const min = Number.isFinite(item.min) ? item.min : -5;
      const max = Number.isFinite(item.max) ? item.max : 5;
      const speed = Math.max(0.01, max - min) * 0.24 * (item.speed || 1);
      let val = item.evalValue + (item.animDir || 1) * speed * dt;
      if (item.loopMode === 'loop') {
        if (val > max) val = min;
        if (val < min) val = max;
      } else {
        if (val >= max) { val = max; item.animDir = -1; }
        if (val <= min) { val = min; item.animDir = 1; }
      }
      item.text = `${item.compiled.name} = ${Number(val.toFixed(3))}`;
      const txt = exprListEl.querySelector(`[data-item-id="${item.id}"]`);
      if (txt && document.activeElement !== txt) txt.value = item.text;
      const row = exprListEl.querySelector(`.expr-row[data-id="${item.id}"]`);
      if (row) {
        const slider = row.querySelector('.slider-range');
        if (slider) slider.value = val;
      }
    }

    if (anySliderPlaying) {
      keepGoing = true;
      recompileAll();
      refreshDependentReadouts();
      if (!$('calc-lab-panel').hidden) updateCalcReadouts();
      need2DRender = true;
    }

    // Live Audio FFT Sampling
    const audioActive = audio.mode !== 'off';
    if (audioActive) {
      audio.sample(dt);
      evalEnv.amp = audio.amp;
      evalEnv.bass = audio.bass;
      evalEnv.mid = audio.mid;
      evalEnv.treble = audio.treble;
      keepGoing = true;
      need2DRender = true;
    }

    if (currentMode === '3d') {
      renderer3D.step(dt);
      renderer3D.theme = renderer.settings.theme;
      renderer3D.render(evalEnv, evalCtx, audio);
      keepGoing = true;
    } else if (need2DRender) {
      renderer.render(state.items, evalEnv, evalCtx);
      syncBoundsInputs();
    }

    if (keepGoing) {
      rafId = requestAnimationFrame(masterLoop);
    } else {
      rafId = null;
    }
  }

  function refreshDependentReadouts() {
    state.items.forEach((other) => {
      if (other.type !== 'expr' || !other.compiled) return;
      if (other.compiled.kind === 'scalar' || other.compiled.kind === 'point') {
        const oSlot = exprListEl.querySelector(`[data-meta-for="${other.id}"]`);
        if (oSlot) populateExprMeta(oSlot, other);
      }
    });
  }

  // ── Sidebar Rendering ────────────────────────────────────────────────────
  function swatchIconSVG(item) {
    if (item.type === 'note') return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 4h10M3 8h10M3 12h6"/></svg>`;
    if (item.type === 'table') return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M8 2.5v11M2.5 6.5h11"/></svg>`;
    const c = item.compiled;
    if (c && c.kind === 'error') return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3.5v5.5M8 12v.3"/></svg>`;
    if (c && c.kind === 'assign') return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2.5 8h11"/><circle cx="9.5" cy="8" r="2.2" fill="currentColor"/></svg>`;
    if (c && c.kind === 'scalar') return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3.5 6h9M3.5 10h9"/></svg>`;
    if (c && c.kind === 'point') return `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3" fill="currentColor"/></svg>`;
    if (c && (c.kind === 'ineq_y' || c.kind === 'ineq_x' || c.kind === 'ineq_implicit')) {
      return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12L14 4" stroke-dasharray="2.5 2"/><path d="M2 12L14 4V14H2Z" fill="currentColor" opacity="0.38" stroke="none"/></svg>`;
    }
    return `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 10.5C4.5 4, 6.5 4, 8 8C9.5 12, 11.5 12, 14 5.5"/></svg>`;
  }

  function renderSidebar() {
    const activeId = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.itemId : null;
    const selStart = activeId ? document.activeElement.selectionStart : null;
    const selEnd = activeId ? document.activeElement.selectionEnd : null;
    exprListEl.innerHTML = '';

    state.items.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'expr-row';
      row.dataset.id = item.id;
      row.setAttribute('role', 'listitem');
      row.style.setProperty('--row-color', item.color || '#22d3ee');
      if (item.id === renderer.selectedItemId) row.classList.add('selected');

      row.addEventListener('dragover', (e) => {
        if (!dragItemId || dragItemId === item.id) return;
        e.preventDefault(); row.classList.add('drag-over');
      });
      row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
      row.addEventListener('drop', (e) => {
        e.preventDefault(); row.classList.remove('drag-over');
        if (!dragItemId || dragItemId === item.id) return;
        pushUndo();
        const fi = state.items.findIndex((x) => x.id === dragItemId);
        const ti = state.items.findIndex((x) => x.id === item.id);
        if (fi < 0 || ti < 0) return;
        const [moved] = state.items.splice(fi, 1);
        state.items.splice(ti, 0, moved);
        dragItemId = null;
        renderSidebar(); renderActiveCanvas(); scheduleSave();
      });

      const gutter = document.createElement('div');
      gutter.className = 'expr-gutter';
      gutter.draggable = true;
      gutter.addEventListener('dragstart', (e) => { dragItemId = item.id; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
      gutter.addEventListener('dragend', () => { dragItemId = null; row.classList.remove('dragging'); });

      const idxEl = document.createElement('span');
      idxEl.className = 'expr-index';
      idxEl.textContent = String(index + 1);
      gutter.appendChild(idxEl);

      const swatchBtn = document.createElement('button');
      swatchBtn.type = 'button';
      swatchBtn.className = 'swatch-btn';
      swatchBtn.innerHTML = swatchIconSVG(item);
      if (item.type === 'expr' && item.compiled && item.compiled.kind === 'error') {
        swatchBtn.classList.add('error-badge');
        swatchBtn.title = item.compiled.error;
      } else if (item.type === 'note' || (item.type === 'expr' && item.compiled && (item.compiled.kind === 'assign' || item.compiled.kind === 'scalar'))) {
        swatchBtn.style.background = item.color || '#64748b';
      } else if (!item.visible) {
        swatchBtn.classList.add('hidden-curve');
      }
      swatchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (item.type === 'note' || (item.compiled && item.compiled.kind === 'error')) return;
        item.visible = !item.visible;
        renderer.computePOIs(state.items, evalEnv, evalCtx);
        renderSidebar(); renderActiveCanvas(); scheduleSave();
      });
      gutter.appendChild(swatchBtn);
      row.appendChild(gutter);

      const body = document.createElement('div');
      body.className = 'expr-body';
      row.addEventListener('mousedown', () => {
        if (renderer.selectedItemId !== item.id) {
          renderer.selectedItemId = item.id;
          renderer.pinnedPOI = null;
          renderer.computePOIs(state.items, evalEnv, evalCtx);
          document.querySelectorAll('.expr-row').forEach((el) => el.classList.toggle('selected', el.dataset.id === item.id));
          renderActiveCanvas();
        }
      });

      if (item.type === 'note') {
        const wrap = document.createElement('div'); wrap.className = 'expr-top';
        const ta = document.createElement('textarea');
        ta.className = 'note-input'; ta.value = item.text || ''; ta.placeholder = 'Write a note…';
        ta.rows = 2; ta.dataset.itemId = item.id;
        ta.addEventListener('input', () => { item.text = ta.value; scheduleSave(); });
        wrap.appendChild(ta); wrap.appendChild(makeDeleteBtn(item.id));
        body.appendChild(wrap);
      } else if (item.type === 'table') {
        body.appendChild(buildTableDOM(item));
      } else {
        body.appendChild(buildExprDOM(item, index));
      }

      row.appendChild(body);
      exprListEl.appendChild(row);
    });

    newRowNumEl.textContent = String(state.items.length + 1);
    refreshCalcLab();

    if (activeId) {
      const target = exprListEl.querySelector(`[data-item-id="${activeId}"]`);
      if (target) {
        target.focus();
        lastFocusedInput = target;
        if (selStart !== null && target.setSelectionRange) {
          try { target.setSelectionRange(selStart, selEnd); } catch (_) {}
        }
      }
    }
  }

  function makeDeleteBtn(id) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'row-action-btn delete'; btn.innerHTML = '×'; btn.title = 'Remove';
    btn.addEventListener('click', (e) => {
      e.stopPropagation(); pushUndo();
      state.items = state.items.filter((x) => x.id !== id);
      if (renderer.selectedItemId === id) { renderer.selectedItemId = null; renderer.pinnedPOI = null; }
      recompileAll(); renderSidebar(); renderActiveCanvas(); scheduleSave();
    });
    return btn;
  }

  function buildExprDOM(item, index) {
    const frag = document.createDocumentFragment();
    const top = document.createElement('div'); top.className = 'expr-top';
    const input = document.createElement('input');
    input.type = 'text'; input.className = 'expr-input'; input.value = item.text || '';
    input.placeholder = 'e.g. y = sin(x), x^2 + y^2 = 9, a = 2';
    input.spellcheck = false; input.autocomplete = 'off'; input.dataset.itemId = item.id;
    input.setAttribute('aria-label', `Expression ${index + 1}`);

    input.addEventListener('focus', () => {
      lastFocusedInput = input;
      renderer.selectedItemId = item.id;
      renderer.computePOIs(state.items, evalEnv, evalCtx);
      document.querySelectorAll('.expr-row').forEach((el) => el.classList.toggle('selected', el.dataset.id === item.id));
      renderActiveCanvas();
    });
    input.addEventListener('input', () => {
      item.text = input.value;
      recompileAll();
      updateExprRowMeta(item);
      refreshCalcLab();
      renderActiveCanvas();
      scheduleSave();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault(); pushUndo();
        const ni = { id: makeId(), type: 'expr', text: '', color: nextColor(), style: 'solid', width: 2.6, opacity: 1, visible: true };
        state.items.splice(index + 1, 0, ni);
        renderer.selectedItemId = ni.id;
        recompileAll(); renderSidebar();
        const el = exprListEl.querySelector(`[data-item-id="${ni.id}"]`); if (el) el.focus();
      } else if (e.key === 'Backspace' && input.value === '' && state.items.length > 1) {
        e.preventDefault(); pushUndo();
        const prev = state.items[index - 1] || state.items[index + 1];
        state.items.splice(index, 1);
        recompileAll(); renderSidebar(); renderActiveCanvas();
        if (prev) { const el = exprListEl.querySelector(`[data-item-id="${prev.id}"]`); if (el) el.focus(); }
      } else if (e.key === 'ArrowDown' && state.items[index + 1]) {
        const el = exprListEl.querySelector(`[data-item-id="${state.items[index + 1].id}"]`); if (el) { e.preventDefault(); el.focus(); }
      } else if (e.key === 'ArrowUp' && state.items[index - 1]) {
        const el = exprListEl.querySelector(`[data-item-id="${state.items[index - 1].id}"]`); if (el) { e.preventDefault(); el.focus(); }
      }
    });
    top.appendChild(input);

    const actions = document.createElement('div'); actions.className = 'expr-row-actions';
    const styleBtn = document.createElement('button');
    styleBtn.type = 'button'; styleBtn.className = 'row-action-btn'; styleBtn.title = 'Style & derivative options';
    styleBtn.innerHTML = `<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor"><circle cx="8" cy="3" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="8" cy="13" r="1.4"/></svg>`;
    styleBtn.addEventListener('click', (e) => { e.stopPropagation(); openStylePopover(item.id, styleBtn); });
    actions.appendChild(styleBtn); actions.appendChild(makeDeleteBtn(item.id));
    top.appendChild(actions);
    frag.appendChild(top);

    const metaSlot = document.createElement('div');
    metaSlot.className = 'expr-meta-slot'; metaSlot.dataset.metaFor = item.id;
    populateExprMeta(metaSlot, item);
    frag.appendChild(metaSlot);
    return frag;
  }

  function updateExprRowMeta(item) {
    const slot = exprListEl.querySelector(`[data-meta-for="${item.id}"]`);
    if (slot) populateExprMeta(slot, item);
    const row = exprListEl.querySelector(`.expr-row[data-id="${item.id}"]`);
    if (row) {
      const btn = row.querySelector('.swatch-btn');
      if (btn) {
        btn.innerHTML = swatchIconSVG(item);
        btn.classList.toggle('error-badge', !!(item.compiled && item.compiled.kind === 'error'));
      }
    }
    refreshDependentReadouts();
    state.items.forEach((o) => {
      if (o.id !== item.id && o.type === 'expr' && getMissingVars(o).length > 0) {
        const os = exprListEl.querySelector(`[data-meta-for="${o.id}"]`);
        if (os) populateExprMeta(os, o);
      }
    });
  }

  function populateExprMeta(slot, item) {
    slot.innerHTML = '';
    const c = item.compiled;
    if (!c || c.kind === 'empty') return;
    if (c.kind === 'error') {
      const err = document.createElement('div'); err.className = 'error-text'; err.textContent = c.error; slot.appendChild(err); return;
    }

    const missing = getMissingVars(item);
    if (missing.length > 0) {
      const chips = document.createElement('div'); chips.className = 'slider-chips';
      chips.innerHTML = '<span>add slider:</span>';
      missing.forEach((v) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'chip-btn'; b.textContent = v;
        b.addEventListener('click', () => addSliderFor(v, item.id));
        chips.appendChild(b);
      });
      if (missing.length > 1) {
        const allB = document.createElement('button'); allB.type = 'button'; allB.className = 'chip-btn primary'; allB.textContent = 'all';
        allB.addEventListener('click', () => { pushUndo(); missing.forEach((v) => addSliderFor(v, item.id, true)); recompileAll(); renderSidebar(); renderActiveCanvas(); });
        chips.appendChild(allB);
      }
      slot.appendChild(chips);
    }

    if (c.kind === 'scalar' && Number.isFinite(item.evalValue)) {
      const meta = document.createElement('div'); meta.className = 'expr-meta';
      const pill = document.createElement('span'); pill.className = 'result-pill';
      pill.textContent = `= ${formatNumber(item.evalValue, 6)}`;
      meta.appendChild(pill); slot.appendChild(meta); return;
    }

    if (c.kind === 'assign' && Number.isFinite(item.evalValue)) {
      const box = document.createElement('div'); box.className = 'slider-box';
      const playBtn = document.createElement('button');
      playBtn.type = 'button'; playBtn.className = 'play-btn' + (item.playing ? ' playing' : '');
      playBtn.title = item.playing ? 'Pause' : 'Animate';
      playBtn.innerHTML = item.playing
        ? `<svg viewBox="0 0 12 12" width="10" height="10" fill="currentColor"><rect x="2" y="1.5" width="3" height="9" rx="0.6"/><rect x="7" y="1.5" width="3" height="9" rx="0.6"/></svg>`
        : `<svg viewBox="0 0 12 12" width="10" height="10" fill="currentColor"><path d="M2.5 1.5l8 4.5-8 4.5z"/></svg>`;
      playBtn.addEventListener('click', () => { item.playing = !item.playing; ensureMasterLoop(); renderSidebar(); scheduleSave(); });
      box.appendChild(playBtn);

      const minI = document.createElement('input'); minI.type = 'number'; minI.className = 'slider-bound'; minI.value = item.min;
      minI.addEventListener('change', () => { const v = parseFloat(minI.value); if (Number.isFinite(v)) { item.min = v; range.min = v; } });
      box.appendChild(minI);

      const range = document.createElement('input'); range.type = 'range'; range.className = 'slider-range';
      range.min = item.min; range.max = item.max; range.step = item.step || 0.05; range.value = item.evalValue;
      range.addEventListener('input', () => {
        const v = parseFloat(range.value);
        item.text = `${c.name} = ${Number(v.toFixed(4))}`;
        const ti = exprListEl.querySelector(`[data-item-id="${item.id}"]`); if (ti) ti.value = item.text;
        recompileAll(); refreshDependentReadouts(); if (!$('calc-lab-panel').hidden) updateCalcReadouts(); renderActiveCanvas();
      });
      box.appendChild(range);

      const maxI = document.createElement('input'); maxI.type = 'number'; maxI.className = 'slider-bound'; maxI.value = item.max;
      maxI.addEventListener('change', () => { const v = parseFloat(maxI.value); if (Number.isFinite(v)) { item.max = v; range.max = v; } });
      box.appendChild(maxI);

      const speedBtn = document.createElement('button'); speedBtn.type = 'button'; speedBtn.className = 'chip-btn';
      speedBtn.textContent = `${item.speed || 1}×`; speedBtn.title = 'Animation speed';
      speedBtn.addEventListener('click', () => {
        const opts = [0.5, 1, 2, 4];
        const next = opts[(opts.indexOf(item.speed || 1) + 1) % opts.length];
        item.speed = next; speedBtn.textContent = `${next}×`;
      });
      box.appendChild(speedBtn);

      const loopBtn = document.createElement('button'); loopBtn.type = 'button'; loopBtn.className = 'chip-btn';
      loopBtn.textContent = item.loopMode === 'loop' ? '→' : '↔'; loopBtn.title = 'Loop / Oscillate';
      loopBtn.addEventListener('click', () => {
        item.loopMode = item.loopMode === 'loop' ? 'oscillate' : 'loop';
        loopBtn.textContent = item.loopMode === 'loop' ? '→' : '↔';
      });
      box.appendChild(loopBtn);

      slot.appendChild(box); return;
    }

    if (c.kind === 'polar' || c.kind === 'parametric') {
      const dom = document.createElement('div'); dom.className = 'domain-row';
      const label = c.kind === 'polar' ? 'θ' : 't';
      const iMin = document.createElement('input'); iMin.type = 'number'; iMin.step = 'any'; iMin.value = Number((item.tMin ?? 0).toFixed(2));
      const iMax = document.createElement('input'); iMax.type = 'number'; iMax.step = 'any'; iMax.value = Number((item.tMax ?? 6.283).toFixed(2));
      iMin.addEventListener('change', () => { item.tMin = parseFloat(iMin.value); renderActiveCanvas(); });
      iMax.addEventListener('change', () => { item.tMax = parseFloat(iMax.value); renderActiveCanvas(); });
      dom.append(iMin, ` ≤ ${label} ≤ `, iMax); slot.appendChild(dom); return;
    }

    if (c.kind === 'point') {
      const row = document.createElement('div'); row.className = 'slider-extra';
      const lbl = document.createElement('label'); lbl.className = 'check-row';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!item.showLabel;
      cb.addEventListener('change', () => { item.showLabel = cb.checked; renderActiveCanvas(); });
      lbl.append(cb, 'Show label'); row.appendChild(lbl);
      const x = c.fx(evalEnv, evalCtx, 0), y = c.fy(evalEnv, evalCtx, 0);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        const pill = document.createElement('span'); pill.className = 'result-pill';
        pill.textContent = `(${formatNumber(x, 3)}, ${formatNumber(y, 3)})`;
        row.appendChild(pill);
      }
      slot.appendChild(row);
    }
  }

  function addSliderFor(varName, afterId, batch = false) {
    if (!batch) pushUndo();
    const idx = state.items.findIndex((x) => x.id === afterId);
    state.items.splice(idx >= 0 ? idx + 1 : state.items.length, 0, {
      id: makeId(), type: 'expr', text: `${varName} = 1`, color: nextColor(),
      min: -10, max: 10, step: 0.1, speed: 1, playing: false, loopMode: 'oscillate', animDir: 1, visible: true
    });
    if (!batch) { recompileAll(); renderSidebar(); renderActiveCanvas(); scheduleSave(); }
  }

  function buildTableDOM(item) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:7px';
    const hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px';
    const ttl = document.createElement('span');
    ttl.style.cssText = 'font-size:12px;font-weight:700;color:var(--text-muted)';
    ttl.textContent = 'Regression Table';
    hdr.appendChild(ttl);

    const fitSel = document.createElement('select');
    fitSel.className = 'fit-select';
    ['linear', 'quadratic', 'exponential'].forEach((m) => {
      const o = document.createElement('option'); o.value = m; o.textContent = m[0].toUpperCase() + m.slice(1);
      if ((item.fitModel || 'linear') === m) o.selected = true;
      fitSel.appendChild(o);
    });
    fitSel.addEventListener('change', () => {
      item.fitModel = fitSel.value; item.showRegression = true;
      recompileAll(); updateStats(); renderActiveCanvas(); scheduleSave();
    });
    hdr.appendChild(fitSel);
    hdr.appendChild(makeDeleteBtn(item.id));
    wrap.appendChild(hdr);

    const table = document.createElement('table'); table.className = 'data-table';
    table.innerHTML = '<thead><tr><th>x₁</th><th>y₁</th><th style="width:24px"></th></tr></thead>';
    const tbody = document.createElement('tbody');
    (item.rows || []).forEach((r, ri) => {
      const tr = document.createElement('tr');
      const ix = document.createElement('input'); ix.type = 'text'; ix.value = r.x;
      ix.addEventListener('input', () => { r.x = ix.value; recompileAll(); updateStats(); renderActiveCanvas(); scheduleSave(); });
      const iy = document.createElement('input'); iy.type = 'text'; iy.value = r.y;
      iy.addEventListener('input', () => { r.y = iy.value; recompileAll(); updateStats(); renderActiveCanvas(); scheduleSave(); });
      const del = document.createElement('button'); del.type = 'button'; del.className = 'row-action-btn delete'; del.textContent = '×'; del.style.width = '100%';
      del.addEventListener('click', () => { item.rows.splice(ri, 1); recompileAll(); renderSidebar(); renderActiveCanvas(); });
      const t1 = document.createElement('td'); t1.appendChild(ix);
      const t2 = document.createElement('td'); t2.appendChild(iy);
      const t3 = document.createElement('td'); t3.appendChild(del);
      tr.append(t1, t2, t3); tbody.appendChild(tr);
    });
    table.appendChild(tbody); wrap.appendChild(table);

    const footer = document.createElement('div'); footer.className = 'table-footer';
    const addRow = document.createElement('button'); addRow.type = 'button'; addRow.className = 'chip-btn'; addRow.textContent = '+ Row';
    addRow.addEventListener('click', () => { item.rows.push({ x: '', y: '' }); renderSidebar(); });
    footer.appendChild(addRow);

    const lLbl = document.createElement('label'); lLbl.className = 'check-row';
    const lCb = document.createElement('input'); lCb.type = 'checkbox'; lCb.checked = !!item.showLine;
    lCb.addEventListener('change', () => { item.showLine = lCb.checked; renderActiveCanvas(); });
    lLbl.append(lCb, 'Line'); footer.appendChild(lLbl);

    const rLbl = document.createElement('label'); rLbl.className = 'check-row';
    const rCb = document.createElement('input'); rCb.type = 'checkbox'; rCb.checked = !!item.showRegression;
    rCb.addEventListener('change', () => { item.showRegression = rCb.checked; updateStats(); renderActiveCanvas(); });
    rLbl.append(rCb, 'Fit'); footer.appendChild(rLbl);
    wrap.appendChild(footer);

    const stats = document.createElement('div'); stats.className = 'table-stats';
    const updateStats = () => {
      if (item.showRegression && item.regression) {
        stats.textContent = `${item.regression.label}   ·   R² = ${item.regression.r2.toFixed(4)}`;
        stats.hidden = false;
      } else stats.hidden = true;
    };
    updateStats(); wrap.appendChild(stats);
    return wrap;
  }

  // ── Calculus Lab (Definite Integral, Arc Length, Avg Value, f'(x)) ───────
  function getExplicitItems() {
    return state.items.filter((it) => it.type === 'expr' && it.visible && it.compiled &&
      (it.compiled.kind === 'explicit_y' || (it.compiled.kind === 'funcdef' && it.compiled.plottable1D)));
  }

  function refreshCalcLab() {
    const sel = $('calc-fn-select');
    const list = getExplicitItems();
    const prev = sel.value;
    sel.innerHTML = '';
    list.forEach((it) => {
      const o = document.createElement('option'); o.value = it.id; o.textContent = it.text;
      sel.appendChild(o);
    });
    if (list.some((it) => it.id === prev)) sel.value = prev;
    else if (list.some((it) => it.id === renderer.selectedItemId)) sel.value = renderer.selectedItemId;
    updateCalcReadouts();
  }

  function updateCalcReadouts() {
    const panel = $('calc-lab-panel');
    const id = $('calc-fn-select').value;
    const item = state.items.find((it) => it.id === id);
    const a = parseFloat($('calc-a').value);
    const b = parseFloat($('calc-b').value);
    const shade = $('calc-shade').checked;
    const deriv = $('calc-deriv').checked;

    if (!item || !item.compiled || panel.hidden) {
      if (panel.hidden) renderer.integralSpec = null;
      $('calc-out-integral').textContent = '—';
      $('calc-out-arc').textContent = '—';
      $('calc-out-avg').textContent = '—';
      return;
    }

    const c = item.compiled;
    const fn = c.kind === 'explicit_y'
      ? (x) => c.fn(Object.assign({}, evalEnv, { x }), evalCtx, 0)
      : (x) => c.fn(Object.assign({}, evalEnv, { [c.params[0]]: x }), evalCtx, 0);

    item.showDeriv = deriv;
    renderer.integralSpec = { itemId: id, a, b, enabled: shade };

    const area = numericIntegral(fn, a, b, 240);
    const arc = numericArcLength(fn, a, b, 200);
    const avg = Math.abs(b - a) > 1e-9 ? area / (b - a) : NaN;
    $('calc-out-integral').textContent = formatNumber(area, 4);
    $('calc-out-arc').textContent = formatNumber(arc, 4);
    $('calc-out-avg').textContent = formatNumber(avg, 4);
    renderActiveCanvas();
  }

  $('btn-calc-lab').addEventListener('click', (e) => {
    e.stopPropagation();
    if (currentMode === '3d') setMode('2d');
    const p = $('calc-lab-panel');
    const willOpen = p.hidden;
    closeAllPopovers();
    p.hidden = !willOpen;
    if (willOpen) { refreshCalcLab(); updateCalcReadouts(); }
    else { renderer.integralSpec = null; renderActiveCanvas(); }
  });
  $('btn-close-calc').addEventListener('click', () => {
    $('calc-lab-panel').hidden = true;
    renderer.integralSpec = null;
    renderActiveCanvas();
  });
  ['calc-fn-select', 'calc-a', 'calc-b', 'calc-shade', 'calc-deriv'].forEach((id) => {
    $(id).addEventListener('input', updateCalcReadouts);
    $(id).addEventListener('change', updateCalcReadouts);
  });

  // ── 2D Canvas Interactions ───────────────────────────────────────────────
  let interaction = null;
  function cCoords(e, target) {
    const r = target.getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  }

  function findDraggableSlider(item) {
    const m = (item.text || '').trim().match(/^\(([^,]+),([^)]+)\)$/);
    if (!m) return null;
    const xe = m[1].trim(), ye = m[2].trim();
    if (/^-?\d+(\.\d+)?$/.test(xe) && /^-?\d+(\.\d+)?$/.test(ye)) return { mode: 'literal' };
    const xSlider = state.items.find((it) => it.type === 'expr' && it.compiled && it.compiled.kind === 'assign' && it.compiled.name === xe);
    const ySlider = state.items.find((it) => it.type === 'expr' && it.compiled && it.compiled.kind === 'assign' && it.compiled.name === ye);
    return (xSlider || ySlider) ? { mode: 'sliders', xSlider, ySlider } : null;
  }

  canvas2D.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    closeAllPopovers(); viewportAnim = null;
    const { px, py } = cCoords(e, canvas2D);
    canvas2D.setPointerCapture(e.pointerId);
    const hit = renderer.hitTestCurve(px, py, state.items, evalEnv, evalCtx);
    if (hit && hit.isPoint) {
      const ptItem = state.items.find((it) => it.id === hit.itemId);
      const dragSpec = ptItem ? findDraggableSlider(ptItem) : null;
      if (dragSpec) {
        pushUndo(); interaction = { mode: 'drag-point', item: ptItem, dragSpec, lastPx: px, lastPy: py, moved: false };
        canvas2D.classList.add('panning'); return;
      }
    }
    interaction = { mode: 'pan', lastPx: px, lastPy: py, moved: false };
    canvas2D.classList.add('panning');
  });

  canvas2D.addEventListener('pointermove', (e) => {
    const { px, py } = cCoords(e, canvas2D);
    const mx = renderer.toMathX(px), my = renderer.toMathY(py);
    renderer.pointer = { px, py, x: mx, y: my };
    $('hud-coords').innerHTML = `x: ${formatNumber(mx, 3)} &nbsp; y: ${formatNumber(my, 3)}`;

    if (interaction) {
      const dx = px - interaction.lastPx, dy = py - interaction.lastPy;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) interaction.moved = true;
      if (interaction.mode === 'pan') {
        renderer.panByPixels(dx, dy);
        renderer.computePOIs(state.items, evalEnv, evalCtx);
        renderActiveCanvas();
      } else if (interaction.mode === 'drag-point') {
        const { dragSpec, item } = interaction;
        if (dragSpec.mode === 'literal') {
          item.text = `(${Number(mx.toFixed(2))}, ${Number(my.toFixed(2))})`;
          const inp = exprListEl.querySelector(`[data-item-id="${item.id}"]`); if (inp) inp.value = item.text;
        } else {
          if (dragSpec.xSlider) {
            const s = dragSpec.xSlider.step || 0.05;
            dragSpec.xSlider.text = `${dragSpec.xSlider.compiled.name} = ${Number((Math.round(mx / s) * s).toFixed(3))}`;
          }
          if (dragSpec.ySlider) {
            const s = dragSpec.ySlider.step || 0.05;
            dragSpec.ySlider.text = `${dragSpec.ySlider.compiled.name} = ${Number((Math.round(my / s) * s).toFixed(3))}`;
          }
          recompileAll(); renderSidebar(); renderActiveCanvas();
          interaction.lastPx = px; interaction.lastPy = py; return;
        }
        recompileAll(); updateExprRowMeta(item); renderActiveCanvas();
      }
      interaction.lastPx = px; interaction.lastPy = py; return;
    }

    const poi = renderer.hitTestPOI(px, py);
    renderer.hoverPOI = poi;
    if (poi) { renderer.hoverTrace = null; canvas2D.classList.add('pointing'); renderActiveCanvas(); return; }
    const trace = renderer.hitTestCurve(px, py, state.items, evalEnv, evalCtx);
    renderer.hoverTrace = trace;
    canvas2D.classList.toggle('pointing', !!trace);
    renderActiveCanvas();
  });

  canvas2D.addEventListener('pointerup', (e) => {
    const { px, py } = cCoords(e, canvas2D);
    canvas2D.classList.remove('panning');
    const wasClick = interaction && !interaction.moved;
    interaction = null;
    if (wasClick) {
      const poi = renderer.hitTestPOI(px, py);
      if (poi) { renderer.pinnedPOI = poi; renderActiveCanvas(); return; }
      const trace = renderer.hitTestCurve(px, py, state.items, evalEnv, evalCtx);
      if (trace) {
        renderer.selectedItemId = trace.itemId; renderer.pinnedPOI = null;
        renderer.computePOIs(state.items, evalEnv, evalCtx);
        renderSidebar(); renderActiveCanvas();
      } else { renderer.pinnedPOI = null; renderActiveCanvas(); }
    }
  });

  canvas2D.addEventListener('pointerleave', () => {
    if (!interaction) {
      renderer.pointer = null; renderer.hoverPOI = null; renderer.hoverTrace = null;
      canvas2D.classList.remove('pointing'); renderActiveCanvas();
    }
  });

  canvas2D.addEventListener('wheel', (e) => {
    e.preventDefault(); viewportAnim = null;
    const { px, py } = cCoords(e, canvas2D);
    renderer.zoomAtPixel(e.deltaY > 0 ? 1.12 : 1 / 1.12, px, py);
    renderer.computePOIs(state.items, evalEnv, evalCtx);
    renderActiveCanvas();
  }, { passive: false });

  // ── 3D Surface Interactions ──────────────────────────────────────────────
  let orbitDrag = null;
  canvas3D.addEventListener('pointerdown', (e) => {
    canvas3D.setPointerCapture(e.pointerId);
    orbitDrag = { px: e.clientX, py: e.clientY };
    renderer3D.velYaw = 0; renderer3D.velPitch = 0;
    canvas3D.classList.add('panning');
  });
  canvas3D.addEventListener('pointermove', (e) => {
    if (!orbitDrag) return;
    const dx = e.clientX - orbitDrag.px, dy = e.clientY - orbitDrag.py;
    renderer3D.yaw -= dx * 0.008;
    renderer3D.pitch = Math.max(-1.25, Math.min(1.38, renderer3D.pitch + dy * 0.007));
    renderer3D.velYaw = -dx * 0.04;
    renderer3D.velPitch = dy * 0.03;
    orbitDrag = { px: e.clientX, py: e.clientY };
  });
  canvas3D.addEventListener('pointerup', () => { orbitDrag = null; canvas3D.classList.remove('panning'); });
  canvas3D.addEventListener('wheel', (e) => {
    e.preventDefault();
    renderer3D.distance = Math.max(7, Math.min(34, renderer3D.distance * (e.deltaY > 0 ? 1.08 : 0.92)));
  }, { passive: false });

  $('input-3d-expr').addEventListener('input', (e) => {
    renderer3D.compile(e.target.value); sync3DPanelUI(); scheduleSave();
  });
  $('input-3d-polar').addEventListener('input', (e) => {
    renderer3D.compilePolar(e.target.value, renderer3D.polarKind); sync3DPanelUI(); scheduleSave();
  });
  ['input-3d-px', 'input-3d-py', 'input-3d-pz'].forEach((id) => {
    $(id).addEventListener('input', () => {
      renderer3D.compileParametric($('input-3d-px').value, $('input-3d-py').value, $('input-3d-pz').value);
      sync3DPanelUI(); scheduleSave();
    });
  });
  $('tabs-3d-submode').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-sub3d]'); if (!b) return;
    renderer3D.subMode = b.dataset.sub3d;
    renderer3D.error = null;
    if (renderer3D.subMode === 'cartesian') renderer3D.compile($('input-3d-expr').value);
    else if (renderer3D.subMode === 'polar') renderer3D.compilePolar($('input-3d-polar').value, renderer3D.polarKind);
    else renderer3D.compileParametric($('input-3d-px').value, $('input-3d-py').value, $('input-3d-pz').value);
    sync3DPanelUI(); scheduleSave();
  });
  $('tabs-polar-kind').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pk]'); if (!b) return;
    renderer3D.compilePolar($('input-3d-polar').value, b.dataset.pk);
    sync3DPanelUI(); scheduleSave();
  });
  $('colormap-pills').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cmap]'); if (!b) return;
    renderer3D.colormap = b.dataset.cmap; sync3DPanelUI(); scheduleSave();
  });
  $('range-3d-res').addEventListener('input', (e) => { renderer3D.resolution = Number(e.target.value); });
  $('opt-3d-wire').addEventListener('change', (e) => { renderer3D.showWireframe = e.target.checked; });
  $('opt-3d-rotate').addEventListener('change', (e) => { renderer3D.autoRotate = e.target.checked; });

  // ── Menus, Popovers, Themes, Command Palette & About Modal ───────────────
  function closeAllPopovers() {
    ['add-menu', 'settings-popover', 'presets-menu', 'theme-menu', 'export-menu', 'audio-menu', 'templates-popover', 'style-popover'].forEach((id) => {
      $(id).hidden = true;
    });
    ['btn-add-menu', 'btn-settings', 'btn-presets', 'btn-theme-menu', 'btn-export-menu', 'btn-audio-menu'].forEach((id) => {
      $(id).setAttribute('aria-expanded', 'false');
    });
  }

  function applyThemeAndSettingsUI() {
    document.documentElement.dataset.theme = renderer.settings.theme;
    renderer3D.theme = renderer.settings.theme;
    document.querySelectorAll('[data-grid]').forEach((b) => b.classList.toggle('active', b.dataset.grid === renderer.settings.gridMode));
    document.querySelectorAll('[data-angle]').forEach((b) => b.classList.toggle('active', b.dataset.angle === renderer.settings.angleMode));
    $('sidebar-angle-badge').textContent = renderer.settings.angleMode.toUpperCase();
    $('opt-grid').checked = !!renderer.settings.showGrid;
    $('opt-minor').checked = !!renderer.settings.showMinorGrid;
    $('opt-axes').checked = !!renderer.settings.showAxes;
    $('opt-labels').checked = !!renderer.settings.showLabels;
    $('opt-arrows').checked = !!renderer.settings.showArrows;
    $('opt-pi').checked = !!renderer.settings.piStep;
    $('opt-crosshair').checked = !!renderer.settings.showCrosshair;
    $('opt-projector').checked = !!renderer.settings.projectorMode;
    $('btn-glow-toggle').classList.toggle('active-glow', !!renderer.settings.glow);
    document.querySelectorAll('.theme-item').forEach((el) => el.classList.toggle('active', el.dataset.themeId === renderer.settings.theme));
  }

  function setTheme(themeId) {
    renderer.settings.theme = themeId;
    applyThemeAndSettingsUI();
    renderActiveCanvas();
    scheduleSave();
    showToast(`Theme: ${themeId[0].toUpperCase() + themeId.slice(1)}`);
  }

  // Build Theme Studio list
  const themeList = $('theme-list');
  THEME_OPTIONS.forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'theme-item'; b.dataset.themeId = t.id;
    b.innerHTML = `<span class="theme-swatch" style="background:${t.swatch}"></span><div><div class="preset-title">${t.name}</div><div class="preset-desc">${t.desc}</div></div>`;
    b.addEventListener('click', () => { setTheme(t.id); closeAllPopovers(); });
    themeList.appendChild(b);
  });

  // Build Presets Gallery
  const presetsList = $('presets-list');
  PRESETS.forEach((p) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'preset-item';
    b.innerHTML = `<div class="preset-top"><span class="preset-title">${p.title}</span><span class="preset-badge">${p.badge}</span></div><div class="preset-desc">${p.description}</div>`;
    b.addEventListener('click', () => { pushUndo(); loadPreset(p); closeAllPopovers(); showToast(`Loaded "${p.title}"`); });
    presetsList.appendChild(b);
  });

  // Build Quick Templates
  const templatesList = $('templates-list');
  QUICK_TEMPLATES.forEach((t) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'preset-item';
    b.innerHTML = `<div class="preset-title">${t.label}</div><div class="preset-desc" style="font-family:var(--font-math)">${t.text}</div>`;
    b.addEventListener('click', () => {
      pushUndo();
      const ni = { id: makeId(), type: 'expr', text: t.text, color: nextColor(), style: 'solid', width: 2.7, opacity: 1, visible: true };
      state.items.push(ni); renderer.selectedItemId = ni.id;
      closeAllPopovers(); setMode('2d'); recompileAll(); renderSidebar(); triggerDrawInAnimation();
      showToast(`Inserted ${t.label}`);
    });
    templatesList.appendChild(b);
  });

  function loadPreset(p) {
    state.title = p.title;
    titleInput.value = p.title;
    document.title = `${p.title} — AETHER Math Studio`;
    if (p.mode === '3d') {
      renderer3D.colormap = p.colormap || 'cyber';
      renderer3D.autoRotate = p.animate !== false;
      renderer3D.subMode = p.subMode || 'cartesian';
      if (p.subMode === 'parametric') {
        $('input-3d-px').value = p.px; $('input-3d-py').value = p.py; $('input-3d-pz').value = p.pz;
        renderer3D.tMin = p.tMin ?? 0; renderer3D.tMax = p.tMax ?? Math.PI * 2;
        renderer3D.compileParametric(p.px, p.py, p.pz);
      } else if (p.subMode === 'polar') {
        renderer3D.polarKind = p.polarKind || 'cylindrical';
        $('input-3d-polar').value = p.polarExpr;
        renderer3D.compilePolar(p.polarExpr, renderer3D.polarKind);
      } else {
        $('input-3d-expr').value = p.surfaceExpr;
        renderer3D.compile(p.surfaceExpr);
      }
      setMode('3d');
      scheduleSave();
      return;
    }
    if (p.viewport) renderer.viewport = Object.assign({}, p.viewport);
    if (p.settings) Object.assign(renderer.settings, p.settings);
    state.items = p.items.map((it) => Object.assign({ id: makeId(), visible: true, style: 'solid', width: 2.6, opacity: 1, animDir: 1, speed: 1 }, JSON.parse(JSON.stringify(it))));
    renderer.selectedItemId = state.items[0] ? state.items[0].id : null;
    renderer.pinnedPOI = null;
    renderer.integralSpec = null;
    $('calc-lab-panel').hidden = true;
    applyThemeAndSettingsUI();
    setMode('2d');
    renderer.matchAspectRatio();
    recompileAll();
    renderSidebar();
    triggerDrawInAnimation();
    ensureMasterLoop();
    scheduleSave();
  }

  // Wire top buttons
  $('mode-2d').addEventListener('click', () => setMode('2d'));
  $('mode-3d').addEventListener('click', () => setMode('3d'));

  const wirePopover = (btnId, popId) => {
    $(btnId).addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = $(popId).hidden;
      closeAllPopovers();
      $(popId).hidden = !willOpen;
      $(btnId).setAttribute('aria-expanded', String(willOpen));
      if (popId === 'settings-popover' && willOpen) syncBoundsInputs();
    });
  };
  wirePopover('btn-add-menu', 'add-menu');
  wirePopover('btn-settings', 'settings-popover');
  wirePopover('btn-presets', 'presets-menu');
  wirePopover('btn-theme-menu', 'theme-menu');
  wirePopover('btn-export-menu', 'export-menu');
  wirePopover('btn-audio-menu', 'audio-menu');

  // Audio-Reactive Synth & Mic handler
  $('audio-menu').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-audio]'); if (!b) return;
    const mode = b.dataset.audio;
    closeAllPopovers();
    const res = await audio.setMode(mode);
    $('btn-audio-menu').classList.toggle('audio-live', audio.mode !== 'off');
    if (audio.mode !== 'off') ensureMasterLoop();
    renderActiveCanvas();
    if (res === 'fallback-synth') showToast('Mic unavailable — switched to Cosmic Synth Pulse ♪');
    else if (mode === 'synth') showToast('Cosmic Synth Pulse ON ♪');
    else if (mode === 'mic') showToast('Live Microphone Reactivity ON ◉');
    else showToast('Audio Reactivity OFF');
  });

  $('btn-close-settings').addEventListener('click', () => { $('settings-popover').hidden = true; });
  $('btn-close-presets').addEventListener('click', () => { $('presets-menu').hidden = true; });
  $('btn-close-templates').addEventListener('click', () => { $('templates-popover').hidden = true; });

  $('add-menu').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-add]'); if (!b) return;
    const k = b.dataset.add;
    if (k === 'templates') { closeAllPopovers(); $('templates-popover').hidden = false; return; }
    pushUndo();
    let ni;
    if (k === 'note') ni = { id: makeId(), type: 'note', text: '', color: '#64748b', visible: true };
    else if (k === 'table') ni = { id: makeId(), type: 'table', color: nextColor(), visible: true, showLine: false, showRegression: true, fitModel: 'linear', rows: [{ x: '0', y: '1' }, { x: '1', y: '3' }, { x: '2', y: '5' }] };
    else ni = { id: makeId(), type: 'expr', text: '', color: nextColor(), style: 'solid', width: 2.6, opacity: 1, visible: true };
    state.items.push(ni); renderer.selectedItemId = ni.id;
    closeAllPopovers(); recompileAll(); renderSidebar(); renderActiveCanvas();
    const el = exprListEl.querySelector(`[data-item-id="${ni.id}"]`); if (el) el.focus();
  });

  $('btn-new-row-footer').addEventListener('click', () => {
    pushUndo();
    const ni = { id: makeId(), type: 'expr', text: '', color: nextColor(), style: 'solid', width: 2.6, opacity: 1, visible: true };
    state.items.push(ni); renderer.selectedItemId = ni.id;
    recompileAll(); renderSidebar();
    const el = exprListEl.querySelector(`[data-item-id="${ni.id}"]`); if (el) el.focus();
  });

  $('btn-replay-anim').addEventListener('click', () => { triggerDrawInAnimation(); showToast('Replaying curve animation ✨'); });
  $('btn-glow-toggle').addEventListener('click', () => {
    renderer.settings.glow = !renderer.settings.glow; applyThemeAndSettingsUI(); renderActiveCanvas();
    showToast(`Neon glow: ${renderer.settings.glow ? 'ON' : 'OFF'}`);
  });
  $('btn-clear-all').addEventListener('click', () => {
    pushUndo();
    state.items = [{ id: makeId(), type: 'expr', text: '', color: nextColor(), style: 'solid', width: 2.6, opacity: 1, visible: true }];
    renderer.selectedItemId = state.items[0].id; renderer.pinnedPOI = null; renderer.integralSpec = null;
    recompileAll(); renderSidebar(); renderActiveCanvas(); showToast('Canvas cleared');
  });

  // Style Popover
  function openStylePopover(itemId, anchorEl) {
    const item = state.items.find((x) => x.id === itemId); if (!item) return;
    styleTargetId = itemId;
    const rect = anchorEl.getBoundingClientRect();
    const pop = $('style-popover');
    pop.style.top = `${Math.min(window.innerHeight - 250, rect.bottom + 6)}px`;
    pop.style.left = `${Math.min(window.innerWidth - 245, rect.left)}px`;
    const sw = $('style-swatches'); sw.innerHTML = '';
    PALETTE.forEach((p) => {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'style-swatch' + (item.color === p.hex ? ' active' : ''); b.style.background = p.hex; b.title = p.name;
      b.addEventListener('click', () => { item.color = p.hex; sw.querySelectorAll('.style-swatch').forEach((s) => s.classList.remove('active')); b.classList.add('active'); renderSidebar(); renderActiveCanvas(); });
      sw.appendChild(b);
    });
    $('style-lines').querySelectorAll('button').forEach((b) => b.classList.toggle('active', (item.style || 'solid') === b.dataset.style));
    $('style-width').value = item.width || 2.6;
    $('style-opacity').value = item.opacity ?? 1;
    $('style-deriv').checked = !!item.showDeriv;
    pop.hidden = false;
  }
  $('style-lines').addEventListener('click', (e) => {
    const b = e.target.closest('button'); const it = state.items.find((x) => x.id === styleTargetId);
    if (!b || !it) return; it.style = b.dataset.style;
    $('style-lines').querySelectorAll('button').forEach((s) => s.classList.toggle('active', s === b));
    renderActiveCanvas();
  });
  $('style-width').addEventListener('input', (e) => { const it = state.items.find((x) => x.id === styleTargetId); if (it) { it.width = parseFloat(e.target.value); renderActiveCanvas(); } });
  $('style-opacity').addEventListener('input', (e) => { const it = state.items.find((x) => x.id === styleTargetId); if (it) { it.opacity = parseFloat(e.target.value); renderActiveCanvas(); } });
  $('style-deriv').addEventListener('change', (e) => { const it = state.items.find((x) => x.id === styleTargetId); if (it) { it.showDeriv = e.target.checked; renderActiveCanvas(); } });
  $('btn-style-duplicate').addEventListener('click', () => {
    const idx = state.items.findIndex((x) => x.id === styleTargetId); if (idx < 0) return;
    pushUndo(); const copy = JSON.parse(JSON.stringify(state.items[idx])); copy.id = makeId(); copy.color = nextColor();
    state.items.splice(idx + 1, 0, copy); closeAllPopovers(); recompileAll(); renderSidebar(); renderActiveCanvas();
  });
  $('btn-style-delete').addEventListener('click', () => {
    pushUndo(); state.items = state.items.filter((x) => x.id !== styleTargetId); closeAllPopovers(); recompileAll(); renderSidebar(); renderActiveCanvas();
  });
  $('btn-style-latex').addEventListener('click', async () => {
    const it = state.items.find((x) => x.id === styleTargetId);
    if (!it || !it.text) return;
    const tex = `$${toLatex(it.text)}$`;
    try { await navigator.clipboard.writeText(tex); showToast(`Copied LaTeX: ${tex.slice(0, 36)}`); }
    catch (_) { showToast(tex); }
    closeAllPopovers();
  });

  // Graph Settings toggles
  document.querySelectorAll('[data-grid]').forEach((b) => b.addEventListener('click', () => { renderer.settings.gridMode = b.dataset.grid; applyThemeAndSettingsUI(); renderActiveCanvas(); }));
  document.querySelectorAll('[data-angle]').forEach((b) => b.addEventListener('click', () => { renderer.settings.angleMode = b.dataset.angle; applyThemeAndSettingsUI(); recompileAll(); renderSidebar(); renderActiveCanvas(); }));
  $('sidebar-angle-badge').addEventListener('click', () => {
    renderer.settings.angleMode = renderer.settings.angleMode === 'rad' ? 'deg' : 'rad';
    applyThemeAndSettingsUI(); recompileAll(); renderSidebar(); renderActiveCanvas();
    showToast(`Angle mode: ${renderer.settings.angleMode.toUpperCase()}`);
  });
  [['opt-grid', 'showGrid'], ['opt-minor', 'showMinorGrid'], ['opt-axes', 'showAxes'], ['opt-labels', 'showLabels'],
   ['opt-arrows', 'showArrows'], ['opt-pi', 'piStep'], ['opt-crosshair', 'showCrosshair'], ['opt-projector', 'projectorMode']].forEach(([id, key]) => {
    $(id).addEventListener('change', (e) => { renderer.settings[key] = e.target.checked; renderActiveCanvas(); });
  });
  ['bound-xmin', 'bound-xmax', 'bound-ymin', 'bound-ymax'].forEach((id) => {
    $(id).addEventListener('change', () => {
      const xn = parseFloat($('bound-xmin').value), xx = parseFloat($('bound-xmax').value);
      const yn = parseFloat($('bound-ymin').value), yx = parseFloat($('bound-ymax').value);
      if (xx > xn && yx > yn) { animateViewportTo({ xMin: xn, xMax: xx, yMin: yn, yMax: yx }); }
    });
  });

  // Smooth Eased Zoom Buttons
  const zoomSmooth = (factor) => {
    const v = renderer.viewport;
    const cx = (v.xMin + v.xMax) / 2, cy = (v.yMin + v.yMax) / 2;
    const hw = ((v.xMax - v.xMin) * factor) / 2, hh = ((v.yMax - v.yMin) * factor) / 2;
    animateViewportTo({ xMin: cx - hw, xMax: cx + hw, yMin: cy - hh, yMax: cy + hh }, 220);
  };
  $('btn-zoom-in').addEventListener('click', () => zoomSmooth(1 / 1.45));
  $('btn-zoom-out').addEventListener('click', () => zoomSmooth(1.45));
  $('btn-zoom-home').addEventListener('click', () => {
    const xSpan = 15;
    const ySpan = (xSpan * renderer.height) / renderer.width;
    animateViewportTo({ xMin: -xSpan / 2, xMax: xSpan / 2, yMin: -ySpan / 2, yMax: ySpan / 2 }, 360);
  });

  // Sidebar collapse & resize
  $('btn-collapse-sidebar').addEventListener('click', () => { sidebar.classList.add('collapsed'); btnExpandSidebar.hidden = false; renderer.resize(); renderer3D.resize(); renderer.matchAspectRatio(); renderActiveCanvas(); });
  btnExpandSidebar.addEventListener('click', () => { sidebar.classList.remove('collapsed'); btnExpandSidebar.hidden = true; renderer.resize(); renderer3D.resize(); renderer.matchAspectRatio(); renderActiveCanvas(); });
  $('btn-mobile-sheet').addEventListener('click', () => { sidebar.classList.toggle('collapsed'); renderer.resize(); renderer3D.resize(); renderActiveCanvas(); });
  let resizing = false;
  resizer.addEventListener('pointerdown', (e) => { resizing = true; resizer.classList.add('dragging'); resizer.setPointerCapture(e.pointerId); });
  resizer.addEventListener('pointermove', (e) => { if (!resizing) return; sidebar.style.width = `${Math.max(280, Math.min(580, e.clientX))}px`; renderer.resize(); renderer3D.resize(); renderActiveCanvas(); });
  resizer.addEventListener('pointerup', () => { resizing = false; resizer.classList.remove('dragging'); });

  // Keypad
  $('btn-keypad').addEventListener('click', () => {
    const open = keypad.hidden; keypad.hidden = !open;
    $('btn-keypad').setAttribute('aria-expanded', String(open));
    $('hud-2d').hidden = open || currentMode === '3d';
  });
  $('btn-close-keypad').addEventListener('click', () => {
    keypad.hidden = true; $('btn-keypad').setAttribute('aria-expanded', 'false');
    $('hud-2d').hidden = currentMode === '3d';
  });
  keypad.querySelectorAll('.kp-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      keypad.querySelectorAll('.kp-tab').forEach((t) => t.classList.toggle('active', t === tab));
      keypad.querySelectorAll('.kp-grid').forEach((g) => { g.hidden = g.dataset.panel !== tab.dataset.tab; });
    });
  });
  keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-insert], button[data-action]'); if (!btn) return;
    let target = (lastFocusedInput && document.body.contains(lastFocusedInput)) ? lastFocusedInput : exprListEl.querySelector('.expr-input');
    if (!target) return;
    target.focus();
    const s = target.selectionStart ?? target.value.length, en = target.selectionEnd ?? target.value.length;
    if (btn.dataset.action === 'backspace') {
      if (s !== en) { target.value = target.value.slice(0, s) + target.value.slice(en); target.setSelectionRange(s, s); }
      else if (s > 0) { target.value = target.value.slice(0, s - 1) + target.value.slice(en); target.setSelectionRange(s - 1, s - 1); }
    } else {
      const ins = btn.dataset.wrap === 'abs' ? '||' : btn.dataset.insert;
      target.value = target.value.slice(0, s) + ins + target.value.slice(en);
      const cur = btn.dataset.wrap === 'abs' ? s + 1 : s + ins.length;
      target.setSelectionRange(cur, cur);
    }
    target.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // Export & Share Actions
  $('act-share').addEventListener('click', async () => {
    try {
      const enc = btoa(unescape(encodeURIComponent(serializeCore())));
      window.history.replaceState(null, '', `#state=${enc}`);
      const url = `${window.location.origin}${window.location.pathname}#state=${enc}`;
      if (navigator.clipboard) await navigator.clipboard.writeText(url);
      showToast('Shareable link copied ✨');
    } catch (_) { showToast('Link updated in address bar'); }
    closeAllPopovers();
  });
  const buildLatexDoc = () => {
    const lines = [
      `% Generated by AETHER Math Studio — Made by ${CREATOR.name} (${CREATOR.email})`,
      `% Project: ${state.title}`,
      '\\documentclass{article}',
      '\\usepackage{amsmath,amssymb}',
      '\\begin{document}',
      `\\section*{${state.title}}`,
      '\\begin{align*}'
    ];
    state.items.forEach((it) => {
      if (it.type === 'expr' && it.text) lines.push(`  ${toLatex(it.text)} \\\\`);
      else if (it.type === 'note' && it.text) lines.push(`  \\text{${it.text}} \\\\`);
    });
    if (currentMode === '3d') {
      if (renderer3D.subMode === 'cartesian') lines.push(`  z &= ${toLatex(renderer3D.expr)} \\\\`);
      else if (renderer3D.subMode === 'polar') lines.push(`  ${renderer3D.polarKind === 'spherical' ? 'r' : 'z'} &= ${toLatex(renderer3D.polarExpr)} \\\\`);
      else lines.push(`  (x,y,z) &= (${toLatex(renderer3D.pxExpr)},\\; ${toLatex(renderer3D.pyExpr)},\\; ${toLatex(renderer3D.pzExpr)}) \\\\`);
    }
    lines.push('\\end{align*}', '\\end{document}');
    return lines.join('\n');
  };

  $('act-copy-latex').addEventListener('click', async () => {
    const lines = state.items.filter((it) => it.type === 'expr' && it.text).map((it) => toLatex(it.text));
    const out = lines.join('\n') || toLatex(renderer3D.expr);
    try { await navigator.clipboard.writeText(out); showToast('Copied all equations as LaTeX ∑'); }
    catch (_) { showToast('LaTeX ready'); }
    closeAllPopovers();
  });
  $('act-export-tex').addEventListener('click', () => {
    const blob = new Blob([buildLatexDoc()], { type: 'text/plain' });
    const a = document.createElement('a'); a.download = 'aether-equations.tex'; a.href = URL.createObjectURL(blob); a.click();
    closeAllPopovers(); showToast('Downloaded aether-equations.tex');
  });

  $('act-export-png').addEventListener('click', () => {
    const slug = (state.title || 'aether').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a'); a.download = `${slug}.png`;
    a.href = currentMode === '3d' ? canvas3D.toDataURL('image/png') : renderer.exportPNG(`AETHER · Made by ${CREATOR.name}`);
    a.click(); closeAllPopovers(); showToast('Exported PNG');
  });
  $('act-export-svg').addEventListener('click', () => {
    if (currentMode === '3d') { showToast('SVG export is available in 2D mode'); return; }
    const svg = renderer.exportSVG(state.items, evalEnv, evalCtx);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const a = document.createElement('a'); a.download = 'aether-graph.svg'; a.href = URL.createObjectURL(blob); a.click();
    closeAllPopovers(); showToast('Exported SVG vector');
  });
  $('act-save-json').addEventListener('click', () => {
    const blob = new Blob([serializeCore()], { type: 'application/json' });
    const a = document.createElement('a'); a.download = 'aether-project.json'; a.href = URL.createObjectURL(blob); a.click();
    closeAllPopovers(); showToast('Saved project JSON');
  });
  $('act-load-json').addEventListener('click', () => { $('file-load-json').click(); closeAllPopovers(); });
  $('file-load-json').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = () => { restoreSnapshot(reader.result); showToast('Project loaded!'); };
    reader.readAsText(f);
  });

  // Command Palette (Ctrl+K)
  function buildCommands() {
    const cmds = [];
    PRESETS.forEach((p) => cmds.push({ label: p.title, cat: p.badge, run: () => loadPreset(p) }));
    THEME_OPTIONS.forEach((t) => cmds.push({ label: `Theme: ${t.name}`, cat: 'Theme', run: () => setTheme(t.id) }));
    cmds.push({ label: 'Switch to 2D Graphing', cat: 'Mode', run: () => setMode('2d') });
    cmds.push({ label: 'Switch to 3D Surface Lab', cat: 'Mode', run: () => setMode('3d') });
    cmds.push({ label: 'Open Calculus & Integral Lab', cat: 'Tool', run: () => $('btn-calc-lab').click() });
    cmds.push({ label: 'Toggle Neon Glow', cat: 'Effect', run: () => $('btn-glow-toggle').click() });
    cmds.push({ label: 'Toggle Cosmic Synth Audio', cat: 'Audio', run: async () => {
      const next = audio.mode === 'off' ? 'synth' : 'off';
      await audio.setMode(next);
      $('btn-audio-menu').classList.toggle('audio-live', audio.mode !== 'off');
      if (audio.mode !== 'off') ensureMasterLoop();
      showToast(next === 'synth' ? 'Cosmic Synth Pulse ON ♪' : 'Audio Reactivity OFF');
    }});
    cmds.push({ label: 'Copy All Equations as LaTeX', cat: 'Export', run: () => $('act-copy-latex').click() });
    cmds.push({ label: 'Download LaTeX (.tex)', cat: 'Export', run: () => $('act-export-tex').click() });
    cmds.push({ label: 'Replay Curve Draw Animation', cat: 'Effect', run: () => triggerDrawInAnimation() });
    cmds.push({ label: 'Export PNG Image', cat: 'Export', run: () => $('act-export-png').click() });
    cmds.push({ label: 'Export SVG Vector', cat: 'Export', run: () => $('act-export-svg').click() });
    cmds.push({ label: `About ${CREATOR.brand} (${CREATOR.name})`, cat: 'Info', run: () => { $('about-backdrop').hidden = false; } });
    return cmds;
  }

  function openCommandPalette() {
    closeAllPopovers();
    $('cmd-backdrop').hidden = false;
    $('cmd-input').value = '';
    renderCmdResults('');
    setTimeout(() => $('cmd-input').focus(), 20);
  }
  function renderCmdResults(q) {
    const query = q.trim().toLowerCase();
    const list = buildCommands().filter((c) => !query || c.label.toLowerCase().includes(query) || c.cat.toLowerCase().includes(query));
    const el = $('cmd-results'); el.innerHTML = '';
    list.forEach((c) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cmd-item';
      b.innerHTML = `<span>${c.label}</span><span class="cmd-cat">${c.cat}</span>`;
      b.addEventListener('click', () => { $('cmd-backdrop').hidden = true; c.run(); });
      el.appendChild(b);
    });
  }
  $('btn-cmd').addEventListener('click', openCommandPalette);
  $('cmd-input').addEventListener('input', (e) => renderCmdResults(e.target.value));
  $('cmd-backdrop').addEventListener('click', (e) => { if (e.target.id === 'cmd-backdrop') $('cmd-backdrop').hidden = true; });

  // About Modal (Purvansh Lilhare)
  $('btn-brand-about').addEventListener('click', () => { closeAllPopovers(); $('about-backdrop').hidden = false; });
  $('btn-creator-credit').addEventListener('click', () => { closeAllPopovers(); $('about-backdrop').hidden = false; });
  $('btn-close-about').addEventListener('click', () => { $('about-backdrop').hidden = true; });
  $('about-backdrop').addEventListener('click', (e) => { if (e.target.id === 'about-backdrop') $('about-backdrop').hidden = true; });
  $('btn-copy-email').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(CREATOR.email); showToast(`Copied ${CREATOR.email}`); }
    catch (_) { showToast(CREATOR.email); }
  });

  // Undo / Redo & Global Shortcuts
  $('btn-undo').addEventListener('click', () => { if (!undoStack.length) return; redoStack.push(serializeCore()); restoreSnapshot(undoStack.pop()); updateHistoryButtons(); });
  $('btn-redo').addEventListener('click', () => { if (!redoStack.length) return; undoStack.push(serializeCore()); restoreSnapshot(redoStack.pop()); updateHistoryButtons(); });
  titleInput.addEventListener('input', () => { state.title = titleInput.value; document.title = `${state.title || 'Untitled'} — AETHER Math Studio`; scheduleSave(); });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCommandPalette(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
      e.preventDefault(); if (e.shiftKey) $('btn-redo').click(); else $('btn-undo').click();
    } else if (e.key === 'Escape') {
      closeAllPopovers(); $('cmd-backdrop').hidden = true; $('about-backdrop').hidden = true;
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.settings-popover, #btn-settings, .presets-popover, #btn-presets, .theme-popover, #btn-theme-menu, .popover-menu, #btn-add-menu, #btn-export-menu, #btn-audio-menu, .style-popover')) {
      closeAllPopovers();
    }
  });

  window.addEventListener('resize', () => {
    renderer.resize(); renderer3D.resize(); renderer.matchAspectRatio();
    renderer.computePOIs(state.items, evalEnv, evalCtx); renderActiveCanvas();
  });

  function init() {
    renderer.resize();
    renderer3D.resize();
    const hash = window.location.hash || '';
    if (hash.startsWith('#state=')) {
      try {
        restoreSnapshot(decodeURIComponent(escape(atob(hash.slice(7)))));
        triggerDrawInAnimation();
        return;
      } catch (_) {}
    }
    loadPreset(PRESETS[0]);
  }

  init();
})();
