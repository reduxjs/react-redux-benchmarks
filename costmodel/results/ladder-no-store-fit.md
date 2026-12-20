# Fit: D:/tmp/chatbench/costmodel/lad1-no-store (page mean, 48 train cells, 12 held-out cells, 1000 bootstrap)

| term | µs | 95% CI |
|---|---|---|
| c0[rr-scan] | -191.517 | -232.171 – -153.589 |
| c0[rr-signals] | -107.099 | -137.755 – -71.411 |
| c0[context-coarse] | -284.829 | -507.910 – -109.818 |
| check[rr-scan] | 0.165 | 0.139 – 0.188 |
| render[rr-scan] | 7.322 | 4.961 – 9.690 |
| render[rr-signals] | 18.087 | 16.137 – 19.810 |
| render[context-coarse] | 0.469 | 0.302 – 0.650 |
| unit (derive) | 0.033 | 0.029 – 0.036 |
| copy (slot) | 0.040 | 0.024 – 0.054 |
| bail (fiber) | 0.169 | 0.153 – 0.186 |
| host (fiber) | 0.457 | 0.430 – 0.481 |
| dom (mutation) | 1.032 | 0.804 – 1.292 |

Training residuals: median |err| 5.4%, max |err| 27.1%
- rr-scan: median |err| 9.2%, worst 27.1%
- rr-signals: median |err| 5.7%, worst 22.3%
- context-coarse: median |err| 3.5%, worst 20.1%

| training config | arm | observed ms | predicted ms | error |
|---|---|---|---|---|
| n4000 | rr-scan | 2.076 | 1.748 | -15.8% |
| n8000 | rr-scan | 4.212 | 3.375 | -19.9% |
| n8000 | rr-signals | 2.569 | 2.090 | -18.6% |
| m1 | rr-scan | 0.503 | 0.639 | 27.1% |
| m200 | rr-signals | 4.825 | 5.585 | 15.7% |
| s8 | rr-signals | 1.086 | 0.843 | -22.3% |
| s32 | context-coarse | 7.326 | 8.436 | 15.2% |
| g200 | rr-scan | 0.811 | 0.672 | -17.2% |
| g200 | context-coarse | 7.736 | 6.521 | -15.7% |
| u8000 | context-coarse | 8.408 | 6.715 | -20.1% |

| held-out config | arm | observed ms | predicted ms | error | 95% CI |
|---|---|---|---|---|---|
| HO1 | rr-scan | 9.930 | 9.752 | -1.8% | -12.3 – 8.9% |
| HO1 | rr-signals | 10.420 | 10.411 | -0.1% | -6.5 – 6.7% |
| HO1 | context-coarse | 61.808 | 73.457 | 18.8% | 11.0 – 25.9% |
| HO2 | rr-scan | 0.679 | 0.601 | -11.5% | -20.9 – -4.1% |
| HO2 | rr-signals | 0.239 | 0.136 | -43.2% | -54.4 – -29.8% |
| HO2 | context-coarse | 1.558 | 1.897 | 21.8% | 6.5 – 34.8% |
| HO3 | rr-scan | 3.445 | 2.453 | -28.8% | -34.7 – -23.2% |
| HO3 | rr-signals | 2.391 | 2.609 | 9.1% | 0.6 – 16.1% |
| HO3 | context-coarse | 15.803 | 13.587 | -14.0% | -19.2 – -10.0% |
| HO4 | rr-scan | 0.480 | 0.480 | -0.0% | -10.6 – 10.0% |
| HO4 | rr-signals | 0.237 | 0.147 | -37.9% | -49.0 – -23.6% |
| HO4 | context-coarse | 6.721 | 8.731 | 29.9% | 21.6 – 38.6% |

Held-out: median |err| 16.4%, max |err| 43.2%

A/A (80 pairs): median ratio 1.042 [0.994, 1.057], p10–p90 0.866–1.222
Drift (second half / first half, 320 pages): median 0.988, p10–p90 0.850–1.101
