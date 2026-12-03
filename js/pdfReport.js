/**
 * Client-side PDF Report Generator using jsPDF.
 * Consumes the exact calculateAll() result schema.
 */

import { formatDuration } from './calculators.js';
import { PRICING_DISCLAIMER } from './config.js';

function fmtCurrency(val) {
  return `$${Number(val).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

export function downloadPdfReport(results) {
  if (typeof window === 'undefined' || !window.jspdf || !window.jspdf.jsPDF) {
    alert('PDF library (jsPDF) is still loading or unavailable offline.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 44;

  const ensureSpace = (needed = 40) => {
    if (y + needed > 790) {
      doc.addPage();
      y = 44;
    }
  };

  // Header Banner
  doc.setFillColor(11, 19, 43);
  doc.rect(0, 0, pageWidth, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('RPO / RTO & Disaster Recovery Assessment Report', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Workload: ${results.inputs.workloadName}   |   Generated: ${new Date().toLocaleString()}`,
    margin,
    54
  );

  y = 96;

  // Disclaimer Box
  doc.setFillColor(254, 243, 199);
  doc.rect(margin, y, pageWidth - margin * 2, 34, 'F');
  doc.setTextColor(146, 64, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const disclaimerLines = doc.splitTextToSize(PRICING_DISCLAIMER, pageWidth - margin * 2 - 16);
  doc.text(disclaimerLines, margin + 8, y + 13);
  y += 50;

  // Section 1: RPO, RTO & Backup Frequency Summary
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Recovery Objectives & Backup Policy Summary', margin, y);
  y += 16;

  const summaryRows = [
    ['Required RPO (Business Target)', formatDuration(results.rpo.requiredRpoMinutes)],
    [
      'Achievable RPO (Interval + Lag)',
      `${formatDuration(results.rpo.achievableRpoMinutes)} (${results.rpo.rpoMet ? 'MEETS TARGET' : 'GAP'})`
    ],
    ['Required RTO (Business SLA)', formatDuration(results.rto.requiredRtoMinutes)],
    [
      'Estimated Recovery Time',
      `${formatDuration(results.rto.estimatedRecoveryMinutes)} (${results.rto.rtoMet ? 'MEETS TARGET' : 'GAP'})`
    ],
    [
      'Recommended Backup Frequency',
      `${results.backupPlan.recommendedScheduleLabel} (${results.backupPlan.recommendedTier})`
    ],
    ['Data at Risk (Achievable RPO)', `${results.rpo.dataAtRiskGb.toFixed(2)} GB / incident`]
  ];

  doc.setFontSize(9.5);
  summaryRows.forEach(([label, val], idx) => {
    ensureSpace(20);
    if (idx % 2 === 0) {
      doc.setFillColor(244, 247, 251);
      doc.rect(margin, y - 11, pageWidth - margin * 2, 18, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin + 6, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val), 275, y);
    y += 18;
  });

  y += 14;

  // Section 2: Cost Breakdown
  ensureSpace(160);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Backup Storage & Disaster Recovery Cost Estimate', margin, y);
  y += 16;

  const costRows = [
    ['Storage Tier & Redundancy', `${results.metadata.storageTierLabel} / ${results.metadata.redundancyLabel}`],
    ['Full Copies in Retention', `${results.backupPlan.fullBackupsInRetention} (${results.storage.totalFullStorageGb.toFixed(1)} GB)`],
    ['Total Protected Backup Storage', `${results.storage.totalProtectedStorageGb.toFixed(1)} GB`],
    ['Monthly Backup Storage Cost', fmtCurrency(results.storage.monthlyStorageCost)],
    ['DR Strategy', results.metadata.drStrategyLabel],
    ['Monthly DR Standby Compute', fmtCurrency(results.drCost.monthlyDrStandbyCost)],
    ['Total Monthly Provisioned Cost', fmtCurrency(results.drCost.totalMonthlyProvisionedCost)],
    ['Restore & Egress Cost / Failover', fmtCurrency(results.drCost.restoreDataTransferCostPerIncident)],
    ['Expected Monthly Incident Risk', fmtCurrency(results.drCost.expectedMonthlyIncidentCost)],
    ['Total Monthly Risk-Adjusted Cost', fmtCurrency(results.drCost.totalMonthlyRiskAdjustedCost)]
  ];

  doc.setFontSize(9.5);
  costRows.forEach(([label, val], idx) => {
    ensureSpace(20);
    if (idx % 2 === 0) {
      doc.setFillColor(244, 247, 251);
      doc.rect(margin, y - 11, pageWidth - margin * 2, 18, 'F');
    }
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(label, margin + 6, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val), 275, y);
    y += 18;
  });

  y += 14;

  // Section 3: Key Formulas
  ensureSpace(80);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Calculation Formulas Applied', margin, y);
  y += 16;

  doc.setFontSize(8.5);
  results.formulas.forEach((f) => {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 98, 254);
    doc.text(`${f.label}: `, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(f.formula, margin + 155, y);
    y += 12;
    doc.setTextColor(15, 23, 42);
    doc.text(`= ${f.substitution}  (${f.result})`, margin + 10, y);
    y += 16;
  });

  // Section 4: Chart Snapshots (New Page)
  const chartIds = [
    ['rpoTradeoffChart', 'RPO Target vs. Provisioned Cost & Risk'],
    ['costBreakdownChart', 'Monthly Resilience Cost Composition'],
    ['rtoTimelineChart', 'Recovery Time Phases vs. Required RTO']
  ];
  const availableCharts = chartIds
    .map(([id, title]) => ({ el: document.getElementById(id), title }))
    .filter((item) => item.el);

  if (availableCharts.length > 0) {
    doc.addPage();
    y = 44;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('4. Visual Analytics Snapshots', margin, y);
    y += 20;

    availableCharts.forEach(({ el, title }) => {
      ensureSpace(220);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(title, margin, y);
      y += 8;
      try {
        const imgData = el.toDataURL('image/png', 1.0);
        doc.addImage(imgData, 'PNG', margin, y, pageWidth - margin * 2, 185);
        y += 205;
      } catch {
        y += 20;
      }
    });
  }

  const safeFile = results.inputs.workloadName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`rpo-rto-report-${safeFile || 'workload'}.pdf`);
}
