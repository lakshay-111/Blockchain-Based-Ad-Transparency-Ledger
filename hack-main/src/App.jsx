import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import CampaignDetail from './pages/CampaignDetail';
import RecordEvent from './pages/RecordEvent';
import VerifyPage from './pages/VerifyPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ScriptRunner from './pages/ScriptRunner';
import DemoAds from './pages/DemoAds';
import { useContract } from './hooks/useContract';

export default function App() {
  const {
    contract,
    address,
    shortAddress,
    isConnected,
    isCorrectNetwork,
    isLoading,
    error,
    connect,
    disconnect,
  } = useContract();

  return (
    <div className="app-layout">
      <Navbar
        isConnected={isConnected}
        address={address}
        shortAddress={shortAddress}
        isCorrectNetwork={isCorrectNetwork}
        isLoading={isLoading}
        onConnect={connect}
        onDisconnect={disconnect}
      />

      {error && (
        <div style={{
          padding: '12px 24px',
          background: 'rgba(239, 68, 68, 0.1)',
          borderBottom: '1px solid rgba(239, 68, 68, 0.2)',
          color: 'var(--accent-red)',
          fontSize: '0.85rem',
          textAlign: 'center',
        }}>
          ⚠️ {error}
        </div>
      )}

      <main style={{ flex: 1 }}>
        <Routes>
          <Route path="/" element={<Dashboard contract={contract} />} />
          <Route path="/campaign/:id" element={<CampaignDetail contract={contract} />} />
          <Route path="/record" element={<RecordEvent contract={contract} address={address} />} />
          <Route path="/analytics" element={<AnalyticsPage contract={contract} />} />
          <Route path="/scripts" element={<ScriptRunner contract={contract} address={address} />} />
          <Route path="/demo-ads" element={<DemoAds contract={contract} />} />
          <Route path="/verify" element={<VerifyPage contract={contract} />} />
        </Routes>
      </main>

      <footer style={{
        textAlign: 'center',
        padding: 'var(--space-lg)',
        color: 'var(--text-muted)',
        fontSize: '0.75rem',
        borderTop: '1px solid var(--border-subtle)',
      }}>
        Ad Transparency Ledger • Ethereum Sepolia • Immutable by Design
      </footer>
    </div>
  );
}
