import React from 'react';
import { NavLink } from 'react-router-dom';

export default function Navbar({ isConnected, address, shortAddress, isCorrectNetwork, isLoading, onConnect, onDisconnect }) {
  return (
    <nav className="navbar" id="main-navbar">
      <NavLink to="/" className="navbar-brand">
        <span className="logo-icon">⛓</span>
        <span>Ad Ledger</span>
      </NavLink>

      <div className="navbar-links">
        <NavLink to="/" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`} end>
          Dashboard
        </NavLink>
        <NavLink to="/record" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          Record Event
        </NavLink>
        <NavLink to="/analytics" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          Analytics
        </NavLink>
        <NavLink to="/scripts" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          Scripts
        </NavLink>
        <NavLink to="/demo-ads" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          Demo Ads
        </NavLink>
        <NavLink to="/verify" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          Verify
        </NavLink>
      </div>

      <div className="flex-gap" style={{ alignItems: 'center' }}>
        {isConnected && (
          <div className={`network-badge ${isCorrectNetwork ? '' : 'disconnected'}`}>
            <span className="network-dot"></span>
            {isCorrectNetwork ? 'Localhost' : 'Wrong Network'}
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
