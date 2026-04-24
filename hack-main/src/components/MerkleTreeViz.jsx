import React from 'react';
import { buildMerkleTree } from '../utils/blockchain';

export default function MerkleTreeViz({ events }) {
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
    <div className="merkle-tree">
      {reversed.map((level, levelIdx) => (
        <React.Fragment key={levelIdx}>
          <div className="merkle-level">
            {level.map((hash, nodeIdx) => {
              const isRoot = levelIdx === 0 && level.length === 1;
              const isLeaf = levelIdx === reversed.length - 1;

              return (
                <div
                  key={nodeIdx}
                  className={`merkle-node ${isRoot ? 'root' : ''} ${isLeaf ? 'leaf' : ''}`}
                  title={hash}
                >
                  {isRoot && '🏔 ROOT: '}
                  {hash.slice(0, 10)}...{hash.slice(-6)}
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
  );
}
