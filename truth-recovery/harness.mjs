// harness.mjs — coverage / bias measurement of the cres pooling core
// (DL+Wald-t  vs  REML+HKSJ) against a KNOWN (mu, tau2), with an optional
// publication-selection mechanism layered on by the shared seeded DGP.
//
// "Coverage" = fraction of simulated meta-analyses whose 95% CI contains the
// TRUE unconditional mu. A well-calibrated method covers ~95%.
//
// Theory under test (advanced-stats.md): DL+Wald under-covers at small k and
// under heterogeneity; REML+HKSJ recovers nominal coverage (the HKSJ t-floor).

import { poolPairwise } from './engine.mjs';
import { generate, makeRng } from './dgp.mjs';

export function runCoverage({ mu, tau2, k, scenario, nSim, seed = 12345 }) {
  const rng = makeRng(seed);
  let covDL = 0, covHKSJ = 0, nOk = 0;
  let sumMuDL = 0, sumTau2DL = 0, sumWidthDL = 0, sumWidthHKSJ = 0;
  let degenerate = 0;
  for (let s = 0; s < nSim; s++) {
    const { yi, vi, info } = generate(mu, tau2, k, scenario, rng);
    if (info.degenerate) degenerate++;
    let r;
    try { r = poolPairwise(yi, vi, 0.95); } catch (e) { continue; }
    if (!r || !Number.isFinite(r.dl.logMu)) continue;
    nOk++;
    if (mu >= r.dl.lower && mu <= r.dl.upper) covDL++;
    if (mu >= r.reml.lower && mu <= r.reml.upper) covHKSJ++;
    sumMuDL += r.dl.logMu;
    sumTau2DL += r.tau2;
    sumWidthDL += (r.dl.upper - r.dl.lower);
    sumWidthHKSJ += (r.reml.upper - r.reml.lower);
  }
  return {
    mu, tau2, k, scenario, nSim, nOk, degenerate,
    coverageDL: covDL / nOk,
    coverageHKSJ: covHKSJ / nOk,
    biasMuDL: (sumMuDL / nOk) - mu,
    meanTau2DL: sumTau2DL / nOk,
    meanWidthDL: sumWidthDL / nOk,
    meanWidthHKSJ: sumWidthHKSJ / nOk,
  };
}

function fmt(x, d = 3) { return Number.isFinite(x) ? x.toFixed(d) : String(x); }

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('harness.mjs')) {
  const NSIM = 3000;
  const grid = [
    { mu: 0.20, tau2: 0.00, k: 6,  scenario: 'none' },
    { mu: 0.20, tau2: 0.05, k: 6,  scenario: 'none' },
    { mu: 0.20, tau2: 0.10, k: 6,  scenario: 'none' },
    { mu: 0.20, tau2: 0.10, k: 10, scenario: 'none' },
    { mu: 0.20, tau2: 0.05, k: 6,  scenario: 'step_strong' },
    { mu: 0.00, tau2: 0.05, k: 6,  scenario: 'copas_strong' },
  ];
  console.log('cres truth-recovery coverage  (NSIM=' + NSIM + ', target 0.95)\n');
  console.log('mu    tau2  k   scenario       covDL  covHKSJ  biasDL  wDL    wHKSJ  tau2hat');
  for (const g of grid) {
    const r = runCoverage({ ...g, nSim: NSIM });
    console.log(
      [fmt(g.mu,2), fmt(g.tau2,2), String(g.k).padStart(2),
       g.scenario.padEnd(13),
       fmt(r.coverageDL), '  ' + fmt(r.coverageHKSJ),
       (r.biasMuDL>=0?' ':'') + fmt(r.biasMuDL),
       fmt(r.meanWidthDL), fmt(r.meanWidthHKSJ), fmt(r.meanTau2DL,4)
      ].join('  ')
    );
  }
}
