/* ============================================================================
 * GraphLab Math Engine
 * Pure, safe, zero-dependency recursive-descent parser, AST compiler,
 * implicit multiplication handler, user-defined functions, numeric calculus,
 * piecewise expressions, inequalities, polar, parametric, and regression.
 * Works both in browser (window.MathEngine) and Node.js (module.exports).
 * ============================================================================ */
(function (root) {
  'use strict';

  const MAX_CALL_DEPTH = 16;

  // Lancaster approximation for Gamma(z) to support non-integer factorial
  function gamma(z) {
    if (z < 0.5) {
      return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
    }
    const p = [
      676.5203681218851, -1259.1392167224028, 771.32342877765313,
      -176.61502916214059, 12.507343278686905, -0.13857109526572012,
      9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    z -= 1;
    let x = 0.99999999999980993;
    for (let i = 0; i < p.length; i++) x += p[i] / (z + i + 1);
    const t = z + p.length - 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
  }

  function factorial(n) {
    if (!Number.isFinite(n)) return NaN;
    if (n < 0 && Number.isInteger(n)) return NaN;
    if (n > 170) return Infinity;
    if (Number.isInteger(n) && n >= 0) {
      let r = 1;
      for (let i = 2; i <= n; i++) r *= i;
      return r;
    }
    return gamma(n + 1);
  }

  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
    while (b !== 0) {
      const t = b;
      b = a % b;
      a = t;
    }
    return a;
  }

  function lcm(a, b) {
    const g = gcd(a, b);
    if (!g) return 0;
    return Math.abs(Math.round(a) * Math.round(b)) / g;
  }

  function nCr(n, r) {
    if (r < 0 || r > n) return 0;
    return factorial(n) / (factorial(r) * factorial(n - r));
  }

  function nPr(n, r) {
    if (r < 0 || r > n) return 0;
    return factorial(n) / factorial(n - r);
  }

  const CONSTANTS = Object.freeze({
    pi: Math.PI,
    'π': Math.PI,
    e: Math.E,
    tau: Math.PI * 2,
    'τ': Math.PI * 2,
    phi: (1 + Math.sqrt(5)) / 2,
    'φ': (1 + Math.sqrt(5)) / 2,
    infty: Infinity,
    inf: Infinity,
    '∞': Infinity
  });

  const TRIG_IN = (x, ctx) => (ctx.angleMode === 'deg' ? (x * Math.PI) / 180 : x);
  const TRIG_OUT = (x, ctx) => (ctx.angleMode === 'deg' ? (x * 180) / Math.PI : x);

  const BUILTIN_FUNCS = Object.freeze({
    sin: (a, ctx) => Math.sin(TRIG_IN(a[0], ctx)),
    cos: (a, ctx) => Math.cos(TRIG_IN(a[0], ctx)),
    tan: (a, ctx) => {
      const rad = TRIG_IN(a[0], ctx);
      const c = Math.cos(rad);
      if (Math.abs(c) < 1e-12) return NaN;
      return Math.sin(rad) / c;
    },
    csc: (a, ctx) => {
      const s = Math.sin(TRIG_IN(a[0], ctx));
      return Math.abs(s) < 1e-12 ? NaN : 1 / s;
    },
    sec: (a, ctx) => {
      const c = Math.cos(TRIG_IN(a[0], ctx));
      return Math.abs(c) < 1e-12 ? NaN : 1 / c;
    },
    cot: (a, ctx) => {
      const rad = TRIG_IN(a[0], ctx);
      const s = Math.sin(rad);
      return Math.abs(s) < 1e-12 ? NaN : Math.cos(rad) / s;
    },
    asin: (a, ctx) => TRIG_OUT(Math.asin(a[0]), ctx),
    arcsin: (a, ctx) => TRIG_OUT(Math.asin(a[0]), ctx),
    acos: (a, ctx) => TRIG_OUT(Math.acos(a[0]), ctx),
    arccos: (a, ctx) => TRIG_OUT(Math.acos(a[0]), ctx),
    atan: (a, ctx) =>
      a.length >= 2 ? TRIG_OUT(Math.atan2(a[0], a[1]), ctx) : TRIG_OUT(Math.atan(a[0]), ctx),
    arctan: (a, ctx) =>
      a.length >= 2 ? TRIG_OUT(Math.atan2(a[0], a[1]), ctx) : TRIG_OUT(Math.atan(a[0]), ctx),
    atan2: (a, ctx) => TRIG_OUT(Math.atan2(a[0], a[1]), ctx),
    acsc: (a, ctx) => TRIG_OUT(Math.asin(1 / a[0]), ctx),
    arccsc: (a, ctx) => TRIG_OUT(Math.asin(1 / a[0]), ctx),
    asec: (a, ctx) => TRIG_OUT(Math.acos(1 / a[0]), ctx),
    arcsec: (a, ctx) => TRIG_OUT(Math.acos(1 / a[0]), ctx),
    acot: (a, ctx) => TRIG_OUT(Math.PI / 2 - Math.atan(a[0]), ctx),
    arccot: (a, ctx) => TRIG_OUT(Math.PI / 2 - Math.atan(a[0]), ctx),
    sinh: (a) => Math.sinh(a[0]),
    cosh: (a) => Math.cosh(a[0]),
    tanh: (a) => Math.tanh(a[0]),
    csch: (a) => 1 / Math.sinh(a[0]),
    sech: (a) => 1 / Math.cosh(a[0]),
    coth: (a) => Math.cosh(a[0]) / Math.sinh(a[0]),
    asinh: (a) => Math.asinh(a[0]),
    arcsinh: (a) => Math.asinh(a[0]),
    acosh: (a) => Math.acosh(a[0]),
    arccosh: (a) => Math.acosh(a[0]),
    atanh: (a) => Math.atanh(a[0]),
    arctanh: (a) => Math.atanh(a[0]),
    ln: (a) => Math.log(a[0]),
    log: (a) => (a.length >= 2 ? Math.log(a[1]) / Math.log(a[0]) : Math.log10(a[0])),
    log10: (a) => Math.log10(a[0]),
    log2: (a) => Math.log2(a[0]),
    exp: (a) => Math.exp(a[0]),
    sqrt: (a) => Math.sqrt(a[0]),
    cbrt: (a) => Math.cbrt(a[0]),
    abs: (a) => Math.abs(a[0]),
    floor: (a) => Math.floor(a[0]),
    ceil: (a) => Math.ceil(a[0]),
    round: (a) => (a.length >= 2 ? Math.round(a[0] * Math.pow(10, a[1])) / Math.pow(10, a[1]) : Math.round(a[0])),
    sign: (a) => Math.sign(a[0]),
    sgn: (a) => Math.sign(a[0]),
    min: (a) => Math.min(...a),
    max: (a) => Math.max(...a),
    clamp: (a) => Math.min(Math.max(a[0], a[1]), a[2]),
    mod: (a) => ((a[0] % a[1]) + a[1]) % a[1],
    gcd: (a) => gcd(a[0], a[1]),
    lcm: (a) => lcm(a[0], a[1]),
    nCr: (a) => nCr(a[0], a[1]),
    nPr: (a) => nPr(a[0], a[1]),
    fact: (a) => factorial(a[0]),
    gamma: (a) => gamma(a[0]),
    hypot: (a) => Math.hypot(a[0], a[1]),
    sinc: (a) => {
      const x = a[0];
      return Math.abs(x) < 1e-8 ? 1 : Math.sin(x) / x;
    },
    sigmoid: (a) => 1 / (1 + Math.exp(-a[0])),
    gauss: (a) => {
      const x = a[0];
      const mu = a.length >= 2 ? a[1] : 0;
      const sig = a.length >= 3 ? Math.max(1e-6, a[2]) : 1;
      return Math.exp(-0.5 * ((x - mu) / sig) ** 2) / (sig * Math.sqrt(2 * Math.PI));
    },
    erf: (a) => {
      const x = a[0];
      const sign = x < 0 ? -1 : 1;
      const ax = Math.abs(x);
      const t = 1 / (1 + 0.3275911 * ax);
      const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
      return sign * y;
    }
  });

  // Sorted longest-first for greedy identifier splitting (e.g. ksin -> k, sin)
  const KNOWN_WORDS = Array.from(
    new Set([...Object.keys(BUILTIN_FUNCS), ...Object.keys(CONSTANTS), 'theta', 'mod'])
  ).sort((a, b) => b.length - a.length);

  const POWERABLE_TRIG = new Set([
    'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
    'sinh', 'cosh', 'tanh', 'csch', 'sech', 'coth'
  ]);

  // Reserved coordinate variables that are NOT treated as free sliders
  const RESERVED_COORDS = new Set(['x', 'y', 'r', 't', 'theta', 'θ']);

  function normalizeInput(str) {
    return String(str || '')
      .replace(/\u2212|\u2013|\u2014/g, '-')
      .replace(/\u00d7|\u00b7|\u22c5/g, '*')
      .replace(/\u00f7/g, '/')
      .replace(/\u2264/g, '<=')
      .replace(/\u2265/g, '>=')
      .replace(/\u2260/g, '!=')
      .replace(/\u00b2/g, '^2')
      .replace(/\u00b3/g, '^3')
      .replace(/\u2074/g, '^4')
      .replace(/\u2075/g, '^5')
      .replace(/\u2076/g, '^6')
      .replace(/\u2077/g, '^7')
      .replace(/\u2078/g, '^8')
      .replace(/\u2079/g, '^9')
      .replace(/\u2070/g, '^0')
      .replace(/\u03b8/g, 'theta')
      .replace(/\u03c0/g, 'pi')
      .replace(/\u03c4/g, 'tau')
      .replace(/\u03c6|\u03d5/g, 'phi')
      .replace(/\u221e/g, 'infty')
      .replace(/\u221a/g, 'sqrt')
      .replace(/\u2032/g, "'")
      .trim();
  }

  function isAlpha(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
  }
  function isDigit(ch) {
    return ch >= '0' && ch <= '9';
  }

  // Raw lexer before implicit multiplication & identifier splitting
  function rawTokenize(src) {
    const tokens = [];
    let i = 0;
    const len = src.length;
    const absStack = [];

    const canEndValue = (tok) => {
      if (!tok) return false;
      return (
        tok.type === 'number' ||
        tok.type === 'ident' ||
        tok.type === 'rparen' ||
        tok.type === 'absClose' ||
        tok.type === 'rbrace' ||
        tok.type === 'factorial'
      );
    };

    while (i < len) {
      const ch = src[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Numbers (including scientific notation)
      if (isDigit(ch) || (ch === '.' && i + 1 < len && isDigit(src[i + 1]))) {
        let start = i;
        let hasDot = false;
        while (i < len && (isDigit(src[i]) || (src[i] === '.' && !hasDot))) {
          if (src[i] === '.') hasDot = true;
          i++;
        }
        if (i < len && (src[i] === 'e' || src[i] === 'E')) {
          const next = src[i + 1];
          const next2 = src[i + 2];
          if (isDigit(next) || ((next === '+' || next === '-') && isDigit(next2))) {
            i++;
            if (src[i] === '+' || src[i] === '-') i++;
            while (i < len && isDigit(src[i])) i++;
          }
        }
        const num = parseFloat(src.slice(start, i));
        if (!Number.isFinite(num)) throw new Error('Invalid number literal');
        tokens.push({ type: 'number', value: num, raw: src.slice(start, i) });
        continue;
      }

      // Special derivative token d/dx
      if (
        src.slice(i, i + 4) === 'd/dx' &&
        (i + 4 === len || !isAlpha(src[i + 4]))
      ) {
        tokens.push({ type: 'deriv', value: 'x' });
        i += 4;
        continue;
      }
      if (
        src.slice(i, i + 4) === 'd/dt' &&
        (i + 4 === len || !isAlpha(src[i + 4]))
      ) {
        tokens.push({ type: 'deriv', value: 't' });
        i += 4;
        continue;
      }

      // Identifiers (with optional trailing primes for derivatives like f' or g'')
      if (isAlpha(ch)) {
        let start = i;
        while (i < len && (isAlpha(src[i]) || isDigit(src[i]))) i++;
        let name = src.slice(start, i);
        let primes = 0;
        while (i < len && src[i] === "'") {
          primes++;
          i++;
        }
        if (name === 'mod') {
          tokens.push({ type: 'op', value: 'mod' });
        } else {
          tokens.push({ type: 'ident', value: name, primes });
        }
        continue;
      }

      // Two-char comparison operators
      const two = src.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '==' || two === '!=') {
        tokens.push({ type: 'cmp', value: two === '==' ? '=' : two });
        i += 2;
        continue;
      }

      if (ch === '=' || ch === '<' || ch === '>') {
        tokens.push({ type: 'cmp', value: ch });
        i++;
        continue;
      }

      if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }

      if (ch === '!') {
        tokens.push({ type: 'factorial', value: '!' });
        i++;
        continue;
      }

      if (ch === '(' || ch === '[') {
        tokens.push({ type: 'lparen', value: ch });
        i++;
        continue;
      }
      if (ch === ')' || ch === ']') {
        tokens.push({ type: 'rparen', value: ch });
        i++;
        continue;
      }
      if (ch === '{') {
        tokens.push({ type: 'lbrace', value: ch });
        i++;
        continue;
      }
      if (ch === '}') {
        tokens.push({ type: 'rbrace', value: ch });
        i++;
        continue;
      }
      if (ch === ',') {
        tokens.push({ type: 'comma', value: ',' });
        i++;
        continue;
      }
      if (ch === ':') {
        tokens.push({ type: 'colon', value: ':' });
        i++;
        continue;
      }

      if (ch === '|') {
        const prev = tokens[tokens.length - 1];
        if (absStack.length > 0 && canEndValue(prev)) {
          absStack.pop();
          tokens.push({ type: 'absClose', value: '|' });
        } else {
          absStack.push(true);
          tokens.push({ type: 'absOpen', value: '|' });
        }
        i++;
        continue;
      }

      throw new Error(`Unexpected character "${ch}"`);
    }

    if (absStack.length > 0) {
      throw new Error('Unmatched absolute value bar "|"');
    }

    return tokens;
  }

  // Split unknown multi-letter identifier into known words & single letters
  // e.g. "2xy" -> x, y | "ksin" -> k, sin | "ax" -> a, x | "f1" -> f1
  function splitIdentifier(name, knownUserNames) {
    if (
      Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, name) ||
      Object.prototype.hasOwnProperty.call(CONSTANTS, name) ||
      name === 'theta' ||
      (knownUserNames && knownUserNames.has(name))
    ) {
      return [name];
    }

    // Keep subscript-like names like a1, x0, f1, k2 intact
    if (/^[a-zA-Z]\d+$/.test(name)) {
      return [name];
    }

    const parts = [];
    let pos = 0;
    while (pos < name.length) {
      const rest = name.slice(pos);
      // Try known user-defined names longest first
      let matched = null;
      if (knownUserNames) {
        const sortedUser = Array.from(knownUserNames).sort((a, b) => b.length - a.length);
        for (const u of sortedUser) {
          if (u.length > 1 && rest.startsWith(u)) {
            matched = u;
            break;
          }
        }
      }
      if (!matched) {
        for (const w of KNOWN_WORDS) {
          if (w.length > 1 && rest.startsWith(w)) {
            // Avoid splitting e.g. "exp" wrongly, prefer exact longest match
            matched = w;
            break;
          }
        }
      }
      if (matched) {
        parts.push(matched);
        pos += matched.length;
      } else {
        // Keep letter+digits together if e.g. "a1x" -> ["a1", "x"]
        let end = pos + 1;
        while (end < name.length && isDigit(name[end])) end++;
        parts.push(name.slice(pos, end));
        pos = end;
      }
    }
    return parts;
  }

  function expandAndInsertImplicitMul(rawTokens, knownUserNames, knownUserFuncs) {
    // Pass 1: split composite identifiers (except when followed by '(' and it's a known func)
    const expanded = [];
    for (let i = 0; i < rawTokens.length; i++) {
      const tok = rawTokens[i];
      if (tok.type === 'ident') {
        const next = rawTokens[i + 1];
        const isDirectCall = next && next.type === 'lparen';
        if (tok.primes > 0) {
          expanded.push(tok);
          continue;
        }
        if (
          isDirectCall &&
          (Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, tok.value) ||
            (knownUserFuncs && knownUserFuncs.has(tok.value)))
        ) {
          expanded.push(tok);
          continue;
        }
        const parts = splitIdentifier(tok.value, knownUserNames);
        for (let p = 0; p < parts.length; p++) {
          expanded.push({ type: 'ident', value: parts[p], primes: 0 });
        }
      } else {
        expanded.push(tok);
      }
    }

    // Pass 2: insert implicit '*'
    const out = [];
    const canEnd = (t) =>
      t &&
      (t.type === 'number' ||
        t.type === 'ident' ||
        t.type === 'rparen' ||
        t.type === 'absClose' ||
        t.type === 'factorial');
    const canStart = (t) =>
      t &&
      (t.type === 'number' ||
        t.type === 'ident' ||
        t.type === 'lparen' ||
        t.type === 'absOpen' ||
        t.type === 'deriv');

    const isCallableName = (t) => {
      if (!t || t.type !== 'ident') return false;
      if (t.primes > 0) return true;
      return (
        Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, t.value) ||
        (knownUserFuncs && knownUserFuncs.has(t.value))
      );
    };

    for (let i = 0; i < expanded.length; i++) {
      const cur = expanded[i];
      const prev = out[out.length - 1];
      if (prev && canEnd(prev) && canStart(cur)) {
        const isTrigPowerArg =
          cur.type === 'lparen' &&
          out.length >= 3 &&
          out[out.length - 2].type === 'op' &&
          out[out.length - 2].value === '^' &&
          out[out.length - 3].type === 'ident' &&
          POWERABLE_TRIG.has(out[out.length - 3].value);

        // Don't insert '*' between function name and '(' or between sin^2 and '('
        if ((cur.type === 'lparen' && isCallableName(prev)) || isTrigPowerArg) {
          // intentional: keep as call / trig-power call
        } else if (cur.type === 'absOpen' && isCallableName(prev)) {
          // abs/sin|x| -> implicit mul except explicit function call expects '('
          out.push({ type: 'op', value: '*' });
        } else if (
          prev.type === 'ident' &&
          !isCallableName(prev) &&
          cur.type === 'lparen'
        ) {
          out.push({ type: 'op', value: '*' });
        } else {
          out.push({ type: 'op', value: '*' });
        }
      }
      out.push(cur);
    }

    return out;
  }

  // Recursive descent parser returning AST
  function parseTokens(tokens, knownUserFuncs) {
    let pos = 0;
    const peek = (offset = 0) => tokens[pos + offset];
    const eat = () => tokens[pos++];

    function isFuncIdent(tok) {
      if (!tok || tok.type !== 'ident') return false;
      if (tok.primes > 0) return true;
      return (
        Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, tok.value) ||
        (knownUserFuncs && knownUserFuncs.has(tok.value))
      );
    }

    function parseComparison() {
      const left = parseAddSub();
      const t = peek();
      if (t && t.type === 'cmp') {
        const ops = [];
        const exprs = [left];
        while (peek() && peek().type === 'cmp') {
          ops.push(eat().value);
          exprs.push(parseAddSub());
        }
        return { type: 'chain_cmp', ops, exprs };
      }
      return left;
    }

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = eat().value;
        const right = parseMulDiv();
        left = { type: 'bin', op, left, right };
      }
      return left;
    }

    function parseMulDiv() {
      let left = parseUnary();
      while (
        peek() &&
        peek().type === 'op' &&
        (peek().value === '*' || peek().value === '/' || peek().value === 'mod')
      ) {
        const op = eat().value;
        const right = parseUnary();
        left = { type: 'bin', op, left, right };
      }
      return left;
    }

    function parseUnary() {
      const t = peek();
      if (t && t.type === 'op' && (t.value === '+' || t.value === '-')) {
        const op = eat().value;
        const arg = parseUnary();
        return op === '-' ? { type: 'neg', arg } : arg;
      }
      if (t && t.type === 'deriv') {
        const v = eat().value;
        let arg;
        if (peek() && peek().type === 'lparen') {
          eat();
          arg = parseAddSub();
          if (!peek() || peek().type !== 'rparen') throw new Error('Expected ")" after derivative');
          eat();
        } else {
          arg = parseUnary();
        }
        return { type: 'deriv', variable: v, arg };
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        eat();
        const exp = parseUnary(); // right-associative, allows 2^-x
        base = { type: 'bin', op: '^', left: base, right: exp };
      }
      return base;
    }

    function parsePostfix() {
      let node = parsePrimary();
      while (peek() && peek().type === 'factorial') {
        eat();
        node = { type: 'fact', arg: node };
      }
      // Support Desmos-style trailing domain restriction: sin(x) {0 <= x <= 2pi}
      if (peek() && peek().type === 'lbrace') {
        const condNode = parseBraceExpr();
        node = { type: 'restrict', expr: node, piecewise: condNode };
      }
      return node;
    }

    function parseBraceExpr() {
      eat(); // '{'
      const branches = [];
      let fallback = null;
      while (peek() && peek().type !== 'rbrace') {
        const first = parseComparison();
        if (peek() && peek().type === 'colon') {
          eat();
          const val = parseAddSub();
          branches.push({ cond: first, value: val });
        } else if (first.type === 'chain_cmp') {
          branches.push({ cond: first, value: null });
        } else {
          fallback = first;
        }
        if (peek() && peek().type === 'comma') {
          eat();
        } else {
          break;
        }
      }
      if (!peek() || peek().type !== 'rbrace') throw new Error('Expected "}"');
      eat();
      return { type: 'piecewise', branches, fallback };
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error('Unexpected end of expression');

      if (t.type === 'number') {
        eat();
        return { type: 'num', value: t.value };
      }

      if (t.type === 'lparen') {
        eat();
        const inner = parseAddSub();
        if (!peek() || peek().type !== 'rparen') throw new Error('Expected closing ")"');
        eat();
        return inner;
      }

      if (t.type === 'absOpen') {
        eat();
        const inner = parseAddSub();
        if (!peek() || peek().type !== 'absClose') throw new Error('Expected closing "|"');
        eat();
        return { type: 'call', name: 'abs', primes: 0, args: [inner] };
      }

      if (t.type === 'lbrace') {
        return parseBraceExpr();
      }

      if (t.type === 'ident') {
        eat();

        // Support trig power notation like sin^2(x), cos^3(x)
        if (
          POWERABLE_TRIG.has(t.value) &&
          t.primes === 0 &&
          peek() &&
          peek().type === 'op' &&
          peek().value === '^'
        ) {
          eat();
          const exp = parseUnary();
          let arg;
          if (peek() && peek().type === 'lparen') {
            eat();
            arg = parseAddSub();
            if (!peek() || peek().type !== 'rparen') throw new Error(`Expected ")" after ${t.value}`);
            eat();
          } else {
            arg = parseUnary();
          }
          return {
            type: 'bin',
            op: '^',
            left: { type: 'call', name: t.value, primes: 0, args: [arg] },
            right: exp
          };
        }

        // Standard function call: sin(x), f(x), f'(x), log(2, 8)
        if (peek() && peek().type === 'lparen' && isFuncIdent(t)) {
          eat();
          const args = [];
          if (peek() && peek().type !== 'rparen') {
            args.push(parseAddSub());
            while (peek() && peek().type === 'comma') {
              eat();
              args.push(parseAddSub());
            }
          }
          if (!peek() || peek().type !== 'rparen') throw new Error(`Expected ")" after ${t.value}(...)`);
          eat();
          return { type: 'call', name: t.value, primes: t.primes || 0, args };
        }

        // Shorthand unary builtin call without parens: sin x, sqrt x
        if (
          Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, t.value) &&
          peek() &&
          (peek().type === 'number' || peek().type === 'ident' || peek().type === 'absOpen')
        ) {
          const arg = parsePower();
          return { type: 'call', name: t.value, primes: 0, args: [arg] };
        }

        if (Object.prototype.hasOwnProperty.call(CONSTANTS, t.value)) {
          return { type: 'num', value: CONSTANTS[t.value], name: t.value };
        }

        return { type: 'var', name: t.value, primes: t.primes || 0 };
      }

      throw new Error(`Unexpected token "${t.value}"`);
    }

    const ast = parseComparison();
    if (pos < tokens.length) {
      throw new Error(`Unexpected "${tokens[pos].value}"`);
    }
    return ast;
  }

  function collectIdentifiers(ast, outVars = new Set(), outFuncs = new Set()) {
    if (!ast) return { vars: outVars, funcs: outFuncs };
    switch (ast.type) {
      case 'var':
        outVars.add(ast.name);
        break;
      case 'call':
        if (!Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, ast.name)) {
          outFuncs.add(ast.name);
        }
        ast.args.forEach((a) => collectIdentifiers(a, outVars, outFuncs));
        break;
      case 'bin':
        collectIdentifiers(ast.left, outVars, outFuncs);
        collectIdentifiers(ast.right, outVars, outFuncs);
        break;
      case 'neg':
      case 'fact':
      case 'deriv':
        collectIdentifiers(ast.arg, outVars, outFuncs);
        break;
      case 'chain_cmp':
        ast.exprs.forEach((e) => collectIdentifiers(e, outVars, outFuncs));
        break;
      case 'restrict':
        collectIdentifiers(ast.expr, outVars, outFuncs);
        collectIdentifiers(ast.piecewise, outVars, outFuncs);
        break;
      case 'piecewise':
        ast.branches.forEach((b) => {
          collectIdentifiers(b.cond, outVars, outFuncs);
          if (b.value) collectIdentifiers(b.value, outVars, outFuncs);
        });
        if (ast.fallback) collectIdentifiers(ast.fallback, outVars, outFuncs);
        break;
    }
    return { vars: outVars, funcs: outFuncs };
  }

  function evalCmpOp(op, a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    switch (op) {
      case '<': return a < b;
      case '<=': return a <= b;
      case '>': return a > b;
      case '>=': return a >= b;
      case '=': return Math.abs(a - b) < 1e-12;
      case '!=': return Math.abs(a - b) >= 1e-12;
      default: return false;
    }
  }

  // Compiles AST into a fast safe closure fn(env, ctx, depth)
  function compileAST(ast) {
    if (!ast) return () => NaN;

    switch (ast.type) {
      case 'num': {
        const v = ast.value;
        return () => v;
      }
      case 'var': {
        const name = ast.name;
        return (env) => {
          if (env && Object.prototype.hasOwnProperty.call(env, name)) {
            const v = env[name];
            return typeof v === 'number' ? v : NaN;
          }
          return NaN;
        };
      }
      case 'neg': {
        const fn = compileAST(ast.arg);
        return (env, ctx, d) => -fn(env, ctx, d);
      }
      case 'fact': {
        const fn = compileAST(ast.arg);
        return (env, ctx, d) => factorial(fn(env, ctx, d));
      }
      case 'bin': {
        const l = compileAST(ast.left);
        const r = compileAST(ast.right);
        switch (ast.op) {
          case '+': return (env, ctx, d) => l(env, ctx, d) + r(env, ctx, d);
          case '-': return (env, ctx, d) => l(env, ctx, d) - r(env, ctx, d);
          case '*': return (env, ctx, d) => l(env, ctx, d) * r(env, ctx, d);
          case '/': return (env, ctx, d) => {
            const denom = r(env, ctx, d);
            return denom === 0 ? NaN : l(env, ctx, d) / denom;
          };
          case '^': return (env, ctx, d) => Math.pow(l(env, ctx, d), r(env, ctx, d));
          case 'mod': return (env, ctx, d) => {
            const b = r(env, ctx, d);
            if (b === 0) return NaN;
            return ((l(env, ctx, d) % b) + b) % b;
          };
        }
        break;
      }
      case 'deriv': {
        const fn = compileAST(ast.arg);
        const vName = ast.variable;
        return (env, ctx, d) => {
          if (d >= MAX_CALL_DEPTH) return NaN;
          const x0 = env && typeof env[vName] === 'number' ? env[vName] : NaN;
          if (!Number.isFinite(x0)) return NaN;
          const h = 1e-5 * Math.max(1, Math.abs(x0));
          const e1 = Object.assign({}, env, { [vName]: x0 + h });
          const e2 = Object.assign({}, env, { [vName]: x0 - h });
          return (fn(e1, ctx, d + 1) - fn(e2, ctx, d + 1)) / (2 * h);
        };
      }
      case 'call': {
        const name = ast.name;
        const primes = ast.primes || 0;
        const argFns = ast.args.map(compileAST);

        if (primes === 0 && Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, name)) {
          const impl = BUILTIN_FUNCS[name];
          return (env, ctx, d) => {
            const vals = new Array(argFns.length);
            for (let i = 0; i < argFns.length; i++) {
              vals[i] = argFns[i](env, ctx, d);
            }
            return impl(vals, ctx);
          };
        }

        // User-defined function or derivative f'(x), f''(x)
        return (env, ctx, d) => {
          if (d >= MAX_CALL_DEPTH) return NaN;
          const ufn = ctx && ctx.funcs && ctx.funcs[name];
          if (!ufn) return NaN;
          const vals = new Array(argFns.length);
          for (let i = 0; i < argFns.length; i++) {
            vals[i] = argFns[i](env, ctx, d + 1);
          }
          if (primes === 0) {
            return ufn.call(vals, ctx, d + 1);
          }
          if (vals.length !== 1 || !Number.isFinite(vals[0])) return NaN;
          const x0 = vals[0];
          if (primes === 1) {
            const h = 1e-5 * Math.max(1, Math.abs(x0));
            return (ufn.call([x0 + h], ctx, d + 1) - ufn.call([x0 - h], ctx, d + 1)) / (2 * h);
          }
          if (primes === 2) {
            const h = 1e-3 * Math.max(1, Math.abs(x0));
            const f1 = ufn.call([x0 + h], ctx, d + 1);
            const f0 = ufn.call([x0], ctx, d + 1);
            const fm = ufn.call([x0 - h], ctx, d + 1);
            return (f1 - 2 * f0 + fm) / (h * h);
          }
          return NaN;
        };
      }
      case 'chain_cmp': {
        const ops = ast.ops;
        const fns = ast.exprs.map(compileAST);
        return (env, ctx, d) => {
          let prev = fns[0](env, ctx, d);
          for (let i = 0; i < ops.length; i++) {
            const next = fns[i + 1](env, ctx, d);
            if (!evalCmpOp(ops[i], prev, next)) return 0;
            prev = next;
          }
          return 1;
        };
      }
      case 'piecewise': {
        const branches = ast.branches.map((b) => ({
          cond: compileAST(b.cond),
          val: b.value ? compileAST(b.value) : null
        }));
        const fallback = ast.fallback ? compileAST(ast.fallback) : null;
        return (env, ctx, d) => {
          for (let i = 0; i < branches.length; i++) {
            if (branches[i].cond(env, ctx, d) === 1) {
              return branches[i].val ? branches[i].val(env, ctx, d) : 1;
            }
          }
          return fallback ? fallback(env, ctx, d) : NaN;
        };
      }
      case 'restrict': {
        const exprFn = compileAST(ast.expr);
        const pwFn = compileAST(ast.piecewise);
        return (env, ctx, d) => {
          const ok = pwFn(env, ctx, d);
          if (Number.isFinite(ok) && ok !== 0) {
            return exprFn(env, ctx, d);
          }
          return NaN;
        };
      }
    }
    return () => NaN;
  }

  // Split top-level comma (respecting parens, braces, pipes)
  function splitTopLevelTuple(src) {
    const parts = [];
    let depthParen = 0;
    let depthBrace = 0;
    let inAbs = false;
    let start = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(' || ch === '[') depthParen++;
      else if (ch === ')' || ch === ']') depthParen--;
      else if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace--;
      else if (ch === '|') inAbs = !inAbs;
      else if (ch === ',' && depthParen === 0 && depthBrace === 0 && !inAbs) {
        parts.push(src.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(src.slice(start));
    return parts;
  }

  // Find top-level relation operator (=, <, <=, >, >=) outside braces/parens
  function findTopLevelRelation(src) {
    let depthParen = 0;
    let depthBrace = 0;
    let inAbs = false;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '(' || ch === '[') depthParen++;
      else if (ch === ')' || ch === ']') depthParen--;
      else if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace--;
      else if (ch === '|') inAbs = !inAbs;
      else if (depthParen === 0 && depthBrace === 0 && !inAbs) {
        const two = src.slice(i, i + 2);
        if (two === '<=' || two === '>=') {
          return { op: two, left: src.slice(0, i).trim(), right: src.slice(i + 2).trim() };
        }
        if (ch === '=' || ch === '<' || ch === '>') {
          // Ignore == handled by checking next
          if (ch === '=' && src[i + 1] === '=') {
            return { op: '=', left: src.slice(0, i).trim(), right: src.slice(i + 2).trim() };
          }
          return { op: ch, left: src.slice(0, i).trim(), right: src.slice(i + 1).trim() };
        }
      }
    }
    return null;
  }

  function parseSubExpr(rawStr, knownUserNames, knownUserFuncs) {
    const rawTokens = rawTokenize(rawStr);
    if (rawTokens.length === 0) throw new Error('Empty expression');
    const tokens = expandAndInsertImplicitMul(rawTokens, knownUserNames, knownUserFuncs);
    const ast = parseTokens(tokens, knownUserFuncs);
    const idents = collectIdentifiers(ast);
    const fn = compileAST(ast);
    return { ast, fn, vars: idents.vars, funcs: idents.funcs };
  }

  function parseExpression(input, knownUserNames = new Set(), knownUserFuncs = new Set()) {
    const normalized = normalizeInput(input);
    if (!normalized) {
      return { kind: 'empty', error: null };
    }

    try {
      // 1. Check tuple: (expr1, expr2) -> point or parametric curve
      if (normalized.startsWith('(') && normalized.endsWith(')')) {
        const inner = normalized.slice(1, -1);
        // Verify outer parens match each other
        let depth = 0;
        let matchesEnd = true;
        for (let i = 0; i < normalized.length - 1; i++) {
          if (normalized[i] === '(') depth++;
          else if (normalized[i] === ')') depth--;
          if (depth === 0) {
            matchesEnd = false;
            break;
          }
        }
        if (matchesEnd) {
          const tupleParts = splitTopLevelTuple(inner);
          if (tupleParts.length === 2) {
            const px = parseSubExpr(tupleParts[0], knownUserNames, knownUserFuncs);
            const py = parseSubExpr(tupleParts[1], knownUserNames, knownUserFuncs);
            const allVars = new Set([...px.vars, ...py.vars]);
            const freeVars = Array.from(allVars).filter((v) => !RESERVED_COORDS.has(v));
            const isParametric = allVars.has('t');
            return {
              kind: isParametric ? 'parametric' : 'point',
              fx: px.fn,
              fy: py.fn,
              freeVars,
              allVars: Array.from(allVars),
              error: null
            };
          }
        }
      }

      // 2. Check top-level relation: =, <, <=, >, >=
      const rel = findTopLevelRelation(normalized);
      if (rel) {
        if (!rel.left || !rel.right) {
          return { kind: 'error', error: 'Incomplete equation or inequality' };
        }

        const isInequality = rel.op !== '=';

        // 2a. User function definition: f(x) = ..., g(x, y) = ...
        if (!isInequality) {
          const fnMatch = rel.left.match(/^([a-zA-Z][a-zA-Z0-9_]*)\s*\(([^)]+)\)$/);
          if (fnMatch) {
            const fnName = fnMatch[1];
            const paramList = fnMatch[2].split(',').map((s) => s.trim());
            const validParams = paramList.every((p) => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(p));
            if (validParams && !Object.prototype.hasOwnProperty.call(BUILTIN_FUNCS, fnName)) {
              const rhs = parseSubExpr(rel.right, knownUserNames, knownUserFuncs);
              const paramSet = new Set(paramList);
              const freeVars = Array.from(rhs.vars).filter(
                (v) => !paramSet.has(v) && !RESERVED_COORDS.has(v)
              );
              const plottable1D = paramList.length === 1;
              return {
                kind: 'funcdef',
                name: fnName,
                params: paramList,
                fn: rhs.fn,
                plottable1D,
                freeVars,
                error: null
              };
            }
          }
        }

        // 2b. Polar: r = f(theta)
        if (!isInequality && rel.left === 'r') {
          const rhs = parseSubExpr(rel.right, knownUserNames, knownUserFuncs);
          const freeVars = Array.from(rhs.vars).filter((v) => !RESERVED_COORDS.has(v));
          return {
            kind: 'polar',
            fn: rhs.fn,
            freeVars,
            error: null
          };
        }

        // 2c. Explicit function or inequality: y = f(x) or y < f(x)
        if (rel.left === 'y') {
          const rhs = parseSubExpr(rel.right, knownUserNames, knownUserFuncs);
          const freeVars = Array.from(rhs.vars).filter((v) => !RESERVED_COORDS.has(v));
          if (!rhs.vars.has('y')) {
            return {
              kind: isInequality ? 'ineq_y' : 'explicit_y',
              op: rel.op,
              fn: rhs.fn,
              freeVars,
              error: null
            };
          }
        }

        // 2d. Inverse explicit: x = g(y) or x <= g(y)
        if (rel.left === 'x') {
          const rhs = parseSubExpr(rel.right, knownUserNames, knownUserFuncs);
          const freeVars = Array.from(rhs.vars).filter((v) => !RESERVED_COORDS.has(v));
          if (!rhs.vars.has('x')) {
            return {
              kind: isInequality ? 'ineq_x' : 'explicit_x',
              op: rel.op,
              fn: rhs.fn,
              freeVars,
              error: null
            };
          }
        }

        // 2e. Slider / variable definition: a = 2, k = sin(pi/4)
        if (!isInequality && /^[a-zA-Z][a-zA-Z0-9_]*$/.test(rel.left)) {
          const varName = rel.left;
          if (!RESERVED_COORDS.has(varName) && !Object.prototype.hasOwnProperty.call(CONSTANTS, varName)) {
            const rhs = parseSubExpr(rel.right, knownUserNames, knownUserFuncs);
            if (!rhs.vars.has('x') && !rhs.vars.has('y') && !rhs.vars.has('t') && !rhs.vars.has('theta')) {
              const freeVars = Array.from(rhs.vars).filter((v) => v !== varName && !RESERVED_COORDS.has(v));
              return {
                kind: 'assign',
                name: varName,
                fn: rhs.fn,
                freeVars,
                error: null
              };
            }
          }
        }

        // 2f. General implicit equation or inequality: F(x, y) = lhs - rhs
        const lhs = parseSubExpr(rel.left, knownUserNames, knownUserFuncs);
        const rhs = parseSubExpr(rel.right, knownUserNames, knownUserFuncs);
        const allVars = new Set([...lhs.vars, ...rhs.vars]);
        const freeVars = Array.from(allVars).filter((v) => !RESERVED_COORDS.has(v));
        return {
          kind: isInequality ? 'ineq_implicit' : 'implicit',
          op: rel.op,
          fn: (env, ctx, d) => lhs.fn(env, ctx, d) - rhs.fn(env, ctx, d),
          lhsFn: lhs.fn,
          rhsFn: rhs.fn,
          freeVars,
          error: null
        };
      }

      // 3. Bare expression (no top-level relation)
      const parsed = parseSubExpr(normalized, knownUserNames, knownUserFuncs);
      const freeVars = Array.from(parsed.vars).filter((v) => !RESERVED_COORDS.has(v));

      if (parsed.vars.has('y')) {
        return {
          kind: 'error',
          error: 'Use "=" to plot implicit equations (e.g. x^2 + y^2 = 9)'
        };
      }
      if (parsed.vars.has('theta')) {
        return {
          kind: 'polar',
          fn: parsed.fn,
          freeVars,
          error: null
        };
      }
      if (parsed.vars.has('x')) {
        return {
          kind: 'explicit_y',
          op: '=',
          fn: parsed.fn,
          freeVars,
          error: null
        };
      }
      // Pure scalar expression (e.g. "2^10", "sin(pi/4)", "f(2)")
      return {
        kind: 'scalar',
        fn: parsed.fn,
        freeVars,
        error: null
      };
    } catch (err) {
      return { kind: 'error', error: err.message || 'Invalid syntax' };
    }
  }

  // Linear regression on array of {x, y} numeric pairs
  function linearRegression(points) {
    const valid = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    const n = valid.length;
    if (n < 2) return null;
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (const p of valid) {
      sumX += p.x;
      sumY += p.y;
      sumXY += p.x * p.y;
      sumXX += p.x * p.x;
    }
    const denom = n * sumXX - sumX * sumX;
    if (Math.abs(denom) < 1e-14) return null;
    const m = (n * sumXY - sumX * sumY) / denom;
    const b = (sumY - m * sumX) / n;
    const meanY = sumY / n;
    let ssTot = 0, ssRes = 0;
    for (const p of valid) {
      const pred = m * p.x + b;
      ssTot += (p.y - meanY) ** 2;
      ssRes += (p.y - pred) ** 2;
    }
    const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
    return {
      model: 'linear',
      m,
      b,
      r2,
      n,
      predict: (x) => m * x + b,
      label: `y = ${formatNumber(m, 3)}x ${b >= 0 ? '+' : '−'} ${formatNumber(Math.abs(b), 3)}`
    };
  }

  // Quadratic regression: y = ax^2 + bx + c via 3x3 Gaussian elimination
  function quadraticRegression(points) {
    const valid = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    const n = valid.length;
    if (n < 3) return null;
    let sx = 0, sx2 = 0, sx3 = 0, sx4 = 0, sy = 0, sxy = 0, sx2y = 0;
    for (const p of valid) {
      const x = p.x, y = p.y, x2 = x * x;
      sx += x; sx2 += x2; sx3 += x2 * x; sx4 += x2 * x2;
      sy += y; sxy += x * y; sx2y += x2 * y;
    }
    const M = [
      [sx4, sx3, sx2, sx2y],
      [sx3, sx2, sx, sxy],
      [sx2, sx, n, sy]
    ];
    for (let i = 0; i < 3; i++) {
      let maxRow = i;
      for (let k = i + 1; k < 3; k++) {
        if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
      }
      const tmp = M[i]; M[i] = M[maxRow]; M[maxRow] = tmp;
      if (Math.abs(M[i][i]) < 1e-14) return null;
      for (let k = i + 1; k < 3; k++) {
        const f = M[k][i] / M[i][i];
        for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j];
      }
    }
    const sol = [0, 0, 0];
    for (let i = 2; i >= 0; i--) {
      let sum = M[i][3];
      for (let j = i + 1; j < 3; j++) sum -= M[i][j] * sol[j];
      sol[i] = sum / M[i][i];
    }
    const [a, b, c] = sol;
    if (![a, b, c].every(Number.isFinite)) return null;
    const meanY = sy / n;
    let ssTot = 0, ssRes = 0;
    for (const p of valid) {
      const pred = a * p.x * p.x + b * p.x + c;
      ssTot += (p.y - meanY) ** 2;
      ssRes += (p.y - pred) ** 2;
    }
    const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
    return {
      model: 'quadratic',
      a, b, c, r2, n,
      predict: (x) => a * x * x + b * x + c,
      label: `y = ${formatNumber(a, 3)}x² ${b >= 0 ? '+' : '−'} ${formatNumber(Math.abs(b), 3)}x ${c >= 0 ? '+' : '−'} ${formatNumber(Math.abs(c), 3)}`
    };
  }

  // Exponential regression: y = a * exp(b * x) for strictly positive y
  function exponentialRegression(points) {
    const valid = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.y > 0);
    const n = valid.length;
    if (n < 2) return null;
    const logPts = valid.map((p) => ({ x: p.x, y: Math.log(p.y) }));
    const lin = linearRegression(logPts);
    if (!lin) return null;
    const a = Math.exp(lin.b);
    const b = lin.m;
    const meanY = valid.reduce((acc, p) => acc + p.y, 0) / n;
    let ssTot = 0, ssRes = 0;
    for (const p of valid) {
      const pred = a * Math.exp(b * p.x);
      ssTot += (p.y - meanY) ** 2;
      ssRes += (p.y - pred) ** 2;
    }
    const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
    return {
      model: 'exponential',
      a, b, r2, n,
      predict: (x) => a * Math.exp(b * x),
      label: `y = ${formatNumber(a, 3)}·e^(${formatNumber(b, 3)}x)`
    };
  }

  // Composite Simpson's rule definite integral ∫_a^b f(x) dx
  function numericIntegral(fn, a, b, n = 240) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
    if (Math.abs(b - a) < 1e-12) return 0;
    const steps = n % 2 === 0 ? n : n + 1;
    const h = (b - a) / steps;
    let sum = fn(a) + fn(b);
    if (!Number.isFinite(sum)) return NaN;
    for (let i = 1; i < steps; i++) {
      const v = fn(a + i * h);
      if (!Number.isFinite(v)) return NaN;
      sum += v * (i % 2 === 0 ? 2 : 4);
    }
    return (h / 3) * sum;
  }

  // Numeric arc length ∫_a^b sqrt(1 + f'(x)^2) dx
  function numericArcLength(fn, a, b, n = 240) {
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) < 1e-12) return 0;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const dx = (hi - lo) / n;
    let total = 0;
    let px = lo;
    let py = fn(lo);
    for (let i = 1; i <= n; i++) {
      const x = lo + i * dx;
      const y = fn(x);
      if (Number.isFinite(py) && Number.isFinite(y)) {
        total += Math.hypot(x - px, y - py);
      }
      px = x;
      py = y;
    }
    return total;
  }

  function formatNumber(val, precision = 4) {
    if (!Number.isFinite(val)) return 'undefined';
    if (Math.abs(val) < 1e-10) return '0';
    if (Math.abs(val) >= 1e7 || Math.abs(val) < 1e-4) {
      return val.toExponential(precision - 1).replace(/\.?0+e/, 'e');
    }
    return Number(val.toFixed(precision)).toString();
  }

  // Convert math expression text into clean LaTeX string
  function toLatex(rawInput) {
    let s = String(rawInput || '').trim();
    if (!s) return '';
    // Normalize unicode operators first
    s = s
      .replace(/\u2212|\u2013|\u2014/g, '-')
      .replace(/\u00d7|\u00b7|\u22c5/g, ' \\cdot ')
      .replace(/\u00f7/g, ' / ')
      .replace(/\u2264|<=/g, ' \\le ')
      .replace(/\u2265|>=/g, ' \\ge ')
      .replace(/\u2260|!=/g, ' \\ne ')
      .replace(/\u03c0|\bpi\b/g, '\\pi ')
      .replace(/\u03b8|\btheta\b/g, '\\theta ')
      .replace(/\u03c4|\btau\b/g, '\\tau ')
      .replace(/\u03c6|\u03d5|\bphi\b/g, '\\phi ')
      .replace(/\u221e|\binfty\b/g, '\\infty ')
      .replace(/\u221a\(([^)]+)\)/g, '\\sqrt{$1}')
      .replace(/\bsqrt\(([^)]+)\)/g, '\\sqrt{$1}')
      .replace(/\bcbrt\(([^)]+)\)/g, '\\sqrt[3]{$1}')
      .replace(/\b(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|csc|sec|cot|ln|log|exp|min|max)\b/g, '\\$1')
      .replace(/\\log2/g, '\\log_{2}')
      .replace(/\babs\(([^)]+)\)/g, '\\left|$1\\right|')
      .replace(/\|([^|]+)\|/g, '\\left|$1\\right|')
      .replace(/\*/g, ' \\cdot ')
      .replace(/\^(\(([^)]+)\))/g, '^{$2}')
      .replace(/\^([a-zA-Z0-9.-]+)/g, '^{$1}')
      .replace(/d\/dx\(([^)]+)\)/g, '\\frac{d}{dx}\\left($1\\right)')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // Clean simple fractions like a/b when parenthesized or single tokens
    s = s.replace(/\(([^()]+)\)\s*\/\s*\(([^()]+)\)/g, '\\frac{$1}{$2}');
    s = s.replace(/([a-zA-Z0-9\\{}^]+)\s*\/\s*([a-zA-Z0-9\\{}^]+)/g, '\\frac{$1}{$2}');
    return s;
  }

  const MathEngine = {
    parseExpression,
    parseSubExpr,
    normalizeInput,
    toLatex,
    linearRegression,
    quadraticRegression,
    exponentialRegression,
    numericIntegral,
    numericArcLength,
    formatNumber,
    BUILTIN_FUNCS,
    CONSTANTS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MathEngine;
  } else {
    root.MathEngine = MathEngine;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
