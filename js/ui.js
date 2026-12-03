/**
 * UI controller: manages state, Light/Dark theme persistence, safe DOM rendering, and validation.
 * Uses js/config.js, js/presets.js, and js/calculators.js as the single source of truth.
 */

import {
  STORAGE_TIERS,
  REDUNDANCY_OPTIONS,
  DR_STRATEGIES,
  PRICING_DISCLAIMER,
  createDefaultAssumptions
} from './config.js';
import { SCENARIO_PRESETS, getPresetInputs } from './presets.js';
import { calculateAll, formatDuration } from './calculators.js';
import { renderAllCharts } from './charts.js';
import { downloadPdfReport } from './pdfReport.js';
import { initEffects, pulseIfChanged } from './effects.js';

const THEME_STORAGE_KEY = 'rpo-rto-theme';

export const INPUT_FIELDS = [
  'workloadName',
  'requiredRpoMinutes',
  'configuredBackupIntervalMinutes',
  'transactionsPerHour',
  'dataLossCostPerGb',
  'requiredRtoMinutes',
  'detectionMinutes',
  'restoreThroughputMbps',
  'verificationMinutes',
  'downtimeCostPerHour',
  'dataSizeGb',
  'dailyChangeRatePercent',
  'retentionDays',
  'fullBackupFrequencyDays',
  'storageTier',
  'redundancy',
  'drStrategy',
  'primaryInfraMonthlyCost',
  'estimatedIncidentsPerYear'
];

export const ASSUMPTION_FIELDS = [
  'coolStorageRatePerGbMonth',
  'hotStorageRatePerGbMonth',
  'archiveStorageRatePerGbMonth',
  'compressionRatio',
  'deduplicationRatio',
  'egressCostPerGb',
  'restoreOperationFeePerGb'
];

let state = {
  inputs: getPresetInputs('payroll'),
  assumptions: createDefaultAssumptions(),
  latestResults: null
};

