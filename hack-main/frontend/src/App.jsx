import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import AdvertiserFlow from './pages/AdvertiserFlow';
import PublisherFlow from './pages/PublisherFlow';
import VerifyPage from './pages/VerifyPage';
import GuidedDemo from './components/GuidedDemo';
import TrafficSimulator from './components/TrafficSimulator';
import { useContract } from './hooks/useContract';

export default function App() {
  const [role, setRole] = React.useState('advertiser');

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
        role={role}
        setRole={setRole}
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
          <Route 
            path="/" 
            element={
              role === 'simulator' 
              ? <div className="page-container"><div className="demo-act" style={{ animation: 'demoFadeIn 0.4s ease forwards' }}><TrafficSimulator contract={contract} campaignIds={['DEMO-SIM']} /></div></div>
              : <Dashboard contract={contract} role={role} />
            } 
          />
          <Route path="/flow/new" element={<AdvertiserFlow contract={contract} address={address} />} />
          <Route path="/flow/adv/:id" element={<AdvertiserFlow contract={contract} address={address} />} />
          <Route path="/flow/pub/:id" element={<PublisherFlow contract={contract} address={address} />} />
          <Route path="/verify/:id" element={<VerifyPage contract={contract} address={id => id} />} />
          <Route path="/demo" element={<GuidedDemo contract={contract} address={address} />} />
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
