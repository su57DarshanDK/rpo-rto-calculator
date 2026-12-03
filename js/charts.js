/**
 * Enterprise-grade, theme-aware Chart.js visualizations consuming calculateAll() results.
 * Preserves all 11 charts, uses only actual calculation outputs, and adapts to Light/Dark themes.
 */

const chartInstances = {};

function destroyIfExists(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    delete chartInstances[key];
  }
}

function isReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function makeLinearGradient(canvas, colorStart, colorEnd, horizontal = false) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return colorStart;
  const grad = horizontal
    ? ctx.createLinearGradient(0, 0, canvas.width || 420, 0)
    : ctx.createLinearGradient(0, 0, 0, canvas.height || 260);
  grad.addColorStop(0, colorStart);
  grad.addColorStop(1, colorEnd);
  return grad;
}

function getThemeColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const styles = getComputedStyle(document.documentElement);
  return {
    isDark,
    grid: styles.getPropertyValue('--chart-grid').trim() || 'rgba(148,163,184,0.18)',
    tick: styles.getPropertyValue('--chart-tick').trim() || '#475569',
    legend: styles.getPropertyValue('--chart-legend').trim() || '#1e293b',
    surface: styles.getPropertyValue('--bg-surface').trim() || '#ffffff',
    tooltipBg: isDark ? 'rgba(7, 20, 38, 0.94)' : 'rgba(11, 23, 48, 0.94)',
    tooltipBorder: isDark ? 'rgba(0, 212, 255, 0.35)' : 'rgba(22, 119, 255, 0.35)'
  };
}

function getBaseOptions(theme) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: isReducedMotion()
      ? false
      : {
          duration: 600,
          easing: 'easeOutQuart'
        },
    interaction: {
      mode: 'index',
      intersect: false
    },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          color: theme.legend,
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 8,
          padding: 14,
          font: { size: 11.5, weight: '500' }
        }
      },
      tooltip: {
        backgroundColor: theme.tooltipBg,
        titleColor: '#f5f8ff',
        bodyColor: '#cbd5e1',
        borderColor: theme.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        displayColors: true
      }
    }
  };
}

function getScaleStyle(theme) {
  return {
    grid: {
      color: theme.grid,
      tickBorderDash: [4, 4]
    },
    border: { display: false },
    ticks: { color: theme.tick, font: { size: 11 } }
  };
}

const neonLineGlowPlugin = {
  id: 'neonLineGlow',
  beforeDatasetDraw(chart, args) {
    const type = chart.config.type;
    if (type !== 'line' && type !== 'scatter') return;
    const { ctx } = chart;
    const ds = chart.data.datasets[args.index];
    ctx.save();
    ctx.shadowColor = ds.borderColor || ds.backgroundColor || 'rgba(0, 212, 255, 0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
  },
  afterDatasetDraw(chart) {
    const type = chart.config.type;
    if (type !== 'line' && type !== 'scatter') return;
    chart.ctx.restore();
  }
};

