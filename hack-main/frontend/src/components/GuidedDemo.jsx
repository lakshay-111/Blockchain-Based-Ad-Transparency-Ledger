import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ethers } from 'ethers';
import { getMerkleProof } from '../utils/blockchain';

const ACTS = [
  {
    num: 1,
    title: 'The Deal',
    icon: '🤝',
    tagline: 'Lock real crypto into a smart contract escrow',
    narrative: 'An Advertiser wants to run a $50K ad campaign with a Publisher. Instead of trusting the Publisher blindly, they lock ETH into an immutable smart contract. The money is frozen — nobody can touch it until the contract\'s math decides who deserves it.',
    whyItMatters: 'Traditional ads rely on trust. But $68 billion is lost to ad fraud every year. Smart contract escrow removes trust entirely — it\'s pure math.',
  },
  {
    num: 2,
    title: 'The Traffic',
    icon: '📡',
    tagline: 'Off-chain speed, on-chain security',
    narrative: 'The Publisher\'s ad network starts delivering impressions at Web2 speed — thousands per second. This data streams off-chain (just like YouTube or Google Ads), because writing every impression to the blockchain would be impossibly slow and expensive.',
    whyItMatters: 'Blockchains are slow (~15 TPS on Ethereum). Real ad networks process millions of events per second. We solve this by tracking off-chain and committing periodic snapshots on-chain.',
  },
  {
    num: 3,
    title: 'The Commitment',
    icon: '🔗',
    tagline: 'Batch-commit delivery data to the blockchain',
    narrative: 'The Publisher takes a snapshot of the live traffic data and commits it to the blockchain in a single transaction. The smart contract computes a keccak256 hash chain and updates the Merkle root — creating an immutable cryptographic fingerprint of ALL delivery data.',
    whyItMatters: 'This Merkle root is like a tamper-proof seal. If even one number is changed later, the root changes entirely. It\'s the blockchain equivalent of a notarized receipt.',
  },
  {
    num: 4,
    title: 'The Fraud Attempt',
    icon: '🚨',
    tagline: 'What happens when a Publisher tries to cheat',
    narrative: 'The Publisher gets greedy. They submit a FAKE Merkle root to the contract — claiming they delivered more impressions than they actually did, trying to steal the escrow funds. But the smart contract compares their claimed root against the real on-chain root...',
    whyItMatters: 'In traditional ads, fraud goes undetected for months. Here, the smart contract detects it instantly and executes an automatic refund — no lawyers, no disputes, no delays.',
  },
  {
    num: 5,
    title: 'The Honest Path',
    icon: '✅',
    tagline: 'When Merkle roots match, the Publisher gets paid',
    narrative: 'In the honest scenario, the Publisher\'s claimed Merkle root matches the on-chain root perfectly. The smart contract recognizes legitimate delivery and releases the escrow funds directly to the Publisher\'s wallet. Justice served — automatically.',
    whyItMatters: 'This is the power of programmable money. The contract enforces fair payment without any human intervention. Honest publishers get paid instantly.',
  },
  {
    num: 6,
    title: 'The Proof',
    icon: '🏛️',
    tagline: 'Immutability — no update, no delete, just math',
    narrative: 'Every event is permanetly sealed. The hash chain links each event to the previous one. The Merkle tree proves inclusion of any individual event. And Ethereum\'s validator set makes reversal computationally infeasible. This is a ledger that cannot lie.',
    whyItMatters: 'No database admin can alter records. No court order can erase history. No publisher can rewrite delivery numbers. The math is the authority.',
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

export default function GuidedDemo({ contract, address }) {
  const [currentAct, setCurrentAct] = useState(0);
  const [completedActs, setCompletedActs] = useState(new Set());
  const [autoPlaying, setAutoPlaying] = useState(false);

  // Act 1 state
  const [campaignId, setCampaignId] = useState(`DEMO-${Date.now().toString(36).toUpperCase()}`);
  const [budget, setBudget] = useState('50000');
  const [ethAmount, setEthAmount] = useState('0.01');
  const [publisherAddr, setPublisherAddr] = useState('');

  // Escrow tracker state
  const [escrowBalance, setEscrowBalance] = useState('0');
  const [escrowStatus, setEscrowStatus] = useState('IDLE');

  // Act 2 state (traffic sim)
  const [streaming, setStreaming] = useState(false);
  const [impressions, setImpressions] = useState(0);
  const [clicks, setClicks] = useState(0);
  const intervalRef = useRef(null);
  const startRef = useRef(null);
  const [elapsed, setElapsed] = useState(0);

  // Act 3 state
  const [commitTx, setCommitTx] = useState(null);

  // Act 4 state
  const [realRoot, setRealRoot] = useState('');
  const [fakeRoot] = useState('0x' + 'dead'.repeat(16));
  const [auditResult, setAuditResult] = useState(null);

  // Act 5 state
  const [payoutResult, setPayoutResult] = useState(null);

  // Act 6 state
  const [chainResult, setChainResult] = useState(null);
  const [merkleResult, setMerkleResult] = useState(null);

  // Global loading
  const [txLoading, setTxLoading] = useState(false);
  const [txMessage, setTxMessage] = useState('');

  // Use connected address as default publisher (demo simplification)
  useEffect(() => {
    if (address && !publisherAddr) {
      setPublisherAddr(address);
    }
  }, [address]);

  // Refresh escrow balance
  const refreshEscrow = useCallback(async () => {
    if (!contract || !campaignId) return;
    try {
      const camp = await contract.getCampaign(campaignId);
      const bal = ethers.formatEther(camp.escrowBalance);
      setEscrowBalance(bal);
    } catch {
      // Campaign may not exist yet
    }
  }, [contract, campaignId]);

  // Traffic streaming
  useEffect(() => {
    if (streaming) {
      startRef.current = Date.now();
      intervalRef.current = setInterval(() => {
        setImpressions((p) => p + Math.floor(Math.random() * 200) + 80);
        setClicks((p) => p + (Math.random() > 0.65 ? Math.floor(Math.random() * 9) + 1 : 0));
        setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
      }, 100);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [streaming]);

  // ─── Act Handlers ────────────────────────────────

  async function handleAct1() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('Registering campaign on-chain...');
    try {
      // Register campaign
      const tx1 = await contract.registerCampaign(campaignId, Math.round(parseFloat(budget) * 100));
      setTxMessage('⏳ Waiting for campaign registration...');
      await tx1.wait();

      // Fund escrow
      setEscrowStatus('FUNDING');
      setTxMessage('💰 Locking ETH into escrow...');
      const tx2 = await contract.fundCampaign(campaignId, publisherAddr || address, {
        value: ethers.parseEther(ethAmount),
      });
      setTxMessage('⏳ Waiting for escrow lock confirmation...');
      await tx2.wait();

      setEscrowStatus('FUNDED');
      await refreshEscrow();
      markComplete(0);
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  async function handleAct2Start() {
    setStreaming(true);
    setImpressions(0);
    setClicks(0);
    setElapsed(0);
  }

  function handleAct2Stop() {
    setStreaming(false);
    markComplete(1);
  }

  async function handleAct3() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('📦 Packaging delivery snapshot...');
    try {
      const snapshot = {
        impressions,
        clicks,
        ctr: impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) + '%' : '0%',
        timestamp: new Date().toISOString(),
        source: 'guided-demo',
      };
      setTxMessage('🔗 Committing to blockchain via appendEvent()...');
      // Use CUSTOM (5) event type — DELIVERY (2) requires oracle auth
      const tx = await contract.appendEvent(campaignId, 5, JSON.stringify(snapshot));
      setCommitTx(tx.hash);
      setTxMessage('⏳ Waiting for block confirmation...');
      await tx.wait();

      // Fetch updated Merkle root
      const root = await contract.getMerkleRoot(campaignId);
      setRealRoot(root);
      markComplete(2);
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  async function handleAct4() {
    if (!contract) return;
    setTxLoading(true);
    setEscrowStatus('DISPUTED');
    setTxMessage('🚨 Publisher submitting FAKE Merkle root...');
    try {
      const tx = await contract.triggerAuditAndRefund(campaignId, fakeRoot);
      setTxMessage('⏳ Smart contract comparing roots...');
      await tx.wait();
      setAuditResult({ success: true });
      setEscrowStatus('REFUNDED');
      await refreshEscrow();
      markComplete(3);
      setTxMessage('');
    } catch (err) {
      // If roots match, contract reverts — that's expected on honest path
      setAuditResult({ success: false, error: err.reason || err.message });
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  async function handleAct5() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('💸 Re-funding escrow to demonstrate honest payout...');
    try {
      // Re-fund for the honest path demo
      const tx1 = await contract.fundCampaign(campaignId, publisherAddr || address, {
        value: ethers.parseEther(ethAmount),
      });
      await tx1.wait();
      setEscrowStatus('FUNDED');
      await refreshEscrow();

      setTxMessage('✅ Releasing funds to Publisher...');
      const tx2 = await contract.payoutPublisher(campaignId);
      await tx2.wait();
      setPayoutResult({ success: true });
      setEscrowStatus('RELEASED');
      await refreshEscrow();
      markComplete(4);
      setTxMessage('');
    } catch (err) {
      setPayoutResult({ success: false, error: err.reason || err.message });
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  async function handleAct6() {
    if (!contract) return;
    setTxLoading(true);
    setTxMessage('🔍 Verifying hash chain integrity...');
    try {
      const [valid, brokenAt] = await contract.verifyEventChain(campaignId);
      setChainResult({ valid, brokenAt: Number(brokenAt) });

      // Also verify first event's Merkle proof
      const events = await contract.getEventHistory(campaignId);
      if (events.length > 0) {
        setTxMessage('🌳 Generating Merkle proof for event #0...');
        const eventHashes = events.map((e) => e.eventHash);
        const proof = getMerkleProof(eventHashes, 0);
        const proofValid = await contract.verifyMerkleProof(campaignId, 0, proof);
        setMerkleResult({ valid: proofValid, proof, eventHash: eventHashes[0] });
      }
      markComplete(5);
      setTxMessage('');
    } catch (err) {
      setTxMessage(`❌ ${err.reason || err.message}`);
    }
    setTxLoading(false);
  }

  function markComplete(actIndex) {
    setCompletedActs((prev) => new Set([...prev, actIndex]));
  }

  function goToAct(index) {
    setCurrentAct(index);
  }

  function nextAct() {
    if (currentAct < ACTS.length - 1) {
      setCurrentAct((p) => p + 1);
    }
  }

  // ─── Render ──────────────────────────────────────

  const act = ACTS[currentAct];

  if (!contract) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">🦊</div>
          <h3>Connect your wallet to start the demo</h3>
          <p>Click "Connect Wallet" in the navbar to begin the guided walkthrough.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="guided-demo" id="guided-demo">
      {/* ─── Progress Stepper ─── */}
      <div className="demo-progress">
        {ACTS.map((a, i) => (
          <React.Fragment key={i}>
            <button
              className={`demo-step ${i === currentAct ? 'active' : ''} ${completedActs.has(i) ? 'completed' : ''}`}
              onClick={() => goToAct(i)}
              id={`demo-step-${i}`}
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

      {/* ─── Main Content Area ─── */}
      <div className="demo-layout">
        {/* ─── Act Card ─── */}
        <div className="demo-act-container">
          <div className="demo-act" key={currentAct}>
            {/* Act Header */}
            <div className="demo-act-header">
              <div className="demo-act-icon">{act.icon}</div>
              <div>
                <div className="demo-act-num">ACT {act.num} OF {ACTS.length}</div>
                <h2 className="demo-act-title">{act.title}</h2>
                <p className="demo-act-tagline">{act.tagline}</p>
              </div>
            </div>

            {/* Narrative */}
            <div className="demo-narrative">
              <p>{act.narrative}</p>
            </div>

            {/* ─── Act-specific Interactive Content ─── */}
            <div className="demo-interactive">
              {/* ACT 1: Register + Fund */}
              {currentAct === 0 && (
                <div className="demo-form">
                  <div className="form-group">
                    <label className="form-label" htmlFor="demo-campaign-id">Campaign ID</label>
                    <input
                      id="demo-campaign-id"
                      className="form-input"
                      value={campaignId}
                      onChange={(e) => setCampaignId(e.target.value)}
                      placeholder="e.g. GADS-2026-DEMO"
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)' }}>
                    <div className="form-group">
                      <label className="form-label" htmlFor="demo-budget">Ad Budget ($)</label>
                      <input
                        id="demo-budget"
                        className="form-input"
                        type="number"
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="demo-eth">Escrow Lock (ETH)</label>
                      <input
                        id="demo-eth"
                        className="form-input"
                        type="number"
                        step="0.001"
                        value={ethAmount}
                        onChange={(e) => setEthAmount(e.target.value)}
                      />
                    </div>
                  </div>
                  <button
                    className="btn btn-primary btn-lg demo-cta"
                    onClick={handleAct1}
                    disabled={txLoading || completedActs.has(0)}
                    id="demo-act1-btn"
                  >
                    {txLoading ? <><span className="spinner" /> Processing...</> : completedActs.has(0) ? '✅ Campaign Funded' : '🔒 Register & Lock Escrow'}
                  </button>
                </div>
              )}

              {/* ACT 2: Traffic Simulation */}
              {currentAct === 1 && (
                <div>
                  <div className="demo-counters">
                    <div className="demo-counter impressions">
                      <div className="demo-counter-label">Impressions</div>
                      <div className="demo-counter-value">{impressions.toLocaleString()}</div>
                    </div>
                    <div className="demo-counter clicks">
                      <div className="demo-counter-label">Clicks</div>
                      <div className="demo-counter-value">{clicks.toLocaleString()}</div>
                    </div>
                    <div className="demo-counter time">
                      <div className="demo-counter-label">Elapsed</div>
                      <div className="demo-counter-value">{elapsed}s</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--space-md)' }}>
                    {!streaming ? (
                      <button
                        className="btn btn-primary btn-lg demo-cta"
                        onClick={handleAct2Start}
                        disabled={completedActs.has(1)}
                        id="demo-act2-start-btn"
                      >
                        {completedActs.has(1) ? '✅ Traffic Captured' : '▶ Start Traffic Stream'}
                      </button>
                    ) : (
                      <button
                        className="btn btn-danger btn-lg demo-cta"
                        onClick={handleAct2Stop}
                        id="demo-act2-stop-btn"
                      >
                        ⏹ Stop & Capture Snapshot
                      </button>
                    )}
                    {streaming && (
                      <div className="ts-live-badge" style={{ alignSelf: 'center' }}>
                        <span className="ts-live-pulse" />
                        STREAMING — {elapsed}s
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ACT 3: Batch Commit */}
              {currentAct === 2 && (
                <div>
                  <div className="demo-snapshot-preview">
                    <div className="demo-snapshot-label">Data Snapshot</div>
                    <pre className="demo-snapshot-data">
{JSON.stringify({
  impressions: impressions,
  clicks: clicks,
  ctr: impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) + '%' : '0%',
  source: 'guided-demo',
}, null, 2)}
                    </pre>
                  </div>
                  <button
                    className="btn btn-primary btn-lg demo-cta"
                    onClick={handleAct3}
                    disabled={txLoading || completedActs.has(2)}
                    id="demo-act3-btn"
                  >
                    {txLoading ? <><span className="spinner" /> Committing...</> : completedActs.has(2) ? '✅ Committed On-Chain' : '🔗 Batch Commit to Blockchain'}
                  </button>
                  {commitTx && (
                    <div style={{ marginTop: 'var(--space-md)', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                      Tx: <a href={`https://sepolia.etherscan.io/tx/${commitTx}`} target="_blank" rel="noopener noreferrer">{commitTx.slice(0, 20)}...</a>
                    </div>
                  )}
                  {realRoot && (
                    <div style={{ marginTop: 'var(--space-md)', padding: 'var(--space-md)', background: 'rgba(0,0,0,0.3)', borderRadius: 'var(--radius-md)' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: '4px' }}>ON-CHAIN MERKLE ROOT</div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--accent-cyan)', wordBreak: 'break-all' }}>{realRoot}</div>
                    </div>
                  )}
                </div>
              )}

              {/* ACT 4: Fraud Attempt */}
              {currentAct === 3 && (
                <div>
                  <div className="demo-fraud-comparison">
                    <div className="demo-root-card real">
                      <div className="demo-root-label">✅ Real On-Chain Root</div>
                      <div className="demo-root-hash">{realRoot ? `${realRoot.slice(0, 22)}...` : 'Commit data first (Act 3)'}</div>
                    </div>
                    <div className="demo-vs">VS</div>
                    <div className="demo-root-card fake">
                      <div className="demo-root-label">❌ Publisher's Fake Root</div>
                      <div className="demo-root-hash">{fakeRoot.slice(0, 22)}...</div>
                    </div>
                  </div>
                  <button
                    className="btn btn-danger btn-lg demo-cta"
                    onClick={handleAct4}
                    disabled={txLoading || completedActs.has(3) || !realRoot}
                    id="demo-act4-btn"
                  >
                    {txLoading ? <><span className="spinner" /> Auditing...</> : completedActs.has(3) ? '🚨 Fraud Detected — Refunded!' : '⚖️ Submit Fake Root & Trigger Audit'}
                  </button>
                  {auditResult?.success && (
                    <div className="verify-result success" style={{ marginTop: 'var(--space-lg)' }}>
                      <div className="verify-icon">🚨</div>
                      <div className="verify-text">
                        <h3>Fraud Detected! Escrow Refunded!</h3>
                        <p>The smart contract detected a Merkle root mismatch and instantly refunded {ethAmount} ETH to the Advertiser's wallet. No human intervention required.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ACT 5: Honest Path */}
              {currentAct === 4 && (
                <div>
                  <div className="demo-honest-flow">
                    <div className="demo-flow-step">
                      <span className="demo-flow-num">1</span>
                      <span>Re-fund the escrow with {ethAmount} ETH</span>
                    </div>
                    <div className="demo-flow-arrow">→</div>
                    <div className="demo-flow-step">
                      <span className="demo-flow-num">2</span>
                      <span>Merkle roots confirmed matching</span>
                    </div>
                    <div className="demo-flow-arrow">→</div>
                    <div className="demo-flow-step">
                      <span className="demo-flow-num">3</span>
                      <span>Funds released to Publisher</span>
                    </div>
                  </div>
                  <button
                    className="btn btn-primary btn-lg demo-cta"
                    onClick={handleAct5}
                    disabled={txLoading || completedActs.has(4)}
                    id="demo-act5-btn"
                  >
                    {txLoading ? <><span className="spinner" /> Processing...</> : completedActs.has(4) ? '✅ Publisher Paid Out' : '💸 Fund & Release Honest Payout'}
                  </button>
                  {payoutResult?.success && (
                    <div className="verify-result success" style={{ marginTop: 'var(--space-lg)' }}>
                      <div className="verify-icon">✅</div>
                      <div className="verify-text">
                        <h3>Honest Publisher Paid!</h3>
                        <p>The escrow funds were released to the Publisher's wallet. The contract verified the data was legitimate and authorized the transfer automatically.</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ACT 6: Immutability Proof */}
              {currentAct === 5 && (
                <div>
                  <button
                    className="btn btn-primary btn-lg demo-cta"
                    onClick={handleAct6}
                    disabled={txLoading || completedActs.has(5)}
                    id="demo-act6-btn"
                  >
                    {txLoading ? <><span className="spinner" /> Verifying...</> : completedActs.has(5) ? '✅ All Verified' : '🔍 Verify Chain Integrity + Merkle Proof'}
                  </button>
                  {chainResult && (
                    <div className={`verify-result ${chainResult.valid ? 'success' : 'failure'}`} style={{ marginTop: 'var(--space-lg)' }}>
                      <div className="verify-icon">{chainResult.valid ? '✅' : '❌'}</div>
                      <div className="verify-text">
                        <h3>{chainResult.valid ? 'Hash Chain Verified ✓' : 'Chain Broken!'}</h3>
                        <p>{chainResult.valid ? 'Every event\'s hash correctly chains to the next. No tampering detected.' : `Chain broken at index ${chainResult.brokenAt}`}</p>
                      </div>
                    </div>
                  )}
                  {merkleResult && (
                    <div className={`verify-result ${merkleResult.valid ? 'success' : 'failure'}`} style={{ marginTop: 'var(--space-md)' }}>
                      <div className="verify-icon">🌳</div>
                      <div className="verify-text">
                        <h3>{merkleResult.valid ? 'Merkle Proof Valid ✓' : 'Proof Invalid!'}</h3>
                        <p>{merkleResult.valid ? `Event #0 is provably included in the Merkle tree. Proof uses ${merkleResult.proof.length} sibling hash(es).` : 'The proof could not be verified.'}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Transaction Status */}
            {txMessage && (
              <div className="demo-tx-status">
                {txMessage.startsWith('❌') ? (
                  <span style={{ color: 'var(--accent-red)' }}>{txMessage}</span>
                ) : (
                  <><span className="spinner" style={{ width: 14, height: 14 }} /> {txMessage}</>
                )}
              </div>
            )}

            {/* Why It Matters */}
            <div className="demo-explainer">
              <div className="demo-explainer-label">💡 Why This Matters</div>
              <p>{act.whyItMatters}</p>
            </div>

            {/* Navigation */}
            <div className="demo-nav">
              <button
                className="btn btn-secondary"
                onClick={() => setCurrentAct((p) => Math.max(0, p - 1))}
                disabled={currentAct === 0}
              >
                ← Previous
              </button>
              <span className="demo-act-indicator">
                {currentAct + 1} / {ACTS.length}
              </span>
              {currentAct < ACTS.length - 1 ? (
                <button className="btn btn-primary" onClick={nextAct}>
                  Next Act →
                </button>
              ) : (
                <button className="btn btn-primary" onClick={() => setCurrentAct(0)}>
                  ↻ Restart Demo
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ─── Escrow Tracker Sidebar ─── */}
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
            <div className="demo-escrow-row">
              <span>Owner</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>{address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '—'}</span>
            </div>
            <div className="demo-escrow-row">
              <span>Current Act</span>
              <span>{act.title}</span>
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
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
