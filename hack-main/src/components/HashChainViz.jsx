import React from 'react';

export default function HashChainViz({ events }) {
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
          <div className="hash-block" style={{ animationDelay: `${i * 0.08}s` }}>
            <div className="hash-block-index">{i}</div>
            <div className="hash-block-content">
              <div className="hash-block-hash" title={evt.eventHash}>
                🔒 {evt.eventHash.slice(0, 22)}...{evt.eventHash.slice(-8)}
              </div>
              <div className="hash-block-prev">
                ← prev: {evt.prevHash === '0x' + '0'.repeat(64)
                  ? 'GENESIS (0x000...)'
                  : `${evt.prevHash.slice(0, 14)}...${evt.prevHash.slice(-6)}`}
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
    </div>
  );
}
