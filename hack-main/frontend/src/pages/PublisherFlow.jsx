import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ethers } from 'ethers';
import { formatBudget, formatTimestamp } from '../utils/blockchain';
import { uploadJSONToPinata, fetchFromIPFS } from '../utils/pinata';
import TrafficSimulator from '../components/TrafficSimulator';
import HashChainViz from '../components/HashChainViz';
import MerkleTreeViz from '../components/MerkleTreeViz';

const ACTS = [
  {
    num: 1,
    title: 'Claim Campaign',
    icon: '📋',
    tagline: 'Connect to an Advertiser\'s campaign',
    narrative: 'Input the Campaign ID provided by the Advertiser to link your publisher account to their escrow contract.',
  },
  {
    num: 2,
    title: 'Generate Traffic',
    icon: '📡',
    tagline: 'Stream Web2 off-chain delivery data',
    narrative: 'Simulate high-throughput ad networking. These thousands of events occur off-chain to avoid exorbitant gas fees while preserving metrics.',
  },
  {
    num: 3,
    title: 'Batch Commit',
    icon: '🔗',
    tagline: 'Seal delivery with cryptographical proof',
    narrative: 'Take a snapshot of the off-chain traffic and commit it to the blockchain. This generates an immutable Merkle root representing your precise delivery counts.',
  },
  {
    num: 4,
    title: 'Collect Payout',
    icon: '💸',
    tagline: 'Claim your verifiable earnings',
    narrative: 'Once your root aligns with the contract conditions, you can call the payout function to have the contract automatically release your earnings.',
  },
];

const ESCROW_STATUSES = {
  IDLE: { label: 'AWAITING FUNDS', color: 'var(--text-muted)' },
  FUNDING: { label: 'FUNDING...', color: 'var(--accent-orange)' },
  FUNDED: { label: 'FUNDED — LOCKED', color: 'var(--accent-green)' },
  DISPUTED: { label: 'DISPUTE — AUDITING', color: 'var(--accent-red)' },
  REFUNDED: { label: 'REFUNDED TO ADVERTISER', color: 'var(--accent-red)' },
  RELEASED: { label: 'RELEASED TO PUBLISHER', color: 'var(--accent-green)' },
};

