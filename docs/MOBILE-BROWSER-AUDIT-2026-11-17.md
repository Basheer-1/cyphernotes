# SMIUNotes — public-browser and mobile performance audit

Audit date: 2026-11-17 (UTC); production target: https://smiunotes.com

## Functional visual/browser smoke
- Read-only real Chromium test on public production domain, via GitHub Actions run [44013485036](https://github.com/Basheer-1/cyphernotes/actions/runs/44013485036).
- 9 public routes × 3 widths (375, 768, 1280) = **27/27 passed**.
- Routes: /, /browse, /browse/semester, /browse/department, /updates, /forum, /contributors, /about, /verify.
- Each returned HTTP 200, contained a visible page heading, and had **0px horizontal document overflow** at the measured widths.
- **0 uncaught page errors** captured by Chromium in the audited navigation sequence.
- Read-only: no sign-ins, forms, notifications, purchases, uploads, moderation actions, or student changes.

## Mobile Lighthouse (single-run scores fluctuate)
| Metric | Run 44013259204 | Run 44013485036 |
| --- | ---: | ---: |
| Performance | 92/100 | 71/100 |
| Accessibility | 100/100 | 100/100 |
| Best practices | 100/100 | 100/100 |
| SEO | 100/100 | 100/100 |
| First contentful paint | 1.0s | 0.9s |
| Largest contentful paint | 2.2s | 2.2s |
| Cumulative layout shift | 0.121 | 0.121 |
| Total blocking time | 110ms | 1140ms |

Lighthouse is a synthetic lab measurement, not a real-user field percentile. The performance score fluctuated materially between runner environments; **do not report it as a stable 92**. CLS > 0.1 and elevated TBT in the second run are performance follow-up items. Browser compatibility results do not guarantee every device works identically.

## Release / remaining coverage
- This audit branch contains test-only code and a CI workflow. No production backend changes.
- Authenticated real student OTP, admin approval, contributor upload, support receipt, R2 private object across owner accounts, push permission prompts, community post/reply actions and browser push delivery **have not been manually end-to-end tested here**.
- Those require a legitimate test account/session or isolated stateful fixtures. Do not use or change real student data merely to prove a test.
- Recommended next improvement: inspect home-page layout shifts and main-thread long tasks with a repeatable local/controlled Chrome trace. The single audit is insufficient to attribute root causes.

## Diagnostic rerun — 2026-11-17 04:02 UTC
- GitHub Actions run [44014032444](https://github.com/Basheer-1/cyphernotes/actions/runs/44014032444): **PASS**, 27/27 route/viewport checks, 0 reported page errors.
- Lighthouse: Performance **87**, Accessibility **100**, Best Practices **100**, SEO **100**.
- FCP **0.9s**, LCP **2.3s**, CLS **0**, TBT **470ms**.
- The diagnostic identified **5 long tasks**, including one around **565ms**; main-thread work total ~**2.1s**. The Lighthouse layout-shift audit returned no shift items on this run.
- Prior runs measured CLS 0.121 and TBT 110ms/1140ms respectively; these metrics are environment-sensitive. The support banner mounting after hydration is a **code-level hypothesis**, not a confirmed root cause. No UI modification is justified solely by the available trace.
- The artifact for this run includes the full public Lighthouse JSON and browser checks. Do not infer real-user Core Web Vitals from these synthetic runs.
