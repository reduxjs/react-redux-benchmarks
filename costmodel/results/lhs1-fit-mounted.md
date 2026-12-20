# Fit: D:/tmp/chatbench/costmodel/lhs1 (page mean, 148 train cells, 40 held-out cells, 200 bootstrap)

| term | µs | 95% CI |
|---|---|---|
| c0[rr-scan] | -15.428 | -30.523 – -2.537 |
| c0[rr-signals] | 32.124 | 25.088 – 41.751 |
| c0[store-exact] | 19.876 | 15.434 – 22.930 |
| c0[context-coarse] | -327.540 | -388.115 – -277.124 |
| check[rr-scan] | 0.153 | 0.135 – 0.171 |
| render[rr-scan] | 5.527 | 3.691 – 6.560 |
| render[rr-signals] | 17.398 | 15.110 – 18.847 |
| render[store-exact] | 1.779 | 1.201 – 2.345 |
| render[context-coarse] | 0.758 | 0.663 – 0.860 |
| unit (derive) | 0.041 | 0.039 – 0.042 |
| copy (slot) | 0.003 | 0.000 – 0.004 |
| bail (fiber) | 0.112 | 0.103 – 0.117 |
| host (fiber) | 0.416 | 0.393 – 0.437 |
| dom (mutation) | 0.995 | 0.895 – 1.107 |
| mounted[rr-signals] | 0.035 | 0.028 – 0.042 |
| mounted[store-exact] | 0.006 | 0.005 – 0.008 |

Training residuals: median |err| 10.0%, max |err| 46.8%
- rr-scan: median |err| 12.8%, worst 45.3%
- rr-signals: median |err| 13.2%, worst 46.8%
- store-exact: median |err| 11.2%, worst 45.4%
- context-coarse: median |err| 4.9%, worst 27.1%

| training config | arm | observed ms | predicted ms | error |
|---|---|---|---|---|
| L00 | rr-scan | 1.853 | 2.232 | 20.5% |
| L00 | context-coarse | 4.821 | 6.126 | 27.1% |
| L04 | rr-scan | 2.545 | 1.580 | -37.9% |
| L04 | rr-signals | 2.368 | 1.737 | -26.7% |
| L05 | rr-scan | 8.328 | 4.553 | -45.3% |
| L05 | rr-signals | 6.107 | 3.776 | -38.2% |
| L05 | store-exact | 3.019 | 1.924 | -36.3% |
| L10 | rr-signals | 1.478 | 1.720 | 16.3% |
| L10 | store-exact | 0.711 | 0.888 | 25.0% |
| L11 | rr-scan | 3.238 | 2.484 | -23.3% |
| L11 | rr-signals | 1.528 | 0.942 | -38.4% |
| L13 | rr-scan | 1.794 | 2.195 | 22.3% |
| L13 | store-exact | 1.336 | 1.653 | 23.7% |
| L14 | rr-signals | 0.436 | 0.502 | 15.1% |
| L15 | rr-signals | 0.551 | 0.726 | 31.9% |
| L19 | rr-signals | 1.689 | 1.381 | -18.2% |
| L20 | rr-scan | 7.419 | 5.019 | -32.4% |
| L20 | store-exact | 2.046 | 1.644 | -19.6% |
| L23 | rr-scan | 8.777 | 7.249 | -17.4% |
| L23 | store-exact | 3.980 | 3.359 | -15.6% |
| L24 | rr-scan | 1.578 | 1.025 | -35.1% |
| L24 | rr-signals | 0.958 | 0.751 | -21.6% |
| L25 | store-exact | 0.480 | 0.335 | -30.2% |
| L26 | rr-scan | 2.582 | 1.885 | -27.0% |
| L26 | rr-signals | 1.564 | 1.028 | -34.3% |
| L27 | rr-scan | 6.512 | 4.952 | -24.0% |
| L27 | rr-signals | 1.254 | 0.953 | -24.0% |
| L27 | store-exact | 0.694 | 0.564 | -18.7% |
| L28 | rr-signals | 3.352 | 1.784 | -46.8% |
| L28 | store-exact | 1.711 | 1.032 | -39.7% |
| L31 | rr-scan | 8.374 | 5.015 | -40.1% |
| L31 | rr-signals | 5.307 | 3.178 | -40.1% |
| L31 | store-exact | 2.677 | 1.462 | -45.4% |
| L32 | rr-scan | 6.976 | 5.265 | -24.5% |
| L32 | rr-signals | 3.252 | 2.096 | -35.5% |
| L32 | store-exact | 1.916 | 1.484 | -22.5% |
| L36 | rr-signals | 0.378 | 0.314 | -17.1% |
| L37 | rr-scan | 8.035 | 6.615 | -17.7% |
| L37 | store-exact | 4.482 | 3.714 | -17.1% |
| L38 | rr-scan | 1.170 | 1.604 | 37.2% |
| L38 | rr-signals | 2.152 | 2.936 | 36.5% |
| L38 | store-exact | 0.804 | 0.973 | 20.9% |
| B500 | store-exact | 0.106 | 0.085 | -19.7% |
| B500 | context-coarse | 0.828 | 0.702 | -15.3% |
| B4000 | rr-scan | 0.948 | 1.227 | 29.3% |
| B4000 | rr-signals | 0.539 | 0.651 | 20.7% |
| B4000 | store-exact | 0.362 | 0.498 | 37.6% |
| B16000 | rr-scan | 4.036 | 4.921 | 21.9% |
| B16000 | rr-signals | 2.082 | 2.442 | 17.3% |
| B16000 | store-exact | 1.445 | 1.911 | 32.3% |
| B32000 | rr-scan | 7.828 | 9.848 | 25.8% |
| B32000 | store-exact | 2.984 | 3.796 | 27.2% |

