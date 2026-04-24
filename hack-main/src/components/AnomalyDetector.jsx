import React, { useMemo } from 'react';
import { tryParseJSON, EVENT_TYPES } from '../utils/blockchain';

/**
 * AnomalyDetector
 * Analyzes delivery events for suspicious patterns:
 * - Massive spikes in impressions/clicks (>300% increase)
 * - Abnormally low CTR (<0.5%) suggesting bot traffic
 * - Abnormally high CTR (>15%) suggesting click fraud
 * - Spend exceeding budget thresholds
 * - Sudden pauses after high spend
 */

const SEVERITY_COLORS = {
  critical: { bg: 'rgba(239, 68, 68, 0.1)', border: 'rgba(239, 68, 68, 0.4)', text: '#ef4444', icon: '🚨' },
  warning: { bg: 'rgba(255, 158, 0, 0.1)', border: 'rgba(255, 158, 0, 0.4)', text: '#ff9e00', icon: '⚠️' },
  info: { bg: 'rgba(76, 201, 240, 0.1)', border: 'rgba(76, 201, 240, 0.4)', text: '#4cc9f0', icon: 'ℹ️' },
  ok: { bg: 'rgba(6, 214, 160, 0.1)', border: 'rgba(6, 214, 160, 0.4)', text: '#06d6a0', icon: '✅' },
};

