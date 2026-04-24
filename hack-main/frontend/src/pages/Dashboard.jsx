import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { formatBudget, formatTimestamp, EVENT_TYPES, EVENT_TYPE_COLORS } from '../utils/blockchain';
import { fetchFromIPFS } from '../utils/pinata';

export default function Dashboard({ contract, role }) {
  const [campaigns, setCampaigns] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [stats, setStats] = useState({ totalCampaigns: 0, totalEvents: 0, totalBudget: 0 });
  const [loading, setLoading] = useState(true);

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
      const campaignList = [];
      const allEvents = [];

      for (const id of ids) {
        const campaign = await contract.getCampaign(id);
        const events = await contract.getEventHistory(id);
        totalEvents += events.length;
        totalBudget += campaign.budget;

        let isCompleted = false;
        let liveStats = { impressions: 0, clicks: 0 };
        
        let meta = { targetImpressions: 0, targetClicks: 0 };
        try {
          const stored = localStorage.getItem(`camp_meta_${id}`);
          if (stored) meta = JSON.parse(stored);
        } catch (e) {}

        // Check if any off-chain event exists
        let latestIpfs = null;
        for (let i = events.length - 1; i >= 0; i--) {
           if (Number(events[i].eventType) === 5 && events[i].isOffChain) {
              latestIpfs = events[i].data;
              break;
           }
        }

        if (latestIpfs) {
           const data = await fetchFromIPFS(latestIpfs);
           if (data) {
              liveStats = data;
              if (meta.targetImpressions && meta.targetClicks) {
                 if (parseInt(data.impressions) >= parseInt(meta.targetImpressions) && 
                     parseInt(data.clicks) >= parseInt(meta.targetClicks)) {
                    isCompleted = true;
                 }
              }
           }
        }

        campaignList.push({
          id,
          budget: campaign.budget,
          owner: campaign.owner,
          createdAt: campaign.createdAt,
          eventCount: events.length,
          isCompleted,
          liveStats
        });

        events.forEach((evt, idx) => {
          allEvents.push({ ...evt, campaignId: id, index: idx });
        });
      }

      // Sort events by timestamp, most recent first
      allEvents.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));

      setCampaigns(campaignList);
      setRecentEvents(allEvents.slice(0, 8));
      setStats({
        totalCampaigns: ids.length,
        totalEvents,
        totalBudget,
      });
    } catch (err) {
      console.error('Failed to load data:', err);
    }
    setLoading(false);
  }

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

  return (
    <div className="page-container">
      <div className="demo-act-header" style={{ marginBottom: 'var(--space-2xl)' }}>
        <div className="demo-act-icon">
          {role === 'advertiser' ? '🎯' : '📈'}
        </div>
        <div>
          <div className="demo-act-num">ROLE ACCOUNT</div>
          <h2 className="demo-act-title">{role === 'advertiser' ? 'Advertiser Command Center' : 'Publisher Monetization Portal'}</h2>
          <p className="demo-act-tagline">{role === 'advertiser' ? 'Fund ad campaigns automatically linked to verifiable Merkle proofs.' : 'Track incoming budgets, sync API events, and claim verified payouts.'}</p>
        </div>
      </div>

      <div className="demo-act" style={{ animation: 'demoFadeIn 0.4s ease forwards' }}>

      {/* Stats */}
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

      {/* Campaigns Grid */}
      <div style={{ marginBottom: 'var(--space-2xl)' }}>
        <div className="flex-between" style={{ marginBottom: 'var(--space-lg)' }}>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>{role === 'advertiser' ? 'My Funded Campaigns' : 'Active Sponsored Campaigns'}</h2>
          {role === 'advertiser' && <Link to="/flow/new" className="btn btn-primary btn-sm">+ New Campaign</Link>}
        </div>

        {campaigns.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <h3>No campaigns registered</h3>
            <p>Register your first campaign to get started</p>
          </div>
        ) : (
          <div className="campaigns-grid">
            {campaigns.map((c) => {
              const targetUrl = c.isCompleted 
                ? `/verify/${encodeURIComponent(c.id)}` 
                : `/flow/${role === 'advertiser' ? 'adv' : 'pub'}/${encodeURIComponent(c.id)}`;
              
              return (
              <Link to={targetUrl} className="campaign-card" key={c.id} style={{ border: c.isCompleted ? '1px solid var(--accent-green)' : '' }}>
                <div className="flex-between">
                  <div className="campaign-id">{c.id}</div>
                  {c.isCompleted && <span className="badge badge-success" style={{ fontSize: '0.65rem' }}>✅ GOAL MET</span>}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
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
                    <span className="meta-label">Owner</span>
                    <span className="meta-value" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                      {c.owner.slice(0, 6)}...{c.owner.slice(-4)}
                    </span>
                  </div>
                </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Events */}
      {recentEvents.length > 0 && (
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: 'var(--space-lg)' }}>
            Recent Events
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
            {recentEvents.map((evt, i) => {
              const typeNum = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
              const colorClass = EVENT_TYPE_COLORS[typeNum] || 'custom';
              return (
                <div key={i} className="card" style={{ padding: 'var(--space-md) var(--space-lg)' }}>
                  <div className="flex-between">
                    <div className="flex-gap" style={{ alignItems: 'center' }}>
                      <span className={`event-type-badge ${colorClass}`}>
                        {EVENT_TYPES[typeNum]}
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--accent-cyan)' }}>
                        {evt.campaignId}
                      </span>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                      {formatTimestamp(evt.timestamp)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
