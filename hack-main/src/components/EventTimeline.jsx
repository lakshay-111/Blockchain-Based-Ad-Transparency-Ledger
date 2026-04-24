import React from 'react';
import { EVENT_TYPES, EVENT_TYPE_COLORS, formatTimestamp, tryParseJSON } from '../utils/blockchain';

export default function EventTimeline({ events }) {
  if (!events || events.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">📭</div>
        <h3>No events recorded yet</h3>
        <p>Record your first campaign event to see the timeline.</p>
      </div>
    );
  }

  return (
    <div className="timeline">
      {events.map((evt, i) => {
        const typeNum = typeof evt.eventType === 'bigint' ? Number(evt.eventType) : evt.eventType;
        const colorClass = EVENT_TYPE_COLORS[typeNum] || 'custom';
        const typeName = EVENT_TYPES[typeNum] || 'CUSTOM';
        const parsed = tryParseJSON(evt.data);

        return (
          <div className="timeline-item" key={i} style={{ animationDelay: `${i * 0.05}s` }}>
            <div className={`timeline-dot ${colorClass}`}></div>
            <div className="timeline-content">
              <div className="timeline-header">
                <span className={`event-type-badge ${colorClass}`}>{typeName}</span>
                <span className="event-time">{formatTimestamp(evt.timestamp)}</span>
              </div>

              <div className="event-data">
                {typeof parsed === 'object'
                  ? JSON.stringify(parsed, null, 2)
                  : parsed}
              </div>

              <div className="event-hash">
                <span className="hash-label">Hash:</span>
                <span>{evt.eventHash}</span>
              </div>

              {evt.isOffChain && (
                <div style={{ marginTop: '6px' }}>
                  <span className="badge badge-purple">📦 Off-chain (IPFS)</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
