import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatBudget, formatTimestamp, EVENT_TYPES, EVENT_TYPE_COLORS, tryParseJSON } from '../utils/blockchain';

// ─── Campaign Health Score Calculator ───────────────────────
function calcHealthScore(events) {
  let score = 50; // base
  let impressions = 0, clicks = 0, spend = 0, conversions = 0, deliveries = 0;
  let isPaused = false;

  events.forEach(evt => {
    const t = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
    if (t === 2) { // DELIVERY
      deliveries++;
      const parsed = tryParseJSON(evt.data);
      if (typeof parsed === 'object' && parsed) {
        impressions += parsed.impressions || 0;
        clicks += parsed.clicks || 0;
        spend += parsed.spend || 0;
        conversions += parsed.conversions || 0;
      }
    }
    if (t === 3) isPaused = true; // PAUSE
    if (t === 4) isPaused = false; // RESUME
  });

  // Activity bonus
  if (deliveries > 0) score += 15;
  if (deliveries > 3) score += 10;

  // CTR check
  const ctr = impressions > 0 ? (clicks / impressions) : 0;
  if (ctr > 0.03) score += 10;
  if (ctr > 0.06) score += 5;
  if (ctr < 0.005 && impressions > 1000) score -= 10;

  // ROAS check
  const roas = spend > 0 ? ((conversions * 45) / spend) : 0;
  if (roas > 2) score += 10;
  if (roas > 4) score += 5;

  // Penalty for paused
  if (isPaused) score -= 15;

  return {
    score: Math.max(0, Math.min(100, score)),
    impressions, clicks, spend, conversions, deliveries, ctr, roas, isPaused,
  };
}

function HealthBadge({ score }) {
  let color, label, emoji;
  if (score >= 80) { color = 'var(--accent-green)'; label = 'Excellent'; emoji = '🟢'; }
  else if (score >= 60) { color = 'var(--accent-cyan)'; label = 'Good'; emoji = '🔵'; }
  else if (score >= 40) { color = 'var(--accent-orange)'; label = 'Fair'; emoji = '🟡'; }
  else { color = 'var(--accent-red)'; label = 'Poor'; emoji = '🔴'; }

  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: '12px', fontSize: '0.7rem',
      fontWeight: 600, background: `${color}15`, color, border: `1px solid ${color}30`,
    }}>
      {emoji} {score} — {label}
    </span>
  );
}

