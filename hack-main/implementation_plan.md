# Blockchain-Based Ad Transparency Ledger

Build an immutable blockchain ledger for recording Google Ads campaign lifecycle events, with a polished web dashboard for interaction and verification.

> [!IMPORTANT]
> **Timeframe**: 8 hours | **Team**: 3 members | **Testnet**: Sepolia (MetaMask ready) | **Scope**: Full MVP + All Advanced Features

---

## 🕐 Team Schedule (8 Hours)

### Hour-by-Hour Breakdown

| Hour | Member A (Smart Contract) | Member B (Frontend) | Member C (Integration + Advanced) |
|------|--------------------------|---------------------|-----------------------------------|
| **0–1** | Project setup, Hardhat init, write core contract structs & MVP functions | Vite + React scaffold, design system (CSS), Navbar + layout | Set up IPFS (Pinata), ethers.js utils, ABI helpers |
| **1–2** | Write `registerCampaign`, `appendEvent`, `getHistory` | Dashboard page, CampaignCard component | Wallet connection hook (`useContract`) |
| **2–3** | Write hash chaining logic, immutability tests | Record Event page + form | MetaMask flow, transaction status component |
| **3–4** | Merkle tree implementation + proof verification | Campaign Detail page + Event Timeline | IPFS upload/download integration |
| **4–5** | EIP-712 signature verification, gas optimizations | Hash Chain visualization component | Verify page — hash chain verification UI |
| **5–6** | Batch append, full test suite, deploy to Sepolia | Merkle Tree visualization component | Merkle proof UI, signature verification UI |
| **6–7** | Seed demo data (3–5 campaigns, 10+ events) | Polish animations, responsive design | End-to-end integration testing |
| **7–8** | Etherscan verification, final contract checks | Final UI polish, dark mode tweaks | Demo script rehearsal, record demo video |

### Parallel Workstreams

```mermaid
gantt
    title 8-Hour Build Timeline
    dateFormat HH:mm
    axisFormat %H:%M

    section Member A (Contract)
    Scaffold + Core Structs     :a1, 00:00, 1h
    MVP Functions               :a2, after a1, 1h
    Hash Chaining + Tests       :a3, after a2, 1h
    Merkle Tree                 :a4, after a3, 1h
    EIP-712 + Gas Opt           :a5, after a4, 1h
    Full Tests + Deploy         :a6, after a5, 1h
    Seed Data                   :a7, after a6, 1h
    Etherscan Verify            :a8, after a7, 1h

    section Member B (Frontend)
    Scaffold + CSS              :b1, 00:00, 1h
    Dashboard Page              :b2, after b1, 1h
    Record Event Page           :b3, after b2, 1h
    Campaign Detail Page        :b4, after b3, 1h
    Hash Chain Viz              :b5, after b4, 1h
    Merkle Tree Viz             :b6, after b5, 1h
    Polish + Animations         :b7, after b6, 1h
    Final UI Polish             :b8, after b7, 1h

    section Member C (Integration)
    IPFS + Utils Setup          :c1, 00:00, 1h
    Wallet Hook                 :c2, after c1, 1h
    MetaMask Flow               :c3, after c2, 1h
    IPFS Integration            :c4, after c3, 1h
    Verify Page UI              :c5, after c4, 1h
    Merkle + Sig UI             :c6, after c5, 1h
    E2E Testing                 :c7, after c6, 1h
    Demo Rehearsal              :c8, after c7, 1h
```

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Smart Contract | **Solidity 0.8.x** | Industry standard, rich tooling |
| Dev Framework | **Hardhat** | Testing, deployment, verification |
| Testnet | **Ethereum Sepolia** | Most supported, free faucets |
| Frontend | **Vite + React + TypeScript** | Fast dev, type safety |
| Blockchain Interaction | **ethers.js v6** | Lightweight, modern API |
| Wallet | **MetaMask** | Universal, Sepolia support |
| Off-chain Storage | **IPFS (Pinata)** | Decentralized, content-addressed |
| Styling | **Vanilla CSS** | Full control, no dependencies |

