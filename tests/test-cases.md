# RPO/RTO Calculator — Test Cases

All unit tests are implemented in [calculators.test.js](./calculators.test.js) and executed via Node.js (`node tests/calculators.test.js`).

| ID | Test Name | Scenario / Input Condition | Expected Outcome |
| :--- | :--- | :--- | :--- |
| **TC-01** | Default Payroll System | Default Payroll inputs (`requiredRpoMinutes = 60`, `plannedBackupIntervalMinutes = 45`, `replicationLagMinutes = 5`, `requiredRtoMinutes = 240`) | Validation passes; Achievable RPO = `50 min` (Meets Target); Estimated Recovery Time = `130 min` (Meets Target, `110 min` margin). |
| **TC-02** | RPO Gap Detection | `requiredRpoMinutes = 60`, `plannedBackupIntervalMinutes = 90`, `replicationLagMinutes = 15` | `achievableRpoMinutes = 105`, `meetsRpo = false`, `rpoGapMinutes = 45`. |
| **TC-03** | RTO Gap Detection | `requiredRtoMinutes = 120`, `dataSizeGB = 2000`, `restoreSpeedGBPerMin = 10` | `dataRestoreMinutes = 200`, `estimatedRecoveryMinutes = 280`, `meetsRto = false`, `rtoMarginMinutes = -160`. |
| **TC-04** | Backup Frequency Planner | (a) `RPO = 60`, `lag = 5`; (b) `RPO = 5`, `lag = 10` | (a) Recommends `45 min`; (b) Clamps safely to `1 min` and flags `lagExceedsRequiredRpo = true`. |
| **TC-05** | Backup Storage Cost | `500 GB`, `4%` daily change, `30d` retention, `7d` full, Cool (`$0.01`), GRS (`2.0x`), `0.6` compression | `5` full copies, `3,100 GB` raw, `1,860 GB` effective, `$0.02/GB-mo` rate, `$37.20/mo`. |
| **TC-06** | DR Cost & Annual TCO | Default Payroll + Pilot Light (`0.25x` of `$4,200`) + 1 drill/mo | Standby = `$1,050.00/mo`, Drills = `$48.50/mo`, Total Fixed = `$1,135.70/mo`, Annual Fixed = `$13,628.40/yr`. |
| **TC-07** | Invalid / Zero / Missing Inputs | `0` for `requiredRpoMinutes` & `restoreSpeedGBPerMin`, `""`, `null`, `-10`, `"not-a-number"`, `compressionRatio = 0` | `validation.valid = false`, field errors reported, values clamped safely so no `NaN` or `Infinity` occurs. |
| **TC-08** | Valid Zero Values | `0` for `dailyChangeRatePct`, `downtimeCostPerHour`, `dataLossCostPerGB`, `productionComputeMonthlyCost`, `drTestRunsPerMonth`, `expectedOutagesPerYear` | `validation.valid = true`; exposure, downtime cost, standby, and drill costs equal `0`. |
| **TC-09** | DR Trade-Off Curve | Default Payroll inputs & pricing | Returns 4 DR tiers (`Cold`, `Pilot Light`, `Warm`, `Hot`) in ascending monthly fixed cost order. |
