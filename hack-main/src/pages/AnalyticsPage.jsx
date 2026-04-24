import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { EVENT_TYPES, formatBudget, tryParseJSON } from '../utils/blockchain';
import AnomalyDetector from '../components/AnomalyDetector';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

// Chart.js global dark theme
ChartJS.defaults.color = '#94a3b8';
ChartJS.defaults.borderColor = 'rgba(148, 163, 184, 0.08)';
ChartJS.defaults.font.family = "'Inter', sans-serif";

const CHART_COLORS = [
  'rgba(6, 214, 160, 0.85)',   // cyan
  'rgba(123, 97, 255, 0.85)',  // purple
  'rgba(76, 201, 240, 0.85)',  // blue
  'rgba(255, 158, 0, 0.85)',   // orange
  'rgba(247, 37, 133, 0.85)',  // pink
  'rgba(239, 68, 68, 0.85)',   // red
];

const CHART_COLORS_BG = [
  'rgba(6, 214, 160, 0.2)',
  'rgba(123, 97, 255, 0.2)',
  'rgba(76, 201, 240, 0.2)',
  'rgba(255, 158, 0, 0.2)',
  'rgba(247, 37, 133, 0.2)',
  'rgba(239, 68, 68, 0.2)',
];

export default function AnalyticsPage({ contract }) {
  const [campaigns, setCampaigns] = useState([]);
  const [allEvents, setAllEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCampaign, setSelectedCampaign] = useState('all');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [countdown, setCountdown] = useState(10);
  const refreshIntervalRef = useRef(null);
  const countdownRef = useRef(null);

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const ids = await contract.getAllCampaignIds();
      const campaignList = [];
      const eventList = [];

      for (const id of ids) {
        const campaign = await contract.getCampaign(id);
        const events = await contract.getEventHistory(id);
        campaignList.push({ id, budget: campaign.budget, owner: campaign.owner, createdAt: campaign.createdAt });
        events.forEach((evt, idx) => {
          eventList.push({ ...evt, campaignId: id, index: idx });
        });
      }

      setCampaigns(campaignList);
      setAllEvents(eventList);
      setLastRefresh(new Date());
    } catch (err) {
      console.error('Failed to load analytics data:', err);
    }
    if (showSpinner) setLoading(false);
  }, [contract]);

  useEffect(() => {
    if (!contract) return;
    loadData(true);
  }, [contract, loadData]);

  // Auto-refresh every 10 seconds
  useEffect(() => {
    if (!contract || !autoRefresh) {
      clearInterval(refreshIntervalRef.current);
      clearInterval(countdownRef.current);
      return;
    }

    setCountdown(10);
    countdownRef.current = setInterval(() => {
      setCountdown((c) => (c <= 1 ? 10 : c - 1));
    }, 1000);

    refreshIntervalRef.current = setInterval(() => {
      loadData(false);
    }, 10000);

    return () => {
      clearInterval(refreshIntervalRef.current);
      clearInterval(countdownRef.current);
    };
  }, [contract, autoRefresh, loadData]);



  // Filter events by selected campaign
  const filteredEvents = useMemo(() => {
    if (selectedCampaign === 'all') return allEvents;
    return allEvents.filter((e) => e.campaignId === selectedCampaign);
  }, [allEvents, selectedCampaign]);

  // ─── Chart Data: Event Type Distribution (Doughnut) ─────────
  const eventTypeData = useMemo(() => {
    const counts = new Array(6).fill(0);
    filteredEvents.forEach((evt) => {
      const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
      counts[t]++;
    });
    return {
      labels: EVENT_TYPES,
      datasets: [
        {
          data: counts,
          backgroundColor: CHART_COLORS,
          borderColor: CHART_COLORS.map((c) => c.replace('0.85', '1')),
          borderWidth: 2,
          hoverOffset: 8,
        },
      ],
    };
  }, [filteredEvents]);

  // ─── Chart Data: Budget Comparison (Bar) ────────────────────
  const budgetData = useMemo(() => {
    return {
      labels: campaigns.map((c) => c.id),
      datasets: [
        {
          label: 'Budget',
          data: campaigns.map((c) => Number(c.budget) / 100),
          backgroundColor: CHART_COLORS_BG,
          borderColor: CHART_COLORS,
          borderWidth: 2,
          borderRadius: 8,
          borderSkipped: false,
        },
      ],
    };
  }, [campaigns]);

  // ─── Chart Data: Cumulative Events Over Time (Line) ─────────
  const eventTimelineData = useMemo(() => {
    if (filteredEvents.length === 0) return null;

    // Sort events by timestamp then by block number for stable ordering
    const sorted = [...filteredEvents].sort((a, b) => {
      const tsDiff = Number(a.timestamp) - Number(b.timestamp);
      if (tsDiff !== 0) return tsDiff;
      return Number(a.blockNumber || 0) - Number(b.blockNumber || 0);
    });

    // Use per-event labels so each event is a distinct point on the chart
    // (On Hardhat localhost all events share the same second, so time-grouping collapses them)
    const labels = sorted.map((evt, i) => {
      const ts = typeof evt.timestamp === 'bigint' ? Number(evt.timestamp) : Number(evt.timestamp || 0);
      if (ts > 0) {
        const d = new Date(ts * 1000);
        if (!isNaN(d.getTime())) {
          return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        }
      }
      return `Event ${i + 1}`;
    });

    // Per-event count is always 1, cumulative grows
    const counts = sorted.map(() => 1);
    let cumulative = 0;
    const cumulativeData = counts.map((c) => {
      cumulative += c;
      return cumulative;
    });

    return {
      labels,
      datasets: [
        {
          label: 'New Events',
          data: counts,
          backgroundColor: 'rgba(123, 97, 255, 0.3)',
          borderColor: 'rgba(123, 97, 255, 1)',
          borderWidth: 2,
          tension: 0.4,
          fill: true,
          yAxisID: 'y1',
          pointRadius: 3,
        },
        {
          label: 'Cumulative Events',
          data: cumulativeData,
          backgroundColor: 'rgba(6, 214, 160, 0.1)',
          borderColor: 'rgba(6, 214, 160, 1)',
          borderWidth: 2,
          tension: 0.4,
          fill: true,
          yAxisID: 'y',
          pointRadius: 2,
        },
      ],
    };
  }, [filteredEvents]);

  // ─── Chart Data: Delivery Metrics (extracted from JSON) ─────
  const deliveryMetrics = useMemo(() => {
    const deliveryEvents = filteredEvents.filter((evt) => {
      const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
      return t === 2; // DELIVERY
    });

    if (deliveryEvents.length === 0) return null;

    const labels = [];
    const impressions = [];
    const clicks = [];
    const spend = [];

    deliveryEvents.forEach((evt) => {
      const parsed = tryParseJSON(evt.data);
      if (typeof parsed === 'object' && parsed !== null) {
        labels.push(parsed.date || `Event`);
        impressions.push(parsed.impressions || 0);
        clicks.push(parsed.clicks || 0);
        spend.push(parsed.spend || 0);
      }
    });

    if (labels.length === 0) return null;

    return {
      labels,
      impressions,
      clicks,
      spend,
    };
  }, [filteredEvents]);

  const deliveryChartData = useMemo(() => {
    if (!deliveryMetrics) return null;
    return {
      labels: deliveryMetrics.labels,
      datasets: [
        {
          label: 'Impressions',
          data: deliveryMetrics.impressions,
          backgroundColor: 'rgba(76, 201, 240, 0.2)',
          borderColor: 'rgba(76, 201, 240, 1)',
          borderWidth: 2,
          borderRadius: 6,
        },
        {
          label: 'Clicks',
          data: deliveryMetrics.clicks,
          backgroundColor: 'rgba(6, 214, 160, 0.2)',
          borderColor: 'rgba(6, 214, 160, 1)',
          borderWidth: 2,
          borderRadius: 6,
        },
      ],
    };
  }, [deliveryMetrics]);

  // ─── Stats Summary ──────────────────────────────────────────
  const stats = useMemo(() => {
    const totalBudget = campaigns.reduce((sum, c) => sum + Number(c.budget), 0);
    const totalEvents = filteredEvents.length;
    const deliveryCount = filteredEvents.filter((e) => {
      const t = typeof e.eventType === 'bigint' ? Number(e.eventType) : e.eventType;
      return t === 2;
    }).length;
    const totalSpend = filteredEvents.reduce((sum, evt) => {
      const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
      if (t === 2) {
        const parsed = tryParseJSON(evt.data);
        if (typeof parsed === 'object' && parsed?.spend) return sum + parsed.spend;
      }
      return sum;
    }, 0);

    return { totalBudget, totalEvents, deliveryCount, totalSpend };
  }, [campaigns, filteredEvents]);

  // ─── CSV Export ────────────────────────────────────────────
  function exportCSV() {
    const headers = ['Campaign', 'Timestamp', 'Event Type', 'Block#', 'Impressions', 'Clicks', 'Spend', 'ROAS', 'Raw Data'];
    const rows = filteredEvents.map(evt => {
      const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
      const ts = typeof evt.timestamp === 'bigint' ? Number(evt.timestamp) : Number(evt.timestamp || 0);
      const bn = typeof evt.blockNumber === 'bigint' ? Number(evt.blockNumber) : Number(evt.blockNumber || 0);
      const parsed = tryParseJSON(evt.data);
      const imp = typeof parsed === 'object' && parsed ? (parsed.impressions || '') : '';
      const clicks = typeof parsed === 'object' && parsed ? (parsed.clicks || '') : '';
      const spend = typeof parsed === 'object' && parsed ? (parsed.spend || '') : '';
      const roas = typeof parsed === 'object' && parsed ? (parsed.roas || '') : '';
      return [
        evt.campaignId || selectedCampaign,
        ts > 0 ? new Date(ts * 1000).toISOString() : '',
        EVENT_TYPES[t] || t,
        bn,
        imp, clicks, spend, roas,
        typeof evt.data === 'string' ? `"${evt.data.replace(/"/g, '""')}"` : '',
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `analytics_${selectedCampaign}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── Spend Over Time (cumulative) ──────────────────────────
  const spendChartData = useMemo(() => {
    if (!deliveryMetrics) return null;
    let cumSpend = 0;
    const cumData = deliveryMetrics.spend.map(s => {
      cumSpend += s;
      return parseFloat(cumSpend.toFixed(2));
    });
    return {
      labels: deliveryMetrics.labels.map((_, i) => `D${i + 1}`),
      datasets: [
        {
          label: 'Per-Event Spend ($)',
          data: deliveryMetrics.spend,
          backgroundColor: 'rgba(255, 158, 0, 0.2)',
          borderColor: 'rgba(255, 158, 0, 1)',
          borderWidth: 2,
          tension: 0.4,
          yAxisID: 'y1',
        },
        {
          label: 'Cumulative Spend ($)',
          data: cumData,
          backgroundColor: 'rgba(6, 214, 160, 0.1)',
          borderColor: 'rgba(6, 214, 160, 1)',
          borderWidth: 2,
          tension: 0.4,
          fill: true,
          yAxisID: 'y',
        },
      ],
    };
  }, [deliveryMetrics]);

  if (!contract) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">🦊</div>
          <h3>Connect your wallet to view analytics</h3>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-container flex-center" style={{ padding: '4rem' }}>
        <span className="spinner" style={{ width: 40, height: 40 }}></span>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="flex-between">
          <div>
            <h1>📊 Campaign Analytics</h1>
            <p>Visual insights into campaign performance and event activity</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
            {lastRefresh && (
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                Updated {lastRefresh.toLocaleTimeString()}
              </span>
            )}
            <button
              className="btn btn-sm btn-secondary"
              onClick={exportCSV}
              disabled={filteredEvents.length === 0}
              id="export-csv-btn"
            >
              📥 Export CSV
            </button>
            <button
              className={`btn btn-sm ${autoRefresh ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setAutoRefresh(!autoRefresh)}
              id="auto-refresh-toggle"
            >
              {autoRefresh ? (
                <><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', backgroundColor: '#06d6a0', marginRight: 6, animation: 'pulse 1.5s infinite' }}></span>LIVE · {countdown}s</>
              ) : (
                '⏸ Paused'
              )}
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => loadData(false)}
              id="manual-refresh-btn"
            >
              🔄 Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Campaign Filter */}
      <div className="card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" htmlFor="analytics-campaign-filter">Filter by Campaign</label>
          <select
            id="analytics-campaign-filter"
            className="form-select"
            value={selectedCampaign}
            onChange={(e) => setSelectedCampaign(e.target.value)}
          >
            <option value="all">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>{c.id}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats Row */}
      <div className="stats-grid" style={{ marginBottom: 'var(--space-2xl)' }}>
        <div className="stat-card cyan">
          <div className="stat-label">Total Budget</div>
          <div className="stat-value">${(stats.totalBudget / 100).toLocaleString()}</div>
        </div>
        <div className="stat-card purple">
          <div className="stat-label">Total Events</div>
          <div className="stat-value">{stats.totalEvents}</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-label">Delivery Reports</div>
          <div className="stat-value">{stats.deliveryCount}</div>
        </div>
        <div className="stat-card orange">
          <div className="stat-label">Total Ad Spend</div>
          <div className="stat-value">${stats.totalSpend.toLocaleString()}</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid-2" style={{ marginBottom: 'var(--space-2xl)' }}>
        {/* Event Type Distribution */}
        <div className="card">
          <div className="card-title">Event Type Distribution</div>
          <div style={{ position: 'relative', height: '300px', marginTop: 'var(--space-lg)' }}>
            <Doughnut
              data={eventTypeData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'bottom', labels: { padding: 16, usePointStyle: true, pointStyleWidth: 10 } },
                },
                cutout: '65%',
              }}
            />
          </div>
        </div>

        {/* Budget Comparison */}
        <div className="card">
          <div className="card-title">Budget by Campaign ($)</div>
          <div style={{ position: 'relative', height: '300px', marginTop: 'var(--space-lg)' }}>
            <Bar
              data={budgetData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                  y: {
                    beginAtZero: true,
                    ticks: { callback: (v) => `$${v.toLocaleString()}` },
                    grid: { color: 'rgba(148, 163, 184, 0.06)' },
                  },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Event Activity Timeline */}
      {eventTimelineData && (
        <div className="card" style={{ marginBottom: 'var(--space-2xl)' }}>
          <div className="card-title">Event Activity Over Time</div>
          <div style={{ position: 'relative', height: '320px', marginTop: 'var(--space-lg)' }}>
            <Line
              data={eventTimelineData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                  legend: { position: 'top', labels: { usePointStyle: true, pointStyleWidth: 10 } },
                },
                scales: {
                  y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    title: { display: true, text: 'Cumulative', color: 'rgba(6, 214, 160, 0.8)' },
                    grid: { color: 'rgba(148, 163, 184, 0.06)' },
                  },
                  y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    title: { display: true, text: 'Per Day', color: 'rgba(123, 97, 255, 0.8)' },
                    grid: { drawOnChartArea: false },
                  },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      )}

      {/* Delivery Metrics */}
      {deliveryChartData && (
        <div className="card" style={{ marginBottom: 'var(--space-2xl)' }}>
          <div className="card-title">Delivery Metrics — Impressions vs Clicks</div>
          <div style={{ position: 'relative', height: '320px', marginTop: 'var(--space-lg)' }}>
            <Bar
              data={deliveryChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'top', labels: { usePointStyle: true, pointStyleWidth: 10 } },
                },
                scales: {
                  y: {
                    beginAtZero: true,
                    ticks: { callback: (v) => v >= 1000 ? `${(v / 1000).toFixed(0)}K` : v },
                    grid: { color: 'rgba(148, 163, 184, 0.06)' },
                  },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      )}

      {/* Spend & ROAS Chart */}
      {spendChartData && (
        <div className="card" style={{ marginBottom: 'var(--space-2xl)' }}>
          <div className="card-title">💰 Spend Tracking — Per Event & Cumulative</div>
          <div style={{ position: 'relative', height: '320px', marginTop: 'var(--space-lg)' }}>
            <Line
              data={spendChartData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                  legend: { position: 'top', labels: { usePointStyle: true, pointStyleWidth: 10 } },
                },
                scales: {
                  y: {
                    type: 'linear', position: 'left',
                    title: { display: true, text: 'Cumulative ($)', color: 'rgba(6,214,160,0.8)' },
                    ticks: { callback: (v) => `$${v.toLocaleString()}` },
                    grid: { color: 'rgba(148,163,184,0.06)' },
                  },
                  y1: {
                    type: 'linear', position: 'right',
                    title: { display: true, text: 'Per Event ($)', color: 'rgba(255,158,0,0.8)' },
                    ticks: { callback: (v) => `$${v.toLocaleString()}` },
                    grid: { drawOnChartArea: false },
                  },
                  x: { grid: { display: false } },
                },
              }}
            />
          </div>
        </div>
      )}

      {/* Anomaly Detection */}
      <AnomalyDetector events={filteredEvents} campaigns={campaigns} selectedCampaign={selectedCampaign} />
    </div>
  );
}