---

## Architecture Overview

```mermaid
graph TB
    subgraph Frontend["Frontend (Vite + React)"]
        Dashboard["Dashboard"]
        CampaignView["Campaign Detail"]
        RecordEvent["Record Event"]
        VerifyPage["Verify Immutability"]
    end

    subgraph Blockchain["Ethereum Sepolia"]
        Contract["AdTransparencyLedger.sol"]
        Events["Event Logs (indexed)"]
    end

    subgraph OffChain["Off-Chain (IPFS)"]
        LargeData["Large Event Payloads"]
        MerkleProofs["Merkle Proof Data"]
    end

    Frontend -->|ethers.js + MetaMask| Blockchain
    Frontend -->|Pinata SDK| OffChain
    Contract -->|emit| Events
    Contract -->|store hash| LargeData
```

---

## Smart Contract Design

### Core Data Structures

```solidity
struct Campaign {
    string campaignId;        // Google Ads Campaign ID
    uint256 budget;           // Budget in wei (or smallest unit)
    address owner;            // Who registered this campaign
    uint256 createdAt;        // Registration timestamp
    uint256 eventCount;       // Total events recorded
    bool exists;              // Existence flag
}

struct CampaignEvent {
    uint256 timestamp;        // Block timestamp
    string eventType;         // "BUDGET_SET" | "STATUS_UPDATE" | "DELIVERY" | "PAUSE" | "RESUME"
    string data;              // JSON payload or IPFS hash
    bytes32 eventHash;        // keccak256(campaignId + eventType + data + prevHash) — chain hash
    address recorder;         // msg.sender — who recorded
    uint256 blockNumber;      // Block number for verification
}
```

### Core Functions (MVP)

| Function | Purpose | Access |
|----------|---------|--------|
| `registerCampaign(id, budget)` | Create new campaign record | Owner only |
| `appendEvent(id, type, data)` | Append immutable event | Authorized recorders |
| `getCampaign(id)` | Get campaign metadata | Public (view) |
| `getEventHistory(id)` | Get full event array | Public (view) |
| `getEvent(id, index)` | Get single event | Public (view) |
| `getEventCount(id)` | Get total events for campaign | Public (view) |

### Advanced Functions

| Function | Purpose |
|----------|---------|
| `verifyEventChain(id)` | Verify hash chain integrity |
| `getMerkleRoot(id)` | Get current Merkle root |
| `verifyMerkleProof(id, index, proof)` | Verify inclusion proof |
| `appendEventWithSignature(id, type, data, sig)` | EIP-712 signed event |
| `batchAppendEvents(id, types[], data[])` | Gas-optimized batch append |

### Immutability Guarantees

1. **No update/delete functions** — Events array is append-only
2. **Hash chaining** — Each event references the previous event's hash (like a mini-blockchain within the contract)
3. **Block number recording** — Each event records `block.number` for independent verification
4. **Event emissions** — Solidity events are emitted for every state change (permanent in transaction logs)

---

## Frontend Pages

### 1. Dashboard (`/`)
- Total campaigns count
- Recent events feed (real-time via contract events)
- Network status (Sepolia connection indicator)
- Quick-action buttons: Register Campaign, Record Event

### 2. Campaign Detail (`/campaign/:id`)
- Campaign metadata card (ID, budget, owner, created date)
- Full event timeline (chronological, visual)
- Hash chain visualization (show how each event links to the previous)
- Merkle tree visualization
- "Verify Integrity" button — runs on-chain hash chain verification

### 3. Record Event (`/record`)
- Campaign selector
- Event type dropdown (Budget Set, Status Update, Delivery, Pause, Resume)
- Data payload editor (JSON)
- Transaction preview (gas estimate)
- MetaMask confirmation flow

