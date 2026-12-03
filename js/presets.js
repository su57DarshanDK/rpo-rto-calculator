/**
 * Predefined workload scenarios.
 * Payroll System is the default scenario with a Required RPO of 1 hour (60 minutes).
 */

export const SCENARIO_PRESETS = {
  payroll: {
    id: 'payroll',
    name: 'Payroll System (Default)',
    badge: 'Default Scenario',
    description:
      'Enterprise payroll & tax disbursement platform requiring a strict 1-hour RPO and 4-hour RTO to protect employee pay cycles and regulatory compliance.',
    inputs: {
      workloadName: 'Payroll System',
      requiredRpoMinutes: 60,
      configuredBackupIntervalMinutes: 45,
      requiredRtoMinutes: 240,
      dataSizeGb: 500,
      dailyChangeRatePercent: 8,
      transactionsPerHour: 12000,
      dataLossCostPerGb: 450,
      downtimeCostPerHour: 8500,
      primaryInfraMonthlyCost: 4200,
      restoreThroughputMbps: 500,
      detectionMinutes: 10,
      verificationMinutes: 20,
      retentionDays: 30,
      fullBackupFrequencyDays: 7,
      storageTier: 'cool',
      redundancy: 'grs',
      drStrategy: 'pilot_light',
      estimatedIncidentsPerYear: 2
    }
  },
  ecommerce: {
    id: 'ecommerce',
    name: 'E-Commerce Checkout',
    badge: 'High Throughput',
    description:
      'Customer-facing order processing system with 15-minute RPO and 1-hour RTO to minimize lost orders and revenue.',
    inputs: {
      workloadName: 'E-Commerce Checkout',
      requiredRpoMinutes: 15,
      configuredBackupIntervalMinutes: 10,
      requiredRtoMinutes: 60,
      dataSizeGb: 1200,
      dailyChangeRatePercent: 12,
      transactionsPerHour: 45000,
      dataLossCostPerGb: 900,
      downtimeCostPerHour: 24000,
      primaryInfraMonthlyCost: 9500,
      restoreThroughputMbps: 1000,
      detectionMinutes: 5,
      verificationMinutes: 10,
      retentionDays: 30,
      fullBackupFrequencyDays: 7,
      storageTier: 'hot',
      redundancy: 'grs',
      drStrategy: 'warm_standby',
      estimatedIncidentsPerYear: 3
    }
  },
  healthcare: {
    id: 'healthcare',
    name: 'Healthcare EHR Core',
    badge: 'Mission Critical',
    description:
      'Electronic Health Records system demanding near-zero data loss (5-minute RPO) and rapid 30-minute failover.',
    inputs: {
      workloadName: 'Healthcare EHR Core',
      requiredRpoMinutes: 5,
      configuredBackupIntervalMinutes: 4,
      requiredRtoMinutes: 30,
      dataSizeGb: 2500,
      dailyChangeRatePercent: 6,
      transactionsPerHour: 18000,
      dataLossCostPerGb: 1500,
      downtimeCostPerHour: 35000,
      primaryInfraMonthlyCost: 14000,
      restoreThroughputMbps: 2000,
      detectionMinutes: 2,
      verificationMinutes: 5,
      retentionDays: 90,
      fullBackupFrequencyDays: 7,
      storageTier: 'hot',
      redundancy: 'grs',
      drStrategy: 'hot_active',
      estimatedIncidentsPerYear: 1
    }
  },
  internal_wiki: {
    id: 'internal_wiki',
    name: 'Internal Knowledge Base',
    badge: 'Standard Tier',
    description:
      'Internal documentation portal with 24-hour RPO and 8-hour RTO, optimized for low-cost cold backup.',
    inputs: {
      workloadName: 'Internal Knowledge Base',
      requiredRpoMinutes: 1440,
      configuredBackupIntervalMinutes: 720,
      requiredRtoMinutes: 480,
      dataSizeGb: 150,
      dailyChangeRatePercent: 2,
      transactionsPerHour: 800,
      dataLossCostPerGb: 75,
      downtimeCostPerHour: 650,
      primaryInfraMonthlyCost: 900,
      restoreThroughputMbps: 250,
      detectionMinutes: 30,
      verificationMinutes: 30,
      retentionDays: 30,
      fullBackupFrequencyDays: 7,
      storageTier: 'archive',
      redundancy: 'lrs',
      drStrategy: 'cold',
      estimatedIncidentsPerYear: 1
    }
  }
};

export function getPresetInputs(presetId = 'payroll') {
  const preset = SCENARIO_PRESETS[presetId] || SCENARIO_PRESETS.payroll;
  return { ...preset.inputs };
}
