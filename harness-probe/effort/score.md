Bank sha256 1968cc40427d4f6b437c7630975fe60e58eb010bd53ae15e325bf34eaaae7899 | detector sha256 3910a6041914fdcee18b55bbd7e210a1d59164087365d81e934023549a8b0a82 (shared-detector-v2)

| Model | Arm | Round | Valid | Top-1 | Prob | Score | True rank | autocorr | meanAbsDiff | mean | uniq | thinking blocks | output tokens |
| --- | --- | ---: | :---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `claude-opus-5.5` | `high` | 1 | 3/3 | `claude-opus-5.5` | 99.93% | 3.6480 | 1 | -0.5419 | 169.4 | 173.9 | 350 | 3/3 | 2209/2125/1403 |
| `claude-opus-5.5` | `high` | 2 | 3/3 | `claude-opus-5.5` | 99.75% | 3.5057 | 1 | -0.5911 | 171.5 | 174.5 | 355 | 3/3 | 2229/2089/1982 |
| `claude-opus-5.5` | `high` | 3 | 3/3 | `claude-opus-5.5` | 99.93% | 4.0815 | 1 | -0.5382 | 168.8 | 174.6 | 352 | 3/3 | 3001/2222/2031 |
| `claude-opus-5.5` | `low` | 1 | 3/3 | `claude-opus-5.5` | 99.99% | 4.1820 | 1 | -0.5921 | 170.4 | 170.8 | 354 | 0/3 | 1026/942/909 |
| `claude-opus-5.5` | `low` | 2 | 3/3 | `claude-opus-5.5` | 100.00% | 4.2833 | 1 | -0.5537 | 169.4 | 171.4 | 353 | 0/3 | 1014/993/924 |
| `claude-opus-5.5` | `low` | 3 | 3/3 | `claude-opus-5.5` | 99.98% | 4.0196 | 1 | -0.6320 | 171.8 | 173.4 | 355 | 0/3 | 996/984/894 |
| `claude-sonnet-5.5` | `high` | 1 | 3/3 | `claude-sonnet-5.5` | 99.97% | 3.8783 | 1 | -0.5125 | 170.3 | 178.3 | 352 | 3/3 | 2633/2262/1553 |
| `claude-sonnet-5.5` | `high` | 2 | 3/3 | `claude-sonnet-5.5` | 99.96% | 3.9826 | 1 | -0.5545 | 170.3 | 178.4 | 342 | 3/3 | 2337/2292/1440 |
| `claude-sonnet-5.5` | `high` | 3 | 3/3 | `claude-sonnet-5.5` | 99.99% | 4.1160 | 1 | -0.5855 | 173.8 | 179.1 | 354 | 3/3 | 2314/2381/1887 |
| `claude-sonnet-5.5` | `low` | 1 | 3/3 | `claude-sonnet-5.5` | 99.98% | 3.8898 | 1 | -0.5918 | 173.9 | 177.0 | 348 | 0/3 | 1023/939/954 |
| `claude-sonnet-5.5` | `low` | 2 | 3/3 | `claude-sonnet-5.5` | 98.46% | 3.0197 | 1 | -0.6234 | 173.6 | 177.8 | 349 | 0/3 | 993/936/1427 |
| `claude-sonnet-5.5` | `low` | 3 | 2/3 | `claude-sonnet-5.5` | — | 3.9047 | 1 | -0.5784 | 170.2 | 178.3 | 340 | 0/3 | 808/1404/671 |
| `claude-sonnet-5.5` | `off` | 1 | 3/3 | `claude-sonnet-5.5` | 99.97% | 3.9372 | 1 | -0.5693 | 168.5 | 179.8 | 350 | 0/3 | 1029/918/900 |
| `claude-sonnet-5.5` | `off` | 2 | 3/3 | `claude-sonnet-5.5` | 99.25% | 3.2318 | 1 | -0.6354 | 170.3 | 177.9 | 354 | 0/3 | 1023/945/939 |
| `claude-sonnet-5.5` | `off` | 3 | 3/3 | `claude-sonnet-5.5` | 98.76% | 3.1242 | 1 | -0.6741 | 176.0 | 183.7 | 347 | 0/3 | 797/942/942 |

| Model | Arm | Rounds | autocorr mean [min, max] | meanAbsDiff mean [min, max] |
| --- | --- | ---: | --- | --- |
| `claude-opus-5.5` | `high` | 3 | -0.5571 [-0.5911, -0.5382] | 169.9 [168.8, 171.5] |
| `claude-opus-5.5` | `low` | 3 | -0.5926 [-0.6320, -0.5537] | 170.5 [169.4, 171.8] |
| `claude-sonnet-5.5` | `high` | 3 | -0.5508 [-0.5855, -0.5125] | 171.5 [170.3, 173.8] |
| `claude-sonnet-5.5` | `low` | 3 | -0.5979 [-0.6234, -0.5784] | 172.6 [170.2, 173.9] |
| `claude-sonnet-5.5` | `off` | 3 | -0.6263 [-0.6741, -0.5693] | 171.6 [168.5, 176.0] |

| Model | Pair | Hellinger mean [min, max] | n pairs |
| --- | --- | --- | ---: |
| `claude-opus-5.5` | `high` vs `high` (noise) | 0.1191 [0.1104, 0.1279] | 3 |
| `claude-opus-5.5` | `high` vs `low` | 0.1197 [0.1080, 0.1344] | 9 |
| `claude-opus-5.5` | `low` vs `low` (noise) | 0.1095 [0.1062, 0.1140] | 3 |
| `claude-sonnet-5.5` | `high` vs `high` (noise) | 0.1765 [0.1536, 0.1905] | 3 |
| `claude-sonnet-5.5` | `high` vs `low` | 0.1851 [0.1497, 0.2238] | 9 |
| `claude-sonnet-5.5` | `high` vs `off` | 0.1696 [0.1368, 0.1983] | 9 |
| `claude-sonnet-5.5` | `low` vs `low` (noise) | 0.1909 [0.1461, 0.2192] | 3 |
| `claude-sonnet-5.5` | `low` vs `off` | 0.1773 [0.1443, 0.2141] | 9 |
| `claude-sonnet-5.5` | `off` vs `off` (noise) | 0.1614 [0.1476, 0.1724] | 3 |
