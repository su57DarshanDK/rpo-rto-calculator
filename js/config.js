/**
 * Default, configurable planning assumptions for the RPO/RTO Calculator.
 * NOTE: These are realistic planning estimates in USD for architectural modeling
 * and are NOT live Azure or cloud provider billing rates.
 */

export const PRICING_DISCLAIMER =
  'Planning Assumptions Only: All cost figures use configurable USD estimates for architectural modeling and do NOT represent live Microsoft Azure or cloud provider billing prices.';

export const STORAGE_TIERS = {
  hot: {
    id: 'hot',
    label: 'Hot / Standard Backup Tier',
    ratePerGbMonth: 0.023,
    description: 'Frequent access, fastest restore readiness'
  },
  cool: {
    id: 'cool',
    label: 'Cool / Infrequent Access Tier',
    ratePerGbMonth: 0.015,
    description: 'Balanced cost for 30+ day backup retention'
  },
  archive: {
    id: 'archive',
    label: 'Archive / Cold Vault Tier',
    ratePerGbMonth: 0.004,
    description: 'Lowest storage cost for long-term compliance'
  }
};

export const REDUNDANCY_OPTIONS = {
  lrs: {
    id: 'lrs',
    label: 'LRS (Locally Redundant)',
    multiplier: 1.0,
    description: '3 copies within a single datacenter/zone'
  },
  zrs: {
    id: 'zrs',
    label: 'ZRS (Zone-Redundant)',
    multiplier: 1.25,
    description: 'Synchronous copies across 3 availability zones'
  },
  grs: {
    id: 'grs',
    label: 'GRS (Geo-Redundant)',
    multiplier: 2.0,
    description: 'Cross-region asynchronous replication'
  }
};

export const DR_STRATEGIES = {
  cold: {
    id: 'cold',
    label: 'Cold Backup & Restore',
    standbyMultiplier: 0.05,
    provisioningMinutes: 120,
    replicationLagMinutes: 15,
    description: 'Minimal standby footprint; provisions infra on failover'
  },
  pilot_light: {
    id: 'pilot_light',
    label: 'Pilot Light (Core DB Sync)',
    standbyMultiplier: 0.25,
    provisioningMinutes: 30,
    replicationLagMinutes: 5,
    description: 'Core database/state replicated; compute scales up on failover'
  },
  warm_standby: {
    id: 'warm_standby',
    label: 'Warm Standby (Scaled-Down)',
    standbyMultiplier: 0.5,
    provisioningMinutes: 10,
    replicationLagMinutes: 2,
    description: 'Reduced-capacity environment running continuously'
  },
  hot_active: {
    id: 'hot_active',
    label: 'Hot Active-Active (Multi-Region)',
    standbyMultiplier: 1.0,
    provisioningMinutes: 1,
    replicationLagMinutes: 0.25,
    description: 'Full-capacity secondary region ready for immediate cutover'
  }
};

export const DEFAULT_ASSUMPTIONS = {
  hotStorageRatePerGbMonth: STORAGE_TIERS.hot.ratePerGbMonth,
  coolStorageRatePerGbMonth: STORAGE_TIERS.cool.ratePerGbMonth,
  archiveStorageRatePerGbMonth: STORAGE_TIERS.archive.ratePerGbMonth,
  lrsMultiplier: REDUNDANCY_OPTIONS.lrs.multiplier,
  zrsMultiplier: REDUNDANCY_OPTIONS.zrs.multiplier,
  grsMultiplier: REDUNDANCY_OPTIONS.grs.multiplier,
  egressCostPerGb: 0.08,
  restoreOperationFeePerGb: 0.01,
  compressionRatio: 0.65,
  deduplicationRatio: 0.8,
  coldStandbyMultiplier: DR_STRATEGIES.cold.standbyMultiplier,
  pilotLightMultiplier: DR_STRATEGIES.pilot_light.standbyMultiplier,
  warmStandbyMultiplier: DR_STRATEGIES.warm_standby.standbyMultiplier,
  hotActiveMultiplier: DR_STRATEGIES.hot_active.standbyMultiplier
};

export function createDefaultAssumptions() {
  return { ...DEFAULT_ASSUMPTIONS };
}
