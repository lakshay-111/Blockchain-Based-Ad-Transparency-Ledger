import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ethers } from 'ethers';
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, PointElement, LineElement,
  Title, Tooltip, Legend, Filler,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler);

// ─── Ad simulation config ───────────────────────────────────
function rand(min, max) {
  return Math.random() * (max - min) + min;
}
function randInt(min, max) {
  return Math.floor(rand(min, max));
}

const SCRIPTS = [
  {
    id: 'simulate-ads',
    name: 'simulate-ads.js',
    description: 'Live ad simulator — pushes random clicks, views & delivery metrics. Auto-stops at budget limit.',
    icon: '🎯',
    command: 'npx hardhat run scripts/simulate-ads.js --network localhost',
  },
  {
    id: 'seed',
    name: 'seed.js',
    description: 'Seeds 4 demo campaigns with realistic Google Ads data',
    icon: '🌱',
    command: 'npx hardhat run scripts/seed.js --network localhost',
  },
  {
    id: 'oracle-daemon',
    name: 'oracle-daemon.js',
    description: 'Oracle daemon — pushes verified delivery metrics from Google Ads API',
    icon: '🤖',
    command: 'npx hardhat run scripts/oracle-daemon.js --network localhost',
  },
];

// Campaign-specific metric profiles for realistic variation
const CAMPAIGN_PROFILES = {
  search: {
    impRange: [2000, 8000], clickRate: [0.04, 0.09], viewRate: [0, 0],
    cpcRange: [1.00, 3.50], convRate: [0.05, 0.12], label: 'Search',
  },
  display: {
    impRange: [10000, 40000], clickRate: [0.005, 0.025], viewRate: [0, 0],
    cpcRange: [0.20, 1.00], convRate: [0.01, 0.04], label: 'Display',
  },
  video: {
    impRange: [5000, 20000], clickRate: [0.01, 0.04], viewRate: [0.20, 0.50],
    cpcRange: [0.05, 0.30], convRate: [0.02, 0.06], label: 'Video',
  },
  shopping: {
    impRange: [3000, 12000], clickRate: [0.03, 0.07], viewRate: [0, 0],
    cpcRange: [0.40, 1.80], convRate: [0.03, 0.10], label: 'Shopping',
  },
};

function getCampaignProfile(campaignId) {
  const id = campaignId.toLowerCase();
  if (id.includes('001') || id.includes('search')) return CAMPAIGN_PROFILES.search;
  if (id.includes('002') || id.includes('display')) return CAMPAIGN_PROFILES.display;
  if (id.includes('003') || id.includes('video') || id.includes('youtube')) return CAMPAIGN_PROFILES.video;
  if (id.includes('004') || id.includes('shop')) return CAMPAIGN_PROFILES.shopping;
  // Default for unknown campaigns
  return CAMPAIGN_PROFILES.search;
}

