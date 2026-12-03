import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateAll,
  classifyBackupFrequency,
  formatDuration,
  validateInputs
} from '../js/calculators.js';
import {
  STORAGE_TIERS,
  REDUNDANCY_OPTIONS,
  DR_STRATEGIES,
  PRICING_DISCLAIMER,
  DEFAULT_ASSUMPTIONS,
  createDefaultAssumptions
} from '../js/config.js';
import { SCENARIO_PRESETS, getPresetInputs } from '../js/presets.js';
import { renderAllCharts } from '../js/charts.js';
import { downloadPdfReport } from '../js/pdfReport.js';
import { INPUT_FIELDS, ASSUMPTION_FIELDS, initApp } from '../js/ui.js';

let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

test('TC-01: Default Payroll System scenario meets 1-hour RPO and 4-hour RTO', () => {
  const inputs = getPresetInputs('payroll');
  const results = calculateAll(inputs, createDefaultAssumptions());

  assert.equal(results.validation.isValid, true);
  assert.equal(results.rpo.requiredRpoMinutes, 60);
  assert.equal(results.rpo.achievableRpoMinutes, 50); // 45 min interval + 5 min pilot_light lag
  assert.equal(results.rpo.rpoMet, true);

  assert.ok(Math.abs(results.rto.restoreThroughputGbPerMin - 3.75) < 1e-6);
  assert.ok(Math.abs(results.rto.estimatedRecoveryMinutes - 193.3333333) < 1e-4);
  assert.equal(results.rto.rtoMet, true);
});

test('TC-02: Distinguishes Required RPO from Achievable RPO when interval + lag exceeds target', () => {
  const inputs = getPresetInputs('payroll');
  inputs.configuredBackupIntervalMinutes = 60; // 60 + 5 min lag = 65 min > 60 min target
  const results = calculateAll(inputs, createDefaultAssumptions());

  assert.equal(results.rpo.requiredRpoMinutes, 60);
  assert.equal(results.rpo.achievableRpoMinutes, 65);
  assert.equal(results.rpo.rpoMet, false);
  assert.equal(results.rpo.rpoGapMinutes, 5);
});

test('TC-03: Flags RTO non-compliance when restore throughput is too slow', () => {
  const inputs = getPresetInputs('payroll');
  inputs.restoreThroughputMbps = 50;
  const results = calculateAll(inputs, createDefaultAssumptions());

  assert.equal(results.rto.rtoMet, false);
  assert.ok(results.rto.rtoGapMinutes > 1000);
});

test('TC-04: Handles zero values cleanly without NaN or Infinity', () => {
  const inputs = getPresetInputs('payroll');
  inputs.dataSizeGb = 0;
  inputs.dailyChangeRatePercent = 0;
  inputs.transactionsPerHour = 0;
  inputs.downtimeCostPerHour = 0;
  inputs.primaryInfraMonthlyCost = 0;
  inputs.estimatedIncidentsPerYear = 0;

  const results = calculateAll(inputs, createDefaultAssumptions());
  assert.equal(results.validation.isValid, true);
  assert.equal(results.rpo.dataAtRiskGb, 0);
  assert.equal(results.rto.phases.dataRestoreMinutes, 0);
  assert.equal(results.storage.monthlyStorageCost, 0);
  assert.equal(results.drCost.totalMonthlyRiskAdjustedCost, 0);
  assert.ok(Number.isFinite(results.rto.estimatedRecoveryMinutes));
});

test('TC-05: Rejects invalid, negative, zero-prohibited, and missing inputs safely', () => {
  const badInputs = {
    workloadName: '',
    requiredRpoMinutes: 0,
    configuredBackupIntervalMinutes: -10,
    requiredRtoMinutes: 'abc',
    dataSizeGb: -5,
    dailyChangeRatePercent: 150,
    restoreThroughputMbps: 0,
    retentionDays: 0,
    fullBackupFrequencyDays: 0
  };

  const validation = validateInputs(badInputs, createDefaultAssumptions());
  assert.equal(validation.isValid, false);
  assert.ok(validation.errors.requiredRpoMinutes);
  assert.ok(validation.errors.configuredBackupIntervalMinutes);
  assert.ok(validation.errors.requiredRtoMinutes);
  assert.ok(validation.errors.dataSizeGb);
  assert.ok(validation.errors.dailyChangeRatePercent);
  assert.ok(validation.errors.restoreThroughputMbps);

  const results = calculateAll(badInputs, createDefaultAssumptions());
  assert.ok(Number.isFinite(results.drCost.totalMonthlyRiskAdjustedCost));
});

