import React, { useState, useEffect } from 'react';
import { EVENT_TYPES } from '../utils/blockchain';

export default function RecordEvent({ contract, address }) {
  const [mode, setMode] = useState('event'); // 'event' or 'campaign'
  const [campaignIds, setCampaignIds] = useState([]);
  const [formData, setFormData] = useState({
    campaignId: '',
    newCampaignId: '',
    budget: '',
    eventType: '1',
    data: '',
    storeOffChain: false,
  });
  const [txStatus, setTxStatus] = useState(null); // { status, hash, error }
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!contract) return;
    loadCampaignIds();
  }, [contract]);

  async function loadCampaignIds() {
    try {
      const ids = await contract.getAllCampaignIds();
      setCampaignIds([...ids]);
      if (ids.length > 0) {
        setFormData((f) => ({ ...f, campaignId: ids[0] }));
      }
    } catch (err) {
      console.error('Failed to load campaigns:', err);
    }
  }

  async function handleRegisterCampaign(e) {
    e.preventDefault();
    if (!formData.newCampaignId || !formData.budget) return;

    setLoading(true);
    setTxStatus({ status: 'pending', hash: null });

    try {
      const tx = await contract.registerCampaign(
        formData.newCampaignId,
        Math.round(parseFloat(formData.budget) * 100) // Convert to cents
      );
      setTxStatus({ status: 'pending', hash: tx.hash });
      await tx.wait();
      setTxStatus({ status: 'success', hash: tx.hash });
      setFormData((f) => ({ ...f, newCampaignId: '', budget: '' }));
      loadCampaignIds();
    } catch (err) {
      setTxStatus({ status: 'error', error: err.reason || err.message });
    }
    setLoading(false);
  }

  async function uploadToPinata(jsonData) {
    const jwt = import.meta.env.VITE_PINATA_JWT;
    if (!jwt) throw new Error("Pinata JWT not found in .env");
    
    const res = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
      method: "POST",
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwt}`
      },
      body: JSON.stringify({
        pinataContent: JSON.parse(jsonData),
        pinataMetadata: { name: `Event-${Date.now()}` }
      })
    });
    
    if (!res.ok) throw new Error("Failed to upload to Pinata");
    const resData = await res.json();
    return resData.IpfsHash;
  }

  async function handleAppendEvent(e) {
    e.preventDefault();
    if (!formData.campaignId || !formData.data) return;

    setLoading(true);
    setTxStatus({ status: 'pending', hash: null });

    try {
      let tx;
      if (formData.storeOffChain) {
        setTxStatus({ status: 'pending', hash: null, msg: 'Uploading to IPFS...' });
        const cid = await uploadToPinata(formData.data);
        setTxStatus({ status: 'pending', hash: null, msg: `Uploaded to IPFS: ${cid}. Waiting for user approval...` });
        tx = await contract.appendEventOffChain(
          formData.campaignId,
          parseInt(formData.eventType),
          cid
        );
      } else {
        tx = await contract.appendEvent(
          formData.campaignId,
          parseInt(formData.eventType),
          formData.data
        );
      }
      
      setTxStatus({ status: 'pending', hash: tx.hash });
      await tx.wait();
      setTxStatus({ status: 'success', hash: tx.hash });
      setFormData((f) => ({ ...f, data: '' }));
    } catch (err) {
      setTxStatus({ status: 'error', error: err.reason || err.message });
    }
    setLoading(false);
  }

  if (!contract) {
    return (
      <div className="page-container">
        <div className="empty-state">
          <div className="empty-icon">🦊</div>
          <h3>Connect your wallet</h3>
          <p>You need to connect MetaMask to record events.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <h1>Record Event</h1>
        <p>Register campaigns and record immutable lifecycle events on-chain</p>
      </div>

      {/* Mode Tabs */}
      <div className="tabs">
        <button className={`tab ${mode === 'campaign' ? 'active' : ''}`} onClick={() => setMode('campaign')}>
          📋 Register Campaign
        </button>
        <button className={`tab ${mode === 'event' ? 'active' : ''}`} onClick={() => setMode('event')}>
          📝 Record Event
        </button>
      </div>

      <div className="grid-2">
        {/* Form */}
        <div className="card">
          {mode === 'campaign' ? (
            <form onSubmit={handleRegisterCampaign}>
              <div className="card-title" style={{ marginBottom: 'var(--space-xl)' }}>Register New Campaign</div>

              <div className="form-group">
                <label className="form-label" htmlFor="new-campaign-id">Campaign ID</label>
                <input
                  id="new-campaign-id"
                  className="form-input"
                  type="text"
                  placeholder="e.g. GADS-2026-005"
                  value={formData.newCampaignId}
                  onChange={(e) => setFormData({ ...formData, newCampaignId: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="budget">Budget ($)</label>
                <input
                  id="budget"
                  className="form-input"
                  type="number"
                  placeholder="e.g. 50000"
                  value={formData.budget}
                  onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary btn-lg" disabled={loading} id="register-campaign-btn">
                {loading ? <><span className="spinner"></span> Registering...</> : '📋 Register Campaign'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAppendEvent}>
              <div className="card-title" style={{ marginBottom: 'var(--space-xl)' }}>Append Campaign Event</div>

              <div className="form-group">
                <label className="form-label" htmlFor="campaign-select">Campaign</label>
                <select
                  id="campaign-select"
                  className="form-select"
                  value={formData.campaignId}
                  onChange={(e) => setFormData({ ...formData, campaignId: e.target.value })}
                  required
                >
                  {campaignIds.length === 0 ? (
                    <option value="">No campaigns — register one first</option>
                  ) : (
                    campaignIds.map((id) => (
                      <option key={id} value={id}>{id}</option>
                    ))
                  )}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="event-type">Event Type</label>
                <select
                  id="event-type"
                  className="form-select"
                  value={formData.eventType}
                  onChange={(e) => setFormData({ ...formData, eventType: e.target.value })}
                >
                  {EVENT_TYPES.map((type, i) => (
                    <option key={i} value={i}>{type}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="event-data">Event Data (JSON)</label>
                <textarea
                  id="event-data"
                  className="form-textarea"
                  placeholder={'{\n  "status": "ENABLED",\n  "impressions": 45200,\n  "clicks": 2260\n}'}
                  value={formData.data}
                  onChange={(e) => setFormData({ ...formData, data: e.target.value })}
                  required
                ></textarea>
              </div>

              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  id="store-off-chain"
                  checked={formData.storeOffChain}
                  onChange={(e) => setFormData({ ...formData, storeOffChain: e.target.checked })}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <label className="form-label" htmlFor="store-off-chain" style={{ marginBottom: 0, cursor: 'pointer' }}>
                  Store large data off-chain (IPFS)
                </label>
              </div>

              {formData.eventType === '2' && (
                <div style={{ marginBottom: '1rem', padding: '1rem', backgroundColor: 'rgba(6, 214, 160, 0.1)', border: '1px solid var(--accent-cyan)', borderRadius: '8px', color: 'var(--accent-cyan)', fontSize: '0.9rem' }}>
                  <strong>💡 TIP:</strong> Use the <a href="/scripts" style={{ color: 'var(--accent-blue)' }}>Script Runner</a> to automatically generate random delivery metrics for this campaign.
                </div>
              )}

              <button type="submit" className="btn btn-primary btn-lg" disabled={loading || campaignIds.length === 0} id="append-event-btn">
                {loading ? <><span className="spinner"></span> Recording...</> : '📝 Record Event'}
              </button>
            </form>
          )}
        </div>

        {/* Info Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-lg)' }}>
          {/* Transaction Status */}
          {txStatus && (
            <div className={`tx-status ${txStatus.status}`}>
              {txStatus.status === 'pending' && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span className="spinner"></span>
                    <strong>Transaction Pending...</strong>
                  </div>
                  {txStatus.hash && (
                    <div>
                      Hash: <a href={`https://sepolia.etherscan.io/tx/${txStatus.hash}`} target="_blank" rel="noopener noreferrer">
                        {txStatus.hash.slice(0, 20)}...
                      </a>
                    </div>
                  )}
                </>
              )}
              {txStatus.status === 'success' && (
                <>
                  <div style={{ marginBottom: '8px' }}>
                    <strong>✅ Transaction Confirmed!</strong>
                  </div>
                  {txStatus.hash && (
                    <div>
                      <a href={`https://sepolia.etherscan.io/tx/${txStatus.hash}`} target="_blank" rel="noopener noreferrer">
                        View on Etherscan →
                      </a>
                    </div>
                  )}
                </>
              )}
              {txStatus.status === 'error' && (
                <>
                  <strong>❌ Transaction Failed</strong>
                  <div style={{ marginTop: '4px' }}>{txStatus.error}</div>
                </>
              )}
            </div>
          )}

          {/* How It Works */}
          <div className="card">
            <div className="card-title">How Recording Works</div>
            <div style={{ marginTop: 'var(--space-md)', color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.8 }}>
              <p>1️⃣ Submit event data via MetaMask transaction</p>
              <p>2️⃣ Smart contract computes <code style={{ color: 'var(--accent-cyan)' }}>keccak256</code> hash</p>
              <p>3️⃣ Hash is chained to previous event (like a blockchain within a blockchain)</p>
              <p>4️⃣ Merkle root is updated for inclusion proofs</p>
              <p>5️⃣ Event is permanently recorded — no modification possible</p>
            </div>
          </div>

          {/* Connected Account */}
          <div className="card">
            <div className="card-title">Recording As</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--accent-cyan)', marginTop: 'var(--space-sm)', wordBreak: 'break-all' }}>
              {address}
            </div>
            <div style={{ marginTop: 'var(--space-sm)' }}>
              <span className="badge badge-success">✓ Authorized Recorder</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
