import pkg from "hardhat";
const { ethers } = pkg;
import fs from "fs";
import path from "path";

async function main() {
  console.log("🌱 Seeding demo data...\n");

  // Load contract address from ABI file
  const abiPath = path.join("frontend", "src", "abi", "AdTransparencyLedger.json");
  if (!fs.existsSync(abiPath)) {
    console.error("❌ ABI file not found. Run deploy first.");
    process.exit(1);
  }

  const { abi, address } = JSON.parse(fs.readFileSync(abiPath, "utf-8"));
  const [admin] = await ethers.getSigners();
  const ledger = new ethers.Contract(address, abi, admin);

  console.log(`📋 Contract: ${address}`);
  console.log(`👤 Admin: ${admin.address}\n`);

  // ─── Campaign 1: Search Campaign ──────────────────────────
  console.log("━━━ Campaign 1: Google Search Ads ━━━");
  let tx = await ledger.registerCampaign("GADS-2026-001", 5000000); // $50,000
  await tx.wait();
  console.log("✅ Registered GADS-2026-001 (Budget: $50,000)");

  tx = await ledger.appendEvent(
    "GADS-2026-001",
    1, // STATUS_UPDATE
    JSON.stringify({
      status: "ENABLED",
      targetCPA: 15.0,
      dailyBudget: 1666,
      keywords: ["cloud hosting", "managed servers", "devops tools"],
    })
  );
  await tx.wait();
  console.log("  📝 Status: ENABLED, Target CPA: $15.00");

  tx = await ledger.appendEvent(
    "GADS-2026-001",
    2, // DELIVERY
    JSON.stringify({
      date: "2026-04-01",
      impressions: 45200,
      clicks: 2260,
      conversions: 158,
      spend: 2370.0,
      ctr: "5.0%",
      conversionRate: "7.0%",
    })
  );
  await tx.wait();
  console.log("  📊 Delivery: 45.2K impressions, 2260 clicks, 158 conversions");

  tx = await ledger.appendEvent(
    "GADS-2026-001",
    2,
    JSON.stringify({
      date: "2026-04-05",
      impressions: 52800,
      clicks: 2904,
      conversions: 203,
      spend: 3045.0,
      ctr: "5.5%",
      conversionRate: "7.0%",
    })
  );
  await tx.wait();
  console.log("  📊 Delivery: 52.8K impressions, 2904 clicks, 203 conversions");

  tx = await ledger.appendEvent(
    "GADS-2026-001",
    0, // BUDGET_SET
    JSON.stringify({
      previousBudget: 5000000,
      newBudget: 7500000,
      reason: "High ROAS — scaling budget by 50%",
    })
  );
  await tx.wait();
  console.log("  💰 Budget increased: $50K → $75K (High ROAS)");

  // ─── Campaign 2: Display Campaign ─────────────────────────
  console.log("\n━━━ Campaign 2: Display Network ━━━");
  tx = await ledger.registerCampaign("GADS-2026-002", 2500000); // $25,000
  await tx.wait();
  console.log("✅ Registered GADS-2026-002 (Budget: $25,000)");

  tx = await ledger.appendEvent(
    "GADS-2026-002",
    1,
    JSON.stringify({
      status: "ENABLED",
      targetCPM: 8.5,
      audiences: ["Tech Enthusiasts", "SaaS Buyers", "IT Managers"],
      placements: "Managed + Automatic",
    })
  );
  await tx.wait();
  console.log("  📝 Status: ENABLED, Target CPM: $8.50");

  tx = await ledger.appendEvent(
    "GADS-2026-002",
    2,
    JSON.stringify({
      date: "2026-04-03",
      impressions: 320000,
      clicks: 6400,
      viewThroughConversions: 89,
      spend: 2720.0,
      ctr: "2.0%",
    })
  );
  await tx.wait();
  console.log("  📊 Delivery: 320K impressions, 6400 clicks");

  tx = await ledger.appendEvent(
    "GADS-2026-002",
    3, // PAUSE
    JSON.stringify({
      reason: "A/B test concluded — pausing variant B creatives",
      pausedAt: "2026-04-07T14:30:00Z",
    })
  );
  await tx.wait();
  console.log("  ⏸️  Paused: A/B test concluded");

  tx = await ledger.appendEvent(
    "GADS-2026-002",
    4, // RESUME
    JSON.stringify({
      reason: "New creatives approved — resuming with variant C",
      resumedAt: "2026-04-08T09:00:00Z",
    })
  );
  await tx.wait();
  console.log("  ▶️  Resumed: New creatives approved");

  // ─── Campaign 3: Video Campaign ───────────────────────────
  console.log("\n━━━ Campaign 3: YouTube Video Ads ━━━");
  tx = await ledger.registerCampaign("GADS-2026-003", 10000000); // $100,000
  await tx.wait();
  console.log("✅ Registered GADS-2026-003 (Budget: $100,000)");

  // Batch append for efficiency demo
  tx = await ledger.batchAppendEvents(
    "GADS-2026-003",
    [1, 2, 2, 0],
    [
      JSON.stringify({
        status: "ENABLED",
        targetCPV: 0.12,
        videoFormats: ["Skippable in-stream", "Bumper", "Discovery"],
        targetAudience: "18-35, Tech Interest",
      }),
      JSON.stringify({
        date: "2026-04-02",
        views: 185000,
        viewRate: "32.5%",
        avgWatchTime: "18.4s",
        spend: 22200.0,
        completionRate: "45%",
      }),
      JSON.stringify({
        date: "2026-04-08",
        views: 412000,
        viewRate: "35.1%",
        avgWatchTime: "21.2s",
        spend: 49440.0,
        completionRate: "52%",
        brandLift: "+8.2%",
      }),
      JSON.stringify({
        previousBudget: 10000000,
        newBudget: 15000000,
        reason: "Strong brand lift metrics — scaling for Q2 push",
      }),
    ]
  );
  await tx.wait();
  console.log("  📦 Batch appended: status + 2 deliveries + budget update");

  // ─── Campaign 4: Shopping Campaign ────────────────────────
  console.log("\n━━━ Campaign 4: Shopping Ads ━━━");
  tx = await ledger.registerCampaign("GADS-2026-004", 3500000);
  await tx.wait();
  console.log("✅ Registered GADS-2026-004 (Budget: $35,000)");

  tx = await ledger.appendEvent(
    "GADS-2026-004",
    1,
    JSON.stringify({
      status: "ENABLED",
      merchantCenterId: "MC-789456",
      productCount: 1247,
      biddingStrategy: "Maximize Conversions",
    })
  );
  await tx.wait();
  console.log("  📝 Status: ENABLED, 1247 products");

  tx = await ledger.appendEvent(
    "GADS-2026-004",
    2,
    JSON.stringify({
      date: "2026-04-10",
      impressions: 89500,
      clicks: 4475,
      purchases: 312,
      revenue: 28080,
      roas: 4.2,
      spend: 6685.0,
    })
  );
  await tx.wait();
  console.log("  📊 Delivery: 89.5K impressions, 312 purchases, ROAS: 4.2x");

  // ─── Verify All Chains ────────────────────────────────────
  console.log("\n━━━ Chain Integrity Verification ━━━");
  const campaigns = ["GADS-2026-001", "GADS-2026-002", "GADS-2026-003", "GADS-2026-004"];

  for (const id of campaigns) {
    const [valid] = await ledger.verifyEventChain(id);
    const count = await ledger.getEventCount(id);
    const root = await ledger.getMerkleRoot(id);
    console.log(
      `  ${valid ? "✅" : "❌"} ${id}: ${count} events | Merkle: ${root.slice(0, 18)}...`
    );
  }

  console.log("\n🎉 Seeding complete! Total campaigns: 4, Total events: 15+");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
