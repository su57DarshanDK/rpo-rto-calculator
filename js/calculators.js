/**
 * Pure, modular calculation engine for RPO, RTO, Backup Frequency,
 * Backup Storage Cost, and Disaster Recovery Cost.
 * Zero DOM dependencies — runs identically in browser ES modules and Node.js.
 */

import {
  DEFAULT_ASSUMPTIONS,
  DR_STRATEGIES,
  REDUNDANCY_OPTIONS,
  STORAGE_TIERS
} from './config.js';

const NUMERIC_RULES = {
  requiredRpoMinutes: { label: 'Required RPO (min)', min: 1, max: 43200, allowZero: false },
  configuredBackupIntervalMinutes: {
    label: 'Backup Interval (min)',
    min: 0.25,
    max: 43200,
    allowZero: false
  },
  requiredRtoMinutes: { label: 'Required RTO (min)', min: 1, max: 43200, allowZero: false },
  dataSizeGb: { label: 'Dataset Size (GB)', min: 0, max: 10000000, allowZero: true },
  dailyChangeRatePercent: {
    label: 'Daily Change Rate (%)',
    min: 0,
    max: 100,
    allowZero: true
  },
  transactionsPerHour: {
    label: 'Transactions / Hour',
    min: 0,
    max: 100000000,
    allowZero: true
  },
  dataLossCostPerGb: { label: 'Data Loss Cost ($/GB)', min: 0, max: 1000000, allowZero: true },
  downtimeCostPerHour: { label: 'Downtime Cost ($/hr)', min: 0, max: 10000000, allowZero: true },
  primaryInfraMonthlyCost: {
    label: 'Primary Infra Cost ($/mo)',
    min: 0,
    max: 10000000,
    allowZero: true
  },
  restoreThroughputMbps: {
    label: 'Restore Throughput (Mbps)',
    min: 1,
    max: 1000000,
    allowZero: false
  },
  detectionMinutes: { label: 'Detection Time (min)', min: 0, max: 10080, allowZero: true },
  verificationMinutes: { label: 'Verification Time (min)', min: 0, max: 10080, allowZero: true },
  retentionDays: { label: 'Retention Period (days)', min: 1, max: 3650, allowZero: false },
  fullBackupFrequencyDays: {
    label: 'Full Backup Cadence (days)',
    min: 1,
    max: 365,
    allowZero: false
  },
  estimatedIncidentsPerYear: {
    label: 'Estimated Incidents / Year',
    min: 0,
    max: 365,
    allowZero: true
  }
};

const ASSUMPTION_RULES = {
  hotStorageRatePerGbMonth: { min: 0, max: 10 },
  coolStorageRatePerGbMonth: { min: 0, max: 10 },
  archiveStorageRatePerGbMonth: { min: 0, max: 10 },
  lrsMultiplier: { min: 0.1, max: 10 },
  zrsMultiplier: { min: 0.1, max: 10 },
  grsMultiplier: { min: 0.1, max: 10 },
  egressCostPerGb: { min: 0, max: 10 },
  restoreOperationFeePerGb: { min: 0, max: 10 },
  compressionRatio: { min: 0.05, max: 1 },
  deduplicationRatio: { min: 0.05, max: 1 },
  coldStandbyMultiplier: { min: 0, max: 5 },
  pilotLightMultiplier: { min: 0, max: 5 },
  warmStandbyMultiplier: { min: 0, max: 5 },
  hotActiveMultiplier: { min: 0, max: 5 }
};

