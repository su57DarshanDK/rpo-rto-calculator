/**
 * Theme-aware interactive Chart.js visualizations consuming calculateAll() results.
 * Gracefully handles environments where Chart.js CDN is unavailable.
 */

const chartInstances = {};

function destroyIfExists(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    delete chartInstances[key];
  }
}

function makeAreaGradient(canvas, topColor, bottomColor) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return topColor;
  const grad = ctx.createLinearGradient(0, 0, 0, 260);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  return grad;
}

function getThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  return {
    grid: styles.getPropertyValue('--chart-grid').trim() || 'rgba(148,163,184,0.2)',
    tick: styles.getPropertyValue('--chart-tick').trim() || '#475569',
    legend: styles.getPropertyValue('--chart-legend').trim() || '#1e293b',
    surface: styles.getPropertyValue('--bg-surface').trim() || '#ffffff'
  };
}

export function renderAllCharts(results) {
  if (typeof window === 'undefined' || !window.Chart) {
    return;
  }

  const Chart = window.Chart;
  const theme = getThemeColors();
  Chart.defaults.font.family = "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
  Chart.defaults.color = theme.tick;

  renderBackupTimelineChart(Chart, results, theme);
  renderRpoComparisonChart(Chart, results, theme);
  renderRtoTimelineChart(Chart, results, theme);
  renderCostBreakdownChart(Chart, results, theme);
  renderRpoTradeoffChart(Chart, results, theme);
  renderStorageGrowthChart(Chart, results, theme);

  // Cloud DR Analysis Workspace Charts (#calculators)
  renderCalcRpoComparison(Chart, results, theme);
  renderCalcRtoBreakdown(Chart, results, theme);
  renderCalcDataLossExposure(Chart, results, theme);
  renderCalcRecoveryCost(Chart, results, theme);
  renderCalcBackupFrequency(Chart, results, theme);
}

function build24HourPoints(intervalMinutes, yValue, maxPoints = 48) {
  const safeInterval = Math.max(1, Number(intervalMinutes) || 60);
  const stepHours = safeInterval / 60;
  const points = [];
  for (let h = 0; h <= 24 && points.length < maxPoints; h += stepHours) {
    points.push({ x: Number(h.toFixed(2)), y: yValue });
  }
  return points;
}

