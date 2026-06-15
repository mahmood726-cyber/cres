// ============================================================
// engine.mjs — VERBATIM extraction of the cres (fin.html) pooling core.
//
// The functions below are copied byte-for-byte from
//   cres/fin.html  (StatsEngine + the math helpers it depends on),
// with only two mechanical adaptations required to run under Node:
//   1. `window.StatsEngine` -> a plain `StatsEngine` object (same body).
//   2. mathjs is `import`ed instead of loaded from a CDN <script> tag.
//   3. CONFIG/window globals that runStratifiedMA touches are NOT needed
//      for the pure pooling path, so we extract solveWLS + the two tau2
//      estimators (the genuine RE pooling core) and re-implement ONLY the
//      thin orchestration around them (weights, Wald/HKSJ CI) verbatim
//      from runStratifiedMA's body — see poolPairwise() which mirrors the
//      exact arithmetic of runStratifiedMA for a single one-hot class.
//
// Nothing statistical is altered. ADDITIVE harness only.
// ============================================================

import { create, all } from 'mathjs';
const math = create(all);

// ---- document stub (engine reads no DOM on the pooling path; provided per spec) ----
const document = { getElementById: () => ({ value: '0.05' }) };

// =========================================================================
// VERBATIM math helpers (cres/fin.html lines 512-625)
// =========================================================================
function lgamma(x) {
  if (x <= 0 && x === Math.floor(x)) return Infinity;
  const C = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = C[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += C[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function betacf(a, b, x) {
  const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-30;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
function tcdf(t, df) {
  if (!Number.isFinite(df) || df <= 0) return NaN;
  const x = df / (df + t * t);
  const p = 0.5 * ibeta(df / 2, 0.5, x);
  return t >= 0 ? 1 - p : p;
}
function normalCDF(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327;
  const p = d * Math.exp(-x * x / 2) * (t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))));
  return x >= 0 ? 1 - p : p;
}
function normalQuantile(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const pLow = 0.02425, pHigh = 1 - pLow;
  let q;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  } else if (p <= pHigh) {
    q = p - 0.5;
    const r = q * q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
}
function tQuantile(p, df) {
  if (df >= 120) return normalQuantile(p);
  let x = normalQuantile(p);
  for (let i = 0; i < 15; i++) {
    const cdfVal = tcdf(x, df);
    if (!Number.isFinite(cdfVal)) break;
    const pdfVal = Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2) - 0.5 * Math.log(df * Math.PI) - ((df + 1) / 2) * Math.log(1 + x * x / df));
    if (pdfVal < 1e-15) break;
    const delta = (cdfVal - p) / pdfVal;
    x -= delta;
    if (Math.abs(delta) < 1e-10) break;
  }
  return x;
}

// =========================================================================
// VERBATIM StatsEngine pooling core (cres/fin.html lines 1450-1529)
// Only change: `window.StatsEngine` -> `StatsEngine`.
// =========================================================================
const StatsEngine = {
  solveWLS: (X, Y, W_diag) => {
    try {
      const mX = math.matrix(X), mY = math.matrix(Y.map(y=>[y])), mW = math.diag(W_diag);
      const XtW = math.multiply(math.transpose(mX), mW);
      const XtWX = math.multiply(XtW, mX);
      const ridge = math.identity(XtWX.size()[0]).map(v => v * 0.0001);
      const inv = math.inv(math.add(XtWX, ridge));
      const Beta = math.multiply(math.multiply(inv, XtW), mY);
      let variances;
      try { variances = math.diag(math.inv(XtWX)).toArray(); }
      catch(e2) { variances = math.diag(inv).toArray(); }
      return { beta: Beta.toArray().flat(), variances };
    } catch(e) { return null; }
  },
  estimateTau2: (X, Y, W_diag, beta) => {
    const n = Y.length, K = beta.length, df = n - K;
    if (df <= 0) return { tau2: 0, Q: 0, df: 0 };
    let Q = 0;
    for (let i = 0; i < n; i++) {
      const pred = X[i].reduce((s, xij, j) => s + xij * beta[j], 0);
      Q += W_diag[i] * (Y[i] - pred) ** 2;
    }
    const sumW = W_diag.reduce((a, b) => a + b, 0);
    let traceA = 0;
    for (let j = 0; j < K; j++) {
      let gSumW = 0, gSumW2 = 0;
      for (let i = 0; i < n; i++) {
        if (X[i][j] === 1) { gSumW += W_diag[i]; gSumW2 += W_diag[i] * W_diag[i]; }
      }
      if (gSumW > 0) traceA += gSumW2 / gSumW;
    }
    const c = sumW - traceA;
    if (c <= 0) return { tau2: 0, Q, df };
    return { tau2: Math.max(0, (Q - df) / c), Q, df };
  },
  estimateTau2REML: (X, Y, V) => {
    const k = Y.length, p = X[0].length;
    if (k <= p) return { tau2: 0, method: 'REML', converged: true };
    const groups = {};
    for (let i = 0; i < k; i++) {
      const g = X[i].indexOf(1);
      if (g < 0) continue;
      if (!groups[g]) groups[g] = [];
      groups[g].push(i);
    }
    const nll = (tau2) => {
      let term1 = 0, term2 = 0, rss = 0;
      for (let i = 0; i < k; i++) term1 += Math.log(V[i] + tau2);
      Object.values(groups).forEach(indices => {
        const Wj = indices.reduce((s, i) => s + 1 / (V[i] + tau2), 0);
        term2 += Math.log(Math.max(1e-300, Wj));
        const mu = indices.reduce((s, i) => s + (1 / (V[i] + tau2)) * Y[i], 0) / Wj;
        indices.forEach(i => { rss += (1 / (V[i] + tau2)) * (Y[i] - mu) ** 2; });
      });
      return term1 + term2 + rss;
    };
    const maxTau2 = Math.max(1, Math.max(...V) * 10);
    const phi = (1 + Math.sqrt(5)) / 2;
    let a = 0, b = maxTau2;
    let converged = false;
    for (let iter = 0; iter < 100; iter++) {
      if (b - a < 1e-10) { converged = true; break; }
      const c = b - (b - a) / phi;
      const d = a + (b - a) / phi;
      if (nll(c) < nll(d)) b = d; else a = c;
    }
    return { tau2: (a + b) / 2, method: 'REML', converged };
  }
};

