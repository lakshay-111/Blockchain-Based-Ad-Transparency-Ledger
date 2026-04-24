# Project Context: Blockchain Ad Transparency Ledger

## current Status: Hackathon-Ready MVP
The project is a decentralized ad transparency system that eliminates ad fraud by using a cryptographic "Trust but Verify" model. It uses Ethereum (Sepolia) for escrow and hash-chaining, and IPFS (Pinata) for high-speed delivery data storage.

## Core Implementation Details

### 1. Smart Contract (`AdTransparencyLedger.sol`)
- **Escrow System**: Advertisers lock ETH in a campaign-specific escrow.
- **Hash-Chaining**: Every event (audit, budget change, traffic commit) is linked via `prevHash` and `eventHash` fields, creating a chronological integrity chain.
- **Merkle Roots**: Stores a single 32-byte Merkle root on-chain to represent thousands of off-chain ad delivery events.
- **Dispute Logic**: Allows advertisers to trigger an audit. If the provided root doesn't match the publisher's commit, funds are automatically refunded.

### 2. High-Speed Hybrid Storage (Pinata/IPFS)
- **Problem**: Storing 1,000s of ad clicks on-chain is too expensive.
- **Solution**: We simulate/batch clicks off-chain, upload the JSON payload to **Pinata IPFS**, and then commit only the **CID** (`ipfs://Qm...`) to the blockchain.
- **Live Fetching**: The frontend fetches these CIDs via the Pinata Gateway to display live impression/click counts in real-time.

### 3. Frontend / UX (`React 19` + `Vite` + `Ethers.js`)
- **Cinematic UI**: Custom glassmorphic design system (Vanilla CSS) for a premium hackathon feel.
- **Wizard-Based Flows**: Linear, step-by-step guides for both Advertisers and Publishers.
- **Auto-Advancing Logic**: The Advertiser wizard automatically skips "Monitoring" and jumps to "Audit/Payout" once Live IPFS impressions meet the Target goal.
- **Visualizations**:
    *   `HashChainViz`: Animates the chronological link between blockchain events.
    *   `MerkleTreeViz`: Visualizes the cryptographic tree hierarchy of the campaign data.

## What has been done recently:
- [x] **Pinata Integration**: Fully wired up `pinJSONToIPFS` and `fetchFromIPFS`.
- [x] **Dashboard Refactor**: Changed from tabs to a "Command Center" dashboard that links to specific wizard IDs.
- [x] **Live Metric Syncing**: The "Refresh Blockchain State" button now pulls real JSON data from IPFS.
- [x] **Visual Clarity**: Restored and integrated Merkle and Hash visualizations into the Escrow Tracker sidebar.
- [x] **Smart Routing**: Support for `/flow/adv/:id` and `/flow/pub/:id` to resume existing campaigns.

## Current "To-Do" / Next Steps:
1.  **Visualization Polish**: The Merkle and Hash diagrams are currently a bit congested. Need to add horizontal scrolling or "Zoom-to-inspect" functionality for large event histories.
2.  **Extended Metatada**: We added `targetImpressions` and `targetClicks` via `localStorage`. For a production version, these should be moved into a more robust off-chain DB or stored in a separate `CampaignMetadata` struct on-chain if gas allows.
3.  **Advanced Dispute Proofs**: Implement a UI for the "Dispute Result" that specifically highlights *which* leaf in the Merkle tree failed verification (ZKP or Merkle Proof verification in the browser).

## Tech Stack:
- **Blockchain**: Solidity, Hardhat, Sepolia, Ethers.js v6.
- **Storage**: IPFS (Pinata API).
- **Frontend**: React, React Router, Vanilla CSS.

**If you are a model resuming this task:** Focus on the "Visualization Polish" (making the Merkle trees and Hash chains clearly readable with full addresses) as the immediate priority.