function renderBackupTimelineChart(Chart, results, theme) {
  const canvas = document.getElementById('backupTimelineChart');
  if (!canvas) return;
  destroyIfExists('backupTimeline');

  const configuredPoints = build24HourPoints(
    results.inputs.configuredBackupIntervalMinutes,
    2
  );
  const recommendedPoints = build24HourPoints(
    results.backupPlan.recommendedIntervalMinutes,
    1
  );

  chartInstances.backupTimeline = new Chart(canvas, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: `Configured (${results.inputs.configuredBackupIntervalMinutes} min)`,
          data: configuredPoints,
          backgroundColor: '#0f62fe',
          pointRadius: 5,
          pointHoverRadius: 7
        },
        {
          label: `Recommended Max (${results.backupPlan.recommendedIntervalMinutes} min)`,
          data: recommendedPoints,
          backgroundColor: '#10b981',
          pointRadius: 5,
          pointHoverRadius: 7
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.legend } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label} @ ${ctx.parsed.x.toFixed(2)}h`
          }
        }
      },
      scales: {
        x: {
          min: 0,
          max: 24,
          grid: { color: theme.grid },
          ticks: { color: theme.tick, stepSize: 4, callback: (v) => `${v}h` },
          title: { display: true, text: '24-Hour Window (Hours)', color: theme.tick }
        },
        y: {
          min: 0.5,
          max: 2.5,
          grid: { color: theme.grid },
          ticks: {
            color: theme.tick,
            stepSize: 1,
            callback: (v) => (v === 2 ? 'Configured' : v === 1 ? 'Recommended' : '')
          }
        }
      }
    }
  });
}

function renderRpoComparisonChart(Chart, results, theme) {
  const canvas = document.getElementById('rpoComparisonChart');
  if (!canvas) return;
  destroyIfExists('rpoComparison');

  const { rpo, inputs } = results;

  chartInstances.rpoComparison = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: ['Required RPO (Target)', 'Achievable RPO (Actual)'],
      datasets: [
        {
          label: 'Required RPO Target (min)',
          data: [rpo.requiredRpoMinutes, 0],
          backgroundColor: '#0f62fe',
          stack: 'rpo',
          borderRadius: 6
        },
        {
          label: 'Backup Interval (min)',
          data: [0, inputs.configuredBackupIntervalMinutes],
          backgroundColor: rpo.rpoMet ? '#10b981' : '#ef4444',
          stack: 'rpo',
          borderRadius: 6
        },
        {
          label: 'DR Replication Lag (min)',
          data: [0, rpo.replicationLagMinutes],
          backgroundColor: '#f59e0b',
          stack: 'rpo',
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.legend } }
      },
      scales: {
        x: { stacked: true, grid: { color: theme.grid }, ticks: { color: theme.tick } },
        y: {
          stacked: true,
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Minutes', color: theme.tick }
        }
      }
    }
  });
}

function renderRtoTimelineChart(Chart, results, theme) {
  const canvas = document.getElementById('rtoTimelineChart');
  if (!canvas) return;
  destroyIfExists('rtoTimeline');

  const { rto } = results;
  const p = rto.phases;

  chartInstances.rtoTimeline = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: [
        'Detection',
        'Provisioning',
        'Data Restore',
        'Verification',
        'Total Est. RTO',
        'Required RTO'
      ],
      datasets: [
        {
          label: 'Minutes',
          data: [
            Number(p.detectionMinutes.toFixed(1)),
            Number(p.provisioningMinutes.toFixed(1)),
            Number(p.dataRestoreMinutes.toFixed(1)),
            Number(p.verificationMinutes.toFixed(1)),
            Number(rto.estimatedRecoveryMinutes.toFixed(1)),
            Number(rto.requiredRtoMinutes.toFixed(1))
          ],
          backgroundColor: [
            '#64748b',
            '#0891b2',
            '#0f62fe',
            '#6366f1',
            rto.rtoMet ? '#10b981' : '#ef4444',
            '#334155'
          ],
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: { grid: { color: theme.grid }, ticks: { color: theme.tick } },
        y: {
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Minutes', color: theme.tick }
        }
      }
    }
  });
}

function renderCostBreakdownChart(Chart, results, theme) {
  const canvas = document.getElementById('costBreakdownChart');
  if (!canvas) return;
  destroyIfExists('costBreakdown');

  const { storage, drCost, rto, rpo } = results;
  const monthlyRecoveryOverhead =
    drCost.expectedMonthlyIncidents * drCost.restoreDataTransferCostPerIncident;
  const monthlyDowntimeAndLossRisk =
    drCost.expectedMonthlyIncidents *
    (rto.downtimeCostPerIncident + rpo.dataLossExposurePerIncident);

  chartInstances.costBreakdown = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: [
        'Backup Storage',
        'DR Standby Infrastructure',
        'Recovery & Egress Overhead',
        'Expected Downtime & Data Loss Risk'
      ],
      datasets: [
        {
          data: [
            Number(storage.monthlyStorageCost.toFixed(2)),
            Number(drCost.monthlyDrStandbyCost.toFixed(2)),
            Number(monthlyRecoveryOverhead.toFixed(2)),
            Number(monthlyDowntimeAndLossRisk.toFixed(2))
          ],
          backgroundColor: ['#0f62fe', '#0891b2', '#8b5cf6', '#f59e0b'],
          borderWidth: 2,
          borderColor: theme.surface
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.legend } },
        tooltip: {
          callbacks: {
            label: (ctx) =>
              `${ctx.label}: $${Number(ctx.raw).toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })}/mo`
          }
        }
      }
    }
  });
}

function renderRpoTradeoffChart(Chart, results, theme) {
  const canvas = document.getElementById('rpoTradeoffChart');
  if (!canvas) return;
  destroyIfExists('rpoTradeoff');

  const points = results.charts.rpoCurvePoints;

  chartInstances.rpoTradeoff = new Chart(canvas, {
    type: 'line',
    data: {
      labels: points.map((p) => p.label),
      datasets: [
        {
          label: 'Monthly Provisioned Cost ($)',
          data: points.map((p) => p.monthlyProvisionedCost),
          borderColor: '#1264e8',
          backgroundColor: makeAreaGradient(
            canvas,
            'rgba(18, 100, 232, 0.28)',
            'rgba(22, 184, 212, 0.02)'
          ),
          tension: 0.32,
          fill: true
        },
        {
          label: 'Expected Monthly Data-Loss Risk ($)',
          data: points.map((p) => p.expectedMonthlyDataLossRisk),
          borderColor: '#7657e8',
          backgroundColor: makeAreaGradient(
            canvas,
            'rgba(118, 87, 232, 0.24)',
            'rgba(118, 87, 232, 0.02)'
          ),
          tension: 0.32,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.legend } }
      },
      scales: {
        x: { grid: { color: theme.grid }, ticks: { color: theme.tick } },
        y: {
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'USD / Month', color: theme.tick }
        }
      }
    }
  });
}

function renderStorageGrowthChart(Chart, results, theme) {
  const canvas = document.getElementById('storageGrowthChart');
  if (!canvas) return;
  destroyIfExists('storageGrowth');

  const series = results.charts.storageGrowthSeries;

  chartInstances.storageGrowth = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: series.map((s) => s.label),
      datasets: [
        {
          label: 'Full Backups (GB)',
          data: series.map((s) => s.fullGb),
          backgroundColor: '#0f62fe',
          stack: 'storage'
        },
        {
          label: 'Incremental Backups (GB)',
          data: series.map((s) => s.incrementalGb),
          backgroundColor: '#38bdf8',
          stack: 'storage'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.legend } }
      },
      scales: {
        x: { stacked: true, grid: { color: theme.grid }, ticks: { color: theme.tick } },
        y: {
          stacked: true,
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Protected Storage (GB)', color: theme.tick }
        }
      }
    }
  });
}

/* =========================================================
   Cloud DR Analysis Workspace Charts (#calculators)
   ========================================================= */
function renderCalcRpoComparison(Chart, results, theme) {
  const canvas = document.getElementById('calcRpoComparisonChart');
  if (!canvas) return;
  destroyIfExists('calcRpoComparison');

  const { rpo, inputs } = results;
  chartInstances.calcRpoComparison = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: ['Required RPO (Target)', 'Achievable RPO (Actual)'],
      datasets: [
        {
          label: 'Required RPO Target (min)',
          data: [rpo.requiredRpoMinutes, 0],
          backgroundColor: '#0f62fe',
          stack: 'rpo',
          borderRadius: 6
        },
        {
          label: 'Backup Interval (min)',
          data: [0, inputs.configuredBackupIntervalMinutes],
          backgroundColor: rpo.rpoMet ? '#10b981' : '#ef4444',
          stack: 'rpo',
          borderRadius: 6
        },
        {
          label: 'DR Replication Lag (min)',
          data: [0, rpo.replicationLagMinutes],
          backgroundColor: '#f59e0b',
          stack: 'rpo',
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: theme.legend } } },
      scales: {
        x: { stacked: true, grid: { color: theme.grid }, ticks: { color: theme.tick } },
        y: {
          stacked: true,
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Minutes', color: theme.tick }
        }
      }
    }
  });
}

function renderCalcRtoBreakdown(Chart, results, theme) {
  const canvas = document.getElementById('calcRtoBreakdownChart');
  if (!canvas) return;
  destroyIfExists('calcRtoBreakdown');

  const { rto } = results;
  const p = rto.phases;

  chartInstances.calcRtoBreakdown = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: [
        '1. Detection',
        '2. Provisioning',
        '3. Data Restore',
        '4. Validation',
        'Total Est. Recovery',
        'Required RTO (SLA)'
      ],
      datasets: [
        {
          label: 'Minutes',
          data: [
            Number(p.detectionMinutes.toFixed(1)),
            Number(p.provisioningMinutes.toFixed(1)),
            Number(p.dataRestoreMinutes.toFixed(1)),
            Number(p.verificationMinutes.toFixed(1)),
            Number(rto.estimatedRecoveryMinutes.toFixed(1)),
            Number(rto.requiredRtoMinutes.toFixed(1))
          ],
          backgroundColor: [
            '#64748b',
            '#0891b2',
            '#0f62fe',
            '#6366f1',
            rto.rtoMet ? '#10b981' : '#ef4444',
            '#334155'
          ],
          borderRadius: 6
        }
      ]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Duration (Minutes)', color: theme.tick }
        },
        y: { grid: { color: theme.grid }, ticks: { color: theme.tick } }
      }
    }
  });
}

function renderCalcDataLossExposure(Chart, results, theme) {
  const canvas = document.getElementById('calcDataLossExposureChart');
  if (!canvas) return;
  destroyIfExists('calcDataLossExposure');

  const intervals = [5, 15, 30, 45, 60, 120, 240];
  const lag = results.rpo.replicationLagMinutes;
  const hourlyGb = results.rpo.hourlyChangeGb;
  const costPerGb = results.inputs.dataLossCostPerGb;

  const dataRiskGb = intervals.map((m) => Number((hourlyGb * ((m + lag) / 60)).toFixed(2)));
  const exposureUsd = intervals.map((m) =>
    Number((hourlyGb * ((m + lag) / 60) * costPerGb).toFixed(2))
  );

  chartInstances.calcDataLossExposure = new Chart(canvas, {
    type: 'line',
    data: {
      labels: intervals.map((m) => `${m}m`),
      datasets: [
        {
          label: 'Financial Exposure ($)',
          data: exposureUsd,
          borderColor: '#f59e0b',
          backgroundColor: makeAreaGradient(
            canvas,
            'rgba(245, 158, 11, 0.28)',
            'rgba(245, 158, 11, 0.02)'
          ),
          yAxisID: 'yUsd',
          tension: 0.32,
          fill: true
        },
        {
          label: 'Data at Risk (GB)',
          data: dataRiskGb,
          borderColor: '#16b8d4',
          backgroundColor: 'rgba(22, 184, 212, 0.1)',
          yAxisID: 'yGb',
          tension: 0.32,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: theme.legend } } },
      scales: {
        x: {
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Backup Interval (Minutes)', color: theme.tick }
        },
        yUsd: {
          type: 'linear',
          position: 'left',
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Exposure ($)', color: theme.tick }
        },
        yGb: {
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          grid: { drawOnChartArea: false },
          ticks: { color: theme.tick },
          title: { display: true, text: 'Data at Risk (GB)', color: theme.tick }
        }
      }
    }
  });
}

function renderCalcRecoveryCost(Chart, results, theme) {
  const canvas = document.getElementById('calcRecoveryCostChart');
  if (!canvas) return;
  destroyIfExists('calcRecoveryCost');

  const { rto, rpo, drCost } = results;

  chartInstances.calcRecoveryCost = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: [
        'Downtime Cost',
        'Data Loss Exposure',
        'Restore & Egress Fee',
        'Total Single Incident'
      ],
      datasets: [
        {
          label: 'USD ($)',
          data: [
            Number(rto.downtimeCostPerIncident.toFixed(2)),
            Number(rpo.dataLossExposurePerIncident.toFixed(2)),
            Number(drCost.restoreDataTransferCostPerIncident.toFixed(2)),
            Number(drCost.totalSingleIncidentCost.toFixed(2))
          ],
          backgroundColor: ['#ef4444', '#f59e0b', '#0891b2', '#0f62fe'],
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) =>
              `$${Number(ctx.raw).toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
              })}`
          }
        }
      },
      scales: {
        x: { grid: { color: theme.grid }, ticks: { color: theme.tick } },
        y: {
          beginAtZero: true,
          grid: { color: theme.grid },
          ticks: { color: theme.tick },
          title: { display: true, text: 'USD ($)', color: theme.tick }
        }
      }
    }
  });
}

function renderCalcBackupFrequency(Chart, results, theme) {
  const canvas = document.getElementById('calcBackupFrequencyChart');
  if (!canvas) return;
  destroyIfExists('calcBackupFrequency');

  const configuredPoints = build24HourPoints(
    results.inputs.configuredBackupIntervalMinutes,
    2
  );
  const recommendedPoints = build24HourPoints(
    results.backupPlan.recommendedIntervalMinutes,
    1
  );

  chartInstances.calcBackupFrequency = new Chart(canvas, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: `Configured (${results.inputs.configuredBackupIntervalMinutes} min)`,
          data: configuredPoints,
          backgroundColor: '#0f62fe',
          pointRadius: 5,
          pointHoverRadius: 7
        },
        {
          label: `Recommended Max (${results.backupPlan.recommendedIntervalMinutes} min)`,
          data: recommendedPoints,
          backgroundColor: '#10b981',
          pointRadius: 5,
          pointHoverRadius: 7
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: theme.legend } },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label} @ ${ctx.parsed.x.toFixed(2)}h`
          }
        }
      },
      scales: {
        x: {
          min: 0,
          max: 24,
          grid: { color: theme.grid },
          ticks: { color: theme.tick, stepSize: 2, callback: (v) => `${v}h` },
          title: { display: true, text: '24-Hour Window (Hours)', color: theme.tick }
        },
        y: {
          min: 0.5,
          max: 2.5,
          grid: { color: theme.grid },
          ticks: {
            color: theme.tick,
            stepSize: 1,
            callback: (v) => (v === 2 ? 'Configured' : v === 1 ? 'Recommended' : '')
          }
        }
      }
    }
  });
}
