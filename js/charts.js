/**
 * Interactive Chart.js visualizations consuming calculateAll() results.
 * Gracefully handles environments where Chart.js CDN is unavailable.
 */

const chartInstances = {};

function destroyIfExists(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    delete chartInstances[key];
  }
}

export function renderAllCharts(results) {
  if (typeof window === 'undefined' || !window.Chart) {
    return;
  }

  const Chart = window.Chart;
  Chart.defaults.font.family = "'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
  Chart.defaults.color = '#475569';

  renderRpoTradeoffChart(Chart, results);
  renderCostBreakdownChart(Chart, results);
  renderStorageGrowthChart(Chart, results);
  renderRtoTimelineChart(Chart, results);
}

function renderRpoTradeoffChart(Chart, results) {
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
          borderColor: '#0f62fe',
          backgroundColor: 'rgba(15, 98, 254, 0.12)',
          tension: 0.25,
          fill: true
        },
        {
          label: 'Expected Monthly Data-Loss Risk ($)',
          data: points.map((p) => p.expectedMonthlyDataLossRisk),
          borderColor: '#f97316',
          backgroundColor: 'rgba(249, 115, 22, 0.12)',
          tension: 0.25,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' }
      },
      scales: {
        y: {
          beginAtZero: true,
          title: { display: true, text: 'USD / Month' }
        }
      }
    }
  });
}

function renderCostBreakdownChart(Chart, results) {
  const canvas = document.getElementById('costBreakdownChart');
  if (!canvas) return;
  destroyIfExists('costBreakdown');

  const { storage, drCost } = results;
  chartInstances.costBreakdown = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: ['Backup Storage', 'DR Standby Compute', 'Expected Monthly Incident Risk'],
      datasets: [
        {
          data: [
            Number(storage.monthlyStorageCost.toFixed(2)),
            Number(drCost.monthlyDrStandbyCost.toFixed(2)),
            Number(drCost.expectedMonthlyIncidentCost.toFixed(2))
          ],
          backgroundColor: ['#0f62fe', '#0891b2', '#f59e0b'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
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

function renderStorageGrowthChart(Chart, results) {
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
        legend: { position: 'bottom' }
      },
      scales: {
        x: { stacked: true },
        y: {
          stacked: true,
          beginAtZero: true,
          title: { display: true, text: 'Protected Storage (GB)' }
        }
      }
    }
  });
}

function renderRtoTimelineChart(Chart, results) {
  const canvas = document.getElementById('rtoTimelineChart');
  if (!canvas) return;
  destroyIfExists('rtoTimeline');

  const { rto } = results;
  const p = rto.phases;

  chartInstances.rtoTimeline = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: [
        'Detection & Triage',
        'DR Provisioning',
        'Data Restore',
        'Validation & Cutover',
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
            rto.rtoMet ? '#059669' : '#dc2626',
            '#0f172a'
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
        y: {
          beginAtZero: true,
          title: { display: true, text: 'Minutes' }
        }
      }
    }
  });
}
