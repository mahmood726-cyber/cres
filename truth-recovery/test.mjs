// test.mjs — node --test
// Asserts the cres pooling core behaves correctly on known-truth data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poolPairwise } from './engine.mjs';
import { runCoverage } from './harness.mjs';

// 1. Inverse-variance point estimate matches the closed-form fixed-effect mean
//    when tau2 = 0 (homogeneous fixture).
test('FE point estimate matches closed-form IV mean (tau2=0)', () => {
  const yi = [0.10, 0.20, -0.05, 0.15, 0.00];
  const vi = [0.04, 0.05, 0.03, 0.06, 0.02];
  const r = poolPairwise(yi, vi);
  const w = vi.map(v => 1 / v);
  const ivMean = yi.reduce((s, y, i) => s + w[i] * y, 0) / w.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(r.dl.logMu - ivMean) < 1e-6,
    `engine mu ${r.dl.logMu} vs IV mean ${ivMean}`);
  assert.equal(r.tau2, 0);
});

// 2. tau2 estimator recovers an injected between-study variance within MC error.
test('DL tau2 recovers injected heterogeneity', () => {
  const r = runCoverage({ mu: 0.2, tau2: 0.10, k: 8, scenario: 'none', nSim: 2000, seed: 7 });
  assert.ok(Math.abs(r.meanTau2DL - 0.10) < 0.02,
    `mean tau2hat ${r.meanTau2DL} not near 0.10`);
});

// 3. Both methods are approximately unbiased for mu under no selection.
test('mu is approximately unbiased under no publication selection', () => {
  const r = runCoverage({ mu: 0.2, tau2: 0.05, k: 8, scenario: 'none', nSim: 2000, seed: 11 });
  assert.ok(Math.abs(r.biasMuDL) < 0.02, `bias ${r.biasMuDL} too large`);
});

// 4. Coverage is near nominal (>=0.90) under modest heterogeneity, no selection.
test('coverage near nominal under no selection', () => {
  const r = runCoverage({ mu: 0.2, tau2: 0.05, k: 8, scenario: 'none', nSim: 2000, seed: 13 });
  assert.ok(r.coverageDL >= 0.90 && r.coverageDL <= 0.99,
    `DL coverage ${r.coverageDL} outside [0.90,0.99]`);
  assert.ok(r.coverageHKSJ >= r.coverageDL - 0.02,
    `HKSJ ${r.coverageHKSJ} should be >= DL ${r.coverageDL} (HKSJ t-floor)`);
});

// 5. HONEST NEGATIVE: strong publication selection breaks coverage and biases
//    mu upward (the engine has NO selection-model estimator).
test('publication selection breaks coverage (engine has no selection model)', () => {
  const r = runCoverage({ mu: 0.2, tau2: 0.05, k: 6, scenario: 'step_strong', nSim: 2000, seed: 17 });
  assert.ok(r.coverageDL < 0.80, `selection coverage ${r.coverageDL} unexpectedly high`);
  assert.ok(r.biasMuDL > 0.10, `selection bias ${r.biasMuDL} unexpectedly small`);
});