export function renderAllCharts(results) {
  if (typeof window === 'undefined' || !window.Chart) {
    return;
  }

  const Chart = window.Chart;
  const theme = getThemeColors();
  Chart.defaults.font.family = "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
  Chart.defaults.color = theme.tick;

  // Analytics Section (6 Charts)
  renderBackupTimelineChart(Chart, results, theme);
  renderRpoComparisonChart(Chart, results, theme);
  renderRtoTimelineChart(Chart, results, theme);
  renderCostBreakdownChart(Chart, results, theme);
  renderRpoTradeoffChart(Chart, results, theme);
  renderStorageGrowthChart(Chart, results, theme);

  // Cloud DR Analysis Workspace Charts (#calculators, 5 Charts)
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

function createBackupScatterConfig(results, theme, stepSize) {
  const configuredPoints = build24HourPoints(results.inputs.configuredBackupIntervalMinutes, 2);
  const recommendedPoints = build24HourPoints(results.backupPlan.recommendedIntervalMinutes, 1);
  const base = getBaseOptions(theme);
  const scale = getScaleStyle(theme);

  return {
    type: 'scatter',
    plugins: [neonLineGlowPlugin],
    data: {
      datasets: [
        {
          label: `Configured (${results.inputs.configuredBackupIntervalMinutes} min)`,
          data: configuredPoints,
          backgroundColor: '#1677ff',
          borderColor: '#00d4ff',
          borderWidth: 1.5,
          pointRadius: 5,
          pointHoverRadius: 7
        },
        {
          label: `Recommended Max (${results.backupPlan.recommendedIntervalMinutes} min)`,
          data: recommendedPoints,
          backgroundColor: '#10b981',
          borderColor: '#34d399',
          borderWidth: 1.5,
          pointRadius: 5,
          pointHoverRadius: 7
        }
      ]
    },
    options: {
      ...base,
      interaction: { mode: 'nearest', intersect: true },
      plugins: {
        ...base.plugins,
        tooltip: {
          ...base.plugins.tooltip,
          callbacks: {
            label: (ctx) => `${ctx.dataset.label} @ ${ctx.parsed.x.toFixed(2)}h`
          }
        }
      },
      scales: {
        x: {
          ...scale,
          min: 0,
          max: 24,
          ticks: { ...scale.ticks, stepSize, callback: (v) => `${v}h` },
          title: { display: true, text: '24-Hour Window (Hours)', color: theme.tick }
        },
        y: {
          ...scale,
          min: 0.5,
          max: 2.5,
          ticks: {
            ...scale.ticks,
            stepSize: 1,
            callback: (v) => (v === 2 ? 'Configured' : v === 1 ? 'Recommended' : '')
          }
        }
      }
    }
  };
}

function createRpoBarConfig(canvas, results, theme) {
  const { rpo, inputs } = results;
  const base = getBaseOptions(theme);
  const scale = getScaleStyle(theme);

  return {
    type: 'bar',
    data: {
      labels: ['Required RPO (Target)', 'Achievable RPO (Actual)'],
      datasets: [
        {
          label: 'Required RPO Target (min)',
          data: [rpo.requiredRpoMinutes, 0],
          backgroundColor: makeLinearGradient(canvas, '#1677ff', '#00d4ff'),
          stack: 'rpo',
          borderRadius: 7
        },
        {
          label: 'Backup Interval (min)',
          data: [0, inputs.configuredBackupIntervalMinutes],
          backgroundColor: rpo.rpoMet
            ? makeLinearGradient(canvas, '#10b981', '#00d4ff')
            : makeLinearGradient(canvas, '#ef4444', '#f97316'),
          stack: 'rpo',
          borderRadius: 7
        },
        {
          label: 'DR Replication Lag (min)',
          data: [0, rpo.replicationLagMinutes],
          backgroundColor: makeLinearGradient(canvas, '#865bff', '#f59e0b'),
          stack: 'rpo',
          borderRadius: 7
        }
      ]
    },
    options: {
      ...base,
      scales: {
        x: { ...scale, stacked: true },
        y: {
          ...scale,
          stacked: true,
          beginAtZero: true,
          title: { display: true, text: 'Minutes', color: theme.tick }
        }
      }
    }
  };
}

function createRtoBarConfig(canvas, results, theme, horizontal = false) {
  const { rto } = results;
  const p = rto.phases;
  const base = getBaseOptions(theme);
  const scale = getScaleStyle(theme);

  const axisConfig = horizontal
    ? {
        x: {
          ...scale,
          beginAtZero: true,
          title: { display: true, text: 'Duration (Minutes)', color: theme.tick }
        },
        y: scale
      }
    : {
        x: scale,
        y: {
          ...scale,
          beginAtZero: true,
          title: { display: true, text: 'Minutes', color: theme.tick }
        }
      };

  return {
    type: 'bar',
    data: {
      labels: [
        '1. Detection',
        '2. Provisioning',
        '3. Data Restore',
        '4. Validation',
        'Total Est. RTO',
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
            makeLinearGradient(canvas, '#00d4ff', '#1677ff', horizontal),
            makeLinearGradient(canvas, '#1677ff', '#865bff', horizontal),
            '#865bff',
            rto.rtoMet ? '#10b981' : '#ef4444',
            '#334155'
          ],
          borderRadius: 7
        }
      ]
    },
    options: {
      ...base,
      indexAxis: horizontal ? 'y' : 'x',
      plugins: { ...base.plugins, legend: { display: false } },
      scales: axisConfig
    }
  };
}

function renderBackupTimelineChart(Chart, results, theme) {
  const canvas = document.getElementById('backupTimelineChart');
  if (!canvas) return;
  destroyIfExists('backupTimeline');
  chartInstances.backupTimeline = new Chart(canvas, createBackupScatterConfig(results, theme, 4));
}

function renderRpoComparisonChart(Chart, results, theme) {
  const canvas = document.getElementById('rpoComparisonChart');
  if (!canvas) return;
  destroyIfExists('rpoComparison');
  chartInstances.rpoComparison = new Chart(canvas, createRpoBarConfig(canvas, results, theme));
}

