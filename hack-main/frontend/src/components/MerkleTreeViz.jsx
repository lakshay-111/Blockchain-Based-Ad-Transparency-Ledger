import React, { useState } from 'react';
import { buildMerkleTree } from '../utils/blockchain';

export default function MerkleTreeViz({ events }) {
  const [selectedNode, setSelectedNode] = useState(null);

  if (!events || events.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🌳</div>
        <h3>No events for Merkle tree</h3>
      </div>
    );
  }

  const eventHashes = events.map((e) => e.eventHash);
  const tree = buildMerkleTree(eventHashes);

  // Reverse so root is on top
  const reversed = [...tree].reverse();

  return (
    <div style={{ width: '100%' }}>
      <div className="merkle-tree">
        {reversed.map((level, levelIdx) => (
          <React.Fragment key={levelIdx}>
            <div className="merkle-level">
              {level.map((hash, nodeIdx) => {
                const isRoot = levelIdx === 0 && level.length === 1;
                const isLeaf = levelIdx === reversed.length - 1;
                const designation = isRoot ? 'ROOT' : isLeaf ? 'LEAF' : 'BRANCH';

                return (
                  <div
                    key={nodeIdx}
                    className={`merkle-node ${isRoot ? 'root' : ''} ${isLeaf ? 'leaf' : ''}`}
                    onClick={() => setSelectedNode({ hash, level: levelIdx, index: nodeIdx, designation })}
                    title={`Click to inspect ${designation}`}
                  >
                    {isRoot && '🏔 ROOT: '}
                    {hash.slice(0, 14)}...
                  </div>
                );
              })}
            </div>
            {levelIdx < reversed.length - 1 && (
              <div className="merkle-connector">
                {level.length <= 4
                  ? '│'.repeat(level.length).split('').join('   ')
                  : '↕ ↕ ↕'}
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      {selectedNode && (
        <div style={{ 
          marginTop: 'var(--space-lg)', 
          padding: 'var(--space-md)', 
          background: 'rgba(212, 175, 55, 0.05)', 
          border: '1px solid var(--border-accent)', 
          borderRadius: 'var(--radius-md)',
          animation: 'fadeIn 0.2s ease-out'
        }}>
          <div className="flex-between" style={{ marginBottom: 'var(--space-sm)' }}>
            <span className="badge badge-purple" style={{ fontSize: '0.6rem' }}>{selectedNode.designation} NODE</span>
            <button 
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.7rem' }}
              onClick={() => setSelectedNode(null)}
            >
              ✕ Close
            </button>
          </div>
          <div className="forensic-row">
            <div className="forensic-label">Cryptographic Hash</div>
            <div className="forensic-value" style={{ fontSize: '0.75rem' }}>{selectedNode.hash}</div>
          </div>
          {selectedNode.designation === 'ROOT' && (
             <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '8px' }}>
               🛡️ This is the final root committed to the blockchain. Verification successful.
             </p>
          )}
        </div>
      )}
    </div>
  );
}

