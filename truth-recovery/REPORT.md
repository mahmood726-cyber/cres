# cres — Truth-Recovery Validation

**Repo:** mahmood726-cyber/cres (CardioRenal Evidence Synthesizer)
**Engine:** fin.html (3,517 lines, 270 KB single-file app) — window.StatsEngine
**Date:** 2026-06-15

## Verdict: GENUINE METHODS ENGINE — VALIDATED (with one honest negative)

cres is NOT a per-condition hardcoded dashboard. It contains a real, reusable
random-effects pooling estimator: StatsEngine.runStratifiedMA, a one-hot
weighted-least-squares meta-regression (stratified MA vs a common comparator —
NOT an NMA with indirect comparisons; the code says so at line 1531). It pools
log-HR per drug-molecule class with:
- FE/RE inverse-variance pooling via solveWLS (mathjs matrix algebra, ridge 1e-4)
- DerSimonian-Laird tau2 (estimateTau2, per-group c = tr(W) - sum_j w2/w)
- REML tau2 (estimateTau2REML, golden-section on the profile REML NLL)
- HKSJ variance inflation q = max(1, RSS_w/(k-p)) with a t critical value

Primary reported estimate = DL + Wald-t; sensitivity estimate = REML + HKSJ.
Both extracted VERBATIM into engine.mjs (only window.StatsEngine -> StatsEngine
and mathjs import changed) and exercised against the shared seeded known-truth
DGP with publication selection.

## Results (NSIM=3000, nominal 0.95)

| mu | tau2 | k | scenario | cov DL | cov HKSJ | bias DL | tau2-hat |
|----|------|---|----------|--------|----------|---------|----------|
| 0.20 | 0.00 | 6 | none | 0.995 | 0.995 | +0.001 | 0.014 |
| 0.20 | 0.05 | 6 | none | 0.953 | 0.956 | -0.002 | 0.054 |
| 0.20 | 0.10 | 6 | none | 0.937 | 0.943 | -0.003 | 0.100 |
| 0.20 | 0.10 | 10 | none | 0.940 | 0.943 | +0.002 | 0.103 |
| 0.20 | 0.05 | 6 | step_strong | 0.583 | 0.598 | +0.234 | 0.041 |
| 0.00 | 0.05 | 6 | copas_strong | 0.897 | 0.903 | +0.110 | 0.040 |

## Findings

1. Pooling core is correct. Point estimate matches closed-form inverse-variance
   mean to <1e-6. DL tau2 recovers injected heterogeneity (0.054~0.05,
   0.100~0.10). mu unbiased absent selection.

2. Coverage near-nominal absent selection, dipping to 0.937 at tau2=0.10/k=6
   (textbook DL+Wald small-k under-coverage). HKSJ recovers it, but only +0.6pp
   here: cres applies HKSJ as a GLOBAL Qw/(k-p) inflation on a single one-hot
   class, not the full per-class Roever-2015 HKSJ (code comment line 1599 flags
   this as a deliberate simplification). HKSJ is present/available but is the
   conservative global-q variant, not the one that buys the larger +6-8pp lift.

3. HONEST NEGATIVE — no selection model. Under strong one-sided publication
   selection (step_strong) coverage COLLAPSES to 0.58 with +0.234 bias; under
   Copas 0.90 / +0.11 bias. The engine has NO selection-model/trim-fill/PET-PEESE
   on the pooling path — it ships an Egger's test (runEggers) as a DETECTOR only.
   cres can flag small-study effects but cannot correct the pooled estimate.

4. No NMA FE-vs-RE CI bug applies. cres is explicitly stratified MA, not NMA;
   no indirect-comparison relative-effect CIs. RE refit at tau2>0 correctly uses
   W = 1/(v+tau2) (line 1562).

## Recommendation

- Keep/ship. Pooling core is sound and recovers truth under claimed conditions.
  Tests pass (5/5).
- Documentation honesty: state that (a) HKSJ is the global-q simplification, and
  (b) there is no publication-bias CORRECTION (Egger's is detection-only).
  Robustness claims under suspected small-study effects are unsupported by the
  estimator.
- Optional future: add a real selection model (Copas/step MLE) or PET-PEESE.

## Files
- engine.mjs — verbatim StatsEngine pooling core + math helpers + poolPairwise
- dgp.mjs — shared seeded known-truth + publication-selection DGP
- harness.mjs — coverage/bias measurement (runCoverage)
- test.mjs — 5 node --test assertions (all pass)
