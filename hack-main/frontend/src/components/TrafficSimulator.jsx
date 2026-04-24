import React, { useState, useEffect, useRef, useCallback } from 'react';

export default function TrafficSimulator({ contract, campaignIds }) {
  const [streaming, setStreaming] = useState(false);
  const [impressions, setImpressions] = useState(0);
  const [clicks, setClicks] = useState(0);
  const [committing, setCommitting] = useState(false);
  const [txStatus, setTxStatus] = useState(null); // { status, hash, error }
  const [selectedCampaign, setSelectedCampaign] = useState('');
  const [commitHistory, setCommitHistory] = useState([]);
  const intervalRef = useRef(null);
  const startTimeRef = useRef(null);
  const [elapsed, setElapsed] = useState(0);

  // Pick first campaign by default
  useEffect(() => {
    if (campaignIds?.length > 0 && !selectedCampaign) {
      setSelectedCampaign(campaignIds[0]);
    }
  }, [campaignIds, selectedCampaign]);

  // Streaming interval — impressions fast, clicks slow
  useEffect(() => {
    if (streaming) {
      startTimeRef.current = Date.now();
      intervalRef.current = setInterval(() => {
        setImpressions((prev) => prev + Math.floor(Math.random() * 180) + 60);
        setClicks((prev) => prev + (Math.random() > 0.7 ? Math.floor(Math.random() * 8) + 1 : 0));
        setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
      }, 120);
    } else {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => clearInterval(intervalRef.current);
  }, [streaming]);

  const handleToggleStream = useCallback(() => {
    if (streaming) {
      setStreaming(false);
    } else {
      setImpressions(0);
      setClicks(0);
      setElapsed(0);
      setTxStatus(null);
      setStreaming(true);
    }
  }, [streaming]);

  const handleBatchCommit = useCallback(async () => {
    if (!contract || !selectedCampaign) return;
    const snapshot = { impressions, clicks, timestamp: new Date().toISOString(), source: 'traffic-simulator' };

    setCommitting(true);
    setTxStatus({ status: 'pending', hash: null });

    try {
      const tx = await contract.appendEvent(
        selectedCampaign,
        2, // DELIVERY event type
        JSON.stringify(snapshot)
      );
      setTxStatus({ status: 'pending', hash: tx.hash });
      await tx.wait();
      setTxStatus({ status: 'success', hash: tx.hash });
      setCommitHistory((prev) => [
        { impressions, clicks, hash: tx.hash, time: new Date().toLocaleTimeString() },
        ...prev.slice(0, 4),
      ]);

      // Reset counters after commit but keep streaming
      setImpressions(0);
      setClicks(0);
      setElapsed(0);
      startTimeRef.current = Date.now();
    } catch (err) {
      setTxStatus({ status: 'error', error: err.reason || err.message });
    }
    setCommitting(false);
  }, [contract, selectedCampaign, impressions, clicks]);

  const ctr = impressions > 0 ? ((clicks / impressions) * 100).toFixed(2) : '0.00';

  return (
    <div className="traffic-simulator" id="traffic-simulator">
      {/* Header */}
      <div className="ts-header">
        <div className="ts-header-left">
          <div className="ts-icon-wrap">
            <span className="ts-icon">⚡</span>
            {streaming && <span className="ts-live-dot" />}
          </div>
          <div>
            <h2 className="ts-title">Live Traffic Simulator</h2>
            <p className="ts-subtitle">Simulating real-time ad delivery throughput</p>
          </div>
        </div>
        {streaming && (
          <div className="ts-live-badge">
            <span className="ts-live-pulse" />
            LIVE — {elapsed}s
          </div>
        )}
      </div>

      {/* Counter Dashboard */}
      <div className="ts-counters">
        <div className="ts-counter-card impressions">
          <div className="ts-counter-label">Impressions</div>
          <div className="ts-counter-value" key={impressions}>
            {impressions.toLocaleString()}
          </div>
          <div className="ts-counter-rate">~{streaming ? '1,000' : '0'}/sec</div>
        </div>
        <div className="ts-counter-card clicks">
          <div className="ts-counter-label">Clicks</div>
          <div className="ts-counter-value" key={clicks}>
            {clicks.toLocaleString()}
          </div>
          <div className="ts-counter-rate">CTR: {ctr}%</div>
        </div>
        <div className="ts-counter-card throughput">
          <div className="ts-counter-label">Throughput</div>
          <div className="ts-counter-value">{streaming ? 'HIGH' : 'IDLE'}</div>
          <div className="ts-counter-rate">Off-chain speed</div>
        </div>
      </div>

      {/* Campaign Selector + Controls */}
      <div className="ts-controls">
        <div className="ts-campaign-select">
          <label className="form-label" htmlFor="ts-campaign">Target Campaign</label>
          <select
            id="ts-campaign"
            className="form-select"
            value={selectedCampaign}
            onChange={(e) => setSelectedCampaign(e.target.value)}
            disabled={committing}
          >
            {(!campaignIds || campaignIds.length === 0) ? (
              <option value="">No campaigns available</option>
            ) : (
              campaignIds.map((id) => (
                <option key={id} value={id}>{id}</option>
              ))
            )}
          </select>
        </div>

        <div className="ts-actions">
          <button
            className={`btn ${streaming ? 'btn-danger' : 'btn-primary'} btn-lg`}
            onClick={handleToggleStream}
            id="ts-stream-btn"
          >
            {streaming ? '⏹ Stop Stream' : '▶ Start Traffic Stream'}
          </button>

          <button
            className="btn btn-secondary btn-lg ts-commit-btn"
            onClick={handleBatchCommit}
            disabled={!streaming || impressions === 0 || committing || !selectedCampaign}
            id="ts-commit-btn"
          >
            {committing ? (
              <><span className="spinner" /> Committing...</>
            ) : (
              <>🔗 Batch Commit to Ledger</>
            )}
          </button>
        </div>
      </div>

      {/* How it works callout */}
      <div className="ts-explainer">
        <div className="ts-explainer-item">
          <span className="ts-step-num">1</span>
          <span>Off-chain traffic tracked at <strong>Web2 speed</strong> (setInterval)</span>
        </div>
        <span className="ts-explainer-arrow">→</span>
        <div className="ts-explainer-item">
          <span className="ts-step-num">2</span>
          <span>Snapshot batched into <strong>single JSON payload</strong></span>
        </div>
        <span className="ts-explainer-arrow">→</span>
        <div className="ts-explainer-item">
          <span className="ts-step-num">3</span>
          <span>Committed on-chain via <strong>appendEvent()</strong></span>
        </div>
      </div>

      {/* Transaction Status */}
      {txStatus && (
        <div className={`tx-status ${txStatus.status}`} style={{ marginTop: 'var(--space-lg)' }}>
          {txStatus.status === 'pending' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="spinner" />
              <strong>Committing batch to blockchain...</strong>
              {txStatus.hash && (
                <a
                  href={`https://sepolia.etherscan.io/tx/${txStatus.hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginLeft: 'auto' }}
                >
                  {txStatus.hash.slice(0, 16)}...
                </a>
              )}
            </div>
          )}
          {txStatus.status === 'success' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <strong>✅ Batch committed on-chain!</strong>
              <a
                href={`https://sepolia.etherscan.io/tx/${txStatus.hash}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ marginLeft: 'auto' }}
              >
                View on Etherscan →
              </a>
            </div>
          )}
          {txStatus.status === 'error' && (
            <>
              <strong>❌ Commit Failed</strong>
              <div style={{ marginTop: '4px' }}>{txStatus.error}</div>
            </>
          )}
        </div>
      )}

      {/* Commit History */}
      {commitHistory.length > 0 && (
        <div className="ts-history">
          <div className="ts-history-title">Recent Batch Commits</div>
          {commitHistory.map((entry, i) => (
            <div className="ts-history-row" key={i}>
              <span className="ts-history-time">{entry.time}</span>
              <span className="ts-history-metrics">
                {entry.impressions.toLocaleString()} imp · {entry.clicks.toLocaleString()} clicks
              </span>
              <a
                className="ts-history-hash"
                href={`https://sepolia.etherscan.io/tx/${entry.hash}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {entry.hash.slice(0, 10)}...{entry.hash.slice(-6)}
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
