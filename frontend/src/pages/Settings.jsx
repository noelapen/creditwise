import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Lock, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBanner, LoadingPanel, PageHeader } from '../components/EditorialUI.jsx';
import { formatDate } from '../utils/format.js';

export default function Settings() {
  const { notify, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [prefs, setPrefs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [dangerMode, setDangerMode] = useState(null); // 'data' | 'account'

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/settings');
      setData(res);
      setPrefs({
        full_name: res.user.full_name,
        alert_utilization_threshold: res.user.alert_utilization_threshold,
        alert_days_before_due: res.user.alert_days_before_due,
        enable_browser_alerts: res.user.enable_browser_alerts,
        enable_ai_coach: res.user.enable_ai_coach,
        llm_opt_in: res.user.llm_opt_in,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const savePrefs = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/settings/preferences', {
        method: 'PATCH',
        body: {
          ...prefs,
          alert_utilization_threshold: Number(prefs.alert_utilization_threshold),
          alert_days_before_due: Number(prefs.alert_days_before_due),
        },
      });
      await refreshUser();
      notify('Security & alert preferences saved.');
      load();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const revokeConsent = async (consentId) => {
    try {
      const res = await apiRequest(`/api/settings/consents/${consentId}/revoke`, { method: 'POST' });
      notify(`Consent revoked (${res.disconnected_accounts} account(s) disconnected).`);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const exportJSON = async () => {
    try {
      const payload = await apiRequest('/api/settings/export');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'creditwise-vault-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Exported complete JSON vault.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const executeDanger = async () => {
    try {
      const endpoint = dangerMode === 'account' ? '/api/settings/account' : '/api/settings/data';
      await apiRequest(endpoint, {
        method: 'DELETE',
        body: { confirmation_text: confirmText },
      });
      setConfirmText('');
      setDangerMode(null);
      if (dangerMode === 'account') {
        logout();
        navigate('/');
        notify('Account and all associated data permanently deleted.');
      } else {
        notify('All linked accounts, transactions, and consents wiped.');
        load();
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <LoadingPanel label="Loading security vault…" />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  return (
    <div>
      <PageHeader
        eyebrow="Security · Consent · Control"
        title="Settings & Privacy"
        subtitle="Inspect active permissions, encryption standards, alert thresholds, audit history, and permanent data deletion controls."
        actions={
          <button className="btn btn-secondary btn-sm" onClick={exportJSON}>
            <Download size={14} /> Export My Data (JSON)
          </button>
        }
      />

      <div className="grid-12">
        {/* Security Posture */}
        <div className="col-5 card-forest">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#C8F169', marginBottom: 12 }}>
            <ShieldCheck size={18} />
            <span className="mono" style={{ fontSize: 11, letterSpacing: '0.1em' }}>SECURITY POSTURE</span>
          </div>
          <h2 className="serif" style={{ fontSize: 28, color: '#F7F4EC', marginBottom: 16 }}>
            Read-only by architecture.
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 11, fontSize: 13 }}>
            {[
              ['Encryption at rest', data.security.encryption],
              ['Password hashing', data.security.password_hashing],
              ['Session auth', data.security.authentication],
              ['Credential policy', data.security.credential_policy],
              ['Database engine', data.security.database_dialect.toUpperCase()],
            ].map(([k, v]) => (
              <div key={k} style={{ paddingBottom: 10, borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                <div className="mono" style={{ fontSize: 10, color: 'rgba(247,244,236,0.58)' }}>{k.toUpperCase()}</div>
                <div style={{ color: '#F7F4EC', marginTop: 2 }}>{v}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Alert & Privacy Preferences */}
        <div className="col-7 card">
          <h2 style={{ fontSize: 24, marginBottom: 16 }}>Alert &amp; Privacy Preferences</h2>
          <form onSubmit={savePrefs} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
            <div className="field">
              <label>Display name</label>
              <input
                className="input"
                value={prefs.full_name}
                onChange={(e) => setPrefs({ ...prefs, full_name: e.target.value })}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div className="field">
                <label>Utilisation alert threshold (%)</label>
                <input
                  className="input"
                  type="number"
                  min={5}
                  max={95}
                  value={prefs.alert_utilization_threshold}
                  onChange={(e) => setPrefs({ ...prefs, alert_utilization_threshold: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Payment reminder lead time (days)</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={30}
                  value={prefs.alert_days_before_due}
                  onChange={(e) => setPrefs({ ...prefs, alert_days_before_due: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6 }}>
              <label style={{ display: 'flex', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={prefs.enable_browser_alerts}
                  onChange={(e) => setPrefs({ ...prefs, enable_browser_alerts: e.target.checked })}
                />
                <span>Allow Chrome Extension payment &amp; utilisation notifications</span>
              </label>
              <label style={{ display: 'flex', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={prefs.enable_ai_coach}
                  onChange={(e) => setPrefs({ ...prefs, enable_ai_coach: e.target.checked })}
                />
                <span>Enable AI Credit Coach insights on connected data</span>
              </label>
              <label style={{ display: 'flex', gap: 10, fontSize: 13.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={prefs.llm_opt_in}
                  onChange={(e) => setPrefs({ ...prefs, llm_opt_in: e.target.checked })}
                />
                <span>
                  Opt in to external LLM API for Coach replies{' '}
                  <span style={{ color: 'var(--charcoal-muted)' }}>
                    ({data.security.llm_configured ? 'key configured' : 'no key configured — rule-based fallback active'})
                  </span>
                </span>
              </label>
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save Preferences'}
              </button>
            </div>
          </form>
        </div>

        {/* Active Consents */}
        <div className="col-12 card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Lock size={17} color="var(--forest)" />
            <h2 style={{ fontSize: 22 }}>Explicit Consent &amp; Permissions Ledger</h2>
          </div>
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Scope</th>
                  <th>Institution</th>
                  <th>Purpose</th>
                  <th>Granted</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.consents.length === 0 ? (
                  <tr><td colSpan={6} style={{ color: 'var(--charcoal-muted)' }}>No active consent records.</td></tr>
                ) : (
                  data.consents.map((c) => (
                    <tr key={c.id}>
                      <td className="mono" style={{ fontSize: 12 }}>{c.scope}</td>
                      <td><strong>{c.institution}</strong></td>
                      <td style={{ maxWidth: 340, fontSize: 13, color: 'var(--charcoal-mid)' }}>{c.purpose}</td>
                      <td className="mono" style={{ fontSize: 12 }}>{formatDate(c.granted_at)}</td>
                      <td>
                        <span className={`tag ${c.status === 'active' ? 'tag-ok' : c.status === 'pending' ? 'tag-amber' : 'tag-stone'}`}>
                          {c.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {c.status === 'active' && (
                          <button className="btn btn-danger btn-sm" onClick={() => revokeConsent(c.id)}>
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Audit Log */}
        <div className="col-7 card">
          <h2 style={{ fontSize: 22, marginBottom: 12 }}>Security Audit Log</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
            {data.audit_logs.map((a) => (
              <div key={a.id} style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--ivory-soft)', border: '1px solid var(--rule)', fontSize: 12.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong className="mono" style={{ fontSize: 11.5 }}>{a.action}</strong>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--charcoal-muted)' }}>{formatDate(a.created_at)}</span>
                </div>
                <div style={{ color: 'var(--charcoal-mid)', marginTop: 3 }}>{a.detail}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Permanent Deletion Zone */}
        <div className="col-5 card-ivory" style={{ borderColor: 'rgba(166, 67, 50, 0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--risk)', marginBottom: 10 }}>
            <ShieldAlert size={18} />
            <span className="mono" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em' }}>DATA DELETION</span>
          </div>
          <h2 style={{ fontSize: 24, marginBottom: 10 }}>Right to Erase</h2>
          <p style={{ fontSize: 13.5, color: 'var(--charcoal-mid)', marginBottom: 18 }}>
            Permanently remove all linked bank accounts, normalized transactions, obligations, coach history, and consent records — or close your account completely.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button className="btn btn-danger btn-sm" onClick={() => setDangerMode('data')}>
              <Trash2 size={14} /> Wipe Financial Data
            </button>
            <button className="btn btn-danger btn-sm" onClick={() => setDangerMode('account')}>
              Delete Account
            </button>
          </div>

          {dangerMode && (
            <div style={{ marginTop: 18, padding: 14, borderRadius: 12, background: 'var(--paper)', border: '1px solid rgba(166,67,50,0.35)' }}>
              <p style={{ fontSize: 12.5, marginBottom: 8 }}>
                Type <strong className="mono">DELETE</strong> to confirm permanent {dangerMode === 'account' ? 'account deletion' : 'data removal'}.
              </p>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="DELETE"
                />
                <button className="btn btn-danger btn-sm" disabled={confirmText.trim().toUpperCase() !== 'DELETE'} onClick={executeDanger}>
                  Confirm
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => { setDangerMode(null); setConfirmText(''); }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