export default function AnomalyDetector({ events, campaigns, selectedCampaign }) {
  const anomalies = useMemo(() => {
    if (!events || events.length === 0) return [];

    const results = [];

    // Group delivery events by campaign
    const deliveryByCampaign = {};
    events.forEach((evt) => {
      const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
      if (t === 2) {
        const cid = evt.campaignId;
        if (!deliveryByCampaign[cid]) deliveryByCampaign[cid] = [];
        deliveryByCampaign[cid].push(evt);
      }
    });

    // Analyze each campaign's delivery events
    Object.entries(deliveryByCampaign).forEach(([campaignId, deliveries]) => {
      const parsed = deliveries.map((d) => ({
        raw: d,
        data: tryParseJSON(d.data),
      })).filter((d) => typeof d.data === 'object' && d.data !== null);

      if (parsed.length < 2) return;

      for (let i = 1; i < parsed.length; i++) {
        const prev = parsed[i - 1].data;
        const curr = parsed[i].data;

        // Check 1: Impression spike (>300% increase)
        if (prev.impressions && curr.impressions) {
          const ratio = curr.impressions / prev.impressions;
          if (ratio > 3) {
            results.push({
              severity: 'critical',
              campaign: campaignId,
              title: 'Impression Spike Detected',
              description: `Impressions jumped ${(ratio * 100).toFixed(0)}% (${prev.impressions.toLocaleString()} → ${curr.impressions.toLocaleString()}). This could indicate bot traffic or impression fraud.`,
              metric: `${(ratio * 100 - 100).toFixed(0)}% increase`,
              date: curr.date || 'Unknown',
            });
          }
        }

        // Check 2: Click spike (>300% increase)
        if (prev.clicks && curr.clicks) {
          const ratio = curr.clicks / prev.clicks;
          if (ratio > 3) {
            results.push({
              severity: 'critical',
              campaign: campaignId,
              title: 'Click Spike Detected',
              description: `Clicks surged ${(ratio * 100).toFixed(0)}% (${prev.clicks.toLocaleString()} → ${curr.clicks.toLocaleString()}). Possible click fraud activity.`,
              metric: `${(ratio * 100 - 100).toFixed(0)}% increase`,
              date: curr.date || 'Unknown',
            });
          }
        }

        // Check 3: Spend spike (>200% increase)
        if (prev.spend && curr.spend) {
          const ratio = curr.spend / prev.spend;
          if (ratio > 2) {
            results.push({
              severity: 'warning',
              campaign: campaignId,
              title: 'Spend Spike Detected',
              description: `Ad spend increased ${(ratio * 100).toFixed(0)}% ($${prev.spend.toLocaleString()} → $${curr.spend.toLocaleString()}). Review budget allocation.`,
              metric: `$${(curr.spend - prev.spend).toLocaleString()} increase`,
              date: curr.date || 'Unknown',
            });
          }
        }
      }

      // Check 4: CTR anomalies on each delivery
      parsed.forEach((entry) => {
        const d = entry.data;
        if (d.impressions && d.clicks) {
          const ctr = (d.clicks / d.impressions) * 100;

          if (ctr < 0.5) {
            results.push({
              severity: 'warning',
              campaign: campaignId,
              title: 'Abnormally Low CTR',
              description: `CTR of ${ctr.toFixed(2)}% is below the 0.5% threshold. Creative fatigue or poor targeting suspected.`,
              metric: `${ctr.toFixed(2)}% CTR`,
              date: d.date || 'Unknown',
            });
          }

          if (ctr > 15) {
            results.push({
              severity: 'critical',
              campaign: campaignId,
              title: 'Abnormally High CTR',
              description: `CTR of ${ctr.toFixed(2)}% exceeds the 15% threshold. This is extremely unusual and may indicate click fraud or bot activity.`,
              metric: `${ctr.toFixed(2)}% CTR`,
              date: d.date || 'Unknown',
            });
          }
        }
      });
    });

    // Check 5: Sudden pause after high spend
    const pauseEvents = events.filter((evt) => {
      const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
      return t === 3; // PAUSE
    });

    pauseEvents.forEach((pause) => {
      const campaignDeliveries = deliveryByCampaign[pause.campaignId] || [];
      if (campaignDeliveries.length > 0) {
        const lastDelivery = campaignDeliveries[campaignDeliveries.length - 1];
        const parsed = tryParseJSON(lastDelivery.data);
        if (typeof parsed === 'object' && parsed?.spend && parsed.spend > 2000) {
          results.push({
            severity: 'info',
            campaign: pause.campaignId,
            title: 'Campaign Paused After High Spend',
            description: `Campaign paused after spending $${parsed.spend.toLocaleString()}. Review pause reason to ensure it's intentional.`,
            metric: `$${parsed.spend.toLocaleString()} last spend`,
            date: tryParseJSON(pause.data)?.pausedAt || 'Unknown',
          });
        }
      }
    });

    // Sort by severity (critical first)
    const severityOrder = { critical: 0, warning: 1, info: 2 };
    results.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

    return results;
  }, [events, campaigns, selectedCampaign]);

  const criticalCount = anomalies.filter((a) => a.severity === 'critical').length;
  const warningCount = anomalies.filter((a) => a.severity === 'warning').length;
  const infoCount = anomalies.filter((a) => a.severity === 'info').length;

  return (
    <div>
      <div className="card-title" style={{ marginBottom: 'var(--space-lg)', fontSize: '1.2rem' }}>
        🚨 Anomaly Detection
      </div>

      {/* Summary Bar */}
      <div className="stats-grid" style={{ marginBottom: 'var(--space-xl)', gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="stat-card" style={{ borderLeft: '3px solid #ef4444' }}>
          <div className="stat-label">Critical</div>
          <div className="stat-value" style={{ color: '#ef4444' }}>{criticalCount}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '3px solid #ff9e00' }}>
          <div className="stat-label">Warnings</div>
          <div className="stat-value" style={{ color: '#ff9e00' }}>{warningCount}</div>
        </div>
        <div className="stat-card" style={{ borderLeft: '3px solid #4cc9f0' }}>
          <div className="stat-label">Info</div>
          <div className="stat-value" style={{ color: '#4cc9f0' }}>{infoCount}</div>
        </div>
      </div>

      {/* Anomalies List */}
      {anomalies.length === 0 ? (
        <div className="card" style={{
          padding: 'var(--space-xl)',
          textAlign: 'center',
          background: SEVERITY_COLORS.ok.bg,
          border: `1px solid ${SEVERITY_COLORS.ok.border}`,
        }}>
          <div style={{ fontSize: '2rem', marginBottom: 'var(--space-sm)' }}>✅</div>
          <h3 style={{ color: SEVERITY_COLORS.ok.text, marginBottom: '4px' }}>No Anomalies Detected</h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            All campaign metrics appear within normal ranges.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {anomalies.map((anomaly, i) => {
            const colors = SEVERITY_COLORS[anomaly.severity];
            return (
              <div
                key={i}
                className="card"
                style={{
                  padding: 'var(--space-lg)',
                  background: colors.bg,
                  border: `1px solid ${colors.border}`,
                }}
              >
                <div className="flex-between" style={{ marginBottom: 'var(--space-sm)' }}>
                  <div className="flex-gap" style={{ alignItems: 'center' }}>
                    <span style={{ fontSize: '1.3rem' }}>{colors.icon}</span>
                    <div>
                      <h4 style={{ color: colors.text, fontSize: '0.95rem', margin: 0 }}>{anomaly.title}</h4>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--accent-cyan)' }}>
                        {anomaly.campaign}
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className={`event-type-badge ${anomaly.severity === 'critical' ? 'pause' : anomaly.severity === 'warning' ? 'budget' : 'delivery'}`}>
                      {anomaly.metric}
                    </span>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                      {anomaly.date}
                    </div>
                  </div>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0, lineHeight: 1.6 }}>
                  {anomaly.description}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
