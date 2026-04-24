import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ethers } from 'ethers';
import { formatBudget, formatTimestamp, EVENT_TYPES, EVENT_TYPE_COLORS } from '../utils/blockchain';
import { fetchFromIPFS } from '../utils/pinata';
import HashChainViz from '../components/HashChainViz';
import MerkleTreeViz from '../components/MerkleTreeViz';

export default function VerifyPage({ contract }) {
  const { id } = useParams();
  const [campaign, setCampaign] = useState(null);
  const [eventHistory, setEventHistory] = useState([]);
  const [liveData, setLiveData] = useState({ impressions: 0, clicks: 0 });
  const [root, setRoot] = useState('');
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState(null);

  const loadProof = useCallback(async () => {
    if (!contract || !id) return;
    setLoading(true);
    try {
      const camp = await contract.getCampaign(id);
      const history = await contract.getEventHistory(id);
      const mRoot = await contract.getMerkleRoot(id);
      
      setCampaign(camp);
      setEventHistory(history);
      setRoot(mRoot);

      // Load target metadata
      const stored = localStorage.getItem(`camp_meta_${id}`);
      if (stored) setMeta(JSON.parse(stored));

      // Fetch latest IPFS data
      let latestIpfs = null;
      for (let i = history.length - 1; i >= 0; i--) {
        if (Number(history[i].eventType) === 5 && history[i].isOffChain) {
          latestIpfs = history[i].data;
          break;
        }
      }

      if (latestIpfs) {
        const data = await fetchFromIPFS(latestIpfs);
        if (data) setLiveData(data);
      }
    } catch (err) {
      console.error("Failed to load proof:", err);
    }
    setLoading(false);
  }, [contract, id]);

  useEffect(() => {
    loadProof();
  }, [loadProof]);

  if (loading) {
    return (
      <div className="page-container flex-center">
        <span className="spinner"></span>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <h3>Campaign Not Found</h3>
          <p>The record for {id} could not be retrieved from the blockchain.</p>
          <Link to="/" className="btn btn-secondary">Back to Dashboard</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div style={{ marginBottom: 'var(--space-xl)' }}>
        <Link to="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.85rem' }}>← Back to Dashboard</Link>
      </div>

      <div className="demo-act-header" style={{ marginBottom: 'var(--space-2xl)' }}>
        <div className="demo-act-icon" style={{ background: 'var(--accent-green)', color: '#000' }}>✅</div>
        <div>
          <div className="demo-act-num" style={{ color: 'var(--accent-green)' }}>TRUSTLESS VERIFICATION</div>
          <h2 className="demo-act-title">Certificate of Proof</h2>
          <p className="demo-act-tagline">This campaign delivery is sealed and verified by the Ethereum Blockchain.</p>
        </div>
      </div>

      <div className="demo-layout" style={{ gap: 'var(--space-2xl)' }}>
        <div className="demo-act-container" style={{ flex: '1.5' }}>
          <div className="card" style={{ marginBottom: 'var(--space-xl)', border: '1px solid var(--accent-green/20)' }}>
            <div className="card-header">
              <h3 className="card-title">Final Delivery Stats</h3>
              <span className="badge badge-success">Verified Complete</span>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-xl)', marginTop: 'var(--space-md)' }}>
              <div className="stat-card" style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.1)' }}>
                <div className="stat-label">Total Impressions</div>
                <div className="stat-value" style={{ color: 'var(--accent-green)' }}>{liveData.impressions}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>Target: {meta?.targetImpressions || 'N/A'}</div>
              </div>
              <div className="stat-card" style={{ background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.1)' }}>
                <div className="stat-label">Total Clicks</div>
                <div className="stat-value" style={{ color: 'var(--accent-green)' }}>{liveData.clicks}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>Target: {meta?.targetClicks || 'N/A'}</div>
              </div>
            </div>

            <div style={{ marginTop: 'var(--space-xl)', paddingTop: 'var(--space-md)', borderTop: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>On-Chain Merkle Root</span>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>Block: {Number(campaign.createdAt)}</span>
              </div>
              <div style={{ background: 'rgba(0,0,0,0.3)', padding: 'var(--space-md)', borderRadius: 'var(--radius-sm)', fontFamily: 'var(--font-mono)', fontSize: '0.9rem', color: 'var(--accent-cyan)', wordBreak: 'break-all', border: '1px dashed var(--border-medium)' }}>
                {root}
              </div>
            </div>
          </div>

          <div className="card" style={{ background: 'rgba(10, 17, 30, 0.4)' }}>
            <h3 className="card-title" style={{ marginBottom: 'var(--space-lg)' }}>Campaign Merkle Tree Architecture</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 'var(--space-xl)' }}>
              This diagram shows how individual traffic events were hashed and nested into the single 32-byte root stored on the Ethereum network. Any change to a single click record would invalidate the entire tree.
            </p>
            <MerkleTreeViz events={eventHistory} />
          </div>
        </div>

        <div className="demo-escrow-tracker" style={{ flex: '1', position: 'sticky', top: 'var(--space-xl)' }}>
            <div className="card" style={{ background: 'var(--bg-tertiary)' }}>
              <div className="demo-explainer-label">Campaign Details</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)', marginTop: 'var(--space-md)' }}>
                <div className="flex-between">
                   <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Campaign ID</span>
                   <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{id}</span>
                </div>
                <div className="flex-between">
                   <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Total Budget</span>
                   <span style={{ fontWeight: 600 }}>{formatBudget(campaign.budget)}</span>
                </div>
                <div className="flex-between">
                   <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Publisher</span>
                   <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>{campaign.publisher.slice(0, 6)}...{campaign.publisher.slice(-4)}</span>
                </div>
              </div>

              <div style={{ marginTop: 'var(--space-xl)', borderTop: '1px solid var(--border-subtle)', paddingTop: 'var(--space-lg)' }}>
                 <h4 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 'var(--space-md)' }}>Chronological Hash Chain</h4>
                 <HashChainViz events={eventHistory} />
              </div>

              <button className="btn btn-secondary btn-sm" style={{ width: '100%', marginTop: 'var(--space-xl)' }} onClick={() => window.print()}>
                📄 Export Proof Receipt
              </button>
            </div>
        </div>
      </div>
    </div>
  );
}