function renderRtoTimelineChart(Chart, results, theme) {
  const canvas = document.getElementById('rtoTimelineChart');
  if (!canvas) return;
  destroyIfExists('rtoTimeline');
  chartInstances.rtoTimeline = new Chart(canvas, createRtoBarConfig(canvas, results, theme, false));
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
  const base = getBaseOptions(theme);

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
          backgroundColor: ['#1677ff', '#00d4ff', '#865bff', '#f59e0b'],
          borderWidth: 2,
          borderColor: theme.surface,
          hoverOffset: 8
        }
      ]
    },
    options: {
      ...base,
      cutout: '64%',
      interaction: { mode: 'nearest', intersect: true },
      plugins: {
        ...base.plugins,
        tooltip: {
          ...base.plugins.tooltip,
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
  const base = getBaseOptions(theme);
  const scale = getScaleStyle(theme);

  chartInstances.rpoTradeoff = new Chart(canvas, {
    type: 'line',
    plugins: [neonLineGlowPlugin],
    data: {
      labels: points.map((p) => p.label),
      datasets: [
        {
          label: 'Monthly Provisioned Cost ($)',
          data: points.map((p) => p.monthlyProvisionedCost),
          borderColor: '#00d4ff',
          backgroundColor: makeLinearGradient(
            canvas,
            'rgba(0, 212, 255, 0.28)',
            'rgba(22, 119, 255, 0.02)'
          ),
          borderWidth: 2.5,
          pointRadius: 3.5,
          tension: 0.34,
          fill: true
        },
        {
          label: 'Expected Monthly Data-Loss Risk ($)',
          data: points.map((p) => p.expectedMonthlyDataLossRisk),
          borderColor: '#865bff',
          backgroundColor: makeLinearGradient(
            canvas,
            'rgba(134, 91, 255, 0.26)',
            'rgba(134, 91, 255, 0.02)'
          ),
          borderWidth: 2.5,
          pointRadius: 3.5,
          tension: 0.34,
          fill: true
        }
      ]
    },
    options: {
      ...base,
      scales: {
        x: scale,
        y: {
          ...scale,
          beginAtZero: true,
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
  const base = getBaseOptions(theme);
  const scale = getScaleStyle(theme);

  chartInstances.storageGrowth = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: series.map((s) => s.label),
      datasets: [
        {
          label: 'Full Backups (GB)',
          data: series.map((s) => s.fullGb),
          backgroundColor: makeLinearGradient(canvas, '#1677ff', '#865bff'),
          stack: 'storage',
          borderRadius: 5
        },
        {
          label: 'Incremental Backups (GB)',
          data: series.map((s) => s.incrementalGb),
          backgroundColor: makeLinearGradient(canvas, '#00d4ff', '#1677ff'),
          stack: 'storage',
          borderRadius: 5
        }
      ]
    },
    options: {
      ...base,
      scales: {
        x: { ...scale, stacked: true },
        y: {
          ...scale,
          stacked: true,
          beginAtZero: true,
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
  chartInstances.calcRpoComparison = new Chart(canvas, createRpoBarConfig(canvas, results, theme));
}

function renderCalcRtoBreakdown(Chart, results, theme) {
  const canvas = document.getElementById('calcRtoBreakdownChart');
  if (!canvas) return;
  destroyIfExists('calcRtoBreakdown');
  chartInstances.calcRtoBreakdown = new Chart(canvas, createRtoBarConfig(canvas, results, theme, true));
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
  const base = getBaseOptions(theme);
  const scale = getScaleStyle(theme);

  chartInstances.calcDataLossExposure = new Chart(canvas, {
    type: 'line',
    plugins: [neonLineGlowPlugin],
    data: {
      labels: intervals.map((m) => `${m}m`),
      datasets: [
        {
          label: 'Financial Exposure ($)',
          data: exposureUsd,
          borderColor: '#865bff',
          backgroundColor: makeLinearGradient(
            canvas,
            'rgba(134, 91, 255, 0.28)',
            'rgba(134, 91, 255, 0.02)'
          ),
          borderWidth: 2.5,
          yAxisID: 'yUsd',
          tension: 0.34,
          fill: true
        },
        {
          label: 'Data at Risk (GB)',
          data: dataRiskGb,
          borderColor: '#00d4ff',
          backgroundColor: 'rgba(0, 212, 255, 0.1)',
          borderWidth: 2.5,
          yAxisID: 'yGb',
          tension: 0.34,
          fill: false
        }
      ]
    },
    options: {
      ...base,
      scales: {
        x: {
          ...scale,
          title: { display: true, text: 'Backup Interval (Minutes)', color: theme.tick }
        },
        yUsd: {
          ...scale,
          type: 'linear',
          position: 'left',
          beginAtZero: true,
          title: { display: true, text: 'Exposure ($)', color: theme.tick }
        },
        yGb: {
          ...scale,
          type: 'linear',
          position: 'right',
          beginAtZero: true,
          grid: { drawOnChartArea: false },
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
  const base = getBaseOptions(theme);
  const scale = getScaleStyle(theme);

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
          backgroundColor: [
            makeLinearGradient(canvas, '#ef4444', '#f97316'),
            makeLinearGradient(canvas, '#f59e0b', '#fbbf24'),
            makeLinearGradient(canvas, '#00d4ff', '#1677ff'),
            makeLinearGradient(canvas, '#1677ff', '#865bff')
          ],
          borderRadius: 7
        }
      ]
    },
    options: {
      ...base,
      plugins: {
        ...base.plugins,
        legend: { display: false },
        tooltip: {
          ...base.plugins.tooltip,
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
        x: scale,
        y: {
          ...scale,
          beginAtZero: true,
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
  chartInstances.calcBackupFrequency = new Chart(
    canvas,
    createBackupScatterConfig(results, theme, 2)
  );
}
