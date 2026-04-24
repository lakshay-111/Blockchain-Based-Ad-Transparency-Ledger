import { ethers } from 'ethers';

// Default contract info — will be overridden by deployed address
let CONTRACT_ABI = [];
let CONTRACT_ADDRESS = '';

// Load from deployed ABI (static import for build compatibility)
try {
  const artifact = await import('../abi/AdTransparencyLedger.json');
  CONTRACT_ABI = artifact.abi || artifact.default?.abi || [];
  CONTRACT_ADDRESS = artifact.address || artifact.default?.address || '';
} catch (e) {
  console.warn('No deployed contract ABI found. Deploy first.');
}

export const EVENT_TYPES = ['BUDGET_SET', 'STATUS_UPDATE', 'DELIVERY', 'PAUSE', 'RESUME', 'CUSTOM'];

export const EVENT_TYPE_COLORS = {
  0: 'budget',
  1: 'status',
  2: 'delivery',
  3: 'pause',
  4: 'resume',
  5: 'custom',
};

export const SEPOLIA_CHAIN_ID = '0xaa36a7'; // 11155111
export const SEPOLIA_CHAIN_CONFIG = {
  chainId: SEPOLIA_CHAIN_ID,
  chainName: 'Sepolia Testnet',
  nativeCurrency: { name: 'SepoliaETH', symbol: 'ETH', decimals: 18 },
  rpcUrls: ['https://rpc.sepolia.org'],
  blockExplorerUrls: ['https://sepolia.etherscan.io'],
};

/**
 * Connect to MetaMask and return signer
 */
export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error('MetaMask not found. Please install MetaMask.');
  }

  const accounts = await window.ethereum.request({
    method: 'eth_requestAccounts',
  });

  // Switch to Sepolia if needed
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: SEPOLIA_CHAIN_ID }],
    });
  } catch (switchError) {
    if (switchError.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [SEPOLIA_CHAIN_CONFIG],
      });
    }
  }

  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer = await provider.getSigner();
  return { signer, address: accounts[0], provider };
}

/**
 * Get contract instance
 */
export function getContract(signerOrProvider) {
  if (!CONTRACT_ADDRESS) {
    throw new Error('Contract not deployed. Deploy first and copy ABI.');
  }
  return new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signerOrProvider);
}

/**
 * Format address to short form
 */
export function shortAddress(addr) {
  if (!addr) return '';
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

/**
 * Format timestamp to readable date
 */
export function formatTimestamp(ts) {
  const n = typeof ts === 'bigint' ? Number(ts) : ts;
  return new Date(n * 1000).toLocaleString();
}

/**
 * Format budget from wei-like units
 */
export function formatBudget(budget) {
  const n = typeof budget === 'bigint' ? Number(budget) : budget;
  return `$${(n / 100).toLocaleString()}`;
}

/**
 * Try to parse JSON, return raw string if fails
 */
export function tryParseJSON(str) {
  try {
    return JSON.parse(str);
  } catch {
    return str;
  }
}

/**
 * Build Merkle tree from event hashes (client-side for visualization)
 */
export function buildMerkleTree(eventHashes) {
  if (!eventHashes.length) return [];

  const levels = [eventHashes.map((h) => h)];
  let currentLevel = [...eventHashes];

  while (currentLevel.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      if (i + 1 < currentLevel.length) {
        const combined = ethers.solidityPackedKeccak256(
          ['bytes32', 'bytes32'],
          [currentLevel[i], currentLevel[i + 1]]
        );
        nextLevel.push(combined);
      } else {
        nextLevel.push(currentLevel[i]);
      }
    }
    levels.push(nextLevel);
    currentLevel = nextLevel;
  }

  return levels;
}

/**
 * Get Merkle proof for a specific event index
 */
export function getMerkleProof(eventHashes, index) {
  if (!eventHashes.length) return [];

  const proof = [];
  let currentLevel = [...eventHashes];
  let idx = index;

  while (currentLevel.length > 1) {
    const nextLevel = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      if (i + 1 < currentLevel.length) {
        if (i === idx - (idx % 2)) {
          proof.push(currentLevel[idx % 2 === 0 ? i + 1 : i]);
        }
        nextLevel.push(
          ethers.solidityPackedKeccak256(
            ['bytes32', 'bytes32'],
            [currentLevel[i], currentLevel[i + 1]]
          )
        );
      } else {
        nextLevel.push(currentLevel[i]);
      }
    }
    idx = Math.floor(idx / 2);
    currentLevel = nextLevel;
  }

  return proof;
}

export { CONTRACT_ADDRESS, CONTRACT_ABI };
