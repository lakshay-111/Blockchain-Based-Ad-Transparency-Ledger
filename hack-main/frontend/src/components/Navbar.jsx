import React from 'react';
import { NavLink } from 'react-router-dom';

export default function Navbar({ isConnected, address, shortAddress, isCorrectNetwork, isLoading, onConnect, onDisconnect, role, setRole }) {
  return (
    <nav className="navbar" id="main-navbar">
      <NavLink to="/" className="navbar-brand">
        <span className="logo-icon">⛓</span>
        <span>Ad Ledger</span>
      </NavLink>

      <div className="navbar-links">
        {/* Guided Demo — always visible, prominent */}
        <NavLink to="/demo" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          🎬 Guided Demo
        </NavLink>

        <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} end>
          {role === 'advertiser' ? 'Advertiser Console' : role === 'publisher' ? 'Publisher Console' : 'Traffic Simulator'}
        </NavLink>
      </div>

      {/* Role Toggle — Advertiser / Publisher only */}
      <div style={{ display: 'flex', alignItems: 'center', backgroundColor: 'var(--bg-tertiary)', borderRadius: 'var(--radius-full)', padding: '4px', border: '1px solid var(--border-medium)', gap: '4px' }}>
        <button 
          onClick={() => setRole('advertiser')}
          style={{
            padding: '6px 12px',
            borderRadius: 'var(--radius-full)',
            border: 'none',
            fontSize: '0.75rem',
            fontWeight: role === 'advertiser' ? 'bold' : 'normal',
            backgroundColor: role === 'advertiser' ? 'var(--accent-cyan)' : 'transparent',
            color: role === 'advertiser' ? 'var(--bg-primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
            transition: 'var(--transition-fast)'
          }}
        >
          Advertiser
        </button>
        <button 
          onClick={() => setRole('publisher')}
          style={{
            padding: '6px 12px',
            borderRadius: 'var(--radius-full)',
            border: 'none',
            fontSize: '0.75rem',
            fontWeight: role === 'publisher' ? 'bold' : 'normal',
            backgroundColor: role === 'publisher' ? 'var(--accent-cyan)' : 'transparent',
            color: role === 'publisher' ? 'var(--bg-primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
            transition: 'var(--transition-fast)'
          }}
        >
          Publisher
        </button>
        <button 
          onClick={() => setRole('simulator')}
          style={{
            padding: '6px 12px',
            borderRadius: 'var(--radius-full)',
            border: 'none',
            fontSize: '0.75rem',
            fontWeight: role === 'simulator' ? 'bold' : 'normal',
            backgroundColor: role === 'simulator' ? 'var(--accent-green)' : 'transparent',
            color: role === 'simulator' ? 'var(--bg-primary)' : 'var(--text-secondary)',
            cursor: 'pointer',
            transition: 'var(--transition-fast)'
          }}
        >
          ⚡ Simulator
        </button>
      </div>

      <div className="flex-gap" style={{ alignItems: 'center' }}>
        {isConnected && (
          <div className={`network-badge ${isCorrectNetwork ? '' : 'disconnected'}`}>
            <span className="network-dot"></span>
            {isCorrectNetwork ? 'Sepolia' : 'Wrong Network'}
          </div>
        )}

        {isConnected ? (
          <button className="wallet-btn connected" onClick={onDisconnect} id="wallet-disconnect-btn">
            <span className="wallet-address">{shortAddress}</span>
          </button>
        ) : (
          <button className="wallet-btn" onClick={onConnect} disabled={isLoading} id="wallet-connect-btn">
            {isLoading ? <span className="spinner"></span> : '🦊'}
            {isLoading ? 'Connecting...' : 'Connect Wallet'}
          </button>
        )}
      </div>
    </nav>
  );
}