function fmtMoney(val) {
  return `$${Number(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = String(text);
  return el;
}

function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, resolved);
  } catch {}

  const sunIcon = document.getElementById('themeSunIcon');
  const moonIcon = document.getElementById('themeMoonIcon');
  const label = document.getElementById('themeToggleLabel');
  if (sunIcon && moonIcon && label) {
    if (resolved === 'dark') {
      sunIcon.classList.remove('hidden');
      moonIcon.classList.add('hidden');
      label.textContent = 'Light Mode';
    } else {
      sunIcon.classList.add('hidden');
      moonIcon.classList.remove('hidden');
      label.textContent = 'Dark Mode';
    }
  }
}

function initTheme() {
  let saved = 'light';
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      saved = stored;
    }
  } catch {}
  applyTheme(saved);
}

function buildMetricTable(container, rows) {
  container.textContent = '';
  const table = createEl('table', 'metric-table');
  const tbody = createEl('tbody');

  rows.forEach(({ label, value, isTotal }) => {
    const tr = createEl('tr', isTotal ? 'total-row' : '');
    const th = createEl('th', '', label);
    const td = createEl('td', 'num', value);
    tr.appendChild(th);
    tr.appendChild(td);
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  container.appendChild(table);
}

function buildSummaryStrip(container, items) {
  container.textContent = '';
  items.forEach(({ label, value }) => {
    const span = createEl('span');
    const strong = createEl('strong', '', `${label}: `);
    span.appendChild(strong);
    span.appendChild(document.createTextNode(String(value)));
    container.appendChild(span);
  });
}

function populateSelectOptions() {
  const presetSelect = document.getElementById('presetSelect');
  presetSelect.textContent = '';
  Object.values(SCENARIO_PRESETS).forEach((preset) => {
    const opt = createEl('option', '', preset.name);
    opt.value = preset.id;
    presetSelect.appendChild(opt);
  });
  presetSelect.value = 'payroll';

  const drSelect = document.getElementById('drStrategy');
  drSelect.textContent = '';
  Object.values(DR_STRATEGIES).forEach((s) => {
    const opt = createEl('option', '', s.label);
    opt.value = s.id;
    drSelect.appendChild(opt);
  });

  const tierSelect = document.getElementById('storageTier');
  tierSelect.textContent = '';
  Object.values(STORAGE_TIERS).forEach((t) => {
    const opt = createEl('option', '', `${t.label} ($${t.ratePerGbMonth}/GB)`);
    opt.value = t.id;
    tierSelect.appendChild(opt);
  });

  const redSelect = document.getElementById('redundancy');
  redSelect.textContent = '';
  Object.values(REDUNDANCY_OPTIONS).forEach((r) => {
    const opt = createEl('option', '', r.label);
    opt.value = r.id;
    redSelect.appendChild(opt);
  });

  const disclaimerEl = document.getElementById('pricingDisclaimerText');
  if (disclaimerEl) {
    disclaimerEl.textContent = PRICING_DISCLAIMER;
  }
}

function syncSlidersFromInputs() {
  document.querySelectorAll('[data-slider-for]').forEach((slider) => {
    const targetId = slider.getAttribute('data-slider-for');
    const target = document.getElementById(targetId);
    if (!target) return;
    const min = Number(slider.min);
    const max = Number(slider.max);
    const val = Number(target.value);
    if (Number.isFinite(val)) {
      slider.value = String(Math.min(max, Math.max(min, val)));
    }
  });
}

function syncFormFromState() {
  INPUT_FIELDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = state.inputs[id];
  });
  ASSUMPTION_FIELDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = state.assumptions[id];
  });
  syncSlidersFromInputs();
}

function readStateFromForm() {
  const inputs = { ...state.inputs };
  INPUT_FIELDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) inputs[id] = el.value;
  });

  const assumptions = { ...state.assumptions };
  ASSUMPTION_FIELDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el) assumptions[id] = el.value;
  });

  state.inputs = inputs;
  state.assumptions = assumptions;
}

function renderValidation(validation) {
  const banner = document.getElementById('validationBanner');
  const summary = document.getElementById('validationSummaryText');
  const errorEntries = Object.entries(validation.errors);

  document.querySelectorAll('.field-error').forEach((el) => {
    el.textContent = '';
  });
  document.querySelectorAll('.input-invalid').forEach((el) => {
    el.classList.remove('input-invalid');
  });

  if (errorEntries.length === 0 && validation.warnings.length === 0) {
    banner.classList.add('hidden');
    return;
  }

  banner.classList.remove('hidden');
  const parts = [];
  if (errorEntries.length > 0) {
    parts.push(
      `${errorEntries.length} input(s) adjusted to safe bounds: ${errorEntries
        .map(([, msg]) => msg)
        .join(' ')}`
    );
  }
  if (validation.warnings.length > 0) {
    parts.push(validation.warnings.join(' '));
  }
  summary.textContent = parts.join(' ');

  errorEntries.forEach(([field, msg]) => {
    const errEl = document.querySelector(`[data-error-for="${field}"]`);
    if (errEl) errEl.textContent = msg;
    const domId = field.startsWith('assumption_') ? field.replace('assumption_', '') : field;
    const inputEl = document.getElementById(domId);
    if (inputEl) inputEl.classList.add('input-invalid');
  });
}

function setStatusBadge(el, ok, passText, failText) {
  el.textContent = ok ? passText : failText;
  el.className = `badge ${ok ? 'badge-success' : 'badge-danger'}`;
}

function renderDashboard(results) {
  const { inputs, rpo, rto, backupPlan, drCost } = results;

  document.getElementById('activeScenarioSubtitle').textContent =
    `Active Scenario: ${inputs.workloadName} (Required RPO: ${formatDuration(rpo.requiredRpoMinutes)})`;

  // KPIs with value-change pulse animation
  setStatusBadge(document.getElementById('kpiRpoStatus'), rpo.rpoMet, 'Meets Target', 'RPO Gap');
  setStatusBadge(document.getElementById('rpoPanelBadge'), rpo.rpoMet, 'Compliant', 'Exceeds Target');
  pulseIfChanged(document.getElementById('kpiRequiredRpo'), formatDuration(rpo.requiredRpoMinutes));
  pulseIfChanged(document.getElementById('kpiAchievableRpo'), formatDuration(rpo.achievableRpoMinutes));
  document.getElementById('kpiRpoDetail').textContent =
    `Data at risk: ${rpo.dataAtRiskGb.toFixed(2)} GB (${fmtMoney(rpo.dataLossExposurePerIncident)} / incident)`;

  setStatusBadge(document.getElementById('kpiRtoStatus'), rto.rtoMet, 'Meets Target', 'RTO Gap');
  setStatusBadge(document.getElementById('rtoPanelBadge'), rto.rtoMet, 'Compliant', 'Exceeds Target');
  pulseIfChanged(document.getElementById('kpiRequiredRto'), formatDuration(rto.requiredRtoMinutes));
  pulseIfChanged(document.getElementById('kpiEstimatedRto'), formatDuration(rto.estimatedRecoveryMinutes));
  const rtoDelta = rto.requiredRtoMinutes - rto.estimatedRecoveryMinutes;
  document.getElementById('kpiRtoDetail').textContent = rto.rtoMet
    ? `Margin: ${formatDuration(rtoDelta)} ahead of SLA`
    : `Overrun: ${formatDuration(rto.rtoGapMinutes)} past SLA`;

  pulseIfChanged(
    document.getElementById('kpiBackupFreq'),
    `Every ${formatDuration(backupPlan.recommendedIntervalMinutes)}`
  );
  document.getElementById('kpiBackupMethod').textContent = backupPlan.recommendedTier;

  pulseIfChanged(
    document.getElementById('kpiMonthlyCost'),
    fmtMoney(drCost.totalMonthlyProvisionedCost)
  );
  document.getElementById('kpiCostDetail').textContent =
    `Risk-Adjusted Total: ${fmtMoney(drCost.totalMonthlyRiskAdjustedCost)}/mo`;

  buildSummaryStrip(document.getElementById('rpoSummaryStrip'), [
    { label: 'Required RPO', value: formatDuration(rpo.requiredRpoMinutes) },
    { label: 'Achievable RPO', value: formatDuration(rpo.achievableRpoMinutes) },
    { label: 'DR Lag', value: formatDuration(rpo.replicationLagMinutes) },
    { label: 'Data at Risk', value: `${rpo.dataAtRiskGb.toFixed(2)} GB` },
    { label: 'Exposure', value: fmtMoney(rpo.dataLossExposurePerIncident) }
  ]);

  buildSummaryStrip(document.getElementById('rtoSummaryStrip'), [
    { label: 'Required RTO', value: formatDuration(rto.requiredRtoMinutes) },
    { label: 'Est. Recovery Time', value: formatDuration(rto.estimatedRecoveryMinutes) },
    { label: 'Provisioning', value: formatDuration(rto.phases.provisioningMinutes) },
    { label: 'Restore Phase', value: formatDuration(rto.phases.dataRestoreMinutes) },
    { label: 'Downtime Cost', value: fmtMoney(rto.downtimeCostPerIncident) }
  ]);
}

function renderTables(results) {
  const { backupPlan, storage, drCost, rto, rpo, metadata } = results;

  buildMetricTable(document.getElementById('backupStorageBreakdown'), [
    { label: 'Recommended Backup Frequency', value: backupPlan.recommendedScheduleLabel },
    { label: 'Configured Schedule', value: backupPlan.configuredScheduleLabel },
    { label: 'Configured Backups / Day', value: backupPlan.backupsPerDay.toFixed(1) },
    { label: 'Full Copies in Retention', value: `${backupPlan.fullBackupsInRetention} (${storage.totalFullStorageGb.toFixed(1)} GB)` },
    { label: 'Incremental Storage in Retention', value: `${storage.totalIncrementalStorageGb.toFixed(1)} GB` },
    { label: 'Total Protected Storage', value: `${storage.totalProtectedStorageGb.toFixed(1)} GB` },
    { label: 'Effective Rate (Tier × Redundancy)', value: `$${(storage.baseStorageRate * storage.redundancyMultiplier).toFixed(4)}/GB-mo` },
    { label: 'Estimated Monthly Backup Storage Cost', value: fmtMoney(storage.monthlyStorageCost), isTotal: true }
  ]);

  buildMetricTable(document.getElementById('drCostBreakdown'), [
    { label: 'Monthly Backup Storage Cost', value: `${fmtMoney(storage.monthlyStorageCost)} / mo` },
    { label: `DR Standby Infrastructure (${metadata.drStrategyLabel})`, value: `${fmtMoney(drCost.monthlyDrStandbyCost)} / mo` },
    { label: 'Total Monthly Provisioned Cost', value: `${fmtMoney(drCost.totalMonthlyProvisionedCost)} / mo`, isTotal: true },
    { label: 'Recovery Overhead / Failover (Egress + Ops)', value: fmtMoney(drCost.restoreDataTransferCostPerIncident) },
    { label: 'Downtime Cost / Incident', value: fmtMoney(rto.downtimeCostPerIncident) },
    { label: 'Data Loss Exposure / Incident', value: fmtMoney(rpo.dataLossExposurePerIncident) },
    { label: 'Expected Monthly Incident Risk', value: `${fmtMoney(drCost.expectedMonthlyIncidentCost)} / mo` },
    { label: 'Total Estimated Monthly Cost (Risk-Adjusted)', value: `${fmtMoney(drCost.totalMonthlyRiskAdjustedCost)} / mo`, isTotal: true }
  ]);
}

function renderFormulas(results) {
  const container = document.getElementById('formulasContainer');
  container.textContent = '';

  const grouped = new Map();
  results.formulas.forEach((item) => {
    if (!grouped.has(item.category)) {
      grouped.set(item.category, []);
    }
    grouped.get(item.category).push(item);
  });

  grouped.forEach((items, category) => {
    const card = createEl('article', 'formula-card');
    const h3 = createEl('h3', '', `${category} Formulas`);
    card.appendChild(h3);

    items.forEach((item) => {
      const block = createEl('div', 'formula-item');
      block.appendChild(createEl('div', 'formula-name', item.label));
      block.appendChild(createEl('div', 'formula-expr', item.formula));
      block.appendChild(createEl('div', 'formula-calc', `${item.substitution} → ${item.result}`));
      card.appendChild(block);
    });

    container.appendChild(card);
  });
}

function renderAnalysisWorkspace(results) {
  const { inputs, rpo, rto } = results;

  // RPO Panel Tiles
  document.getElementById('rpoOutRequired').textContent = formatDuration(rpo.requiredRpoMinutes);
  const rpoAchEl = document.getElementById('rpoOutAchievable');
  rpoAchEl.textContent = formatDuration(rpo.achievableRpoMinutes);
  document.getElementById('rpoOutLag').textContent = formatDuration(rpo.replicationLagMinutes);
  document.getElementById('rpoOutDataAtRisk').textContent = `${rpo.dataAtRiskGb.toFixed(2)} GB`;
  document.getElementById('rpoOutTxAtRisk').textContent =
    `${Math.round(rpo.transactionsAtRisk).toLocaleString('en-US')} tx/incident`;
  document.getElementById('rpoOutExposure').textContent = fmtMoney(rpo.dataLossExposurePerIncident);

  const rpoRatioPct = (rpo.achievableRpoMinutes / Math.max(1, rpo.requiredRpoMinutes)) * 100;
  document.getElementById('rpoUtilizationPct').textContent = `${Math.round(rpoRatioPct)}%`;
  const barEl = document.getElementById('rpoComplianceBar');
  barEl.style.width = `${Math.min(100, Math.max(4, rpoRatioPct))}%`;

  const rpoBadge = document.getElementById('rpoPanelBadge');
  if (!rpo.rpoMet) {
    barEl.className = 'progress-fill danger';
    rpoAchEl.className = 'metric-tile-value danger';
    rpoBadge.className = 'badge badge-danger';
    rpoBadge.textContent = 'Non-Compliant';
    document.getElementById('rpoPlainExplanation').textContent =
      `Exceeds Target by ${formatDuration(rpo.rpoGapMinutes)}: ${inputs.configuredBackupIntervalMinutes} min backup interval + ${rpo.replicationLagMinutes} min lag exceeds your ${formatDuration(rpo.requiredRpoMinutes)} RPO.`;
  } else if (rpoRatioPct >= 85) {
    barEl.className = 'progress-fill warning';
    rpoAchEl.className = 'metric-tile-value warning';
    rpoBadge.className = 'badge badge-warning';
    rpoBadge.textContent = 'Near Limit';
    document.getElementById('rpoPlainExplanation').textContent =
      `Compliant (Tight Margin): Achievable RPO (${formatDuration(rpo.achievableRpoMinutes)}) uses ${Math.round(rpoRatioPct)}% of your ${formatDuration(rpo.requiredRpoMinutes)} target.`;
  } else {
    barEl.className = 'progress-fill';
    rpoAchEl.className = 'metric-tile-value success';
    rpoBadge.className = 'badge badge-success';
    rpoBadge.textContent = 'Compliant';
    document.getElementById('rpoPlainExplanation').textContent =
      `Compliant: Backups run every ${formatDuration(inputs.configuredBackupIntervalMinutes)} plus ${formatDuration(rpo.replicationLagMinutes)} lag (${formatDuration(rpo.achievableRpoMinutes)} total), safely within your ${formatDuration(rpo.requiredRpoMinutes)} RPO.`;
  }

  // RTO Panel Tiles
  document.getElementById('rtoOutRequired').textContent = formatDuration(rto.requiredRtoMinutes);
  const rtoEstEl = document.getElementById('rtoOutEstimated');
  rtoEstEl.textContent = formatDuration(rto.estimatedRecoveryMinutes);

  const marginEl = document.getElementById('rtoOutMargin');
  const marginSubEl = document.getElementById('rtoOutMarginSub');
  const rtoBadge = document.getElementById('rtoPanelBadge');
  const rtoRatioPct = (rto.estimatedRecoveryMinutes / Math.max(1, rto.requiredRtoMinutes)) * 100;

  if (!rto.rtoMet) {
    marginEl.textContent = `+${formatDuration(rto.rtoGapMinutes)}`;
    marginEl.className = 'metric-tile-value danger';
    rtoEstEl.className = 'metric-tile-value danger';
    marginSubEl.textContent = 'Exceeds SLA';
    rtoBadge.className = 'badge badge-danger';
    rtoBadge.textContent = 'Non-Compliant';
  } else if (rtoRatioPct >= 85) {
    marginEl.textContent = formatDuration(rto.requiredRtoMinutes - rto.estimatedRecoveryMinutes);
    marginEl.className = 'metric-tile-value warning';
    rtoEstEl.className = 'metric-tile-value warning';
    marginSubEl.textContent = 'Tight SLA margin';
    rtoBadge.className = 'badge badge-warning';
    rtoBadge.textContent = 'Near Limit';
  } else {
    marginEl.textContent = formatDuration(rto.requiredRtoMinutes - rto.estimatedRecoveryMinutes);
    marginEl.className = 'metric-tile-value success';
    rtoEstEl.className = 'metric-tile-value success';
    marginSubEl.textContent = 'Ahead of SLA';
    rtoBadge.className = 'badge badge-success';
    rtoBadge.textContent = 'Compliant';
  }
  document.getElementById('rtoOutDowntimeCost').textContent = fmtMoney(rto.downtimeCostPerIncident);

  // Horizontal Recovery Pipeline
  const p = rto.phases;
  const total = Math.max(0.01, rto.estimatedRecoveryMinutes);
  document.getElementById('rtoSegDetect').style.width = `${(p.detectionMinutes / total) * 100}%`;
  document.getElementById('rtoSegProvision').style.width = `${(p.provisioningMinutes / total) * 100}%`;
  document.getElementById('rtoSegRestore').style.width = `${(p.dataRestoreMinutes / total) * 100}%`;
  document.getElementById('rtoSegVerify').style.width = `${(p.verificationMinutes / total) * 100}%`;

  document.getElementById('rtoPhaseDetection').textContent = formatDuration(p.detectionMinutes);
  document.getElementById('rtoPhaseProvisioning').textContent = formatDuration(p.provisioningMinutes);
  document.getElementById('rtoPhaseRestore').textContent = formatDuration(p.dataRestoreMinutes);
  document.getElementById('rtoPhaseValidation').textContent = formatDuration(p.verificationMinutes);

  const phases = [
    { id: 'rtoStepDetect', name: 'Detection', val: p.detectionMinutes },
    { id: 'rtoStepProvision', name: 'Provisioning', val: p.provisioningMinutes },
    { id: 'rtoStepRestore', name: 'Data Restore', val: p.dataRestoreMinutes },
    { id: 'rtoStepVerify', name: 'Validation', val: p.verificationMinutes }
  ];
  const longest = phases.reduce((a, b) => (b.val > a.val ? b : a), phases[0]);
  phases.forEach((ph) => {
    document.getElementById(ph.id).classList.toggle('bottleneck', ph.id === longest.id);
  });
  document.getElementById('rtoBottleneckLabel').textContent =
    `Longest: ${longest.name} (${formatDuration(longest.val)})`;
}

function recalculateAndRender() {
  const results = calculateAll(state.inputs, state.assumptions);
  state.latestResults = results;
  renderValidation(results.validation);
  renderDashboard(results);
  renderAnalysisWorkspace(results);
  renderTables(results);
  renderFormulas(results);
  renderAllCharts(results);
}

function wireNavigation() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const menuBtn = document.getElementById('menuToggleBtn');

  const closeDrawer = () => {
    sidebar.classList.remove('open');
    overlay.classList.remove('active');
    menuBtn.setAttribute('aria-expanded', 'false');
  };

  menuBtn.addEventListener('click', () => {
    const isOpen = sidebar.classList.toggle('open');
    overlay.classList.toggle('active', isOpen);
    menuBtn.setAttribute('aria-expanded', String(isOpen));
  });

  overlay.addEventListener('click', closeDrawer);

  document.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-link').forEach((l) => l.classList.remove('active'));
      link.classList.add('active');
      closeDrawer();
    });
  });
}

export function initApp() {
  initTheme();
  populateSelectOptions();
  syncFormFromState();
  wireNavigation();
  recalculateAndRender();
  initEffects();

  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
    if (state.latestResults) {
      renderAllCharts(state.latestResults);
    }
  });

  [...INPUT_FIELDS, ...ASSUMPTION_FIELDS].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      readStateFromForm();
      syncSlidersFromInputs();
      recalculateAndRender();
    });
  });

  document.querySelectorAll('[data-slider-for]').forEach((slider) => {
    slider.addEventListener('input', () => {
      const targetId = slider.getAttribute('data-slider-for');
      const target = document.getElementById(targetId);
      if (!target) return;
      target.value = slider.value;
      readStateFromForm();
      recalculateAndRender();
    });
  });

  document.getElementById('presetSelect').addEventListener('change', (e) => {
    const preset = SCENARIO_PRESETS[e.target.value];
    if (!preset) return;
    state.inputs = getPresetInputs(e.target.value);
    syncFormFromState();
    recalculateAndRender();
  });

  document.getElementById('resetBtn').addEventListener('click', () => {
    state.inputs = getPresetInputs('payroll');
    document.getElementById('presetSelect').value = 'payroll';
    syncFormFromState();
    recalculateAndRender();
  });

  document.getElementById('resetAssumptionsBtn').addEventListener('click', () => {
    state.assumptions = createDefaultAssumptions();
    syncFormFromState();
    recalculateAndRender();
  });

  document.getElementById('downloadPdfBtn').addEventListener('click', () => {
    if (state.latestResults) {
      downloadPdfReport(state.latestResults);
    }
  });
}
