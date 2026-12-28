/* ============================================================================
 * AETHER Math Studio — Palettes, Themes & Curated 2D/3D Presets
 * Created by Purvansh Lilhare · purvanshlilhare10@gmail.com
 * ============================================================================ */
(function (root) {
  'use strict';

  const CREATOR = Object.freeze({
    brand: 'AETHER',
    tagline: 'Math Studio',
    name: 'Purvansh Lilhare',
    email: 'purvanshlilhare10@gmail.com'
  });

  const PALETTE = [
    { name: 'Cyan', hex: '#22d3ee' },
    { name: 'Violet', hex: '#a855f7' },
    { name: 'Rose', hex: '#f43f5e' },
    { name: 'Emerald', hex: '#10b981' },
    { name: 'Amber', hex: '#f59e0b' },
    { name: 'Blue', hex: '#3b82f6' },
    { name: 'Pink', hex: '#ec4899' },
    { name: 'Crimson', hex: '#c74440' }
  ];

  const THEME_OPTIONS = [
    { id: 'obsidian', name: 'Obsidian', desc: 'Deep cyber dark with luminous neon glow', swatch: 'linear-gradient(135deg,#070a12,#22d3ee)' },
    { id: 'aurora', name: 'Aurora', desc: 'Cosmic indigo nebula & violet accents', swatch: 'linear-gradient(135deg,#0f0b21,#a855f7)' },
    { id: 'pookie', name: 'Pookie', desc: 'Dreamy blush-lavender glass aesthetic', swatch: 'linear-gradient(135deg,#fdf2f8,#f472b6,#a78bfa)' },
    { id: 'daylight', name: 'Daylight', desc: 'Ultra-crisp editorial studio white', swatch: 'linear-gradient(135deg,#ffffff,#2d70b3)' }
  ];

  const PRESETS = [
    {
      id: 'cyber-waves',
      mode: '2d',
      badge: '2D',
      title: 'Cyber Harmonics',
      description: 'Glowing animated wave packet, parabola & live intersections',
      viewport: { xMin: -7.5, xMax: 7.5, yMin: -4.8, yMax: 4.8 },
      settings: { gridMode: 'cartesian', piStep: false, angleMode: 'rad', glow: true },
      items: [
        { type: 'expr', text: 'y = a * sin(x + p) * e^(-0.08x^2)', color: '#22d3ee', style: 'solid', width: 2.9, opacity: 1, visible: true },
        { type: 'expr', text: 'y = 0.2x^2 - 1.8', color: '#f43f5e', style: 'solid', width: 2.6, opacity: 0.95, visible: true },
        { type: 'expr', text: 'y = 1.6cos(x) - 0.3', color: '#a855f7', style: 'dashed', width: 2.2, opacity: 0.9, visible: true },
        { type: 'expr', text: 'a = 3.2', color: '#10b981', min: 0.5, max: 4.5, step: 0.1, playing: false, loopMode: 'oscillate' },
        { type: 'expr', text: 'p = 0', color: '#f59e0b', min: 0, max: 6.283, step: 0.05, playing: true, loopMode: 'loop' }
      ]
    },
    {
      id: 'butterfly',
      mode: '2d',
      badge: 'Param',
      title: 'Butterfly Curve',
      description: 'Temple H. Fay’s iconic luminous parametric butterfly',
      viewport: { xMin: -4.6, xMax: 4.6, yMin: -3.2, yMax: 4.2 },
      settings: { gridMode: 'cartesian', piStep: false, angleMode: 'rad', glow: true },
      items: [
        {
          type: 'expr',
          text: '(sin(t)*(e^cos(t) - 2cos(4t) - sin(t/12)^5), cos(t)*(e^cos(t) - 2cos(4t) - sin(t/12)^5))',
          color: '#ec4899',
          style: 'solid',
          width: 2.3,
          opacity: 1,
          visible: true,
          tMin: 0,
          tMax: 12.566370614359172
        }
      ]
    },
    {
      id: 'calculus',
      mode: '2d',
      badge: 'Calc',
      title: 'Calculus & Tangent Lab',
      description: 'Live tangent line, derivative overlay & orange tracking point',
      viewport: { xMin: -5.2, xMax: 5.2, yMin: -4.2, yMax: 4.2 },
      settings: { gridMode: 'cartesian', piStep: false, angleMode: 'rad', glow: true },
      items: [
        { type: 'note', text: 'Move slider a or drag point P. Open the Calculus Lab (∫) to shade exact area & arc length.' },
        { type: 'expr', text: 'f(x) = 0.25x^3 - 1.5x', color: '#22d3ee', style: 'solid', width: 3, showDeriv: true, visible: true },
        { type: 'expr', text: 'a = 1.2', color: '#f59e0b', min: -3.2, max: 3.2, step: 0.05, playing: false, loopMode: 'oscillate' },
        { type: 'expr', text: "y = f(a) + f'(a)(x - a)", color: '#f43f5e', style: 'dashed', width: 2.4, visible: true },
        { type: 'expr', text: '(a, f(a))', color: '#f59e0b', showLabel: true, label: 'P', visible: true },
        { type: 'expr', text: "f'(a)", color: '#10b981', visible: true }
      ]
    },
    {
      id: 'polar-rose',
      mode: '2d',
      badge: 'Polar',
      title: 'Quantum Polar Rose',
      description: 'Animated polar rose & cardioid on a glowing radial grid',
      viewport: { xMin: -5.2, xMax: 5.2, yMin: -4.4, yMax: 4.4 },
      settings: { gridMode: 'polar', piStep: true, angleMode: 'rad', glow: true },
      items: [
        { type: 'expr', text: 'r = a * cos(k * θ)', color: '#ec4899', style: 'solid', width: 2.8, visible: true, tMin: 0, tMax: 6.283185307179586 },
        { type: 'expr', text: 'r = 1.4 + 1.4sin(θ)', color: '#22d3ee', style: 'dashed', width: 2.2, visible: true, tMin: 0, tMax: 6.283185307179586 },
        { type: 'expr', text: 'a = 3.6', color: '#a855f7', min: 0.5, max: 5, step: 0.1, playing: false, loopMode: 'oscillate' },
        { type: 'expr', text: 'k = 5', color: '#10b981', min: 1, max: 10, step: 1, playing: false, loopMode: 'oscillate' }
      ]
    },
    {
      id: 'heart',
      mode: '2d',
      badge: 'Implicit',
      title: 'Luminous Heart',
      description: 'Shaded implicit heart inequality via marching squares',
      viewport: { xMin: -2.2, xMax: 2.2, yMin: -1.7, yMax: 2.0 },
      settings: { gridMode: 'cartesian', piStep: false, angleMode: 'rad', glow: true },
      items: [
        { type: 'expr', text: '(x^2 + y^2 - 1)^3 - x^2 y^3 <= 0', color: '#ec4899', style: 'solid', width: 2.8, opacity: 1, visible: true }
      ]
    },
    {
      id: 'lissajous',
      mode: '2d',
      badge: 'Anim',
      title: 'Lissajous Resonator',
      description: 'Harmonic phase-shifting parametric oscilloscope',
      viewport: { xMin: -5.2, xMax: 5.2, yMin: -4.0, yMax: 4.0 },
      settings: { gridMode: 'cartesian', piStep: false, angleMode: 'rad', glow: true },
      items: [
        { type: 'expr', text: '(3.5sin(p*t + d), 2.9sin(q*t))', color: '#a855f7', style: 'solid', width: 2.8, visible: true, tMin: 0, tMax: 6.283185307179586 },
        { type: 'expr', text: 'p = 3', color: '#22d3ee', min: 1, max: 8, step: 1, playing: false, loopMode: 'oscillate' },
        { type: 'expr', text: 'q = 4', color: '#10b981', min: 1, max: 8, step: 1, playing: false, loopMode: 'oscillate' },
        { type: 'expr', text: 'd = 0.8', color: '#f59e0b', min: 0, max: 6.283, step: 0.05, playing: true, loopMode: 'loop' }
      ]
    },
    {
      id: 'inequalities',
      mode: '2d',
      badge: 'Region',
      title: 'Feasible Region',
      description: 'Glowing overlapping inequalities & conic boundary',
      viewport: { xMin: -6, xMax: 6, yMin: -4.5, yMax: 4.5 },
      settings: { gridMode: 'cartesian', piStep: false, angleMode: 'rad', glow: true },
      items: [
        { type: 'expr', text: 'x^2 + y^2 <= 9', color: '#22d3ee', style: 'solid', width: 2.5, visible: true },
        { type: 'expr', text: 'y > 0.5x - 1', color: '#10b981', style: 'dashed', width: 2.3, visible: true },
        { type: 'expr', text: 'y <= -0.3x^2 + 2.6', color: '#a855f7', style: 'solid', width: 2.4, visible: true }
      ]
    },
    {
      id: 'regression',
      mode: '2d',
      badge: 'Stats',
      title: 'Data Regression Lab',
      description: 'Switch between Linear, Quadratic & Exponential fits with R²',
      viewport: { xMin: -0.8, xMax: 8.5, yMin: -1, yMax: 24 },
      settings: { gridMode: 'cartesian', piStep: false, angleMode: 'rad', glow: true },
      items: [
        { type: 'note', text: 'Try switching the fit dropdown between Linear, Quadratic & Exponential!' },
        {
          type: 'table',
          color: '#22d3ee',
          showLine: false,
          showRegression: true,
          fitModel: 'quadratic',
          visible: true,
          rows: [
            { x: '0', y: '1.1' },
            { x: '1', y: '2.3' },
            { x: '2', y: '4.1' },
            { x: '3', y: '7.4' },
            { x: '4', y: '11.2' },
            { x: '5', y: '16.5' },
            { x: '6', y: '22.4' }
          ]
        }
      ]
    },
    {
      id: '3d-ripple',
      mode: '3d',
      badge: '3D',
      title: '3D Ripple Field',
      description: 'Interactive glowing 3D wave surface — drag to orbit!',
      surfaceExpr: 'sin(sqrt(x^2 + y^2) * 1.4 - t) * 2.2 / (1 + 0.08*(x^2 + y^2))',
      colormap: 'cyber',
      animate: true
    },
    {
      id: '3d-saddle',
      mode: '3d',
      subMode: 'cartesian',
      badge: '3D',
      title: '3D Harmonic Peaks',
      description: 'Smooth shaded interference surface cos(x)·sin(y)',
      surfaceExpr: '1.8 * sin(x * 0.7) * cos(y * 0.7) + 0.25 * cos(sqrt(x^2+y^2) - t)',
      colormap: 'aurora',
      animate: true
    },
    {
      id: '3d-torus-knot',
      mode: '3d',
      subMode: 'parametric',
      badge: '3D Curve',
      title: '3D Torus Knot',
      description: 'Glowing luminous (p,q) torus knot with energy tracer',
      px: '(2.2 + 0.9*cos(3*t))*cos(2*t)',
      py: '(2.2 + 0.9*cos(3*t))*sin(2*t)',
      pz: '1.6*sin(3*t)',
      tMin: 0,
      tMax: 6.283185307179586,
      colormap: 'cyber',
      animate: true
    },
    {
      id: '3d-helix',
      mode: '3d',
      subMode: 'parametric',
      badge: '3D Curve',
      title: '3D Cosmic Spiral Helix',
      description: 'Glowing ascending parametric spiral in 3D space',
      px: '2.6*cos(3*t)',
      py: '2.6*sin(3*t)',
      pz: '0.65*t - 2.0',
      tMin: 0,
      tMax: 6.283185307179586,
      colormap: 'rose',
      animate: true
    },
    {
      id: '3d-polar-flower',
      mode: '3d',
      subMode: 'polar',
      badge: 'Polar 3D',
      title: '3D Polar Rose Dome',
      description: 'Cylindrical polar surface z = f(r, θ, t)',
      polarExpr: '2.1 * cos(5 * theta) * sin(r * 0.8) * exp(-0.08*r^2) + 0.45*cos(r*1.8 - t)',
      polarKind: 'cylindrical',
      colormap: 'rose',
      animate: true
    },
    {
      id: '3d-spherical-lotus',
      mode: '3d',
      subMode: 'polar',
      badge: 'Sphere 3D',
      title: '3D Spherical Lotus',
      description: 'Spherical polar shell r = f(θ, φ, t)',
      polarExpr: '2.4 + 0.68 * sin(6*theta) * sin(4*phi) + 0.16 * sin(t)',
      polarKind: 'spherical',
      colormap: 'aurora',
      animate: true
    }
  ];

  const QUICK_TEMPLATES = [
    { label: 'Heart (Implicit)', text: '(x^2 + y^2 - 1)^3 - x^2 y^3 <= 0' },
    { label: 'Gaussian Bell', text: 'y = gauss(x, 0, 1) * 5' },
    { label: 'Logistic Sigmoid', text: 'y = sigmoid(x)' },
    { label: 'Sinc Ripple', text: 'y = 3 * sinc(x)' },
    { label: 'Folium of Descartes', text: 'x^3 + y^3 = 6x*y' },
    { label: 'Archimedean Spiral', text: 'r = 0.25 * θ' },
    { label: 'Circle (r = 3)', text: 'x^2 + y^2 = 9' },
    { label: 'Hyperbola', text: 'x^2/4 - y^2/2 = 1' },
    { label: 'Piecewise Abs-Quad', text: 'y = {x < 0: -x, x >= 0: 0.4x^2}' }
  ];

  root.GraphPresets = { CREATOR, PALETTE, THEME_OPTIONS, PRESETS, QUICK_TEMPLATES };
})(typeof globalThis !== 'undefined' ? globalThis : window);
