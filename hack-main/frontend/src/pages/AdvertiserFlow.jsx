import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ethers } from 'ethers';
import { formatBudget, formatTimestamp } from '../utils/blockchain';
import { fetchFromIPFS } from '../utils/pinata';
import HashChainViz from '../components/HashChainViz';
import MerkleTreeViz from '../components/MerkleTreeViz';

const ACTS = [
  {
    num: 1,
    title: 'Campaign Creation',
    icon: '🎯',
    tagline: 'Define your ad campaign parameters',
    narrative: 'Enter the financial details for your new campaign and assign a publisher wallet to handle delivery.',
  },
  {
    num: 2,
    title: 'Fund Escrow',
    icon: '💰',
    tagline: 'Lock campaign budget securely',
    narrative: 'Transfer ETH into the smart contract escrow. Funds are cryptographically locked until verified delivery is proven or a fraud dispute triggers a refund.',
  },
  {
    num: 3,
    title: 'Monitor Delivery',
    icon: '📡',
    tagline: 'Watch for on-chain commitments',
    narrative: 'The publisher will batch-commit off-chain ad delivery events to the blockchain. Watch this step to see the Merkle root update.',
  },
  {
    num: 4,
    title: 'Audit & Release',
    icon: '⚖️',
    tagline: 'Verify delivery or dispute fraud',
    narrative: 'Once delivery is complete, you can trigger a cryptographic audit to verify the publisher data. If honest, release funds; if fraudulent, trigger an automatic refund.',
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

export default function AdvertiserFlow({ contract, address }) {
  const { id } = useParams();
  const [currentAct, setCurrentAct] = useState(0);
  const [completedActs, setCompletedActs] = useState(new Set());
  
  // Form State
  const [campaignId, setCampaignId] = useState('');
  const [budget, setBudget] = useState('50000');
  const [targetImpressions, setTargetImpressions] = useState('100000');
  const [targetClicks, setTargetClicks] = useState('2500');
  const [publisherAddr, setPublisherAddr] = useState('');
  const [ethAmount, setEthAmount] = useState('0.01');

  // Escrow & Monitor State
  const [campaignInfo, setCampaignInfo] = useState(null);
  const [escrowBalance, setEscrowBalance] = useState('0');
  const [escrowStatus, setEscrowStatus] = useState('IDLE');
  const [realRoot, setRealRoot] = useState('');
  const [fakeRootInput, setFakeRootInput] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [liveImpressions, setLiveImpressions] = useState(0);
  const [liveClicks, setLiveClicks] = useState(0);
  const [eventHistory, setEventHistory] = useState([]);
  const [showHashes, setShowHashes] = useState(true);
  
  // UI State
  const [txLoading, setTxLoading] = useState(false);
  const [txMessage, setTxMessage] = useState('');
  const [actionResult, setActionResult] = useState(null);

  // Refresh general campaign state
  const refreshCampaignState = useCallback(async () => {
    if (!contract || !campaignId) return;
    setIsRefreshing(true);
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
        publisher: camp.publisher,
        targetImpressions: extraMeta.targetImpressions,
        targetClicks: extraMeta.targetClicks
      });
      
      const root = await contract.getMerkleRoot(campaignId);
      if (root && root !== '0x' + '00'.repeat(32)) {
        setRealRoot(root);
      }
      
      const history = await contract.getEventHistory(campaignId);
      setEventHistory(history);
      
      // Find latest custom event to grab stats
      let latestIpfs = null;
      for (let i = history.length - 1; i >= 0; i--) {
         // Enum EventType.CUSTOM is 5. history[i].eventType is uint8, ethers might return BigInt or Number
         if (Number(history[i].eventType) === 5 && history[i].isOffChain) {
            latestIpfs = history[i].data; // ipfs://Qm...
            break;
         }
      }
      
      if (latestIpfs) {
         const data = await fetchFromIPFS(latestIpfs);
         if (data) {
             setLiveImpressions(data.impressions || 0);
             setLiveClicks(data.clicks || 0);
             
             // Auto-Advance logic
             if (currentAct === 2 && extraMeta.targetImpressions && extraMeta.targetImpressions !== 'N/A') {
                if (parseInt(data.impressions) >= parseInt(extraMeta.targetImpressions) &&
                    parseInt(data.clicks) >= parseInt(extraMeta.targetClicks || 0)) {
                   markComplete(2);
                   setCurrentAct(3); // Auto-jump to Resolution Tab
                }
             }
         }
      }

    } catch {
      // Campaign not created yet
    } finally {
      setTimeout(() => setIsRefreshing(false), 800);
    }
  }, [contract, campaignId]);

  // Fast-fast forward logic
  useEffect(() => {
    if (id) {
       setCampaignId(id);
       setCurrentAct(2); // fast forward to act 3
       setCompletedActs(new Set([0, 1])); // mark previous as done
       setEscrowStatus('FUNDED');
    } else {
       setCampaignId(`ADV-${Date.now().toString(36).toUpperCase()}`);
       setCurrentAct(0);
       setCompletedActs(new Set());
       setEscrowStatus('IDLE');
    }
  }, [id]);

  // Optionally auto-refresh state every few seconds to catch publisher commits
  useEffect(() => {
    if (!id) return;
    refreshCampaignState();
    const interval = setInterval(refreshCampaignState, 5000);
    return () => clearInterval(interval);
  }, [refreshCampaignState, id]);

  // Actions
  async function handleAct1() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('Registering campaign on-chain...');
    try {
      const tx = await contract.registerCampaign(campaignId, Math.round(parseFloat(budget) * 100));
      setTxMessage('⏳ Waiting for block confirmation...');
      await tx.wait();
      
      // Save metadata locally to simulate full form data without modifying the base contract
      localStorage.setItem(`camp_meta_${campaignId}`, JSON.stringify({
         targetImpressions,
         targetClicks
      }));
      
      markComplete(0);
      nextAct();
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  async function handleAct2() {
    if (!contract) return;
    if (!publisherAddr) {
      setTxMessage('❌ Publisher address is required.');
      return;
    }
    setTxLoading(true);
    setEscrowStatus('FUNDING');
    setTxMessage('💰 Locking ETH into escrow...');
    try {
      const tx = await contract.fundCampaign(campaignId, publisherAddr, {
        value: ethers.parseEther(ethAmount),
      });
      setTxMessage('⏳ Waiting for escrow lock confirmation...');
      await tx.wait();
      setEscrowStatus('FUNDED');
      await refreshCampaignState();
      markComplete(1);
      nextAct();
      setTxMessage('');
    } catch (err) {
      setEscrowStatus('IDLE');
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  async function handleAct4Payout() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('✅ Releasing funds to Publisher...');
    try {
      const tx = await contract.payoutPublisher(campaignId);
      await tx.wait();
      setEscrowStatus('RELEASED');
      await refreshCampaignState();
      setActionResult({ type: 'success', title: 'Payout Successful', message: 'Escrow released to Publisher.' });
      markComplete(3);
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  async function handleAct4Audit() {
    if (!contract) return;
    if (!fakeRootInput) {
       setFakeRootInput('0x' + 'dead'.repeat(16)); // provide fallback fake root
    }
    setTxLoading(true);
    setEscrowStatus('DISPUTED');
    setTxMessage('🚨 Triggering Audit against Publisher root...');
    try {
      const tx = await contract.triggerAuditAndRefund(campaignId, fakeRootInput || Object.values({k:'0x'+'dead'.repeat(16)})[0]);
      await tx.wait();
      setEscrowStatus('REFUNDED');
      await refreshCampaignState();
      setActionResult({ type: 'dispute', title: 'Fraud Detected!', message: 'Root mismatch. Funds refunded to you.' });
      markComplete(3);
      setTxMessage('');
    } catch (err) {
      setEscrowStatus('FUNDED'); // reverts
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
                    <label className="form-label">Campaign ID</label>
                    <input className="form-input" value={campaignId} onChange={(e) => setCampaignId(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Total Dollar Budget ($)</label>
                    <input className="form-input" type="number" value={budget} onChange={(e) => setBudget(e.target.value)} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
                    <div className="form-group">
                      <label className="form-label">Target Impressions</label>
                      <input className="form-input" type="number" value={targetImpressions} onChange={(e) => setTargetImpressions(e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Target Clicks</label>
                      <input className="form-input" type="number" value={targetClicks} onChange={(e) => setTargetClicks(e.target.value)} />
                    </div>
                  </div>
                  <button className="btn btn-primary btn-lg demo-cta" onClick={handleAct1} disabled={txLoading || completedActs.has(0)}>
                    {txLoading ? 'Processing...' : completedActs.has(0) ? '✅ Registered' : 'Register Campaign On-Chain'}
                  </button>
                </div>
              )}

              {currentAct === 1 && (
                <div className="demo-form">
                  <div className="form-group">
                    <label className="form-label">Publisher Ethereum Address</label>
                    <input className="form-input" placeholder="0x..." value={publisherAddr} onChange={(e) => setPublisherAddr(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Escrow Lock Amount (ETH)</label>
                    <input className="form-input" type="number" step="0.001" value={ethAmount} onChange={(e) => setEthAmount(e.target.value)} />
                  </div>
                  <button className="btn btn-primary btn-lg demo-cta" onClick={handleAct2} disabled={txLoading || completedActs.has(1)}>
                    {txLoading ? 'Processing...' : completedActs.has(1) ? '✅ Escrow Locked' : '🔒 Fund Escrow'}
                  </button>
                </div>
              )}

              {currentAct === 2 && (
                <div>
                  {campaignInfo && (
                    <div className="demo-explainer" style={{ marginBottom: 'var(--space-lg)', background: 'rgba(0,0,0,0.2)' }}>
                      <div className="demo-explainer-label">Campaign Overview</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
                        <div><span style={{ color:'var(--text-muted)' }}>Budget:</span> <strong>{campaignInfo.budget}</strong></div>
                        <div><span style={{ color:'var(--text-muted)' }}>Registered:</span> <strong style={{ fontSize: '0.85rem' }}>{formatTimestamp(campaignInfo.createdAt)}</strong></div>
                        <div><span style={{ color:'var(--text-muted)' }}>Tracked Events:</span> <strong style={{ color: 'var(--accent-cyan)' }}>{campaignInfo.eventCount}</strong></div>
                        <div><span style={{ color:'var(--text-muted)' }}>Publisher:</span> <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{campaignInfo.publisher.slice(0, 6)}...{campaignInfo.publisher.slice(-4)}</strong></div>
                        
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

                  <div className="demo-snapshot-preview">
                    <div className="demo-snapshot-label">Latest Publisher Commit (Merkle Root)</div>
                    {realRoot ? (
                      <div className="demo-snapshot-data">{realRoot}</div>
                    ) : (
                      <div className="demo-snapshot-data" style={{ color: 'var(--text-muted)' }}>Waiting for publisher to commit events... (0 tracked)</div>
                    )}
                  </div>
                  <button className="btn btn-secondary btn-lg demo-cta" onClick={refreshCampaignState} disabled={isRefreshing}>
                    {isRefreshing ? '↻ Syncing from Node...' : '↻ Refresh Blockchain State'}
                  </button>
                  <button className="btn btn-primary btn-lg demo-cta" onClick={() => { markComplete(2); nextAct(); }} style={{ marginTop: '12px' }}>
                    Proceed to Resolution
                  </button>
                </div>
              )}

              {currentAct === 3 && (
                <div>
                  <div className="demo-form" style={{ marginBottom: 'var(--space-md)' }}>
                    <div className="form-group">
                       <label className="form-label">Simulate Fraud? (Provide fake publisher root)</label>
                       <input className="form-input" placeholder="Leave empty for auto-generated fake root" value={fakeRootInput} onChange={(e) => setFakeRootInput(e.target.value)} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
                    <button className="btn btn-primary btn-lg demo-cta" onClick={handleAct4Payout} disabled={txLoading || completedActs.has(3) || escrowStatus === 'REFUNDED'}>
                      ✅ Approve & Payout
                    </button>
                    <button className="btn btn-danger btn-lg demo-cta" onClick={handleAct4Audit} disabled={txLoading || completedActs.has(3) || escrowStatus === 'RELEASED'}>
                      🚨 Dispute & Trigger Audit
                    </button>
                  </div>
                  {actionResult && (
                    <div className={`verify-result ${actionResult.type === 'success' ? 'success' : 'failure'}`} style={{ marginTop: 'var(--space-lg)' }}>
                      <div className="verify-icon">{actionResult.type === 'success' ? '✅' : '🚨'}</div>
                      <div className="verify-text">
                        <h3>{actionResult.title}</h3>
                        <p>{actionResult.message}</p>
                      </div>
                    </div>
                  )}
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
              <span>Campaign</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>{campaignId || '—'}</span>
            </div>
          </div>
          <div className="demo-escrow-timeline">
            {escrowStatus !== 'IDLE' && (
              <>
                <div className="demo-escrow-event funded">💰 Funded</div>
                {(escrowStatus === 'DISPUTED' || escrowStatus === 'REFUNDED') && (
                  <div className="demo-escrow-event disputed">🚨 Disputed</div>
                )}
                {escrowStatus === 'REFUNDED' && (
                  <div className="demo-escrow-event refunded">↩️ Refunded</div>
                )}
                {escrowStatus === 'RELEASED' && (
                  <div className="demo-escrow-event released">✅ Released</div>
                )}
                
                <button className="btn btn-secondary btn-sm" style={{ marginTop: 'var(--space-md)', width: '100%', borderColor: 'rgba(255,255,255,0.1)' }} onClick={() => setShowHashes(!showHashes)}>
                  {showHashes ? 'Hide Blockchain History' : '🔗 View Blockchain History'}
                </button>
              </>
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
