import React, { useState, useEffect } from 'react';
import { getMerkleProof } from '../utils/blockchain';

export default function VerifyPage({ contract }) {
  const [campaignIds, setCampaignIds] = useState([]);
  const [selectedCampaign, setSelectedCampaign] = useState('');
  const [events, setEvents] = useState([]);
  const [activeTab, setActiveTab] = useState('hashchain');

  // Hash Chain Verification state
  const [chainResult, setChainResult] = useState(null);
  const [chainVerifying, setChainVerifying] = useState(false);

  // Merkle Proof state
  const [merkleEventIndex, setMerkleEventIndex] = useState(0);
  const [merkleResult, setMerkleResult] = useState(null);
  const [merkleVerifying, setMerkleVerifying] = useState(false);

  useEffect(() => {
    if (!contract) return;
    loadCampaigns();
  }, [contract]);

  useEffect(() => {
    if (!contract || !selectedCampaign) return;
    loadEvents();
    setChainResult(null);
    setMerkleResult(null);
  }, [selectedCampaign]);

  async function loadCampaigns() {
    try {
      const ids = await contract.getAllCampaignIds();
      setCampaignIds([...ids]);
      if (ids.length > 0) setSelectedCampaign(ids[0]);
    } catch (err) {
      console.error(err);
    }
  }

  async function loadEvents() {
    try {
      const evts = await contract.getEventHistory(selectedCampaign);
      setEvents([...evts]);
    } catch (err) {
      console.error(err);
    }
  }

  async function verifyHashChain() {
    setChainVerifying(true);
    setChainResult(null);
    try {
      const [valid, brokenAt] = await contract.verifyEventChain(selectedCampaign);
      setChainResult({ valid, brokenAt: Number(brokenAt) });
    } catch (err) {
      setChainResult({ valid: false, error: err.message });
    }
    setChainVerifying(false);
  }

  async function verifyMerkleProof() {
    setMerkleVerifying(true);
    setMerkleResult(null);
    try {
      const eventHashes = events.map((e) => e.eventHash);
      const proof = getMerkleProof(eventHashes, merkleEventIndex);
      const valid = await contract.verifyMerkleProof(
        selectedCampaign,
        merkleEventIndex,
        proof
      );
      setMerkleResult({
        valid,
        eventIndex: merkleEventIndex,
        proof,
        eventHash: eventHashes[merkleEventIndex],
      });
    } catch (err) {
      setMerkleResult({ valid: false, error: err.message });
    }
    setMerkleVerifying(false);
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

  return (
    <div className="page-container">
      <div className="page-header">
        <h1>Verify & Prove</h1>
        <p>Demonstrate immutability, verify hash chains, and validate Merkle proofs</p>
      </div>

      {/* Campaign Selector */}
      <div className="card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" htmlFor="verify-campaign-select">Select Campaign</label>
          <select
            id="verify-campaign-select"
            className="form-select"
            value={selectedCampaign}
            onChange={(e) => setSelectedCampaign(e.target.value)}
          >
            {campaignIds.map((id) => (
              <option key={id} value={id}>{id}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs">
        <button className={`tab ${activeTab === 'hashchain' ? 'active' : ''}`} onClick={() => setActiveTab('hashchain')}>
          🔗 Hash Chain Verification
        </button>
        <button className={`tab ${activeTab === 'merkle' ? 'active' : ''}`} onClick={() => setActiveTab('merkle')}>
          🌳 Merkle Proof
        </button>
        <button className={`tab ${activeTab === 'immutability' ? 'active' : ''}`} onClick={() => setActiveTab('immutability')}>
          🔒 Immutability Demo
        </button>
      </div>

      {/* Hash Chain Verification */}
      {activeTab === 'hashchain' && (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 'var(--space-lg)' }}>
            Hash Chain Integrity Verification
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 'var(--space-lg)' }}>
            Every event's hash is computed from the <strong>event data + previous event's hash</strong>. 
            This creates an unbreakable chain — if any past event was tampered with, the chain would break.
          </p>

          <button
            className="btn btn-primary"
            onClick={verifyHashChain}
            disabled={chainVerifying || !selectedCampaign}
            id="verify-hashchain-btn"
          >
            {chainVerifying ? <><span className="spinner"></span> Verifying on-chain...</> : '🔍 Verify Full Hash Chain'}
          </button>

          {chainResult && (
            <div className={`verify-result ${chainResult.valid ? 'success' : 'failure'}`}>
              <div className="verify-icon">{chainResult.valid ? '✅' : '❌'}</div>
              <div className="verify-text">
                <h3>{chainResult.valid ? 'Hash Chain Verified ✓' : 'Chain Integrity Broken!'}</h3>
                <p>
                  {chainResult.valid
                    ? `All ${events.length} events form a valid hash chain. No event has been tampered with.`
                    : chainResult.error || `Chain broken at event index ${chainResult.brokenAt}`}
                </p>
              </div>
            </div>
          )}

          {/* Show chain visualization */}
          {events.length > 0 && (
            <div style={{ marginTop: 'var(--space-xl)' }}>
              <div className="card-subtitle" style={{ marginBottom: 'var(--space-md)' }}>Hash Chain Structure</div>
              {events.slice(0, 5).map((evt, i) => (
                <div key={i} style={{ marginBottom: 'var(--space-sm)', padding: 'var(--space-sm) var(--space-md)', background: 'rgba(0,0,0,0.2)', borderRadius: 'var(--radius-sm)', fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
                  <span style={{ color: 'var(--accent-purple)' }}>Event [{i}]</span>{' '}
                  <span style={{ color: 'var(--text-tertiary)' }}>hash=</span>
                  <span style={{ color: 'var(--accent-cyan)' }}>{evt.eventHash.slice(0, 18)}...</span>{' '}
                  <span style={{ color: 'var(--text-tertiary)' }}>← prev=</span>
                  <span style={{ color: 'var(--accent-orange)' }}>
                    {evt.prevHash === '0x' + '0'.repeat(64) ? 'GENESIS' : evt.prevHash.slice(0, 14) + '...'}
                  </span>
                </div>
              ))}
              {events.length > 5 && (
                <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', textAlign: 'center' }}>
                  ... and {events.length - 5} more events
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Merkle Proof */}
      {activeTab === 'merkle' && (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 'var(--space-lg)' }}>
            Merkle Proof Validation
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 'var(--space-lg)' }}>
            Prove that a specific event is included in the campaign's Merkle tree without revealing all other events. 
            The proof is verified <strong>on-chain</strong> by the smart contract.
          </p>

          <div className="form-group">
            <label className="form-label" htmlFor="merkle-event-index">Event Index to Prove</label>
            <select
              id="merkle-event-index"
              className="form-select"
              value={merkleEventIndex}
              onChange={(e) => setMerkleEventIndex(parseInt(e.target.value))}
            >
              {events.map((_, i) => (
                <option key={i} value={i}>Event #{i}</option>
              ))}
            </select>
          </div>

          <button
            className="btn btn-primary"
            onClick={verifyMerkleProof}
            disabled={merkleVerifying || events.length === 0}
            id="verify-merkle-btn"
          >
            {merkleVerifying ? <><span className="spinner"></span> Proving on-chain...</> : '🌳 Generate & Verify Proof'}
          </button>

          {merkleResult && (
            <>
              <div className={`verify-result ${merkleResult.valid ? 'success' : 'failure'}`}>
                <div className="verify-icon">{merkleResult.valid ? '✅' : '❌'}</div>
                <div className="verify-text">
                  <h3>{merkleResult.valid ? 'Merkle Proof Valid ✓' : 'Proof Invalid!'}</h3>
                  <p>
                    {merkleResult.valid
                      ? `Event #${merkleResult.eventIndex} is provably included in the Merkle tree.`
                      : merkleResult.error || 'The proof could not be verified.'}
                  </p>
                </div>
              </div>

              {merkleResult.valid && merkleResult.proof && (
                <div style={{ marginTop: 'var(--space-lg)' }}>
                  <div className="card-subtitle">Proof Path ({merkleResult.proof.length} sibling hashes)</div>
                  {merkleResult.proof.map((hash, i) => (
                    <div key={i} style={{ marginTop: 'var(--space-xs)', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--accent-purple)' }}>
                      Level {i}: {hash.slice(0, 22)}...{hash.slice(-8)}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Immutability Demo */}
      {activeTab === 'immutability' && (
        <div className="card">
          <div className="card-title" style={{ marginBottom: 'var(--space-lg)' }}>
            🔒 Immutability Demonstration
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: 'var(--space-xl)' }}>
            This section demonstrates why past records <strong>cannot</strong> be modified.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
            {/* Proof 1: No modify functions */}
            <div style={{ padding: 'var(--space-lg)', background: 'rgba(6, 214, 160, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(6, 214, 160, 0.2)' }}>
              <h4 style={{ color: 'var(--accent-cyan)', marginBottom: 'var(--space-sm)' }}>
                ✓ No Update/Delete Functions
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                The smart contract ABI contains <strong>zero</strong> functions for modifying or deleting past events. 
                Only <code style={{ color: 'var(--accent-cyan)' }}>appendEvent</code>, <code style={{ color: 'var(--accent-cyan)' }}>registerCampaign</code>, and <code style={{ color: 'var(--accent-cyan)' }}>batchAppendEvents</code> exist. 
                All are <strong>append-only</strong>.
              </p>
            </div>

            {/* Proof 2: Hash chaining */}
            <div style={{ padding: 'var(--space-lg)', background: 'rgba(123, 97, 255, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(123, 97, 255, 0.2)' }}>
              <h4 style={{ color: 'var(--accent-purple)', marginBottom: 'var(--space-sm)' }}>
                ✓ Hash Chain Protection
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                Each event hash = <code style={{ color: 'var(--accent-purple)' }}>keccak256(campaignId + eventType + data + prevHash + timestamp)</code>. 
                Changing any field in any past event would cascade — breaking every subsequent hash in the chain.
              </p>
            </div>

            {/* Proof 3: Blockchain finality */}
            <div style={{ padding: 'var(--space-lg)', background: 'rgba(76, 201, 240, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(76, 201, 240, 0.2)' }}>
              <h4 style={{ color: 'var(--accent-blue)', marginBottom: 'var(--space-sm)' }}>
                ✓ Ethereum Finality
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                All events are stored on <strong>Ethereum Sepolia</strong>. Once a block is finalized (~15 min), 
                the data is cryptographically sealed by the entire Ethereum validator set. 
                Reversing finalized blocks is computationally infeasible.
              </p>
            </div>

            {/* Proof 4: Merkle root */}
            <div style={{ padding: 'var(--space-lg)', background: 'rgba(255, 158, 0, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(255, 158, 0, 0.2)' }}>
              <h4 style={{ color: 'var(--accent-orange)', marginBottom: 'var(--space-sm)' }}>
                ✓ Merkle Root Commitments
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                A Merkle root is computed from <strong>all</strong> event hashes and stored on-chain. 
                Any change to any leaf (event) would produce a different root, instantly detectable by anyone.
              </p>
            </div>

            {/* Proof 5: Event logs */}
            <div style={{ padding: 'var(--space-lg)', background: 'rgba(247, 37, 133, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(247, 37, 133, 0.2)' }}>
              <h4 style={{ color: 'var(--accent-pink)', marginBottom: 'var(--space-sm)' }}>
                ✓ On-chain Event Logs
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                Every recorded event emits a Solidity <code style={{ color: 'var(--accent-pink)' }}>EventRecorded</code> log. 
                These logs are stored in <strong>transaction receipts</strong> and are independently verifiable 
                by any Ethereum node — providing a second layer of audit trail.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
