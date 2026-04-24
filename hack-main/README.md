# 🔗 Ad Transparency Ledger

> Blockchain-based immutable ledger for Google Ads campaign lifecycle events

A fully decentralized system for recording, verifying, and proving digital advertising campaign events on Ethereum. Built for absolute transparency and trust.

## 📋 Features

### MVP
- ✅ **Campaign Registration** — Register campaigns with ID, budget, and owner
- ✅ **Immutable Event Recording** — Append-only events (budget, status, delivery, pause, resume)
- ✅ **Full History Retrieval** — View complete event timeline for any campaign
- ✅ **No Modification Possible** — Zero update/delete functions by design

### Advanced Engineering
- ✅ **Event Hashing** — keccak256 hash chain linking every event to its predecessor
- ✅ **Merkle Proof Validation** — On-chain Merkle root + proof verification for event inclusion
- ✅ **Hybrid On-chain + Off-chain Storage** — Large payloads on IPFS, content hash on-chain
- ✅ **EIP-712 Signature Verification** — Typed data signatures for event authentication
- ✅ **Gas Optimization** — Enum-packed event types, batch appending, calldata params, optimizer enabled

## 🏗️ Architecture

```
├── contracts/
│   └── AdTransparencyLedger.sol   # Solidity smart contract
├── scripts/
│   ├── deploy.js                   # Deployment script (local/Sepolia)
│   └── seed.js                     # Demo data seeder
├── test/
│   └── AdTransparencyLedger.test.js # 32 unit tests
├── frontend/
│   └── src/
│       ├── components/             # Navbar, EventTimeline, HashChainViz, MerkleTreeViz
│       ├── pages/                  # Dashboard, CampaignDetail, RecordEvent, VerifyPage
│       ├── hooks/                  # useContract (MetaMask wallet hook)
│       ├── utils/                  # blockchain.js (ethers.js helpers)
│       └── abi/                    # Contract ABI + deployed address
├── hardhat.config.cjs              # Hardhat configuration
└── package.json
```

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- MetaMask browser extension
- Sepolia testnet ETH (from faucet)

### Local Development

```bash
# Install dependencies
npm install
cd frontend && npm install && cd ..

# Start local Hardhat node
npx hardhat node

# Deploy contract (new terminal)
npx hardhat run scripts/deploy.js --network localhost

# Seed demo data
npx hardhat run scripts/seed.js --network localhost

# Start frontend
cd frontend && npm run dev
```

### Sepolia Deployment

```bash
# Set environment variables
export SEPOLIA_RPC_URL="https://sepolia.infura.io/v3/YOUR_KEY"
export DEPLOYER_PRIVATE_KEY="your_private_key"
export ETHERSCAN_API_KEY="your_api_key"

# Deploy to Sepolia
npx hardhat run scripts/deploy.js --network sepolia

# Seed demo data
npx hardhat run scripts/seed.js --network sepolia
```

## 🧪 Testing

```bash
npx hardhat test
```

**32 tests passing** covering:
- Campaign registration & validation
- Event appending & metadata
- Access control (admin/recorder)
- Hash chain integrity
- Merkle tree root computation
- Batch operations & gas optimization
- Off-chain IPFS storage
- EIP-712 signature verification
- Immutability proofs
- Gas usage report

## 🎯 Demo Flow

1. **Connect Wallet** — MetaMask on Sepolia
2. **Dashboard** — View all campaigns, stats, recent events
3. **Register Campaign** — Create "GADS-2026-005" with $50K budget
4. **Record Events** — Status updates, delivery metrics, budget changes
5. **Campaign Detail** — View event timeline, hash chain, Merkle tree
6. **Verify** — Run on-chain hash chain verification ✅
7. **Merkle Proof** — Prove specific event inclusion on-chain ✅
8. **Immutability** — Demonstrate no modify/delete functions exist ✅

## 🛡️ Immutability Guarantees

| Layer | Protection |
|-------|-----------|
| **Smart Contract** | No update/delete functions exist in ABI |
| **Hash Chaining** | Each event hash includes previous event's hash |
| **Merkle Root** | Any change to any event produces different root |
| **Ethereum Finality** | Blocks finalized in ~15 min by validator set |
| **Event Logs** | Solidity events in transaction receipts are permanent |
| **Signature Verification** | EIP-712 proves who recorded each event |

## ⛽ Gas Usage

| Operation | Gas Used | Per-Event |
|-----------|----------|-----------|
| Single Append | ~213K | 213K |
| Batch (3 events) | ~559K | 186K |
| **Savings** | | **12.7%** |

## 📦 Tech Stack

- **Solidity 0.8.24** — Smart contract
- **Hardhat 2.x** — Development framework
- **ethers.js v6** — Blockchain interaction
- **React 19** + **Vite 6** — Frontend
- **MetaMask** — Wallet
- **IPFS (Pinata)** — Off-chain storage

---

Built with ❤️ for blockchain transparency in digital advertising.
