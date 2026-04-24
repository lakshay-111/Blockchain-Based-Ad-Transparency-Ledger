import pkg from "hardhat";
const { ethers } = pkg;
import fs from "fs";
import path from "path";

/**
 * LIVE AD SIMULATOR
 * -----------------
 * Simulates a real ad service (like Google Ads / YouTube Ads) pushing
 * delivery metrics to the blockchain every 10 seconds.
 *
 * This demonstrates the core value proposition:
 *   - You (the advertiser) pay $50K for a campaign.
 *   - The ad service runs your ads and generates real metrics.
 *   - An oracle pushes those metrics ON-CHAIN every interval.
 *   - You can see the metrics in real-time on the dashboard.
 *   - The ad service CANNOT fake the numbers because the oracle
 *     cryptographically signs each submission.
 *   - All data is immutable — no one can edit past reports.
 *
 * Usage:
 *   npx hardhat run scripts/simulate-ads.js --network localhost
 *
 * Then open http://localhost:5173/analytics to watch live data.
 */

// ─── Configuration ──────────────────────────────────────────
const INTERVAL_SECONDS = 10;         // Push metrics every 10 seconds
const CAMPAIGN_ID = "NKE-ADS-5701"; // Campaign to simulate
const INITIAL_BUDGET = 7500000;      // $75,000

// Realistic ad performance ranges
const AD_CONFIG = {
  baseImpressions: 8000,       // Base impressions per interval
  impressionVariance: 4000,    // +/- variance
  baseCTR: 0.045,              // 4.5% click-through rate
  ctrVariance: 0.02,           // +/- variance
  conversionRate: 0.065,       // 6.5% of clicks convert
  costPerClick: 1.25,          // $1.25 per click
  costVariance: 0.40,          // +/- variance
  viewRate: 0.32,              // 32% of impressions are YouTube views
  avgWatchTime: 14.5,          // seconds
  watchTimeVariance: 8,        // +/- seconds
};

// Traffic patterns — simulate time-of-day effects
const TRAFFIC_MULTIPLIERS = [
  0.3, 0.2, 0.1, 0.1, 0.2, 0.4,  // 12am-5am (low)
  0.6, 0.8, 1.0, 1.2, 1.3, 1.4,  // 6am-11am (rising)
  1.3, 1.2, 1.1, 1.2, 1.4, 1.5,  // 12pm-5pm (peak)
  1.4, 1.3, 1.1, 0.9, 0.7, 0.5,  // 6pm-11pm (declining)
];

// ─── State ──────────────────────────────────────────────────
let totalImpressions = 0;
let totalClicks = 0;
let totalConversions = 0;
let totalSpend = 0;
let totalViews = 0;
let intervalCount = 0;

// ─── Helpers ────────────────────────────────────────────────
function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function getTrafficMultiplier() {
  const hour = new Date().getHours();
  return TRAFFIC_MULTIPLIERS[hour] || 1.0;
}

function generateMetrics() {
  const multiplier = getTrafficMultiplier();
  intervalCount++;

  // Impressions
  const impressions = Math.floor(
    (AD_CONFIG.baseImpressions + rand(-AD_CONFIG.impressionVariance, AD_CONFIG.impressionVariance)) * multiplier
  );

  // Clicks (based on CTR)
  const ctr = AD_CONFIG.baseCTR + rand(-AD_CONFIG.ctrVariance, AD_CONFIG.ctrVariance);
  const clicks = Math.floor(impressions * Math.max(ctr, 0.005));

  // Conversions
  const conversions = Math.floor(clicks * AD_CONFIG.conversionRate);

  // Spend
  const cpc = AD_CONFIG.costPerClick + rand(-AD_CONFIG.costVariance, AD_CONFIG.costVariance);
  const spend = parseFloat((clicks * Math.max(cpc, 0.50)).toFixed(2));

  // YouTube-specific metrics
  const views = Math.floor(impressions * AD_CONFIG.viewRate * multiplier);
  const avgWatchTime = parseFloat(
    (AD_CONFIG.avgWatchTime + rand(-AD_CONFIG.watchTimeVariance, AD_CONFIG.watchTimeVariance)).toFixed(1)
  );
  const completionRate = parseFloat((rand(25, 65)).toFixed(1));

  // Update totals
  totalImpressions += impressions;
  totalClicks += clicks;
  totalConversions += conversions;
  totalSpend += spend;
  totalViews += views;

  // Compute derived metrics
  const effectiveCTR = parseFloat(((clicks / impressions) * 100).toFixed(2));
  const roas = spend > 0 ? parseFloat(((conversions * 45) / spend).toFixed(2)) : 0; // Assume $45/conversion value

  return {
    date: new Date().toISOString(),
    interval: intervalCount,
    impressions,
    clicks,
    conversions,
    spend,
    ctr: `${effectiveCTR}%`,
    conversionRate: `${((conversions / Math.max(clicks, 1)) * 100).toFixed(1)}%`,
    views,
    avgWatchTime: `${avgWatchTime}s`,
    completionRate: `${completionRate}%`,
    roas,
    cpc: parseFloat(cpc.toFixed(2)),
    trafficMultiplier: parseFloat(multiplier.toFixed(2)),
    cumulative: {
      impressions: totalImpressions,
      clicks: totalClicks,
      conversions: totalConversions,
      spend: parseFloat(totalSpend.toFixed(2)),
      views: totalViews,
    },
  };
}

