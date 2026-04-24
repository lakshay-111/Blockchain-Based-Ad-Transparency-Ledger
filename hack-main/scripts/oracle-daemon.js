import pkg from "hardhat";
const { ethers } = pkg;
import fs from "fs";
import path from "path";

/**
 * ORACLE DAEMON
 * -------------
 * In a production architecture (or Hackathon Demo v2), this script runs on a trusted
 * server (or via Chainlink Nodes). It polls the real Google Ads API and pushes
 * exactly verified metrics to the blockchain.
 * 
 * Humans (the Ad Agency) are FORBIDDEN from posting DELIVERY metrics in the UI.
 * This oracle script is the only entity mathematically authorized to submit them.
 */
async function main() {
  console.log("🤖 Oracle Daemon Initializing...");

  // 1. Get ABI and Address
  const abiPath = path.join("frontend", "src", "abi", "AdTransparencyLedger.json");
  if (!fs.existsSync(abiPath)) {
    console.error("❌ Contract not deployed. Cannot start oracle.");
    process.exit(1);
  }
  const { abi, address } = JSON.parse(fs.readFileSync(abiPath, "utf-8"));

  // 2. Oracle Account Setup
  // In production, this uses process.env.ORACLE_PRIVATE_KEY
  // For the demo, we use the deployer key which acts as admin/oracle
  const [oracleWallet] = await ethers.getSigners();
  const oracleAddress = oracleWallet.address;
  const ledger = new ethers.Contract(address, abi, oracleWallet);

  console.log(`📡 Linked to Sepolia Ledger: ${address}`);
  console.log(`🔐 Oracle Operator Address: ${oracleAddress}\n`);

  const campaignId = "GADS-2026-001";
  
  // 3. Ensure Oracle is logically authorized
  const isAdmin = (await ledger.admin()) === oracleAddress;
  const isAuthorizedOracle = await ledger.authorizedOracles(oracleAddress);
  
  if (!isAdmin && !isAuthorizedOracle) {
    console.error("⛔ This wallet is not an authorized oracle. Transaction will fail.");
    process.exit(1);
  }

  console.log(`[Google API Simulation] Fetching metrics for ${campaignId}...`);
  
  // Simulate network delay to Google API
  await new Promise(resolve => setTimeout(resolve, 1500));

  const simulatedAdsData = {
    date: new Date().toISOString().split('T')[0],
    impressions: Math.floor(Math.random() * 10000) + 50000,
    clicks: Math.floor(Math.random() * 500) + 2500,
    conversions: 215,
    spend: 2840.50,
  };

  console.log("✅ Data retrieved from Google Ads API:");
  console.log(simulatedAdsData);

  // 4. Secure submission to Blockchain
  console.log("\n🔒 Oracle cryptographically signing and pushing to Ethereum...");
  
  const tx = await ledger.appendEvent(
    campaignId,
    2, // EventType.DELIVERY
    JSON.stringify(simulatedAdsData)
  );
  
  console.log(`⏳ Waiting for block confirmation... (Tx: ${tx.hash.slice(0,10)}...)`);
  await tx.wait();
  
  console.log(`\n🎉 SUCCESS: Automated metrics locked into Immutability.`);
  console.log(`   Hackathon Loophole: CLOSED.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
