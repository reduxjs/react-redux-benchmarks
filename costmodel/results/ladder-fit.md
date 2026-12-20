# Fit: D:/tmp/chatbench/costmodel/lad1 (page mean, 64 train cells, 16 held-out cells, 1000 bootstrap)

| term | µs | 95% CI |
|---|---|---|
| c0[rr-scan] | -186.991 | -226.422 – -146.983 |
| c0[rr-signals] | -40.318 | -73.057 – -2.219 |
| c0[store-exact] | -31.622 | -47.524 – -14.832 |
| c0[context-coarse] | -263.078 | -478.212 – -98.041 |
| check[rr-scan] | 0.195 | 0.167 – 0.221 |
| render[rr-scan] | 8.366 | 6.080 – 10.563 |
| render[rr-signals] | 18.487 | 17.098 – 19.740 |
| render[store-exact] | 3.890 | 2.770 – 4.993 |
| render[context-coarse] | 0.439 | 0.279 – 0.601 |
| unit (derive) | 0.033 | 0.029 – 0.036 |
| copy (slot) | 0.047 | 0.031 – 0.061 |
| bail (fiber) | 0.125 | 0.118 – 0.131 |
| host (fiber) | 0.462 | 0.435 – 0.484 |
| dom (mutation) | 0.808 | 0.634 – 0.983 |

Training residuals: median |err| 7.2%, max |err| 27.9%
- rr-scan: median |err| 8.2%, worst 25.5%
- rr-signals: median |err| 8.0%, worst 27.9%
- store-exact: median |err| 7.8%, worst 21.9%
- context-coarse: median |err| 3.6%, worst 19.3%

| training config | arm | observed ms | predicted ms | error |
|---|---|---|---|---|
| n4000 | rr-scan | 2.076 | 1.726 | -16.9% |
| n4000 | rr-signals | 1.384 | 1.163 | -15.9% |
| n8000 | rr-scan | 4.212 | 3.328 | -21.0% |
| n8000 | rr-signals | 2.569 | 1.853 | -27.9% |
| m1 | rr-scan | 0.503 | 0.631 | 25.5% |
| m1 | store-exact | 0.198 | 0.231 | 16.8% |
| s8 | rr-signals | 1.086 | 0.823 | -24.2% |
| s32 | context-coarse | 7.326 | 8.457 | 15.4% |
| g20 | store-exact | 0.456 | 0.357 | -21.9% |
| g200 | store-exact | 0.304 | 0.247 | -18.7% |
| g200 | context-coarse | 7.736 | 6.524 | -15.7% |
| u8000 | rr-signals | 1.040 | 1.197 | 15.1% |
| u8000 | context-coarse | 8.408 | 6.786 | -19.3% |

| held-out config | arm | observed ms | predicted ms | error | 95% CI |
|---|---|---|---|---|---|
| HO1 | rr-scan | 9.930 | 9.156 | -7.8% | -17.9 – 1.1% |
| HO1 | rr-signals | 10.420 | 9.510 | -8.7% | -14.2 – -3.8% |
| HO1 | store-exact | 6.217 | 6.221 | 0.1% | -9.1 – 10.2% |
| HO1 | context-coarse | 61.808 | 73.215 | 18.5% | 11.0 – 26.0% |
| HO2 | rr-scan | 0.679 | 0.604 | -11.1% | -20.1 – -3.6% |
| HO2 | rr-signals | 0.239 | 0.180 | -24.4% | -37.6 – -10.5% |
| HO2 | store-exact | 0.136 | 0.092 | -32.1% | -43.5 – -21.1% |
| HO2 | context-coarse | 1.558 | 1.918 | 23.1% | 9.3 – 36.5% |
| HO3 | rr-scan | 3.445 | 2.561 | -25.7% | -30.9 – -20.1% |
| HO3 | rr-signals | 2.391 | 2.608 | 9.1% | 0.6 – 16.5% |
| HO3 | store-exact | 1.173 | 1.071 | -8.7% | -12.0 – -5.7% |
| HO3 | context-coarse | 15.803 | 13.560 | -14.2% | -19.4 – -9.7% |
| HO4 | rr-scan | 0.480 | 0.477 | -0.7% | -11.5 – 9.4% |
| HO4 | rr-signals | 0.237 | 0.175 | -26.5% | -37.8 – -11.6% |
| HO4 | store-exact | 0.139 | 0.121 | -12.5% | -21.8 – -2.6% |
| HO4 | context-coarse | 6.721 | 8.815 | 31.2% | 23.3 – 40.2% |

Held-out: median |err| 13.3%, max |err| 32.1%

A/A (80 pairs): median ratio 1.042 [0.994, 1.061], p10–p90 0.866–1.222
Drift (second half / first half, 400 pages): median 0.980, p10–p90 0.844–1.099