// =========================================================================
// poolPairwise — single one-hot class (X=[[1],...]) reduction of the engine's
// runStratifiedMA. The CI arithmetic below mirrors runStratifiedMA VERBATIM:
//   - DL+Wald branch  : tQuantile(0.975, k-1) * sqrt(var)   (lines 1567-1583)
//   - REML+HKSJ branch : qHKSJ=max(1,Qw/(k-p)); se*sqrt(q)  (lines 1591-1617)
// This is exactly what the app reports as its primary estimate (DL/Wald) and
// its sensitivity estimate (REML/HKSJ), for a single drug class.
// =========================================================================
function poolPairwise(yi, vi, confLevel = 0.95) {
  const Y = yi.slice();
  const V = vi.slice();
  const X = Y.map(() => [1]);   // one-hot, single class
  const K = 1;
  const k = Y.length;

  // ---- FE fit (lines 1553-1555) ----
  const W_fe = V.map(v => 1 / v);
  const resFE = StatsEngine.solveWLS(X, Y, W_fe);

  // ---- DL tau2 (line 1556) ----
  const tauResult = StatsEngine.estimateTau2(X, Y, W_fe, resFE.beta);
  const tau2 = tauResult.tau2, Q = tauResult.Q, resDf = tauResult.df;

  // ---- RE refit at DL tau2 (lines 1560-1566) ----
  let finalBeta, finalVar;
  if (tau2 > 0) {
    const W_re = V.map(v => 1 / (v + tau2));
    const resRE = StatsEngine.solveWLS(X, Y, W_re);
    if (resRE) { finalBeta = resRE.beta; finalVar = resRE.variances; }
    else { finalBeta = resFE.beta; finalVar = resFE.variances; }
  } else { finalBeta = resFE.beta; finalVar = resFE.variances; }

  // ---- DL + Wald-t CI (lines 1567-1583) ----
  const df = Math.max(1, X.length - K);
  const cv = tQuantile(1 - (1 - confLevel) / 2, df);
  const se_dl = Math.sqrt(Math.max(0, finalVar[0]));
  const dl = {
    logMu: finalBeta[0],
    se: se_dl,
    lower: finalBeta[0] - cv * se_dl,
    upper: finalBeta[0] + cv * se_dl,
    tau2
  };

  // ---- REML + HKSJ CI (lines 1591-1617) ----
  const remlResult = StatsEngine.estimateTau2REML(X, Y, V);
  const tau2REML = remlResult.tau2;
  const W_reml = V.map(v => 1 / (v + tau2REML));
  const resREML = StatsEngine.solveWLS(X, Y, W_reml);
  let Qw = 0;
  for (let i = 0; i < X.length; i++) {
    const pred = X[i].reduce((s, xij, j) => s + xij * resREML.beta[j], 0);
    Qw += W_reml[i] * (Y[i] - pred) ** 2;
  }
  const qHKSJ = Math.max(1, Qw / Math.max(1, X.length - K));
  const hksjDf = Math.max(1, X.length - K);
  const hksjCv = tQuantile(1 - (1 - confLevel) / 2, hksjDf);
  const se_r = Math.sqrt(Math.max(0, resREML.variances[0]) * qHKSJ);
  const reml = {
    logMu: resREML.beta[0],
    se: se_r,
    lower: resREML.beta[0] - hksjCv * se_r,
    upper: resREML.beta[0] + hksjCv * se_r,
    tau2REML,
    qHKSJ
  };

  return { k, Q, tau2, dl, reml };
}

export { StatsEngine, poolPairwise, tQuantile, normalCDF, document };