function toFiniteNumber(value) {
  if (value === '' || value === null || value === undefined) return NaN;
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Validates and sanitizes scenario inputs and pricing assumptions.
 */
export function validateInputs(rawInputs = {}, rawAssumptions = {}) {
  const errors = {};
  const warnings = [];
  const sanitized = {};

  sanitized.workloadName =
    typeof rawInputs.workloadName === 'string' && rawInputs.workloadName.trim()
      ? rawInputs.workloadName.trim()
      : 'Unnamed Workload';

  for (const [key, rule] of Object.entries(NUMERIC_RULES)) {
    const val = toFiniteNumber(rawInputs[key]);
    if (Number.isNaN(val)) {
      errors[key] = `${rule.label} is required and must be a valid number.`;
      sanitized[key] = rule.min;
      continue;
    }
    if (val < 0) {
      errors[key] = `${rule.label} cannot be negative.`;
      sanitized[key] = rule.min;
      continue;
    }
    if (!rule.allowZero && val === 0) {
      errors[key] = `${rule.label} must be greater than zero (min ${rule.min}).`;
      sanitized[key] = rule.min;
      continue;
    }
    if (val < rule.min || val > rule.max) {
      errors[key] = `${rule.label} must be between ${rule.min} and ${rule.max}.`;
      sanitized[key] = Math.min(rule.max, Math.max(rule.min, val));
      continue;
    }
    sanitized[key] = val;
  }

  sanitized.storageTier = STORAGE_TIERS[rawInputs.storageTier] ? rawInputs.storageTier : 'cool';
  sanitized.redundancy = REDUNDANCY_OPTIONS[rawInputs.redundancy] ? rawInputs.redundancy : 'grs';
  sanitized.drStrategy = DR_STRATEGIES[rawInputs.drStrategy]
    ? rawInputs.drStrategy
    : 'pilot_light';

  if (sanitized.fullBackupFrequencyDays > sanitized.retentionDays) {
    warnings.push(
      'Full backup cadence exceeds retention period; at least 1 full backup is retained.'
    );
  }

  const assumptions = { ...DEFAULT_ASSUMPTIONS };
  for (const [key, rule] of Object.entries(ASSUMPTION_RULES)) {
    if (rawAssumptions[key] === undefined) continue;
    const val = toFiniteNumber(rawAssumptions[key]);
    if (Number.isNaN(val) || val < rule.min || val > rule.max) {
      errors[`assumption_${key}`] = `Assumption ${key} must be between ${rule.min} and ${rule.max}.`;
    } else {
      assumptions[key] = val;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    warnings,
    sanitized,
    assumptions
  };
}

function getStorageRate(tier, assumptions) {
  if (tier === 'hot') return assumptions.hotStorageRatePerGbMonth;
  if (tier === 'archive') return assumptions.archiveStorageRatePerGbMonth;
  return assumptions.coolStorageRatePerGbMonth;
}

function getRedundancyMultiplier(redundancy, assumptions) {
  if (redundancy === 'lrs') return assumptions.lrsMultiplier;
  if (redundancy === 'zrs') return assumptions.zrsMultiplier;
  return assumptions.grsMultiplier;
}

function getDrStandbyMultiplier(strategy, assumptions) {
  if (strategy === 'cold') return assumptions.coldStandbyMultiplier;
  if (strategy === 'warm_standby') return assumptions.warmStandbyMultiplier;
  if (strategy === 'hot_active') return assumptions.hotActiveMultiplier;
  return assumptions.pilotLightMultiplier;
}

/**
 * Formats minutes into a human-readable duration string.
 */
export function formatDuration(minutes) {
  if (!Number.isFinite(minutes) || minutes < 0) return '0 min';
  if (minutes < 1) return `${(minutes * 60).toFixed(0)} sec`;
  if (minutes < 60) return `${minutes.toFixed(1).replace(/\.0$/, '')} min`;
  const hours = minutes / 60;
  if (hours < 24) return `${hours.toFixed(2).replace(/\.00$/, '')} hr`;
  const days = hours / 24;
  return `${days.toFixed(1).replace(/\.0$/, '')} days`;
}

/**
 * Classifies backup frequency tier from a target interval in minutes.
 */
export function classifyBackupFrequency(intervalMinutes) {
  if (intervalMinutes <= 5) {
    return {
      tier: 'Continuous / Log Shipping',
      scheduleLabel: `Every ${formatDuration(intervalMinutes)} (Transaction Log / CDP)`
    };
  }
  if (intervalMinutes <= 60) {
    return {
      tier: 'High-Frequency Incremental',
      scheduleLabel: `Every ${formatDuration(intervalMinutes)} (Incremental / Snapshot)`
    };
  }
  if (intervalMinutes <= 360) {
    return {
      tier: 'Intra-Day Incremental',
      scheduleLabel: `Every ${formatDuration(intervalMinutes)} (Scheduled Incremental)`
    };
  }
  if (intervalMinutes <= 1440) {
    return {
      tier: 'Daily Scheduled',
      scheduleLabel: `Every ${formatDuration(intervalMinutes)} (Daily Incremental)`
    };
  }
  return {
    tier: 'Multi-Day Scheduled',
    scheduleLabel: `Every ${formatDuration(intervalMinutes)}`
  };
}

/**
 * Runs all RPO, RTO, Backup Frequency, Storage Cost, and DR Cost calculations.
 * Returns structured results plus explicit formulas & substituted values.
 */
export function calculateAll(rawInputs, rawAssumptions = DEFAULT_ASSUMPTIONS) {
  const validation = validateInputs(rawInputs, rawAssumptions);
  const input = validation.sanitized;
  const assumptions = validation.assumptions;

  const drConfig = DR_STRATEGIES[input.drStrategy];
  const storageConfig = STORAGE_TIERS[input.storageTier];
  const redundancyConfig = REDUNDANCY_OPTIONS[input.redundancy];

  // 1. RPO Calculations
  const requiredRpoMinutes = input.requiredRpoMinutes;
  const replicationLagMinutes = drConfig.replicationLagMinutes;
  const achievableRpoMinutes = input.configuredBackupIntervalMinutes + replicationLagMinutes;
  const rpoMet = achievableRpoMinutes <= requiredRpoMinutes;
  const rpoGapMinutes = Math.max(0, achievableRpoMinutes - requiredRpoMinutes);

  const dailyChangeGb = input.dataSizeGb * (input.dailyChangeRatePercent / 100);
  const hourlyChangeGb = dailyChangeGb / 24;
  const dataAtRiskGb = hourlyChangeGb * (achievableRpoMinutes / 60);
  const transactionsAtRisk = input.transactionsPerHour * (achievableRpoMinutes / 60);
  const dataLossExposurePerIncident = dataAtRiskGb * input.dataLossCostPerGb;

  // 2. RTO Calculations
  const requiredRtoMinutes = input.requiredRtoMinutes;
  const provisioningMinutes = drConfig.provisioningMinutes;
  // Throughput in Mbps -> GB/min: (Mbps * 60 sec) / (8 bits/byte * 1000 MB/GB)
  const restoreThroughputGbPerMin = (input.restoreThroughputMbps * 60) / 8000;
  const dataRestoreMinutes =
    input.dataSizeGb > 0 ? input.dataSizeGb / restoreThroughputGbPerMin : 0;
  const estimatedRecoveryMinutes =
    input.detectionMinutes + provisioningMinutes + dataRestoreMinutes + input.verificationMinutes;
  const rtoMet = estimatedRecoveryMinutes <= requiredRtoMinutes;
  const rtoGapMinutes = Math.max(0, estimatedRecoveryMinutes - requiredRtoMinutes);
  const downtimeCostPerIncident = (estimatedRecoveryMinutes / 60) * input.downtimeCostPerHour;

  // 3. Backup Frequency Planner
  const rawRecommendedInterval = requiredRpoMinutes - replicationLagMinutes;
  const rpoTighterThanReplication = rawRecommendedInterval < 1;
  const recommendedIntervalMinutes = Math.max(1, rawRecommendedInterval);
  const recommendedFrequency = classifyBackupFrequency(recommendedIntervalMinutes);
  const configuredFrequency = classifyBackupFrequency(input.configuredBackupIntervalMinutes);
  const backupsPerDay = 1440 / input.configuredBackupIntervalMinutes;
  const totalRetentionPoints = Math.round(backupsPerDay * input.retentionDays);
  const fullBackupsInRetention = Math.max(
    1,
    Math.ceil(input.retentionDays / input.fullBackupFrequencyDays)
  );

  // 4. Backup Storage Cost Estimator
  const effectiveCompressionFactor = assumptions.compressionRatio * assumptions.deduplicationRatio;
  const compressedFullSizeGb = input.dataSizeGb * effectiveCompressionFactor;
  const totalFullStorageGb = compressedFullSizeGb * fullBackupsInRetention;
  const totalIncrementalStorageGb = dailyChangeGb * input.retentionDays * effectiveCompressionFactor;
  const totalProtectedStorageGb = totalFullStorageGb + totalIncrementalStorageGb;

  const baseStorageRate = getStorageRate(input.storageTier, assumptions);
  const redundancyMultiplier = getRedundancyMultiplier(input.redundancy, assumptions);
  const monthlyStorageCost = totalProtectedStorageGb * baseStorageRate * redundancyMultiplier;

  // 5. Disaster Recovery Cost Estimator
  const drStandbyMultiplier = getDrStandbyMultiplier(input.drStrategy, assumptions);
  const monthlyDrStandbyCost = input.primaryInfraMonthlyCost * drStandbyMultiplier;
  const restoreDataTransferCostPerIncident =
    input.dataSizeGb * (assumptions.egressCostPerGb + assumptions.restoreOperationFeePerGb);
  const expectedMonthlyIncidents = input.estimatedIncidentsPerYear / 12;
  const totalSingleIncidentCost =
    downtimeCostPerIncident + dataLossExposurePerIncident + restoreDataTransferCostPerIncident;
  const expectedMonthlyIncidentCost = expectedMonthlyIncidents * totalSingleIncidentCost;

  const totalMonthlyProvisionedCost = monthlyStorageCost + monthlyDrStandbyCost;
  const totalMonthlyRiskAdjustedCost = totalMonthlyProvisionedCost + expectedMonthlyIncidentCost;

  // 6. Trade-off sensitivity curve across common RPO targets (for Chart.js)
  const rpoCurvePoints = [5, 15, 30, 60, 120, 240, 480, 1440].map((targetMin) => {
    const pointDataAtRiskGb = hourlyChangeGb * (targetMin / 60);
    const pointRiskCostPerIncident = pointDataAtRiskGb * input.dataLossCostPerGb;
    const pointExpectedMonthlyRisk = expectedMonthlyIncidents * pointRiskCostPerIncident;
    const snapshotsPerDay = 1440 / Math.max(1, targetMin);
    const frequencyOverheadFactor = 1 + Math.min(0.45, (snapshotsPerDay / 288) * 0.25);
    const pointStorageCost = monthlyStorageCost * frequencyOverheadFactor;
    return {
      rpoMinutes: targetMin,
      label: formatDuration(targetMin),
      monthlyProvisionedCost: Number((pointStorageCost + monthlyDrStandbyCost).toFixed(2)),
      expectedMonthlyDataLossRisk: Number(pointExpectedMonthlyRisk.toFixed(2))
    };
  });

  // 7. Storage growth across retention window (for Chart.js)
  const growthSteps = 6;
  const storageGrowthSeries = Array.from({ length: growthSteps + 1 }, (_, idx) => {
    const day = Math.round((input.retentionDays / growthSteps) * idx);
    const fullCount =
      day === 0 ? 1 : Math.max(1, Math.ceil(day / input.fullBackupFrequencyDays));
    const fullGb = compressedFullSizeGb * fullCount;
    const incGb = dailyChangeGb * day * effectiveCompressionFactor;
    return {
      day,
      label: `Day ${day}`,
      fullGb: Number(fullGb.toFixed(2)),
      incrementalGb: Number(incGb.toFixed(2)),
      totalGb: Number((fullGb + incGb).toFixed(2))
    };
  });

  // 8. Transparent Formulas & Substitutions
  const formulas = [
    {
      id: 'achievable_rpo',
      category: 'RPO',
      label: 'Achievable RPO',
      formula: 'Backup Interval + DR Replication Lag',
      substitution: `${input.configuredBackupIntervalMinutes} min + ${replicationLagMinutes} min = ${achievableRpoMinutes.toFixed(2)} min`,
      result: formatDuration(achievableRpoMinutes)
    },
    {
      id: 'data_at_risk',
      category: 'RPO',
      label: 'Data at Risk per Incident',
      formula: '(Dataset Size × Daily Change % / 24) × (Achievable RPO / 60)',
      substitution: `(${input.dataSizeGb} × ${input.dailyChangeRatePercent}% / 24) × (${achievableRpoMinutes.toFixed(2)} / 60) = ${dataAtRiskGb.toFixed(2)} GB`,
      result: `${dataAtRiskGb.toFixed(2)} GB`
    },
    {
      id: 'data_loss_exposure',
      category: 'RPO',
      label: 'Data Loss Financial Exposure',
      formula: 'Data at Risk (GB) × Data Loss Cost ($/GB)',
      substitution: `${dataAtRiskGb.toFixed(2)} GB × $${input.dataLossCostPerGb} = $${dataLossExposurePerIncident.toFixed(2)}`,
      result: `$${dataLossExposurePerIncident.toFixed(2)}`
    },
    {
      id: 'estimated_rto',
      category: 'RTO',
      label: 'Estimated Recovery Time (RTO)',
      formula: 'Detection + Provisioning + (Dataset GB / Throughput GB/min) + Verification',
      substitution: `${input.detectionMinutes} + ${provisioningMinutes} + (${input.dataSizeGb} / ${restoreThroughputGbPerMin.toFixed(2)}) + ${input.verificationMinutes} = ${estimatedRecoveryMinutes.toFixed(1)} min`,
      result: formatDuration(estimatedRecoveryMinutes)
    },
    {
      id: 'downtime_cost',
      category: 'RTO',
      label: 'Downtime Cost per Incident',
      formula: '(Estimated Recovery Time / 60) × Downtime Cost ($/hr)',
      substitution: `(${estimatedRecoveryMinutes.toFixed(1)} / 60) × $${input.downtimeCostPerHour} = $${downtimeCostPerIncident.toFixed(2)}`,
      result: `$${downtimeCostPerIncident.toFixed(2)}`
    },
    {
      id: 'recommended_backup_freq',
      category: 'Backup Planner',
      label: 'Recommended Max Backup Interval',
      formula: 'max(1, Required RPO − DR Replication Lag)',
      substitution: `max(1, ${requiredRpoMinutes} − ${replicationLagMinutes}) = ${recommendedIntervalMinutes.toFixed(1)} min`,
      result: recommendedFrequency.scheduleLabel
    },
    {
      id: 'protected_storage',
      category: 'Backup Storage',
      label: 'Total Protected Backup Storage',
      formula: '(Dataset × Comp × Dedup × Full Copies) + (Daily Change × Retention Days × Comp × Dedup)',
      substitution: `(${input.dataSizeGb} × ${assumptions.compressionRatio} × ${assumptions.deduplicationRatio} × ${fullBackupsInRetention}) + (${dailyChangeGb.toFixed(1)} × ${input.retentionDays} × ${effectiveCompressionFactor.toFixed(2)}) = ${totalProtectedStorageGb.toFixed(1)} GB`,
      result: `${totalProtectedStorageGb.toFixed(1)} GB`
    },
    {
      id: 'monthly_storage_cost',
      category: 'Backup Storage',
      label: 'Monthly Backup Storage Cost',
      formula: 'Total Protected Storage (GB) × Tier Rate ($/GB-mo) × Redundancy Multiplier',
      substitution: `${totalProtectedStorageGb.toFixed(1)} GB × $${baseStorageRate} × ${redundancyMultiplier}x = $${monthlyStorageCost.toFixed(2)}/mo`,
      result: `$${monthlyStorageCost.toFixed(2)}/mo`
    },
    {
      id: 'monthly_dr_standby',
      category: 'Disaster Recovery',
      label: 'Monthly DR Standby Cost',
      formula: 'Primary Infra Monthly Cost × DR Strategy Multiplier',
      substitution: `$${input.primaryInfraMonthlyCost} × ${drStandbyMultiplier} (${drConfig.label}) = $${monthlyDrStandbyCost.toFixed(2)}/mo`,
      result: `$${monthlyDrStandbyCost.toFixed(2)}/mo`
    },
    {
      id: 'restore_egress_cost',
      category: 'Disaster Recovery',
      label: 'Restore & Egress Cost per Failover',
      formula: 'Dataset Size (GB) × (Egress $/GB + Restore Op $/GB)',
      substitution: `${input.dataSizeGb} GB × ($${assumptions.egressCostPerGb} + $${assumptions.restoreOperationFeePerGb}) = $${restoreDataTransferCostPerIncident.toFixed(2)}`,
      result: `$${restoreDataTransferCostPerIncident.toFixed(2)}`
    },
    {
      id: 'total_risk_adjusted_cost',
      category: 'Disaster Recovery',
      label: 'Total Monthly Risk-Adjusted DR Cost',
      formula: 'Monthly Storage + Monthly DR Standby + (Incidents/Yr ÷ 12 × Single Incident Cost)',
      substitution: `$${monthlyStorageCost.toFixed(2)} + $${monthlyDrStandbyCost.toFixed(2)} + (${expectedMonthlyIncidents.toFixed(2)} × $${totalSingleIncidentCost.toFixed(2)}) = $${totalMonthlyRiskAdjustedCost.toFixed(2)}/mo`,
      result: `$${totalMonthlyRiskAdjustedCost.toFixed(2)}/mo`
    }
  ];

  return {
    validation,
    inputs: input,
    assumptions,
    metadata: {
      drStrategyLabel: drConfig.label,
      storageTierLabel: storageConfig.label,
      redundancyLabel: redundancyConfig.label
    },
    rpo: {
      requiredRpoMinutes,
      achievableRpoMinutes,
      replicationLagMinutes,
      rpoMet,
      rpoGapMinutes,
      dailyChangeGb,
      hourlyChangeGb,
      dataAtRiskGb,
      transactionsAtRisk,
      dataLossExposurePerIncident
    },
    rto: {
      requiredRtoMinutes,
      estimatedRecoveryMinutes,
      rtoMet,
      rtoGapMinutes,
      phases: {
        detectionMinutes: input.detectionMinutes,
        provisioningMinutes,
        dataRestoreMinutes,
        verificationMinutes: input.verificationMinutes
      },
      restoreThroughputGbPerMin,
      downtimeCostPerIncident
    },
    backupPlan: {
      recommendedIntervalMinutes,
      recommendedTier: recommendedFrequency.tier,
      recommendedScheduleLabel: recommendedFrequency.scheduleLabel,
      configuredScheduleLabel: configuredFrequency.scheduleLabel,
      rpoTighterThanReplication,
      backupsPerDay,
      totalRetentionPoints,
      fullBackupsInRetention
    },
    storage: {
      effectiveCompressionFactor,
      compressedFullSizeGb,
      totalFullStorageGb,
      totalIncrementalStorageGb,
      totalProtectedStorageGb,
      baseStorageRate,
      redundancyMultiplier,
      monthlyStorageCost
    },
    drCost: {
      drStandbyMultiplier,
      monthlyDrStandbyCost,
      restoreDataTransferCostPerIncident,
      expectedMonthlyIncidents,
      totalSingleIncidentCost,
      expectedMonthlyIncidentCost,
      totalMonthlyProvisionedCost,
      totalMonthlyRiskAdjustedCost
    },
    charts: {
      rpoCurvePoints,
      storageGrowthSeries
    },
    formulas
  };
}