| held-out config | arm | observed ms | predicted ms | error | 95% CI |
|---|---|---|---|---|---|
| L01 | rr-scan | 1.984 | 2.064 | 4.0% | -5.0 – 11.1% |
| L01 | rr-signals | 0.844 | 0.572 | -32.3% | -45.0 – -13.4% |
| L01 | store-exact | 0.363 | 0.317 | -12.7% | -17.6 – -8.3% |
| L01 | context-coarse | 5.596 | 5.983 | 6.9% | -3.6 – 22.9% |
| L02 | rr-scan | 0.426 | 0.526 | 23.4% | 14.3 – 34.0% |
| L02 | rr-signals | 0.114 | 0.144 | 26.9% | 14.4 – 37.5% |
| L02 | store-exact | 0.042 | 0.049 | 15.7% | 7.7 – 22.3% |
| L02 | context-coarse | 5.572 | 5.097 | -8.5% | -12.3 – -5.1% |
| L08 | rr-scan | 0.857 | 0.927 | 8.1% | 0.2 – 16.2% |
| L08 | rr-signals | 1.064 | 1.086 | 2.0% | -8.7 – 19.5% |
| L08 | store-exact | 0.484 | 0.527 | 8.8% | -10.4 – 26.6% |
| L08 | context-coarse | 3.368 | 3.608 | 7.1% | 2.0 – 12.7% |
| L09 | rr-scan | 12.709 | 11.175 | -12.1% | -15.9 – -8.8% |
| L09 | rr-signals | 3.477 | 2.340 | -32.7% | -37.6 – -29.5% |
| L09 | store-exact | 1.801 | 1.332 | -26.1% | -31.1 – -19.0% |
| L09 | context-coarse | 35.181 | 37.930 | 7.8% | -0.4 – 13.5% |
| L16 | rr-scan | 3.966 | 3.623 | -8.6% | -14.9 – -1.3% |
| L16 | rr-signals | 0.523 | 0.541 | 3.4% | -8.0 – 15.5% |
| L16 | store-exact | 0.249 | 0.194 | -22.0% | -28.6 – -11.4% |
| L16 | context-coarse | 17.844 | 16.259 | -8.9% | -17.0 – -1.1% |
| L17 | rr-scan | 2.989 | 1.716 | -42.6% | -46.9 – -38.4% |
| L17 | rr-signals | 2.443 | 1.740 | -28.8% | -34.0 – -23.8% |
| L17 | store-exact | 1.179 | 1.063 | -9.9% | -17.3 – 3.4% |
| L17 | context-coarse | 20.785 | 17.831 | -14.2% | -22.5 – -6.8% |
| L18 | rr-scan | 8.329 | 9.058 | 8.8% | 2.8 – 13.8% |
| L18 | rr-signals | 2.531 | 1.761 | -30.4% | -35.7 – -26.2% |
| L18 | store-exact | 1.145 | 1.212 | 5.9% | -3.3 – 13.3% |
| L18 | context-coarse | 34.609 | 35.961 | 3.9% | -4.6 – 11.6% |
| L22 | rr-scan | 0.478 | 0.575 | 20.3% | 9.3 – 31.1% |
| L22 | rr-signals | 0.146 | 0.211 | 44.2% | 32.4 – 53.5% |
| L22 | store-exact | 0.085 | 0.073 | -13.4% | -31.8 – 8.3% |
| L22 | context-coarse | 8.999 | 7.621 | -15.3% | -19.0 – -12.9% |
| L30 | rr-scan | 4.464 | 2.579 | -42.2% | -48.7 – -39.4% |
| L30 | rr-signals | 3.920 | 3.426 | -12.6% | -23.0 – -2.8% |
| L30 | store-exact | 1.401 | 1.210 | -13.6% | -19.9 – -7.7% |
| L30 | context-coarse | 9.008 | 8.186 | -9.1% | -11.6 – -6.8% |
| L34 | rr-scan | 9.785 | 8.579 | -12.3% | -19.8 – -4.3% |
| L34 | rr-signals | 1.208 | 1.018 | -15.7% | -24.2 – -8.9% |
| L34 | store-exact | 0.564 | 0.559 | -0.9% | -17.0 – 18.8% |
| L34 | context-coarse | 91.807 | 94.052 | 2.4% | -4.0 – 10.3% |

Held-out: median |err| 12.5%, max |err| 44.2%

A/A (141 pairs): median ratio 0.999 [0.979, 1.019], p10–p90 0.857–1.142
Drift (second half / first half, 705 pages): median 0.991, p10–p90 0.877–1.109