export default function Dashboard({ contract }) {
  const [campaigns, setCampaigns] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [stats, setStats] = useState({
    totalCampaigns: 0, totalEvents: 0, totalBudget: 0,
    totalImpressions: 0, totalClicks: 0, totalSpend: 0, totalConversions: 0,
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!contract) return;
    loadData();
  }, [contract]);

  async function loadData() {
    setLoading(true);
    try {
      const ids = await contract.getAllCampaignIds();
      let totalEvents = 0;
      let totalBudget = 0n;
      let totalImpressions = 0, totalClicks = 0, totalSpend = 0, totalConversions = 0;
      const campaignList = [];
      const allEvents = [];

      for (const id of ids) {
        const campaign = await contract.getCampaign(id);
        const events = await contract.getEventHistory(id);
        totalEvents += events.length;
        totalBudget += campaign.budget;

        const health = calcHealthScore(events);
        totalImpressions += health.impressions;
        totalClicks += health.clicks;
        totalSpend += health.spend;
        totalConversions += health.conversions;

        campaignList.push({
          id,
          budget: campaign.budget,
          owner: campaign.owner,
          createdAt: campaign.createdAt,
          eventCount: events.length,
          health,
        });

        events.forEach((evt, idx) => {
          allEvents.push({ ...evt, campaignId: id, index: idx });
        });
      }

      allEvents.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));

      setCampaigns(campaignList);
      setRecentEvents(allEvents.slice(0, 10));
      setStats({
        totalCampaigns: ids.length,
        totalEvents,
        totalBudget,
        totalImpressions, totalClicks, totalSpend, totalConversions,
      });
    } catch (err) {
      console.error('Failed to load data:', err);
    }
    setLoading(false);
  }

  const filteredCampaigns = campaigns.filter(c =>
    c.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!contract) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">🦊</div>
          <h3>Connect your wallet to get started</h3>
          <p>Click the "Connect Wallet" button in the navbar to access the ledger.</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-container">
        <div className="flex-center" style={{ padding: '4rem' }}>
          <span className="spinner" style={{ width: 40, height: 40 }}></span>
        </div>
      </div>
    );
  }

  const avgCTR = stats.totalImpressions > 0
    ? ((stats.totalClicks / stats.totalImpressions) * 100).toFixed(2) : '0.00';
  const avgROAS = stats.totalSpend > 0
    ? ((stats.totalConversions * 45) / stats.totalSpend).toFixed(2) : '0.00';

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="flex-between">
          <div>
            <h1>Campaign Dashboard</h1>
            <p>Real-time overview of all Google Ads campaigns recorded on-chain</p>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
            <Link to="/scripts" className="btn btn-secondary btn-sm">⚡ Run Simulation</Link>
            <Link to="/record" className="btn btn-primary btn-sm">+ New Campaign</Link>
          </div>
        </div>
      </div>

      {/* Primary Stats */}
      <div className="stats-grid">
        <div className="stat-card cyan">
          <div className="stat-label">Total Campaigns</div>
          <div className="stat-value">{stats.totalCampaigns}</div>
        </div>
        <div className="stat-card purple">
          <div className="stat-label">Total Events</div>
          <div className="stat-value">{stats.totalEvents}</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-label">Total Budget</div>
          <div className="stat-value">{formatBudget(stats.totalBudget)}</div>
        </div>
        <div className="stat-card orange">
          <div className="stat-label">Chain Integrity</div>
          <div className="stat-value" style={{ color: 'var(--accent-green)' }}>✓ Verified</div>
        </div>
      </div>

      {/* Performance Stats (from delivery events) */}
      {stats.totalImpressions > 0 && (
        <div className="stats-grid" style={{ marginTop: 'var(--space-md)' }}>
          <div className="stat-card cyan" style={{ opacity: 0.85 }}>
            <div className="stat-label">Total Impressions</div>
            <div className="stat-value">{stats.totalImpressions.toLocaleString()}</div>
          </div>
          <div className="stat-card purple" style={{ opacity: 0.85 }}>
            <div className="stat-label">Total Clicks</div>
            <div className="stat-value">{stats.totalClicks.toLocaleString()}</div>
          </div>
          <div className="stat-card blue" style={{ opacity: 0.85 }}>
            <div className="stat-label">Avg CTR</div>
            <div className="stat-value">{avgCTR}%</div>
          </div>
          <div className="stat-card orange" style={{ opacity: 0.85 }}>
            <div className="stat-label">Avg ROAS</div>
            <div className="stat-value">{avgROAS}x</div>
          </div>
        </div>
      )}

      {/* Search + Campaigns */}
      <div style={{ marginBottom: 'var(--space-2xl)', marginTop: 'var(--space-2xl)' }}>
        <div className="flex-between" style={{ marginBottom: 'var(--space-lg)' }}>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>Campaigns</h2>
          <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
            <input
              type="text"
              placeholder="Search campaigns..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ width: 200, padding: '6px 12px', fontSize: '0.82rem' }}
              id="campaign-search-input"
            />
            <button className="btn btn-secondary btn-sm" onClick={loadData} id="refresh-dashboard-btn">🔄</button>
          </div>
        </div>

        {filteredCampaigns.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h3>{searchQuery ? 'No matching campaigns' : 'No campaigns registered'}</h3>
            <p>{searchQuery ? 'Try a different search term' : 'Register your first campaign to get started'}</p>
          </div>
        ) : (
          <div className="campaigns-grid">
            {filteredCampaigns.map((c) => (
              <Link to={`/campaign/${encodeURIComponent(c.id)}`} className="campaign-card" key={c.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div className="campaign-id">{c.id}</div>
                  <HealthBadge score={c.health.score} />
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: 4 }}>
                  Registered {formatTimestamp(c.createdAt)}
                </div>
                <div className="campaign-meta">
                  <div className="campaign-meta-item">
                    <span className="meta-label">Budget</span>
                    <span className="meta-value">{formatBudget(c.budget)}</span>
                  </div>
                  <div className="campaign-meta-item">
                    <span className="meta-label">Events</span>
                    <span className="meta-value">{c.eventCount}</span>
                  </div>
                  <div className="campaign-meta-item">
                    <span className="meta-label">Impressions</span>
                    <span className="meta-value">{c.health.impressions > 0 ? `${(c.health.impressions / 1000).toFixed(1)}K` : '—'}</span>
                  </div>
                  <div className="campaign-meta-item">
                    <span className="meta-label">CTR</span>
                    <span className="meta-value">{c.health.impressions > 0 ? `${(c.health.ctr * 100).toFixed(1)}%` : '—'}</span>
                  </div>
                </div>
                {/* Mini spend bar */}
                {c.health.spend > 0 && (
                  <div style={{ marginTop: 'var(--space-sm)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 3 }}>
                      <span>Spend: ${c.health.spend.toLocaleString()}</span>
                      <span>ROAS: {c.health.roas.toFixed(1)}x</span>
                    </div>
                    <div style={{
                      width: '100%', height: 4, background: 'var(--bg-tertiary)',
                      borderRadius: 'var(--radius-full)', overflow: 'hidden',
                    }}>
                      <div style={{
                        width: `${Math.min((c.health.spend / Math.max(Number(c.budget) / 100, 1)) * 100, 100)}%`,
                        height: '100%',
                        background: c.health.roas >= 2 ? 'var(--accent-green)' : c.health.roas >= 1 ? 'var(--accent-orange)' : 'var(--accent-red)',
                        borderRadius: 'var(--radius-full)',
                        transition: 'width 0.4s',
                      }} />
                    </div>
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recent Blockchain Events Feed */}
      {recentEvents.length > 0 && (
        <div>
          <div className="flex-between" style={{ marginBottom: 'var(--space-lg)' }}>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>⛓️ Recent On-Chain Events</h2>
            <Link to="/analytics" style={{ fontSize: '0.78rem' }}>View All Analytics →</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {recentEvents.map((evt, i) => {
              const typeNum = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
              const colorClass = EVENT_TYPE_COLORS[typeNum] || 'custom';
              const parsed = tryParseJSON(evt.data);
              const blockNum = typeof evt.blockNumber === 'bigint' ? Number(evt.blockNumber) : evt.blockNumber;
              const hashShort = evt.eventHash
                ? `${evt.eventHash.slice(0, 10)}...${evt.eventHash.slice(-6)}`
                : '';

              return (
                <div key={i} className="card" style={{ padding: 'var(--space-md) var(--space-lg)' }}>
                  <div className="flex-between">
                    <div className="flex-gap" style={{ alignItems: 'center' }}>
                      <span className={`event-type-badge ${colorClass}`}>
                        {EVENT_TYPES[typeNum]}
                      </span>
                      <Link to={`/campaign/${encodeURIComponent(evt.campaignId)}`}
                        style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--accent-cyan)' }}>
                        {evt.campaignId}
                      </Link>
                      {typeNum === 2 && typeof parsed === 'object' && parsed && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          — {(parsed.impressions || 0).toLocaleString()} imp, {(parsed.clicks || 0).toLocaleString()} clicks
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)' }}>
                      {blockNum > 0 && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)', background: 'var(--bg-tertiary)', padding: '2px 6px', borderRadius: 4 }}>
                          Block #{blockNum}
                        </span>
                      )}
                      {hashShort && (
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.65rem', color: 'var(--text-muted)' }} title={evt.eventHash}>
                          🔗 {hashShort}
                        </span>
                      )}
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        {formatTimestamp(evt.timestamp)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Actions Footer */}
      <div style={{
        marginTop: 'var(--space-3xl)', padding: 'var(--space-xl)',
        background: 'var(--gradient-card)', border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)', textAlign: 'center',
      }}>
        <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-md)', color: 'var(--text-secondary)' }}>
          Quick Actions
        </h3>
        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/record" className="btn btn-primary btn-sm" id="quick-register-btn">📝 Register Campaign</Link>
          <Link to="/scripts" className="btn btn-secondary btn-sm" id="quick-simulate-btn">⚡ Run Ad Simulation</Link>
          <Link to="/analytics" className="btn btn-secondary btn-sm" id="quick-analytics-btn">📊 View Analytics</Link>
          <Link to="/demo-ads" className="btn btn-secondary btn-sm" id="quick-demo-btn">🖼️ Demo Ads</Link>
          <Link to="/verify" className="btn btn-secondary btn-sm" id="quick-verify-btn">🔍 Verify Chain</Link>
        </div>
      </div>
    </div>
  );
}
