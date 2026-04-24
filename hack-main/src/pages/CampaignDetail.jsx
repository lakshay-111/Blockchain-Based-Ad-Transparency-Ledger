import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import EventTimeline from '../components/EventTimeline';
import HashChainViz from '../components/HashChainViz';
import MerkleTreeViz from '../components/MerkleTreeViz';
import AnomalyDetector from '../components/AnomalyDetector';
import { formatBudget, formatTimestamp, shortAddress } from '../utils/blockchain';
import { generateAuditReport } from '../utils/reportGenerator';

export default function CampaignDetail({ contract }) {
  const { id } = useParams();
  const campaignId = decodeURIComponent(id);
  const [campaign, setCampaign] = useState(null);
  const [events, setEvents] = useState([]);
  const [activeTab, setActiveTab] = useState('timeline');
  const [chainValid, setChainValid] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [merkleRoot, setMerkleRoot] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!contract) return;
    loadCampaign();
  }, [contract, campaignId]);

  async function loadCampaign() {
    setLoading(true);
    try {
      const c = await contract.getCampaign(campaignId);
      const evts = await contract.getEventHistory(campaignId);
      const root = await contract.getMerkleRoot(campaignId);

      setCampaign(c);
      setEvents(evts);
      setMerkleRoot(root);
    } catch (err) {
      console.error('Error loading campaign:', err);
    }
    setLoading(false);
  }

  async function verifyChain() {
    setVerifying(true);
    try {
      const [valid, brokenAt] = await contract.verifyEventChain(campaignId);
      setChainValid({ valid, brokenAt: Number(brokenAt) });
    } catch (err) {
      console.error('Verification failed:', err);
      setChainValid({ valid: false, error: err.message });
    }
    setVerifying(false);
  }

  async function handleExportReport() {
    setExporting(true);
    try {
      // Run verification if not already done
      let verification = chainValid;
      if (!verification) {
        const [valid, brokenAt] = await contract.verifyEventChain(campaignId);
        verification = { valid, brokenAt: Number(brokenAt) };
        setChainValid(verification);
      }

      generateAuditReport({
        campaignId,
        campaign,
        events,
        merkleRoot,
        chainVerification: verification,
        anomalies: [],
      });
    } catch (err) {
      console.error('Export failed:', err);
    }
    setExporting(false);
  }

  if (!contract) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">🦊</div>
          <h3>Connect your wallet</h3>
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

  if (!campaign) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">❌</div>
          <h3>Campaign not found</h3>
          <Link to="/" className="btn btn-secondary" style={{ marginTop: '1rem' }}>Back to Dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      {/* Header */}
      <div style={{ marginBottom: 'var(--space-lg)' }}>
        <Link to="/" style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>← Back to Dashboard</Link>
      </div>

      <div className="page-header">
        <h1>{campaignId}</h1>
        <p>Campaign lifecycle events recorded immutably on Ethereum Sepolia</p>
      </div>

      {/* Campaign Info Card */}
      <div className="stats-grid" style={{ marginBottom: 'var(--space-2xl)' }}>
        <div className="stat-card cyan">
          <div className="stat-label">Budget</div>
          <div className="stat-value">{formatBudget(campaign.budget)}</div>
        </div>
        <div className="stat-card purple">
          <div className="stat-label">Events</div>
          <div className="stat-value">{events.length}</div>
        </div>
        <div className="stat-card blue">
          <div className="stat-label">Owner</div>
          <div className="stat-value mono">{shortAddress(campaign.owner)}</div>
        </div>
        <div className="stat-card orange">
          <div className="stat-label">Created</div>
          <div className="stat-value" style={{ fontSize: '1rem' }}>{formatTimestamp(campaign.createdAt)}</div>
        </div>
      </div>

      {/* Merkle Root */}
      <div className="card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div className="flex-between">
          <div>
            <div className="card-title">🏔 Merkle Root</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--accent-cyan)', marginTop: '6px', wordBreak: 'break-all' }}>
              {merkleRoot}
            </div>
          </div>
          <div className="flex-gap">
          <button
            className="btn btn-primary btn-sm"
            onClick={verifyChain}
            disabled={verifying}
            id="verify-chain-btn"
          >
            {verifying ? <><span className="spinner"></span> Verifying...</> : '🔍 Verify Chain'}
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleExportReport}
            disabled={exporting}
            id="export-report-btn"
          >
            {exporting ? <><span className="spinner"></span> Generating...</> : '📄 Export Report'}
          </button>
          </div>
        </div>

        {chainValid !== null && (
          <div className={`verify-result ${chainValid.valid ? 'success' : 'failure'}`}>
            <div className="verify-icon">{chainValid.valid ? '✅' : '❌'}</div>
            <div className="verify-text">
              <h3>{chainValid.valid ? 'Hash Chain Intact' : 'Chain Broken!'}</h3>
              <p>
                {chainValid.valid
                  ? `All ${events.length} events verified. No tampering detected.`
                  : `Chain broken at event index ${chainValid.brokenAt}`}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button className={`tab ${activeTab === 'timeline' ? 'active' : ''}`} onClick={() => setActiveTab('timeline')}>
          📋 Event Timeline
        </button>
        <button className={`tab ${activeTab === 'hashchain' ? 'active' : ''}`} onClick={() => setActiveTab('hashchain')}>
          🔗 Hash Chain
        </button>
        <button className={`tab ${activeTab === 'merkle' ? 'active' : ''}`} onClick={() => setActiveTab('merkle')}>
          🌳 Merkle Tree
        </button>
      </div>

      {/* Tab Content */}
      <div className="card">
        {activeTab === 'timeline' && <EventTimeline events={events} />}
        {activeTab === 'hashchain' && <HashChainViz events={events} />}
        {activeTab === 'merkle' && <MerkleTreeViz events={events} />}
      </div>

      {/* Anomaly Detection */}
      <div className="card" style={{ marginTop: 'var(--space-xl)' }}>
        <AnomalyDetector events={events} campaigns={campaign ? [{ id: campaignId, ...campaign }] : []} selectedCampaign={campaignId} />
      </div>
    </div>
  );
}