test('TC-06: Configurable pricing assumptions directly control storage and DR standby costs', () => {
  const inputs = getPresetInputs('payroll');
  const baseAssumptions = createDefaultAssumptions();
  const baseResults = calculateAll(inputs, baseAssumptions);

  const doubledAssumptions = {
    ...baseAssumptions,
    coolStorageRatePerGbMonth: baseAssumptions.coolStorageRatePerGbMonth * 2,
    pilotLightMultiplier: baseAssumptions.pilotLightMultiplier * 2
  };
  const doubledResults = calculateAll(inputs, doubledAssumptions);

  assert.ok(
    Math.abs(doubledResults.storage.monthlyStorageCost - baseResults.storage.monthlyStorageCost * 2) <
      1e-6
  );
  assert.ok(
    Math.abs(
      doubledResults.drCost.monthlyDrStandbyCost - baseResults.drCost.monthlyDrStandbyCost * 2
    ) < 1e-6
  );
});

test('TC-07: Every formula entry has non-empty formula, substitution, and result', () => {
  const results = calculateAll(getPresetInputs('payroll'), createDefaultAssumptions());
  assert.ok(results.formulas.length >= 10);
  for (const item of results.formulas) {
    assert.ok(item.formula && item.formula.length > 0);
    assert.ok(item.substitution && item.substitution.length > 0);
    assert.ok(item.result && item.result.length > 0);
  }
});

test('TC-08: Backup frequency classifier and duration formatter behave as expected', () => {
  assert.equal(classifyBackupFrequency(5).tier, 'Continuous / Log Shipping');
  assert.equal(classifyBackupFrequency(45).tier, 'High-Frequency Incremental');
  assert.equal(classifyBackupFrequency(720).tier, 'Daily Scheduled');
  assert.equal(formatDuration(60), '1 hr');
  assert.equal(formatDuration(45), '45 min');
});

test('TC-09: All ES module exports and functions exist and are typed properly', () => {
  assert.equal(typeof createDefaultAssumptions, 'function');
  assert.equal(typeof getPresetInputs, 'function');
  assert.equal(typeof calculateAll, 'function');
  assert.equal(typeof validateInputs, 'function');
  assert.equal(typeof renderAllCharts, 'function');
  assert.equal(typeof downloadPdfReport, 'function');
  assert.equal(typeof initApp, 'function');
  assert.ok(typeof PRICING_DISCLAIMER === 'string' && PRICING_DISCLAIMER.length > 10);
  assert.ok(STORAGE_TIERS.cool && REDUNDANCY_OPTIONS.grs && DR_STRATEGIES.pilot_light);
  assert.ok(SCENARIO_PRESETS.payroll && DEFAULT_ASSUMPTIONS);
});

test('TC-10: UI-to-Engine data contract matches index.html DOM IDs and calculateAll() schema', () => {
  const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');

  for (const id of [...INPUT_FIELDS, ...ASSUMPTION_FIELDS]) {
    assert.ok(
      html.includes(`id="${id}"`),
      `index.html is missing input/select element with id="${id}"`
    );
  }

  const requiredChartIds = [
    'rpoTradeoffChart',
    'costBreakdownChart',
    'storageGrowthChart',
    'rtoTimelineChart'
  ];
  for (const chartId of requiredChartIds) {
    assert.ok(
      html.includes(`id="${chartId}"`),
      `index.html is missing chart canvas with id="${chartId}"`
    );
  }

  const results = calculateAll(getPresetInputs('payroll'), createDefaultAssumptions());
  assert.equal(typeof results.rpo.rpoMet, 'boolean');
  assert.equal(typeof results.rto.rtoMet, 'boolean');
  assert.equal(typeof results.drCost.totalMonthlyProvisionedCost, 'number');
  assert.equal(typeof results.storage.totalFullStorageGb, 'number');
  assert.ok(Array.isArray(results.charts.rpoCurvePoints) && results.charts.rpoCurvePoints.length === 8);
  assert.ok(Array.isArray(results.charts.storageGrowthSeries) && results.charts.storageGrowthSeries.length === 7);
  assert.ok(Array.isArray(results.formulas) && results.formulas.length >= 11);
});

console.log(`\nTotal passed: ${passed}`);
