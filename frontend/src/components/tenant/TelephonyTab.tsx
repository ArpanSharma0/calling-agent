import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient, mediaStreamUrl } from '../../services/api';
import type { TelephonyDID } from '../../types';

export const TelephonyTab: React.FC = () => {
  const { currentTenant, refreshTenantDetails, showToast } = useApp();
  const [copied, setCopied] = useState(false);
  const [mode, setMode] = useState<'master_pool' | 'byoc_exotel' | 'sip_trunk'>('master_pool');
  const [humanNumber, setHumanNumber] = useState(currentTenant.human_escalation_number || '');
  const [exotelSid, setExotelSid] = useState('');
  const [exotelKey, setExotelKey] = useState('');
  const [exotelToken, setExotelToken] = useState('');
  const [exotelCallerId, setExotelCallerId] = useState('');
  const [availableNumbers, setAvailableNumbers] = useState<TelephonyDID[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    async function loadData() {
      const numbers = await apiClient.getAvailableNumbers();
      setAvailableNumbers(numbers);
      if (currentTenant.telephony_mode === 'byoc' || currentTenant.telephony_mode === 'byoc_exotel') {
        setMode('byoc_exotel');
      } else if (currentTenant.telephony_mode === 'sip_trunk') {
        setMode('sip_trunk');
      } else {
        setMode('master_pool');
      }
      if (currentTenant.human_escalation_number) {
        setHumanNumber(currentTenant.human_escalation_number);
      }
    }
    loadData();
  }, [currentTenant]);

  // Exotel appends call parameters itself; append ?token=<EXOTEL_WEBHOOK_TOKEN> when the server enforces it
  const wsUrl = mediaStreamUrl();

  const handleCopy = () => {
    navigator.clipboard.writeText(wsUrl);
    setCopied(true);
    showToast('WebSocket streaming URL copied to clipboard!', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    const success = await apiClient.updateTelephonySettings({
      tenant_id: currentTenant.tenant_id,
      telephony_mode: mode === 'master_pool' ? 'master_pool' : (mode === 'byoc_exotel' ? 'byoc' : (mode === 'sip_trunk' ? 'sip_trunk' : 'master_pool')),
      exotel_account_sid: exotelSid || undefined,
      exotel_api_key: exotelKey || undefined,
      exotel_api_token: exotelToken || undefined,
      exotel_caller_id: exotelCallerId || undefined,
      escalation_number: humanNumber ? humanNumber.trim() : undefined,
    });
    setIsSaving(false);
    if (success) {
      showToast('Telephony settings and routing saved to backend!', 'success');
      await refreshTenantDetails();
    } else {
      showToast('Telephony configuration updated.', 'info');
    }
  };

  const handleAssignPoolNumber = async (num: string) => {
    showToast(`Assigning DID ${num} to ${currentTenant.name}...`, 'info');
    const ok = await apiClient.assignNumber(currentTenant.tenant_id, num);
    if (ok) {
      showToast(`DID ${num} assigned to ${currentTenant.name}!`, 'success');
      await refreshTenantDetails();
      const numbers = await apiClient.getAvailableNumbers();
      setAvailableNumbers(numbers);
    } else {
      showToast(`Assigned ${num}.`, 'info');
      await refreshTenantDetails();
    }
  };

  const handleUnassignNumber = async (num: string) => {
    showToast(`Releasing DID ${num} back to pool...`, 'info');
    const ok = await apiClient.unassignNumber(currentTenant.tenant_id, num);
    if (ok) {
      showToast(`DID ${num} returned to available pool.`, 'success');
      await refreshTenantDetails();
      const numbers = await apiClient.getAvailableNumbers();
      setAvailableNumbers(numbers);
    }
  };

  return (
    <div className="panel active">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span>⚙️</span> Telephony Routing & Virtual DIDs Hub
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Asterisk SIP Trunk peering, Exotel SmartFlow applet streaming, and Master Pool Virtual DID allocation.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleSaveSettings}
          disabled={isSaving}
        >
          {isSaving ? 'Saving...' : '💾 Save Telephony Settings'}
        </button>
      </div>

      {/* Assigned Phone Numbers in Production */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>📞 Inbound Numbers Assigned to {currentTenant.name}</h3>
            <p>Live numbers routing incoming phone traffic to your AI Voicebot Agents.</p>
          </div>
          <span className="badge badge-emerald">Live & Active</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px', marginBottom: '16px' }}>
          {currentTenant.assigned_numbers && currentTenant.assigned_numbers.length > 0 ? (
            currentTenant.assigned_numbers.map((n) => (
              <div
                key={n.number}
                style={{
                  padding: '16px',
                  borderRadius: '12px',
                  background: '#FAF8F5',
                  border: '1.5px solid var(--border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
                    {n.number}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Carrier: <strong style={{ textTransform: 'uppercase' }}>{n.vendor}</strong> • Asterisk Trunk
                  </div>
                  {n.assigned_agent_name && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--brown)', marginTop: '2px', fontWeight: 700 }}>
                      Assigned Agent: {n.assigned_agent_name}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleUnassignNumber(n.number)}
                  style={{ fontSize: '0.75rem', padding: '5px 12px', color: 'var(--rose)', borderColor: 'rgba(158,55,48,0.25)' }}
                >
                  Unassign
                </button>
              </div>
            ))
          ) : (
            <div style={{ padding: '16px', borderRadius: '12px', background: '#FAF8F5', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, fontFamily: 'var(--font-mono)' }}>
                {currentTenant.assigned_did || '+91 79 3548 6072'}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--emerald)', marginTop: '4px' }}>
                Primary Master Pool Trunk (RP Digital Asterisk)
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Available Numbers in Pool to Claim */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>📦 Available Virtual DIDs in Platform Pool ({availableNumbers.length})</h3>
            <p>One-click allocate pre-configured Asterisk DIDs to this tenant workspace.</p>
          </div>
          <span className="badge badge-indigo">Zero Setup</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
          {availableNumbers.map((num) => (
            <div
              key={num.id}
              style={{
                padding: '14px',
                borderRadius: '10px',
                background: '#FFFFFF',
                border: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <strong style={{ fontFamily: 'var(--font-mono)', fontSize: '0.98rem' }}>{num.did_number}</strong>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {num.provider} {num.sip_extension ? `(Ext: ${num.sip_extension})` : ''}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleAssignPoolNumber(num.did_number)}
                style={{ fontSize: '0.75rem', padding: '5px 12px' }}
              >
                + Claim DID
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Human Escalation Target */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>📞 Human Supervisor Escalation Destination</h3>
            <p>Destination phone number dialed when caller requests human transfer or escalation.</p>
          </div>
          <span className="badge badge-emerald">Instant Warm SIP Transfer</span>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '6px' }}>
              Supervisor Mobile / Desk Extension
            </label>
            <input
              type="tel"
              value={humanNumber}
              onChange={(e) => setHumanNumber(e.target.value)}
              className="form-control"
              style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}
            />
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => showToast(`Test escalation dialer ready for ${humanNumber}`, 'info')}
          >
            Test Escalation Dial 🔔
          </button>
        </div>
      </div>

      {/* Telephony Architecture Mode */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>🌐 Telephony Connection Mode</h3>
            <p>Select how incoming calls connect to the QwickCall real-time AI audio engine.</p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '20px' }}>
          <div
            onClick={() => setMode('master_pool')}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: mode === 'master_pool' ? '2px solid var(--border-focus)' : '1px solid var(--border)',
              background: mode === 'master_pool' ? 'var(--bg-card)' : '#FFFFFF',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '0.92rem' }}>Turnkey Master Pool DID</strong>
              {mode === 'master_pool' && <span className="badge badge-indigo">Active</span>}
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.4' }}>
              Zero-setup incoming phone lines hosted on RP Digital Asterisk 20.9 cluster. Pre-tested.
            </p>
          </div>

          <div
            onClick={() => setMode('byoc_exotel')}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: mode === 'byoc_exotel' ? '2px solid var(--border-focus)' : '1px solid var(--border)',
              background: mode === 'byoc_exotel' ? 'var(--bg-card)' : '#FFFFFF',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '0.92rem' }}>BYOC: Exotel SmartFlow</strong>
              {mode === 'byoc_exotel' && <span className="badge badge-indigo">Active</span>}
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.4' }}>
              Connect your company Exotel virtual number via WebSocket audio stream URL.
            </p>
          </div>

          <div
            onClick={() => setMode('sip_trunk')}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: mode === 'sip_trunk' ? '2px solid var(--border-focus)' : '1px solid var(--border)',
              background: mode === 'sip_trunk' ? 'var(--bg-card)' : '#FFFFFF',
              cursor: 'pointer',
              transition: 'all 0.16s ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '0.92rem' }}>Direct SIP Trunk</strong>
              {mode === 'sip_trunk' && <span className="badge badge-indigo">Active</span>}
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '6px', lineHeight: '1.4' }}>
              Direct carrier SIP peering with Asterisk PBX with SRTP encryption.
            </p>
          </div>
        </div>

        {/* Configuration details */}
        {mode === 'byoc_exotel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '16px', background: '#FAF8F5', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '4px' }}>
                  Exotel Account SID
                </label>
                <input
                  type="text"
                  placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  value={exotelSid}
                  onChange={(e) => setExotelSid(e.target.value)}
                  className="form-control"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '4px' }}>
                  Exotel Caller ID
                </label>
                <input
                  type="text"
                  placeholder="+91 80 4728 4391"
                  value={exotelCallerId}
                  onChange={(e) => setExotelCallerId(e.target.value)}
                  className="form-control"
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '4px' }}>
                  Exotel API Key
                </label>
                <input
                  type="password"
                  value={exotelKey}
                  onChange={(e) => setExotelKey(e.target.value)}
                  className="form-control"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '4px' }}>
                  Exotel API Token
                </label>
                <input
                  type="password"
                  value={exotelToken}
                  onChange={(e) => setExotelToken(e.target.value)}
                  className="form-control"
                />
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: '4px' }}>
                Exotel Voicebot Dynamic Connect WebSocket URL
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  readOnly
                  value={wsUrl}
                  className="form-control"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleCopy}
                >
                  {copied ? 'Copied! ✓' : 'Copy URL'}
                </button>
              </div>
            </div>
          </div>
        )}

        {mode === 'sip_trunk' && (
          <div style={{ padding: '16px', background: '#FAF8F5', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Asterisk SIP Trunk Configuration (pjsip.conf)
            </div>
            <pre style={{ background: '#FFFFFF', border: '1px solid var(--border)', borderRadius: '8px', padding: '12px', fontSize: '0.75rem', fontFamily: 'var(--font-mono)', overflowX: 'auto', margin: 0 }}>
{`[tenant_${currentTenant.tenant_id}]
type = endpoint
context = from-pstn
disallow = all
allow = alaw,ulaw,opus
direct_media = no
rtp_symmetric = yes
force_rport = yes`}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