export default function PublisherFlow({ contract, address }) {
  const { id } = useParams();
  const [currentAct, setCurrentAct] = useState(0);
  const [completedActs, setCompletedActs] = useState(new Set());
  
  // Form State
  const [campaignId, setCampaignId] = useState('');
  
  // Escrow State
  const [campaignInfo, setCampaignInfo] = useState(null);
  const [escrowBalance, setEscrowBalance] = useState('0');
  const [escrowStatus, setEscrowStatus] = useState('IDLE');
  
  const [liveImpressions, setLiveImpressions] = useState(0);
  const [liveClicks, setLiveClicks] = useState(0);
  const [eventHistory, setEventHistory] = useState([]);
  const [showHashes, setShowHashes] = useState(true);
  
  // UI State
  const [txLoading, setTxLoading] = useState(false);
  const [txMessage, setTxMessage] = useState('');

  // Traffic State (Passed loosely down or duplicated for act 3)
  const [impressions, setImpressions] = useState(0);
  const [clicks, setClicks] = useState(0);

  const refreshCampaignState = useCallback(async () => {
    if (!contract || !campaignId) return;
    try {
      const camp = await contract.getCampaign(campaignId);
      const bal = ethers.formatEther(camp.escrowBalance || 0n);
      setEscrowBalance(bal);
      
      let extraMeta = { targetImpressions: 'N/A', targetClicks: 'N/A' };
      try {
        const stored = localStorage.getItem(`camp_meta_${campaignId}`);
        if (stored) extraMeta = JSON.parse(stored);
      } catch (e) {}

      setCampaignInfo({
        budget: formatBudget(camp.budget),
        eventCount: Number(camp.eventCount),
        createdAt: Number(camp.createdAt),
        owner: camp.owner,
        targetImpressions: extraMeta.targetImpressions,
        targetClicks: extraMeta.targetClicks
      });
      if (bal > 0) {
          // If released vs refunded we can guess based on chain but let's just keep it simple
          setEscrowStatus(camp.escrowBalance > 0 ? 'FUNDED' : 'IDLE');
      }
      
      const history = await contract.getEventHistory(campaignId);
      setEventHistory(history);
      
      let latestIpfs = null;
      for (let i = history.length - 1; i >= 0; i--) {
         if (Number(history[i].eventType) === 5 && history[i].isOffChain) {
            latestIpfs = history[i].data;
            break;
         }
      }
      
      if (latestIpfs) {
         const data = await fetchFromIPFS(latestIpfs);
         if (data) {
             setLiveImpressions(data.impressions || 0);
             setLiveClicks(data.clicks || 0);
         }
      }
      
    } catch {
      // Campaign not created yet
    }
  }, [contract, campaignId]);

  // Fast forward logic
  useEffect(() => {
    if (id) {
       setCampaignId(id);
       setCurrentAct(1); // fast forward to act 2 (Traffic)
       setCompletedActs(new Set([0]));
    } else {
       setCampaignId('');
       setCurrentAct(0);
       setCompletedActs(new Set());
    }
  }, [id]);

  useEffect(() => {
    if (!id) return;
    refreshCampaignState();
    const interval = setInterval(refreshCampaignState, 5000);
    return () => clearInterval(interval);
  }, [refreshCampaignState, id]);

  async function handleAct1() {
    if (!contract || !campaignId) return;
    setTxLoading(true);
    setTxMessage('Verifying campaign exists...');
    try {
      const camp = await contract.getCampaign(campaignId);
      await refreshCampaignState();
      markComplete(0);
      nextAct();
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ Campaign not found. Ensure ID is correct.`);
    }
    setTxLoading(false);
  }

  // Act 3 Commit
  async function handleAct3() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('📦 Uploading snapshot to Pinata IPFS...');
    try {
      const snapshot = {
        impressions,
        clicks,
        timestamp: new Date().toISOString(),
        source: 'publisher-flow',
      };
      
      const cid = await uploadJSONToPinata(snapshot, `Snapshot_${campaignId}`);
      
      setTxMessage(`🔗 Committing Root CID to blockchain: ${cid.slice(0, 8)}...`);
      // CUSTOM event type
      const tx = await contract.appendEventOffChain(campaignId, 5, `ipfs://${cid}`);
      await tx.wait();
      
      markComplete(2);
      nextAct();
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  // Act 4 Payout
  async function handleAct4() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('💸 Claiming payout from smart contract...');
    try {
      const tx = await contract.payoutPublisher(campaignId);
      await tx.wait();
      setEscrowStatus('RELEASED');
      await refreshCampaignState();
      markComplete(3);
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  function markComplete(index) {
    setCompletedActs((prev) => new Set([...prev, index]));
  }
  function nextAct() {
    if (currentAct < ACTS.length - 1) setCurrentAct((p) => p + 1);
  }
  function goToAct(index) {
    setCurrentAct(index);
  }

  const act = ACTS[currentAct];

  if (!contract) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">🦊</div>
          <h3>Connect your wallet</h3>
          <p>Click "Connect Wallet" in the navbar to start.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="guided-demo">
      <div style={{ marginBottom: 'var(--space-md)' }}>
        <Link to="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.85rem' }}>← Back to Dashboard</Link>
      </div>
      <div className="demo-progress">
        {ACTS.map((a, i) => (
          <React.Fragment key={i}>
            <button
              className={`demo-step ${i === currentAct ? 'active' : ''} ${completedActs.has(i) ? 'completed' : ''}`}
              onClick={() => goToAct(i)}
            >
              <span className="demo-step-num">{completedActs.has(i) ? '✓' : a.num}</span>
              <span className="demo-step-label">{a.title}</span>
            </button>
            {i < ACTS.length - 1 && (
              <div className={`demo-step-connector ${completedActs.has(i) ? 'completed' : ''}`} />
            )}
          </React.Fragment>
        ))}
      </div>

      <div className="demo-layout">
        <div className="demo-act-container">
          <div className="demo-act" key={currentAct}>
            <div className="demo-act-header">
              <div className="demo-act-icon">{act.icon}</div>
              <div>
                <div className="demo-act-num">STEP {act.num} OF {ACTS.length}</div>
                <h2 className="demo-act-title">{act.title}</h2>
                <p className="demo-act-tagline">{act.tagline}</p>
              </div>
            </div>
            <div className="demo-narrative">
              <p>{act.narrative}</p>
            </div>

            <div className="demo-interactive">
              {currentAct === 0 && (
                <div className="demo-form">
                  <div className="form-group">
                    <label className="form-label">Advertiser's Campaign ID</label>
                    <input className="form-input" value={campaignId} onChange={(e) => setCampaignId(e.target.value)} placeholder="e.g. ADV-..." />
                  </div>
                  <button className="btn btn-primary btn-lg demo-cta" onClick={handleAct1} disabled={txLoading || completedActs.has(0)}>
                    {txLoading ? 'Searching...' : 'Connect to Campaign'}
                  </button>
                </div>
              )}

              {currentAct === 1 && (
                <div style={{ background: 'rgba(0,0,0,0.2)', padding: 'var(--space-md)', borderRadius: 'var(--radius-lg)' }}>
                  {campaignInfo && (
                    <div className="demo-explainer" style={{ marginBottom: 'var(--space-lg)', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.05)' }}>
                      <div className="demo-explainer-label">Campaign Details</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
                        <div><span style={{ color:'var(--text-muted)' }}>Budget:</span> <strong>{campaignInfo.budget}</strong></div>
                        <div><span style={{ color:'var(--text-muted)' }}>Created:</span> <strong style={{ fontSize: '0.85rem' }}>{formatTimestamp(campaignInfo.createdAt)}</strong></div>
                        <div><span style={{ color:'var(--text-muted)' }}>Tracked Events:</span> <strong style={{ color: 'var(--accent-cyan)' }}>{campaignInfo.eventCount}</strong></div>
                        <div><span style={{ color:'var(--text-muted)' }}>Advertiser:</span> <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{campaignInfo.owner.slice(0, 6)}...{campaignInfo.owner.slice(-4)}</strong></div>
                        
                        <div style={{ padding: '4px', background: 'rgba(255,100,100,0.1)', borderRadius: '4px' }}>
                          <span style={{ color:'var(--accent-orange)' }}>Target Impressions:</span> <strong>{campaignInfo.targetImpressions}</strong>
                        </div>
                        <div style={{ padding: '4px', background: 'rgba(255,100,100,0.1)', borderRadius: '4px' }}>
                          <span style={{ color:'var(--accent-orange)' }}>Target Clicks:</span> <strong>{campaignInfo.targetClicks}</strong>
                        </div>
                        
                        <div style={{ padding: '4px', background: 'rgba(100,255,100,0.1)', borderRadius: '4px' }}>
                          <span style={{ color:'var(--accent-green)' }}>Live Impressions:</span> <strong>{liveImpressions}</strong>
                        </div>
                        <div style={{ padding: '4px', background: 'rgba(100,255,100,0.1)', borderRadius: '4px' }}>
                          <span style={{ color:'var(--accent-green)' }}>Live Clicks:</span> <strong>{liveClicks}</strong>
                        </div>
                      </div>
                    </div>
                  )}

                  <p style={{ color: 'var(--text-secondary)', marginBottom: 'var(--space-lg)', fontSize: '0.85rem' }}>
                    Note: By using the embedded Traffic Simulator below, you are generating hypothetical delivery data. When you are ready to seal the data on chain, stop the simulator and click Next.
                  </p>
                  
                  {/* Reuse the traffic simulator but adapt it slightly. Since we are inside Publisher Flow, we can just rely on the existing tool */}
                  <TrafficSimulator contract={contract} campaignIds={[campaignId]} />
                  
                  <div style={{ marginTop: 'var(--space-xl)', borderTop: '1px solid var(--border-subtle)', paddingTop: 'var(--space-md)' }}>
                     <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Provide simulated snapshot summary for commitment:</p>
                     <div style={{ display: 'flex', gap: 'var(--space-sm)', marginTop: '8px' }}>
                        <input className="form-input" placeholder="Impressions" type="number" value={impressions || ''} onChange={e => setImpressions(parseInt(e.target.value) || 0)} style={{ width: '120px' }} />
                        <input className="form-input" placeholder="Clicks" type="number" value={clicks || ''} onChange={e => setClicks(parseInt(e.target.value) || 0)} style={{ width: '120px' }} />
                     </div>
                  </div>
                  
                  <button className="btn btn-primary btn-lg demo-cta" style={{ marginTop: 'var(--space-lg)' }} onClick={() => { markComplete(1); nextAct(); }}>
                    Prepare Commitment
                  </button>
                </div>
              )}

              {currentAct === 2 && (
                <div>
                   <div className="demo-snapshot-preview">
                    <div className="demo-snapshot-label">Data Snapshot for {campaignId}</div>
                    <pre className="demo-snapshot-data">
{JSON.stringify({
  impressions: impressions,
  clicks: clicks,
  timestamp: new Date().toISOString(),
  source: 'publisher-flow',
}, null, 2)}
                    </pre>
                  </div>
                  <button className="btn btn-primary btn-lg demo-cta" onClick={handleAct3} disabled={txLoading || completedActs.has(2)}>
                    {txLoading ? 'Processing...' : '🔗 Batch Commit On-Chain'}
                  </button>
                </div>
              )}

              {currentAct === 3 && (
                <div>
                  <button className="btn btn-primary btn-lg demo-cta" onClick={handleAct4} disabled={txLoading || completedActs.has(3) || escrowStatus === 'RELEASED'}>
                    {txLoading ? 'Processing...' : escrowStatus === 'RELEASED' ? '✅ Paid out successfully' : '💸 Claim Payout'}
                  </button>
                </div>
              )}
            </div>

            {txMessage && (
              <div className="demo-tx-status" style={{ marginTop: 'var(--space-md)' }}>
                <span style={{ color: txMessage.includes('❌') ? 'var(--accent-red)' : 'inherit' }}>{txMessage}</span>
              </div>
            )}
          </div>
        </div>

        <div className="demo-escrow-tracker">
          <div className="demo-escrow-header">
            <span>💰</span>
            <span>Escrow Tracker</span>
          </div>
          <div className="demo-escrow-balance">
            <div className="demo-escrow-amount">{escrowBalance} ETH</div>
            <div className="demo-escrow-status" style={{ color: ESCROW_STATUSES[escrowStatus]?.color }}>
              {ESCROW_STATUSES[escrowStatus]?.label}
            </div>
          </div>
          <div className="demo-escrow-details">
            <div className="demo-escrow-row">
              <span>Campaign Focus</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>{campaignId || '—'}</span>
            </div>
            
            {(eventHistory.length > 0) && (
              <button className="btn btn-secondary btn-sm" style={{ marginTop: 'var(--space-md)', width: '100%', borderColor: 'rgba(255,255,255,0.1)' }} onClick={() => setShowHashes(!showHashes)}>
                {showHashes ? 'Hide Blockchain History' : '🔗 View Blockchain History'}
              </button>
            )}
          </div>
          
        </div>
      </div>

      {showHashes && eventHistory.length > 0 && (
         <div className="card" style={{ marginTop: 'var(--space-xl)', borderTop: '1px solid var(--border-subtle)', background: 'rgba(5, 8, 16, 0.4)' }}>
            <div className="card-header">
              <h3 className="card-title">🔗 Immutable Visual Evidence</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowHashes(false)}>Hide Details</button>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) minmax(400px, 2fr)', gap: 'var(--space-xl)' }}>
              <div>
                <h4 style={{ color: 'var(--accent-orange)', marginBottom: '12px', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Chronological Hash Chain</h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '16px' }}>Proving the chronological integrity of every state change via keccak-256 chaining.</p>
                <HashChainViz events={eventHistory} />
              </div>
              <div>
                <h4 style={{ color: 'var(--accent-green)', marginBottom: '12px', fontSize: '0.9rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Campaign Merkle Tree</h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '16px' }}>Cryptographically compressing thousands of events into a single verifiable 32-byte root.</p>
                <MerkleTreeViz events={eventHistory} />
              </div>
            </div>
         </div>
      )}
    </div>
  );
}
