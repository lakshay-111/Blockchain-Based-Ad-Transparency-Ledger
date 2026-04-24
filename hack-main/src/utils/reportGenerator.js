import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { EVENT_TYPES, formatBudget, tryParseJSON } from './blockchain';

/**
 * Generate a comprehensive PDF audit report for a campaign.
 *
 * @param {object} params
 * @param {string} params.campaignId
 * @param {object} params.campaign - Campaign struct from contract
 * @param {Array}  params.events - Array of CampaignEvent structs
 * @param {string} params.merkleRoot - Merkle root hash
 * @param {object} params.chainVerification - { valid: bool, brokenAt: number }
 * @param {Array}  params.anomalies - Array of anomaly objects (optional)
 */
export function generateAuditReport({
  campaignId,
  campaign,
  events,
  merkleRoot,
  chainVerification,
  anomalies = [],
}) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 20;

  // ─── Helper functions ─────────────────────────────────────
  function addTitle(text, size = 18) {
    doc.setFontSize(size);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(20, 20, 30);
    doc.text(text, 14, y);
    y += size * 0.6;
  }

  function addSubtitle(text, size = 13) {
    doc.setFontSize(size);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(60, 60, 80);
    doc.text(text, 14, y);
    y += size * 0.5 + 2;
  }

  function addText(text, size = 10) {
    doc.setFontSize(size);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 80, 100);

    // Word wrap
    const lines = doc.splitTextToSize(text, pageWidth - 28);
    doc.text(lines, 14, y);
    y += lines.length * (size * 0.45) + 4;
  }

  function addSpacer(height = 6) {
    y += height;
  }

  function addLine() {
    doc.setDrawColor(200, 200, 210);
    doc.line(14, y, pageWidth - 14, y);
    y += 4;
  }

  function checkPageBreak(needed = 40) {
    if (y + needed > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      y = 20;
    }
  }

  function formatTs(ts) {
    const n = typeof ts === 'bigint' ? Number(ts) : ts;
    return new Date(n * 1000).toLocaleString();
  }

  // ─── PAGE 1: Cover ────────────────────────────────────────
  y = 60;
  doc.setFontSize(28);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 20, 30);
  doc.text('Audit Report', pageWidth / 2, y, { align: 'center' });
  y += 12;

  doc.setFontSize(16);
  doc.setTextColor(6, 214, 160);
  doc.text('Ad Transparency Ledger', pageWidth / 2, y, { align: 'center' });
  y += 10;

  doc.setFontSize(14);
  doc.setTextColor(80, 80, 100);
  doc.text(campaignId, pageWidth / 2, y, { align: 'center' });
  y += 20;

  doc.setFontSize(10);
  doc.setTextColor(120, 120, 140);
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth / 2, y, { align: 'center' });
  y += 6;
  doc.text('Blockchain: Ethereum Sepolia Testnet', pageWidth / 2, y, { align: 'center' });
  y += 6;
  doc.text('Verification: On-chain Hash Chain + Merkle Proof', pageWidth / 2, y, { align: 'center' });

  // Verification stamp
  y += 20;
  if (chainVerification?.valid) {
    doc.setFillColor(6, 214, 160);
    doc.roundedRect(pageWidth / 2 - 40, y - 6, 80, 18, 4, 4, 'F');
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('✓ VERIFIED INTACT', pageWidth / 2, y + 5, { align: 'center' });
  } else {
    doc.setFillColor(239, 68, 68);
    doc.roundedRect(pageWidth / 2 - 40, y - 6, 80, 18, 4, 4, 'F');
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.text('✗ INTEGRITY ISSUE', pageWidth / 2, y + 5, { align: 'center' });
  }

  // ─── PAGE 2: Campaign Summary ─────────────────────────────
  doc.addPage();
  y = 20;

  addTitle('1. Campaign Summary');
  addSpacer(4);

  autoTable(doc, {
    startY: y,
    head: [['Field', 'Value']],
    body: [
      ['Campaign ID', campaignId],
      ['Budget', formatBudget(campaign.budget)],
      ['Owner', campaign.owner],
      ['Registered', formatTs(campaign.createdAt)],
      ['Total Events', events.length.toString()],
      ['Merkle Root', merkleRoot],
    ],
    theme: 'grid',
    headStyles: { fillColor: [20, 20, 30], textColor: [6, 214, 160], fontStyle: 'bold' },
    bodyStyles: { textColor: [60, 60, 80], fontSize: 9 },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 40 },
      1: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14 },
  });

  y = doc.lastAutoTable.finalY + 14;

  // ─── Chain Verification ───────────────────────────────────
  addSubtitle('2. Hash Chain Verification');
  addSpacer(2);

  if (chainVerification) {
    if (chainVerification.valid) {
      addText(`✅ PASSED — All ${events.length} events form a valid hash chain. No tampering detected. Each event's hash was recomputed from its raw data and verified against the stored hash. All prevHash links are correct.`);
    } else {
      addText(`❌ FAILED — Hash chain broken at event index ${chainVerification.brokenAt}. Data integrity may have been compromised. This indicates potential tampering with historical records.`);
    }
  } else {
    addText('⏳ Verification not performed. Run on-chain verification to populate this section.');
  }

  addSpacer(6);
  addLine();
  addSpacer(4);

  // ─── Event History Table ──────────────────────────────────
  addSubtitle('3. Complete Event History');
  addSpacer(2);

  const eventRows = events.map((evt, i) => {
    const typeNum = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
    const parsed = tryParseJSON(evt.data);
    let dataSummary = '';
    if (typeof parsed === 'object' && parsed !== null) {
      dataSummary = Object.entries(parsed)
        .slice(0, 3)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      if (Object.keys(parsed).length > 3) dataSummary += '...';
    } else {
      dataSummary = String(parsed).substring(0, 60);
    }

    return [
      i.toString(),
      EVENT_TYPES[typeNum] || 'UNKNOWN',
      formatTs(evt.timestamp),
      dataSummary,
      evt.eventHash.slice(0, 14) + '...',
    ];
  });

  checkPageBreak(60);

  autoTable(doc, {
    startY: y,
    head: [['#', 'Type', 'Timestamp', 'Data Summary', 'Hash']],
    body: eventRows,
    theme: 'striped',
    headStyles: { fillColor: [20, 20, 30], textColor: [6, 214, 160], fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { textColor: [60, 60, 80], fontSize: 7.5 },
    columnStyles: {
      0: { cellWidth: 10 },
      1: { cellWidth: 28 },
      2: { cellWidth: 38 },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 30, font: 'courier' },
    },
    margin: { left: 14, right: 14 },
    didDrawPage: () => {
      // Footer on each page
      doc.setFontSize(7);
      doc.setTextColor(160, 160, 170);
      doc.text(
        `Ad Transparency Ledger — Audit Report — ${campaignId}`,
        14,
        doc.internal.pageSize.getHeight() - 10
      );
      doc.text(
        `Page ${doc.internal.getNumberOfPages()}`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 10,
        { align: 'right' }
      );
    },
  });

  y = doc.lastAutoTable.finalY + 14;

  // ─── Hash Chain Detail ────────────────────────────────────
  checkPageBreak(80);
  addSubtitle('4. Hash Chain Detail');
  addSpacer(2);

  const chainRows = events.map((evt, i) => {
    const prevDisplay = evt.prevHash === '0x' + '0'.repeat(64) ? 'GENESIS (0x0)' : evt.prevHash.slice(0, 18) + '...';
    return [
      i.toString(),
      evt.eventHash.slice(0, 22) + '...',
      prevDisplay,
      evt.recorder.slice(0, 10) + '...',
      evt.blockNumber.toString(),
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [['#', 'Event Hash', 'Previous Hash', 'Recorder', 'Block']],
    body: chainRows,
    theme: 'grid',
    headStyles: { fillColor: [20, 20, 30], textColor: [123, 97, 255], fontStyle: 'bold', fontSize: 8 },
    bodyStyles: { textColor: [60, 60, 80], fontSize: 7, font: 'courier' },
    margin: { left: 14, right: 14 },
  });

  y = doc.lastAutoTable.finalY + 14;

  // ─── Anomalies Section ────────────────────────────────────
  if (anomalies.length > 0) {
    checkPageBreak(60);
    addSubtitle('5. Anomaly Report');
    addSpacer(2);

    const anomalyRows = anomalies.map((a) => [
      a.severity.toUpperCase(),
      a.title,
      a.metric,
      a.description.substring(0, 80) + (a.description.length > 80 ? '...' : ''),
    ]);

    autoTable(doc, {
      startY: y,
      head: [['Severity', 'Issue', 'Metric', 'Description']],
      body: anomalyRows,
      theme: 'grid',
      headStyles: { fillColor: [239, 68, 68], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { textColor: [60, 60, 80], fontSize: 7.5 },
      columnStyles: {
        0: { cellWidth: 22, fontStyle: 'bold' },
        1: { cellWidth: 35 },
        2: { cellWidth: 30 },
        3: { cellWidth: 'auto' },
      },
      margin: { left: 14, right: 14 },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 0) {
          const val = data.cell.raw;
          if (val === 'CRITICAL') data.cell.styles.textColor = [239, 68, 68];
          else if (val === 'WARNING') data.cell.styles.textColor = [255, 158, 0];
          else data.cell.styles.textColor = [76, 201, 240];
        }
      },
    });

    y = doc.lastAutoTable.finalY + 14;
  }

  // ─── Immutability Attestation ─────────────────────────────
  checkPageBreak(40);
  addSpacer(4);
  addLine();
  addSpacer(4);
  addSubtitle('Immutability Attestation');
  addText(
    'This report was generated from data stored on the Ethereum Sepolia blockchain via the AdTransparencyLedger smart contract. ' +
    'The contract contains zero update or delete functions — all records are append-only. ' +
    'Hash chaining ensures any modification to historical events would be immediately detectable. ' +
    'The Merkle root provides a single cryptographic commitment to the entire event history.'
  );

  addSpacer(8);
  addText(`Report SHA context: Campaign ${campaignId} | ${events.length} events | Root: ${merkleRoot.slice(0, 22)}...`);

  // ─── Save ─────────────────────────────────────────────────
  const filename = `audit-report-${campaignId}-${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(filename);
  return filename;
}