export default function ScriptRunner({ contract, address }) {
  const [selectedScript, setSelectedScript] = useState('simulate-ads');
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState([]);
  const [intervalCount, setIntervalCount] = useState(0);
  const [cumulative, setCumulative] = useState({
    impressions: 0, clicks: 0, conversions: 0, spend: 0, views: 0,
  });
  const [chartHistory, setChartHistory] = useState([]);
  const [campaignIds, setCampaignIds] = useState([]);
  const [campaignBudgets, setCampaignBudgets] = useState({});
  const [selectedCampaign, setSelectedCampaign] = useState('');
  const [countdown, setCountdown] = useState(10);
  const [txCount, setTxCount] = useState(0);
  const [speed, setSpeed] = useState(5);
  const intervalRef = useRef(null);
  const countdownRef = useRef(null);
  const terminalRef = useRef(null);
  const cumulativeRef = useRef(cumulative);
  const intervalCountRef = useRef(0);
  const isRunningRef = useRef(false);
  const selectedCampaignRef = useRef('');
  const budgetLimitRef = useRef(0);

  // ─── localStorage helpers ──────────────────────────────────
  function saveState(campaignId, data) {
    try {
      localStorage.setItem(`script_${campaignId}`, JSON.stringify(data));
    } catch (e) { /* ignore quota errors */ }
  }

  function loadState(campaignId) {
    try {
      const raw = localStorage.getItem(`script_${campaignId}`);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function clearState(campaignId) {
    try { localStorage.removeItem(`script_${campaignId}`); } catch (e) {}
  }

  // Save cumulative state whenever it changes
  useEffect(() => {
    cumulativeRef.current = cumulative;
    if (selectedCampaign && (cumulative.spend > 0 || intervalCount > 0)) {
      saveState(selectedCampaign, {
        cumulative, chartHistory, intervalCount, txCount, logs: logs.slice(-100),
      });
    }
  }, [cumulative]);

  useEffect(() => { intervalCountRef.current = intervalCount; }, [intervalCount]);
  useEffect(() => { isRunningRef.current = isRunning; }, [isRunning]);
  useEffect(() => { selectedCampaignRef.current = selectedCampaign; }, [selectedCampaign]);

  useEffect(() => {
    if (!contract) return;
    loadCampaigns();
  }, [contract]);

  async function loadCampaigns() {
    try {
      const ids = await contract.getAllCampaignIds();
      setCampaignIds([...ids]);
      const budgets = {};
      for (const id of ids) {
        const campaign = await contract.getCampaign(id);
        budgets[id] = Number(campaign.budget) / 100;
      }
      setCampaignBudgets(budgets);
      if (ids.length > 0) setSelectedCampaign(ids[0]);
    } catch (err) {
      console.error('Failed to load campaigns:', err);
    }
  }

  // When campaign changes, load saved state or start fresh
  useEffect(() => {
    if (!isRunning && selectedCampaign) {
      const saved = loadState(selectedCampaign);
      if (saved) {
        setCumulative(saved.cumulative || { impressions: 0, clicks: 0, conversions: 0, spend: 0, views: 0 });
        setChartHistory(saved.chartHistory || []);
        setIntervalCount(saved.intervalCount || 0);
        setTxCount(saved.txCount || 0);
        setLogs(saved.logs || []);
      } else {
        setCumulative({ impressions: 0, clicks: 0, conversions: 0, spend: 0, views: 0 });
        setChartHistory([]);
        setIntervalCount(0);
        setTxCount(0);
        setLogs([]);
      }
      const budget = campaignBudgets[selectedCampaign] || 50000;
      budgetLimitRef.current = budget;
    }
  }, [selectedCampaign]);

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  const addLog = useCallback((text, type = 'info') => {
    const time = new Date().toLocaleTimeString();
    setLogs(prev => [...prev.slice(-200), { text, type, time }]);
  }, []);

  function generateMetrics() {
    const count = intervalCountRef.current + 1;
    const profile = getCampaignProfile(selectedCampaignRef.current);
    const budget = budgetLimitRef.current;
    const currentSpend = cumulativeRef.current.spend;
    const remaining = Math.max(budget - currentSpend, 0);

    // Scale metrics based on remaining budget ratio
    const budgetRatio = budget > 0 ? remaining / budget : 1;
    const scaleFactor = Math.max(budgetRatio, 0.1); // min 10% to avoid 0s

    const impressions = randInt(
      Math.floor(profile.impRange[0] * scaleFactor),
      Math.floor(profile.impRange[1] * scaleFactor)
    );
    const clickRate = rand(profile.clickRate[0], profile.clickRate[1]);
    const clicks = Math.max(randInt(Math.floor(impressions * clickRate * 0.8), Math.floor(impressions * clickRate * 1.2)), 1);
    const viewRate = rand(profile.viewRate[0], profile.viewRate[1]);
    const views = Math.floor(impressions * viewRate);
    const convRate = rand(profile.convRate[0], profile.convRate[1]);
    const conversions = Math.floor(clicks * convRate);
    const cpc = parseFloat(rand(profile.cpcRange[0], profile.cpcRange[1]).toFixed(2));

    // Cap spend to not exceed budget
    let spend = parseFloat((clicks * cpc).toFixed(2));
    if (currentSpend + spend > budget) {
      spend = parseFloat((budget - currentSpend).toFixed(2));
    }
    spend = Math.max(spend, 0);

    const avgWatchTime = views > 0 ? parseFloat(rand(6, 28).toFixed(1)) : 0;
    const completionRate = views > 0 ? parseFloat(rand(20, 70).toFixed(1)) : 0;
    const effectiveCTR = impressions > 0 ? parseFloat(((clicks / impressions) * 100).toFixed(2)) : 0;
    const roas = spend > 0 ? parseFloat(((conversions * 45) / spend).toFixed(2)) : 0;

    const prev = cumulativeRef.current;
    const newCumulative = {
      impressions: prev.impressions + impressions,
      clicks: prev.clicks + clicks,
      conversions: prev.conversions + conversions,
      spend: parseFloat((prev.spend + spend).toFixed(2)),
      views: prev.views + views,
    };

    setIntervalCount(count);
    setCumulative(newCumulative);

    setChartHistory(prev => [...prev.slice(-30), {
      label: `#${count}`,
      impressions,
      clicks,
      views,
      spend,
    }]);

    return {
      date: new Date().toISOString(),
      interval: count,
      impressions, clicks, conversions, spend,
      ctr: `${effectiveCTR}%`,
      conversionRate: `${((conversions / Math.max(clicks, 1)) * 100).toFixed(1)}%`,
      views,
      avgWatchTime: `${avgWatchTime}s`,
      completionRate: `${completionRate}%`,
      roas, cpc, effectiveCTR,
      cumulative: newCumulative,
      budgetUsed: newCumulative.spend,
      budgetTotal: budget,
      budgetRemaining: parseFloat((budget - newCumulative.spend).toFixed(2)),
    };
  }

  function startSimulation() {
    if (isRunning) return;
    const budget = campaignBudgets[selectedCampaign] || 50000;
    budgetLimitRef.current = budget;
    const profile = getCampaignProfile(selectedCampaign);

    setIsRunning(true);

    addLog('╔══════════════════════════════════════════════╗', 'header');
    addLog('║     🎯 LIVE AD SIMULATOR — STARTED          ║', 'header');
    addLog(`║     Budget Limit: $${budget.toLocaleString()}              ║`, 'header');
    addLog('╚══════════════════════════════════════════════╝', 'header');
    addLog('');
    addLog(`📋 Campaign: ${selectedCampaign} (${profile.label})`, 'system');
    addLog(`💰 Budget: $${budget.toLocaleString()} | Auto-stops when depleted`, 'system');
    addLog(`👤 Wallet: ${address || 'Auto-Signer (Hardhat #0)'}`, 'system');
    addLog(`⏱️  Interval: ${speed}s`, 'system');
    addLog('');
    addLog('━━━ Live Metrics Stream ━━━━━━━━━━━━━━━━━━━━━━━', 'system');
    addLog('');

    pushMetrics();

    setCountdown(speed);
    intervalRef.current = setInterval(() => {
      if (!isRunningRef.current) return;

      // Check budget limit before pushing
      const currentSpend = cumulativeRef.current.spend;
      if (currentSpend >= budgetLimitRef.current) {
        addLog('');
        addLog('🚫 ═══ BUDGET DEPLETED ═══', 'error');
        addLog(`  Total spent: $${currentSpend.toLocaleString()} / $${budgetLimitRef.current.toLocaleString()}`, 'warning');
        addLog(`  Simulation auto-stopped. Switch to another campaign or reset.`, 'system');
        addLog('');
        stopSimulation();
        return;
      }

      pushMetrics();
      setCountdown(speed);
    }, speed * 1000);

    countdownRef.current = setInterval(() => {
      setCountdown(c => (c <= 1 ? speed : c - 1));
    }, 1000);
  }

  function pushMetrics() {
    const metrics = generateMetrics();
    const budget = budgetLimitRef.current;
    const pct = budget > 0 ? ((metrics.cumulative.spend / budget) * 100).toFixed(1) : '0.0';

    addLog(`📊 Interval #${metrics.interval}`, 'metric');
    addLog(`  👁️  Impressions: ${metrics.impressions.toLocaleString()} | 👆 Clicks: ${metrics.clicks.toLocaleString()} | CTR: ${metrics.ctr}`, 'data');
    if (metrics.views > 0) {
      addLog(`  📺 Views: ${metrics.views.toLocaleString()} | ⏱️  Watch: ${metrics.avgWatchTime} | ✅ Completion: ${metrics.completionRate}`, 'data');
    }
    addLog(`  💰 Spend: $${metrics.spend.toLocaleString()} | CPC: $${metrics.cpc} | ROAS: ${metrics.roas}x`, 'data');
    addLog(`  📈 Cumulative: ${metrics.cumulative.impressions.toLocaleString()} imp, ${metrics.cumulative.clicks.toLocaleString()} clicks, $${metrics.cumulative.spend.toLocaleString()} spent`, 'cumulative');
    addLog(`  🏦 Budget: $${metrics.cumulative.spend.toLocaleString()} / $${budget.toLocaleString()} (${pct}%)`, 'system');

    if (contract && selectedCampaign) {
      pushOnChain(metrics);
    } else {
      addLog('  ⚠️ Connect wallet to push metrics on-chain', 'warning');
      addLog('');
    }
  }

  async function pushOnChain(metrics) {
    try {
      addLog('  ⏳ Auto-signing & pushing to blockchain...', 'pending');

      const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
      const wallet = new ethers.Wallet('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', provider);
      const autoContract = contract.connect(wallet);

      const tx = await autoContract.appendEvent(
        selectedCampaignRef.current,
        2,
        JSON.stringify(metrics)
      );
      addLog(`  📡 Tx: ${tx.hash.slice(0, 22)}...`, 'hash');
      await tx.wait();
      setTxCount(prev => prev + 1);
      addLog('  ✅ On-chain! → Analytics updated', 'success');
      addLog('');
    } catch (err) {
      const reason = err.reason || err.message || 'Unknown error';
      addLog(`  ❌ ${reason.slice(0, 100)}`, 'error');
      addLog('');
    }
  }

  function stopSimulation() {
    setIsRunning(false);
    clearInterval(intervalRef.current);
    clearInterval(countdownRef.current);
    addLog('');
    addLog(`⏹️  Simulation stopped. ${txCount} txs on-chain. $${cumulative.spend.toLocaleString()} spent.`, 'system');
    addLog('');
  }

  function resetSimulation() {
    stopSimulation();
    setLogs([]);
    setIntervalCount(0);
    setCumulative({ impressions: 0, clicks: 0, conversions: 0, spend: 0, views: 0 });
    setChartHistory([]);
    setCountdown(speed);
    setTxCount(0);
    // Clear saved state for this campaign
    if (selectedCampaign) clearState(selectedCampaign);
  }

  // ─── Seed Script Runner ──────────────────────────────────────
  async function runSeedScript() {
    if (isRunning) return;
    setIsRunning(true);

    addLog('╔══════════════════════════════════════════════╗', 'header');
    addLog('║     🌱 SEED SCRIPT — RUNNING                ║', 'header');
    addLog('╚══════════════════════════════════════════════╝', 'header');
    addLog('');

    const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
    const wallet = new ethers.Wallet('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80', provider);
    const autoContract = contract.connect(wallet);

    // Get current nonce and manage it manually to avoid race conditions
    let nonce = await provider.getTransactionCount(wallet.address);

    const seedCampaigns = [
      { id: `SEED-${Date.now().toString(36).toUpperCase()}`, budget: randInt(20000, 80000), type: 'Search' },
      { id: `SEED-${(Date.now() + 1).toString(36).toUpperCase()}`, budget: randInt(15000, 60000), type: 'Display' },
    ];

    for (const sc of seedCampaigns) {
      try {
        addLog(`📋 Registering campaign: ${sc.id} ($${sc.budget.toLocaleString()})`, 'system');
        const tx = await autoContract.registerCampaign(sc.id, sc.budget * 100, { nonce: nonce++ });
        await tx.wait();
        addLog(`  ✅ Registered!`, 'success');
        setTxCount(prev => prev + 1);

        // Add a status event
        addLog(`  📝 Setting status: ENABLED (${sc.type})`, 'data');
        const tx2 = await autoContract.appendEvent(sc.id, 1, JSON.stringify({ status: 'ENABLED', type: sc.type }), { nonce: nonce++ });
        await tx2.wait();
        setTxCount(prev => prev + 1);
        addLog(`  ✅ Status recorded`, 'success');

        // Add delivery metrics
        const imp = randInt(10000, 50000);
        const clk = randInt(200, 2000);
        const spd = parseFloat((clk * rand(0.5, 2.0)).toFixed(2));
        const conv = Math.floor(clk * 0.07);
        const roas = parseFloat(((conv * 45) / spd).toFixed(2));
        addLog(`  📊 Adding delivery: ${imp.toLocaleString()} imp, ${clk.toLocaleString()} clicks, $${spd.toLocaleString()} spend`, 'data');
        const tx3 = await autoContract.appendEvent(sc.id, 2, JSON.stringify({ impressions: imp, clicks: clk, spend: spd, conversions: conv, roas }), { nonce: nonce++ });
        await tx3.wait();
        setTxCount(prev => prev + 1);
        addLog(`  ✅ Delivery recorded`, 'success');
        addLog('');
      } catch (err) {
        addLog(`  ❌ ${(err.reason || err.message || '').slice(0, 80)}`, 'error');
        addLog('');
      }
    }

    addLog('🎉 Seed complete! Refresh Dashboard to see new campaigns.', 'system');
    addLog('');
    setIsRunning(false);
    loadCampaigns();
  }

  // ─── Oracle Daemon Runner ────────────────────────────────────
  function runOracleScript() {
    if (isRunning) return;
    setIsRunning(true);

    addLog('╔══════════════════════════════════════════════╗', 'header');
    addLog('║     🤖 ORACLE DAEMON — STARTED              ║', 'header');
    addLog('║     Verified delivery metrics every interval ║', 'header');
    addLog('╚══════════════════════════════════════════════╝', 'header');
    addLog('');
    addLog(`📋 Campaign: ${selectedCampaign}`, 'system');
    addLog(`🔐 Oracle Wallet: Hardhat #0 (Auto-signed)`, 'system');
    addLog('');

    pushMetrics();
    setCountdown(speed);
    intervalRef.current = setInterval(() => {
      if (!isRunningRef.current) return;
      const currentSpend = cumulativeRef.current.spend;
      if (currentSpend >= budgetLimitRef.current) {
        addLog('🚫 ═══ BUDGET DEPLETED ═══', 'error');
        stopSimulation();
        return;
      }
      pushMetrics();
      setCountdown(speed);
    }, speed * 1000);
    countdownRef.current = setInterval(() => {
      setCountdown(c => (c <= 1 ? speed : c - 1));
    }, 1000);
  }

  // ─── Dispatch to correct script ──────────────────────────────
  function handleStart() {
    if (selectedScript === 'seed') return runSeedScript();
    if (selectedScript === 'oracle-daemon') return runOracleScript();
    return startSimulation();
  }

  useEffect(() => {
    return () => {
      clearInterval(intervalRef.current);
      clearInterval(countdownRef.current);
    };
  }, []);

  // ─── Budget progress ──────────────────────────────────────
  const currentBudget = campaignBudgets[selectedCampaign] || 0;
  const budgetPct = currentBudget > 0 ? Math.min((cumulative.spend / currentBudget) * 100, 100) : 0;
  const budgetColor = budgetPct > 90 ? 'var(--accent-red)' : budgetPct > 60 ? 'var(--accent-orange)' : 'var(--accent-cyan)';

  // ─── Live Chart Data ───────────────────────────────────────
  const chartData = {
    labels: chartHistory.map(h => h.label),
    datasets: [
      {
        label: 'Clicks',
        data: chartHistory.map(h => h.clicks),
        borderColor: 'rgba(6, 214, 160, 1)',
        backgroundColor: 'rgba(6, 214, 160, 0.1)',
        borderWidth: 2, tension: 0.4, fill: true, yAxisID: 'y',
      },
      {
        label: 'Views',
        data: chartHistory.map(h => h.views),
        borderColor: 'rgba(123, 97, 255, 1)',
        backgroundColor: 'rgba(123, 97, 255, 0.1)',
        borderWidth: 2, tension: 0.4, fill: true, yAxisID: 'y',
      },
      {
        label: 'Spend ($)',
        data: chartHistory.map(h => h.spend),
        borderColor: 'rgba(255, 158, 0, 1)',
        backgroundColor: 'rgba(255, 158, 0, 0.1)',
        borderWidth: 2, tension: 0.4, fill: true, yAxisID: 'y1',
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 400 },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'top', labels: { usePointStyle: true, pointStyleWidth: 10, color: '#94a3b8' } },
    },
    scales: {
      y: {
        type: 'linear', position: 'left',
        title: { display: true, text: 'Clicks / Views', color: 'rgba(6,214,160,0.7)' },
        grid: { color: 'rgba(148,163,184,0.06)' },
        ticks: { color: '#64748b' },
      },
      y1: {
        type: 'linear', position: 'right',
        title: { display: true, text: 'Spend ($)', color: 'rgba(255,158,0,0.7)' },
        grid: { drawOnChartArea: false },
        ticks: { color: '#64748b' },
      },
      x: { grid: { display: false }, ticks: { color: '#64748b' } },
    },
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="flex-between">
          <div>
            <h1>⚡ Script Runner</h1>
            <p>Simulate ad traffic with random clicks & views — auto-stops at budget limit</p>
          </div>
          <Link to="/analytics" className="btn btn-primary btn-sm" id="go-to-analytics-btn">
            📊 Open Analytics →
          </Link>
        </div>
      </div>

      {/* Script Cards */}
      <div className="script-cards-grid">
        {SCRIPTS.map(script => (
          <div
            key={script.id}
            className={`script-card ${selectedScript === script.id ? 'active' : ''}`}
            onClick={() => !isRunning && setSelectedScript(script.id)}
            id={`script-card-${script.id}`}
          >
            <div className="script-card-icon">{script.icon}</div>
            <div className="script-card-info">
              <div className="script-card-name">{script.name}</div>
              <div className="script-card-desc">{script.description}</div>
            </div>
            {selectedScript === script.id && (
              <div className="script-card-selected">●</div>
            )}
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="card" style={{ marginBottom: 'var(--space-xl)' }}>
        <div className="script-controls">
          <div className="script-controls-left">
            <div className="form-group" style={{ marginBottom: 0, minWidth: 220 }}>
              <label className="form-label" htmlFor="script-campaign-select">Target Campaign</label>
              <select
                id="script-campaign-select"
                className="form-select"
                value={selectedCampaign}
                onChange={(e) => setSelectedCampaign(e.target.value)}
                disabled={isRunning}
              >
                {campaignIds.length === 0 ? (
                  <option value="">No campaigns</option>
                ) : (
                  campaignIds.map(id => (
                    <option key={id} value={id}>
                      {id} — ${(campaignBudgets[id] || 0).toLocaleString()} budget
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0, minWidth: 120 }}>
              <label className="form-label" htmlFor="script-speed">Interval (sec)</label>
              <select
                id="script-speed"
                className="form-select"
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                disabled={isRunning}
              >
                <option value={3}>3s (Fast)</option>
                <option value={5}>5s (Normal)</option>
                <option value={10}>10s (Slow)</option>
              </select>
            </div>

            <div className="script-command-preview">
              <span className="script-command-label">$</span>
              <code>{SCRIPTS.find(s => s.id === selectedScript)?.command}</code>
            </div>
          </div>

          <div className="script-controls-right">
            {isRunning && (
              <div className="script-live-indicator">
                <span className="script-live-dot"></span>
                LIVE · {countdown}s
              </div>
            )}
            {!isRunning ? (
              <button
                className="btn btn-primary"
                onClick={handleStart}
                disabled={!selectedCampaign && selectedScript !== 'seed'}
                id="start-simulation-btn"
              >
                ▶ {selectedScript === 'seed' ? 'Run Seed' : selectedScript === 'oracle-daemon' ? 'Start Oracle' : 'Start Simulation'}
              </button>
            ) : (
              <button
                className="btn btn-danger"
                onClick={stopSimulation}
                id="stop-simulation-btn"
              >
                ⏹ Stop
              </button>
            )}
            <button
              className="btn btn-secondary"
              onClick={resetSimulation}
              disabled={isRunning}
              id="reset-simulation-btn"
            >
              🔄 Reset
            </button>
          </div>
        </div>
      </div>

      {/* Budget Progress Bar */}
      {currentBudget > 0 && (
        <div className="card" style={{ marginBottom: 'var(--space-lg)', padding: 'var(--space-md) var(--space-lg)' }}>
          <div className="flex-between" style={{ marginBottom: '6px' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              💰 Budget: <strong style={{ color: budgetColor }}>${cumulative.spend.toLocaleString()}</strong> / ${currentBudget.toLocaleString()}
            </span>
            <span style={{ fontSize: '0.78rem', color: budgetColor, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
              {budgetPct.toFixed(1)}%
            </span>
          </div>
          <div style={{
            width: '100%', height: '8px', background: 'var(--bg-tertiary)',
            borderRadius: 'var(--radius-full)', overflow: 'hidden',
          }}>
            <div style={{
              width: `${budgetPct}%`, height: '100%', background: budgetColor,
              borderRadius: 'var(--radius-full)',
              transition: 'width 0.4s ease, background 0.4s ease',
            }} />
          </div>
          <div className="flex-between" style={{ marginTop: '4px' }}>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              Remaining: ${Math.max(currentBudget - cumulative.spend, 0).toLocaleString()}
            </span>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              {getCampaignProfile(selectedCampaign).label} Campaign
            </span>
          </div>
        </div>
      )}

      {/* Live Stats Bar */}
      {intervalCount > 0 && (
        <div className="script-stats-bar">
          <div className="script-stat">
            <span className="script-stat-label">Intervals</span>
            <span className="script-stat-value">{intervalCount}</span>
          </div>
          <div className="script-stat">
            <span className="script-stat-label">Impressions</span>
            <span className="script-stat-value">{cumulative.impressions.toLocaleString()}</span>
          </div>
          <div className="script-stat">
            <span className="script-stat-label">Clicks</span>
            <span className="script-stat-value">{cumulative.clicks.toLocaleString()}</span>
          </div>
          <div className="script-stat">
            <span className="script-stat-label">Views</span>
            <span className="script-stat-value">{cumulative.views.toLocaleString()}</span>
          </div>
          <div className="script-stat">
            <span className="script-stat-label">Spend</span>
            <span className="script-stat-value" style={{ color: budgetColor }}>
              ${cumulative.spend.toLocaleString()}
            </span>
          </div>
          <div className="script-stat">
            <span className="script-stat-label">On-Chain Txs</span>
            <span className="script-stat-value" style={{ color: txCount > 0 ? 'var(--accent-green)' : undefined }}>
              {txCount}
            </span>
          </div>
        </div>
      )}

      {/* Live Chart */}
      {chartHistory.length > 1 && (
        <div className="card" style={{ marginBottom: 'var(--space-xl)' }}>
          <div className="flex-between" style={{ marginBottom: 'var(--space-md)' }}>
            <div className="card-title">📊 Live Metrics → Analytics</div>
            <Link to="/analytics" style={{ fontSize: '0.78rem' }}>
              Full Analytics →
            </Link>
          </div>
          <div style={{ position: 'relative', height: '220px' }}>
            <Line data={chartData} options={chartOptions} />
          </div>
          <div style={{ marginTop: 'var(--space-sm)', fontSize: '0.72rem', color: 'var(--text-tertiary)', textAlign: 'center' }}>
            Each data point = 1 on-chain DELIVERY event · Budget-capped · Visible on Analytics in real-time
          </div>
        </div>
      )}

      {/* Terminal Output */}
      <div className="terminal-container">
        <div className="terminal-header">
          <div className="terminal-dots">
            <span className="terminal-dot red"></span>
            <span className="terminal-dot yellow"></span>
            <span className="terminal-dot green"></span>
          </div>
          <span className="terminal-title">
            {isRunning ? `Running ${SCRIPTS.find(s => s.id === selectedScript)?.name}` : 'Terminal — Ready'}
          </span>
          <span className="terminal-badge">
            {logs.length} lines
          </span>
        </div>
        <div className="terminal-body" ref={terminalRef} id="terminal-output">
          {logs.length === 0 ? (
            <div className="terminal-placeholder">
              <div>Select a campaign and click <strong>Start Simulation</strong> to begin.</div>
              <div style={{ marginTop: 8, opacity: 0.5 }}>
                Random clicks, views & impressions flow each interval. Auto-stops at budget limit.
              </div>
              <div style={{ marginTop: 4, opacity: 0.5 }}>
                Switching campaigns changes the metric profile (Search vs Display vs Video vs Shopping).
              </div>
            </div>
          ) : (
            logs.map((log, i) => (
              <div key={i} className={`terminal-line ${log.type}`}>
                {log.type !== 'header' && log.text && (
                  <span className="terminal-time">[{log.time}]</span>
                )}
                <span className="terminal-text">{log.text || '\u00A0'}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Bottom actions */}
      <div className="script-actions-bar">
        <Link to="/analytics" className="btn btn-primary" id="go-to-analytics-full-btn">
          📊 View Full Analytics Dashboard →
        </Link>
        <Link to="/demo-ads" className="btn btn-secondary" id="go-to-demo-ads-btn">
          🖼️ View Demo Ads →
        </Link>
      </div>
    </div>
  );
}
