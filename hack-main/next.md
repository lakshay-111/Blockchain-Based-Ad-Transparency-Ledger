# Blockchain Ad Transparency Ledger - State & Context Dump

This file serves as a comprehensive state dump and context summary for any secondary AI model picking up this project. This is a hackathon project built to combat ad-fraud using blockchain escrow, Merkle proofs, and Oracle batching.

## 1. Project Architecture
*   **Frontend Stack**: React (Vite), ethers.js, vanilla CSS (`index.css`), React Router.
*   **Smart Contract**: Solidity (deployed on Ethereum Sepolia Testnet).
*   **Core Concepts**: 
    *   **Escrow**: Advertisers lock their budgets in a smart contract.
    *   **Immutable Hash Chaining**: Every event recorded `keccak256(data + prevHash)` is permanently chained.
    *   **Merkle Roots (The Proof)**: The contract stores a Merkle Root of all ad events. If the Publisher attempts to fake numbers off-chain, the Advertiser can submit the Publisher's tampered Root to trigger an audit. The contract will evaluate the discrepancy and instantly refund the Advertiser if cheating is detected.

## 2. Core Personas & Roles
The application uses a global **Role State Toggle** (`App.jsx` & `Navbar.jsx`) to partition the UI for simplicity during demonstrations:
*   **Advertisers (Buyers)**: Fund campaigns, lock escrows, and use the "Audit & Escrow Dashboard" to detect fraud.
*   **Publishers (Sellers)**: Manage active sponsorships and batch "Sync Data Logs" to report delivery metrics to the chain.

## 3. Recently Implemented (Current State)
We just completed a massive UX/UI Overhaul:
1.  **Midnight & Gold Aesthetic**: Refactored `index.css` to remove heavy neon colors in favor of a premium, enterprise-finance glassmorphism aesthetic.
2.  **Role Separation**: Filtered Navigation, Dashboards, and logic strictly between the Advertiser and Publisher personas.
3.  **Removed JSON Friction**: `RecordEvent.jsx` previously forced users to type raw JSON data. It now uses user-friendly `<input>` fields (Impressions, Clicks, Status) and invisibly calls `JSON.stringify()` on submit to preserve the structured data payload without ruining the UX.
4.  **Auto-Redirects & Pipelines**: Replaced all structural tabs within the `VerifyPage.jsx` into a continuously scrolling "Verification Pipeline" (Step 1 > Step 2 > Step 3). We also added automatic routing jumps (`useNavigate`) moving the user back to the dashboard upon successful transaction confirmations.

## 4. Immediate Next Steps (Pending Implementation)
The very next task is to build a **"Live Traffic Simulator"** to demonstrate Web2 speed vs Web3 scale to hackathon judges.
*   **Where**: Inject a new React widget into the top of the **Publisher Dashboard** (`Dashboard.jsx`).
*   **What it does**: 
    1. A "Start Traffic Stream" button will trigger a rapid `setInterval` count-up of Impressions (fast) and Clicks (slow). This visually simulates a "YouTube-like" high real-time throughput.
    2. A "Batch Commit Event to Ledger" button will grab that live snapshot data, package it into a JSON string, and execute a single smart contract `appendEvent()` commitment to the blockchain.
*   **Why**: Prove that we resolve the blockchain throughput constraint by pushing rapid tracking off-chain (Oracle sequencer limit) while maintaining cryptographically secure periodic batch commitments on-chain.
