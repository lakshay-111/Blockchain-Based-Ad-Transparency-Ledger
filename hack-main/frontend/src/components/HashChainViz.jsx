import React, { useState } from 'react';

export default function HashChainViz({ events }) {
  const [selectedEvent, setSelectedEvent] = useState(null);

  if (!events || events.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🔗</div>
        <h3>No events to visualize</h3>
      </div>
    );
  }

  return (
    <div className="hash-chain">
      {events.map((evt, i) => (
        <React.Fragment key={i}>
          <div 
            className="hash-block" 
            style={{ animationDelay: `${i * 0.08}s` }}
            onClick={() => setSelectedEvent(evt)}
          >
            <div className="hash-block-index">{i}</div>
            <div className="hash-block-content">
              <div className="hash-block-hash" title={evt.eventHash}>
                🔒 {evt.eventHash.slice(0, 32)}...
              </div>
              <div className="hash-block-prev">
                ← prev: {evt.prevHash === '0x' + '0'.repeat(64)
                  ? 'GENESIS (0x000...)'
                  : `${evt.prevHash.slice(0, 24)}...`}
              </div>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
                👤 Recorder: {evt.recorder.slice(0, 10)}...{evt.recorder.slice(-8)}
              </div>
            </div>
            <div style={{ color: 'var(--accent-green)', fontWeight: 700, fontSize: '0.8rem' }}>
              ✓
            </div>
          </div>
          {i < events.length - 1 && (
            <div className="chain-arrow">↓ chained</div>
          )}
        </React.Fragment>
      ))}

      {selectedEvent && (
        <div className="forensic-overlay" onClick={() => setSelectedEvent(null)}>
          <div className="forensic-panel" onClick={(e) => e.stopPropagation()}>
            <div className="forensic-header">
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>Chain Forensic: Event ID {events.indexOf(selectedEvent)}</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedEvent(null)}>Close</button>
            </div>
            <div className="forensic-body">
              <div className="forensic-row">
                <div className="forensic-label">Proof of Integrity (Event Hash)</div>
                <div className="forensic-value">{selectedEvent.eventHash}</div>
              </div>
              <div className="forensic-row">
                <div className="forensic-label">Chained Link (Previous Hash)</div>
                <div className="forensic-value">{selectedEvent.prevHash}</div>
              </div>
              <div className="forensic-row">
                <div className="forensic-label">Recorder Signature</div>
                <div className="forensic-value">{selectedEvent.recorder}</div>
              </div>
              <div className="forensic-row">
                <div className="forensic-label">Blockchain Confirmation</div>
                <div className="forensic-value">
                  Block: {selectedEvent.blockNumber.toString()}
                  <a 
                    href={`https://sepolia.etherscan.io/block/${selectedEvent.blockNumber}`} 
                    target="_blank" 
                    rel="noreferrer"
                    style={{ marginLeft: '12px', color: 'var(--accent-cyan)', fontSize: '0.75rem' }}
                  >
                    View on Etherscan ↗
                  </a>
                </div>
              </div>
              <div className="forensic-row">
                <div className="forensic-label">Raw Campaign Data</div>
                <div className="forensic-value" style={{ background: '#000', color: 'var(--accent-green)', maxHeight: '100px', overflow: 'auto' }}>
                  {selectedEvent.data}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