// ─── Main ───────────────────────────────────────────────────
async function main() {
  console.log("╔══════════════════════════════════════════════╗");
  console.log("║     🎯 LIVE AD SIMULATOR — STARTED          ║");
  console.log("║     Pushing metrics every 10 seconds         ║");
  console.log("║     Open http://localhost:5173/analytics      ║");
  console.log("╚══════════════════════════════════════════════╝\n");

  // Load contract
  const abiPath = path.join("frontend", "src", "abi", "AdTransparencyLedger.json");
  if (!fs.existsSync(abiPath)) {
    console.error("❌ Contract not deployed. Run deploy first.");
    process.exit(1);
  }

  const { abi, address } = JSON.parse(fs.readFileSync(abiPath, "utf-8"));
  const [admin] = await ethers.getSigners();
  const ledger = new ethers.Contract(address, abi, admin);

  console.log(`📋 Contract: ${address}`);
  console.log(`👤 Oracle: ${admin.address}\n`);

  // Check if campaign already exists, if not register it
  try {
    await ledger.getCampaign(CAMPAIGN_ID);
    console.log(`✅ Campaign ${CAMPAIGN_ID} already exists. Continuing...\n`);
  } catch {
    console.log(`📝 Registering new campaign: ${CAMPAIGN_ID} ($75,000 budget)...`);
    const tx = await ledger.registerCampaign(CAMPAIGN_ID, INITIAL_BUDGET);
    await tx.wait();
    console.log(`✅ Campaign registered!\n`);

    // Add initial status event
    const statusTx = await ledger.appendEvent(
      CAMPAIGN_ID,
      1, // STATUS_UPDATE
      JSON.stringify({
        status: "ENABLED",
        targetCPA: 12.00,
        platforms: ["YouTube", "Google Search", "Display Network"],
        startDate: new Date().toISOString(),
      })
    );
    await statusTx.wait();
    console.log(`📝 Campaign status set to ENABLED\n`);
  }

  // Start the simulation loop
  console.log("━━━ Live Metrics Stream ━━━━━━━━━━━━━━━━━━━━━━━\n");

  async function pushMetrics() {
    const metrics = generateMetrics();

    // Log to console
    const time = new Date().toLocaleTimeString();
    console.log(`[${time}] 📊 Interval #${metrics.interval}`);
    console.log(`  Impressions: ${metrics.impressions.toLocaleString()} | Clicks: ${metrics.clicks.toLocaleString()} | CTR: ${metrics.ctr}`);
    console.log(`  Views: ${metrics.views.toLocaleString()} | Watch: ${metrics.avgWatchTime} | Completion: ${metrics.completionRate}`);
    console.log(`  Spend: $${metrics.spend.toLocaleString()} | CPC: $${metrics.cpc} | ROAS: ${metrics.roas}x`);
    console.log(`  ─ Cumulative: ${metrics.cumulative.impressions.toLocaleString()} imp, ${metrics.cumulative.clicks.toLocaleString()} clicks, $${metrics.cumulative.spend.toLocaleString()} spent`);

    try {
      const tx = await ledger.appendEvent(
        CAMPAIGN_ID,
        2, // DELIVERY
        JSON.stringify(metrics)
      );
      await tx.wait();
      console.log(`  ✅ On-chain (Block confirmed)\n`);
    } catch (err) {
      console.error(`  ❌ Failed: ${err.message}\n`);
    }
  }

  // Push first metrics immediately
  await pushMetrics();

  // Then push every INTERVAL_SECONDS
  setInterval(async () => {
    await pushMetrics();
  }, INTERVAL_SECONDS * 1000);

  // Keep alive
  console.log(`⏱️  Next update in ${INTERVAL_SECONDS} seconds...\n`);
  console.log("Press Ctrl+C to stop the simulator.\n");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