### 4. Verify & Prove (`/verify`)
- **Hash Chain Verification**: Select campaign → verify full chain → show pass/fail
- **Merkle Proof**: Select campaign + event → generate proof → verify on-chain
- **Immutability Demo**: Show that attempting to modify past records fails
- **Signature Verification**: Verify who recorded each event

---

## Proposed Changes

### Phase 1: Project Scaffolding

#### [NEW] Project structure
```
/Users/siddharthkoul/hack/
├── contracts/
│   └── AdTransparencyLedger.sol
├── scripts/
│   ├── deploy.js
│   └── seed.js              # Seed demo data
├── test/
│   └── AdTransparencyLedger.test.js
├── frontend/
│   ├── src/
│   │   ├── components/       # Reusable UI components
│   │   ├── pages/            # Page components
│   │   ├── hooks/            # Custom React hooks
│   │   ├── utils/            # Blockchain utilities
│   │   ├── abi/              # Contract ABI
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── hardhat.config.js
├── package.json
└── README.md
```

---

### Phase 2: Smart Contract (MVP)

#### [NEW] `contracts/AdTransparencyLedger.sol`
- Campaign registration with budget and owner
- Append-only event recording with hash chaining
- Full history retrieval (view functions)
- Solidity events for off-chain indexing
- Access control (only authorized addresses can record)
- No update/delete functions (immutability by design)

#### [NEW] `test/AdTransparencyLedger.test.js`
- Test campaign registration
- Test event appending and hash chain correctness
- Test history retrieval
- Test immutability (no way to modify past events)
- Test access control
- Test edge cases (duplicate campaigns, non-existent campaigns)

---

### Phase 3: Advanced Smart Contract Features

#### [MODIFY] `contracts/AdTransparencyLedger.sol`
- **Event Hashing**: keccak256 hash chain linking each event to its predecessor
- **Merkle Proof Validation**: On-chain Merkle root computation + proof verification
- **Hybrid Storage**: Store large payloads on IPFS, only content hash on-chain
- **Signature Verification**: EIP-712 typed data signatures for event authentication
- **Gas Optimization**:
  - `bytes32` packing for event types instead of strings
  - Batch event appending in single transaction
  - Minimal storage writes (emit events for non-critical data)
  - Use `calldata` instead of `memory` for function params

---

### Phase 4: Frontend Dashboard

#### [NEW] `frontend/src/index.css`
- Dark theme with blockchain-inspired design (deep navy/purple gradients)
- Glassmorphism cards
- Neon accent colors (cyan, electric blue)
- Smooth animations for event timeline
- Responsive grid layout

#### [NEW] `frontend/src/utils/blockchain.js`
- MetaMask connection helpers
- Contract instance creation
- Transaction helpers with error handling
- Event listener setup

#### [NEW] `frontend/src/hooks/useContract.js`
- React hook for contract interaction
- Auto-connect on mount
- Network validation (enforce Sepolia)
- Transaction state management

#### [NEW] `frontend/src/pages/Dashboard.jsx`
- Campaign overview cards
- Live event feed
- Network status indicator
- Quick actions

#### [NEW] `frontend/src/pages/CampaignDetail.jsx`
- Event timeline with hash chain visualization
- Merkle tree diagram
- Integrity verification UI

#### [NEW] `frontend/src/pages/RecordEvent.jsx`
- Event recording form
- Gas estimation
- Transaction progress tracker

#### [NEW] `frontend/src/pages/VerifyPage.jsx`
- Hash chain verification
- Merkle proof generation & verification
- Immutability demonstration
- Signature verification

#### [NEW] `frontend/src/components/`
- `Navbar.jsx` — Navigation with wallet connection
- `EventTimeline.jsx` — Visual timeline of campaign events
- `HashChainViz.jsx` — Visual hash chain linking events
- `MerkleTreeViz.jsx` — Interactive Merkle tree diagram
- `TransactionStatus.jsx` — Tx confirmation progress
- `CampaignCard.jsx` — Campaign summary card

---

### Phase 5: Deployment & Demo

#### [NEW] `scripts/deploy.js`
- Deploy to Sepolia testnet
- Save deployed contract address
- Verify on Etherscan

#### [NEW] `scripts/seed.js`
- Create 3-5 demo campaigns with realistic Google Ads data
- Record multiple events per campaign (budget changes, status updates, deliveries)
- Generate timeline for demo walkthrough

---

## Demo Flow (What Judges Will See)

```mermaid
sequenceDiagram
    participant Judge as Judge/Demo Viewer
    participant UI as Web Dashboard
    participant MM as MetaMask
    participant SC as Smart Contract (Sepolia)
    participant IPFS as IPFS

    Judge->>UI: 1. Open Dashboard
    UI->>MM: Connect Wallet
    MM-->>UI: Connected (Sepolia)

    Judge->>UI: 2. Register Campaign "CAMP-001"
    UI->>MM: Sign Transaction
    MM->>SC: registerCampaign("CAMP-001", 50000)
    SC-->>UI: ✅ Campaign Registered

    Judge->>UI: 3. Record Budget Event
    UI->>MM: Sign Transaction
    MM->>SC: appendEvent("CAMP-001", "BUDGET_SET", data)
    SC-->>UI: ✅ Event #1 Recorded (hash: 0xabc...)

    Judge->>UI: 4. Record Status Update
    MM->>SC: appendEvent("CAMP-001", "STATUS_UPDATE", data)
    SC-->>UI: ✅ Event #2 Recorded (hash chains to #1)

    Judge->>UI: 5. View Campaign History
    UI->>SC: getEventHistory("CAMP-001")
    SC-->>UI: Full event timeline displayed

    Judge->>UI: 6. Verify Immutability
    UI->>SC: verifyEventChain("CAMP-001")
    SC-->>UI: ✅ Hash chain intact, no tampering

    Judge->>UI: 7. Merkle Proof Demo
    UI->>SC: verifyMerkleProof("CAMP-001", 0, proof)
    SC-->>UI: ✅ Event inclusion verified

    Judge->>UI: 8. Try to modify past record
    UI-->>Judge: ❌ No modify function exists — immutable by design
```

---

## Decisions Made

| Question | Decision |
|----------|----------|
| Google Ads API | **Simulated data** — realistic campaign IDs, budgets, metrics but no live API (keeps demo reliable) |
| Off-chain storage | **IPFS via Pinata** (free tier) — for hybrid on-chain/off-chain |
| Wallet | **MetaMask on Sepolia** — already set up |
| Scope | **Full MVP + All Advanced Features** |

---

## Verification Plan (Fits in Hour 6–7)

### Automated Tests (Member A, Hour 5–6)
```bash
# Full test suite covering:
npx hardhat test
# - Campaign registration
# - Event appending + hash chain integrity
# - Merkle proof generation + verification
# - Signature verification
# - Access control (unauthorized rejection)
# - Immutability (no modify/delete possible)
# - Batch operations
# - Gas usage reporting
```

### Integration Verification (Member C, Hour 6–7)
1. Deploy to local Hardhat node → full frontend test
2. Deploy to Sepolia → verify on Etherscan
3. Walk through complete demo flow in browser
4. Record browser demo video
5. Verify IPFS storage/retrieval works
6. Test MetaMask transaction signing end-to-end

### Demo Checklist (Hour 7–8)
- [ ] Contract deployed and verified on Sepolia Etherscan
- [ ] 3+ campaigns registered with realistic Google Ads data
- [ ] 10+ events recorded across campaigns
- [ ] Full event history retrieval works
- [ ] Hash chain visualization shows linked events
- [ ] Merkle proof verification succeeds on-chain
- [ ] Immutability demo: show no modify/delete functions exist
- [ ] Signature verification confirms recorder identity
- [ ] IPFS hybrid storage working (large payload → IPFS, hash → chain)
- [ ] Gas optimization comparison shown (batch vs individual)
