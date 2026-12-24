import React, { useEffect, useState } from 'react';
import { FileUp, FlaskConical, Landmark, ShieldCheck, Trash2, X } from 'lucide-react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  BankMonogram,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
} from '../components/EditorialUI.jsx';
import UploadStatementModal from '../components/UploadStatementModal.jsx';
import { formatDate, formatINR, sourceLabel, utilizationColor } from '../utils/format.js';

export default function MyBanks() {
  const { notify } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);

  // Account Aggregator modal state
  const [aaOpen, setAaOpen] = useState(false);
  const [aaBank, setAaBank] = useState('HDFC');
  const [aaRetention, setAaRetention] = useState(180);
  const [aaConsent, setAaConsent] = useState(false);
  const [aaStep, setAaStep] = useState('form'); // form | approve
  const [aaSession, setAaSession] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await apiRequest('/api/banks');
      setAccounts(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleLoadSimulated = async (bankName = null) => {
    setBusy(true);
    try {
      const res = await apiRequest('/api/banks/simulate', {
        method: 'POST',
        body: { bank_name: bankName, explicit_consent: true },
      });
      notify(`Loaded ${res.accounts_created} sample account(s) & ${res.transactions_created} transactions.`);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async (acc) => {
    if (!window.confirm(`Disconnect ${acc.bank_name} ${acc.account_label} (${acc.account_mask}) and delete its transactions?`)) {
      return;
    }
    try {
      await apiRequest(`/api/banks/${acc.id}`, { method: 'DELETE' });
      notify(`Disconnected ${acc.bank_name} ${acc.account_mask}.`);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const initiateAA = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest('/api/banks/aa/initiate', {
        method: 'POST',
        body: {
          bank_name: aaBank,
          account_types: ['savings', 'credit_card', 'loan'],
          retention_days: Number(aaRetention),
          explicit_consent: aaConsent,
        },
      });
      setAaSession(res);
      setAaStep('approve');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const completeAA = async (approved) => {
    setBusy(true);
    try {
      const res = await apiRequest('/api/banks/aa/complete', {
        method: 'POST',
        body: { consent_id: aaSession.consent_id, approved },
      });
      notify(approved ? `AA consent approved for ${aaBank} (read-only sandbox feed).` : 'AA consent cancelled.');
      setAaOpen(false);
      setAaStep('form');
      setAaConsent(false);
      setAaSession(null);
      if (approved) await load();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const grouped = accounts.reduce((acc, item) => {
    if (!acc[item.bank_name]) acc[item.bank_name] = [];
    acc[item.bank_name].push(item);
    return acc;
  }, {});

  const hasSimulated = accounts.some((a) => a.is_simulated);

  return (
    <div>
      <PageHeader
        eyebrow="Connected Institutions"
        title="My Banks"
        subtitle="Connect via Account Aggregator consent, upload CSV/PDF bank statements, or explore with clearly labeled simulated accounts."
        simulated={hasSimulated}
        actions={
          <>
            <button className="btn btn-secondary btn-sm" onClick={() => setUploadOpen(true)}>
              <FileUp size={15} /> Upload CSV / PDF
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => { setAaStep('form'); setAaOpen(true); }}>
              <Landmark size={15} /> Link via AA
            </button>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={load} />

      {/* Three Integration Options */}
      <div className="grid-12" style={{ marginBottom: 28 }}>
        <div className="col-4 card-forest">
          <span className="mono" style={{ fontSize: 10, letterSpacing: '0.1em', color: '#C8F169' }}>METHOD 01</span>
          <h3 style={{ fontSize: 22, marginTop: 8, marginBottom: 8 }}>Authorised Account Aggregator</h3>
          <p style={{ fontSize: 13, color: 'rgba(247,244,236,0.75)', marginBottom: 16 }}>
            Explicit purpose-bound consent handle with configurable expiry. Zero passwords, PINs, or OTPs ever enter CreditWise.
          </p>
          <button className="btn btn-lime btn-sm" onClick={() => { setAaStep('form'); setAaOpen(true); }}>
            Start AA Consent
          </button>
        </div>

        <div className="col-4 card">
          <span className="mono" style={{ fontSize: 10, letterSpacing: '0.1em', color: 'var(--charcoal-muted)' }}>METHOD 02</span>
          <h3 style={{ fontSize: 22, marginTop: 8, marginBottom: 8 }}>PDF / CSV Statement Upload</h3>
          <p style={{ fontSize: 13, color: 'var(--charcoal-mid)', marginBottom: 16 }}>
            Supports HDFC, SBI, ICICI, Axis, and generic formats. Pandas normalizes rows and discards the raw file immediately.
          </p>
          <button className="btn btn-secondary btn-sm" onClick={() => setUploadOpen(true)}>
            <FileUp size={14} /> Upload Statement
          </button>
        </div>

        <div className="col-4 card-sage">
          <span className="mono" style={{ fontSize: 10, letterSpacing: '0.1em', color: 'var(--forest-mid)' }}>METHOD 03</span>
          <h3 style={{ fontSize: 22, marginTop: 8, marginBottom: 8 }}>Simulated Demo Accounts</h3>
          <p style={{ fontSize: 13, color: 'var(--charcoal-mid)', marginBottom: 16 }}>
            Load realistic HDFC, SBI, ICICI, and Axis accounts with 6 months of transactions. Always labeled as simulated data.
          </p>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => handleLoadSimulated(null)}>
            <FlaskConical size={14} /> {busy ? 'Loading…' : 'Load All 4 Sample Banks'}
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingPanel label="Loading connected banks…" />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No accounts connected yet"
          description="Pick one of the three methods above to bring your financial ledger to life."
          action={
            <button className="btn btn-primary" onClick={() => handleLoadSimulated(null)}>
              <FlaskConical size={15} /> Load Sample Banks
            </button>
          }
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
          {Object.entries(grouped).map(([bank, list]) => (
            <section key={bank} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <BankMonogram bank={bank} size={40} />
                  <div>
                    <h2 style={{ fontSize: 24 }}>{bank} Bank</h2>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--charcoal-muted)' }}>
                      {list.length} account{list.length === 1 ? '' : 's'} linked
                    </span>
                  </div>
                </div>
                <span className="tag tag-ok">
                  <ShieldCheck size={12} /> Read-only
                </span>
              </div>

              <div className="grid-12">
                {list.map((acc) => (
                  <div
                    key={acc.id}
                    className="col-6 card-ivory"
                    style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                      <div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <strong style={{ fontSize: 15 }}>{acc.account_label}</strong>
                          <span className="tag tag-stone" style={{ fontSize: 10 }}>
                            {acc.account_type.replace('_', ' ')}
                          </span>
                          <span className={`tag ${acc.is_simulated ? 'tag-amber' : 'tag-sage'}`} style={{ fontSize: 10 }}>
                            {sourceLabel(acc.source)}
                          </span>
                        </div>
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--charcoal-muted)' }}>
                          {acc.account_mask} · {acc.transaction_count} transactions · Synced {formatDate(acc.last_synced_at)}
                        </div>
                      </div>
                      <button
                        className="btn-ghost btn-sm"
                        onClick={() => handleDisconnect(acc)}
                        title="Disconnect account"
                        style={{ color: 'var(--risk)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <div>
                        <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)' }}>
                          {acc.account_type === 'savings' ? 'CURRENT BALANCE' : 'OUTSTANDING BALANCE'}
                        </div>
                        <div className="serif tabular" style={{ fontSize: 30 }}>{formatINR(acc.balance)}</div>
                      </div>
                      {acc.credit_limit && (
                        <div style={{ textAlign: 'right' }}>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)' }}>LIMIT</div>
                          <div className="mono" style={{ fontSize: 13.5, fontWeight: 600 }}>{formatINR(acc.credit_limit)}</div>
                        </div>
                      )}
                      {acc.emi_amount && (
                        <div style={{ textAlign: 'right' }}>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)' }}>MONTHLY EMI</div>
                          <div className="mono" style={{ fontSize: 13.5, fontWeight: 600 }}>{formatINR(acc.emi_amount)}</div>
                        </div>
                      )}
                    </div>

                    {acc.utilization_pct !== null && (
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 5 }}>
                          <span style={{ color: 'var(--charcoal-mid)' }}>Credit utilisation</span>
                          <strong className="mono" style={{ color: utilizationColor(acc.utilization_pct) }}>
                            {acc.utilization_pct}%
                          </strong>
                        </div>
                        <div className="util-track">
                          <div
                            className="util-fill"
                            style={{ width: `${Math.min(100, acc.utilization_pct)}%`, background: utilizationColor(acc.utilization_pct) }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Account Aggregator Consent Modal */}
      {aaOpen && (
        <div className="modal-backdrop" onClick={() => setAaOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <span className="eyebrow" style={{ marginBottom: 6 }}>Account Aggregator</span>
                <h2 style={{ fontSize: 28 }}>
                  {aaStep === 'form' ? 'Configure Read-Only Consent' : 'Review & Approve Handle'}
                </h2>
              </div>
              <button className="btn-ghost" onClick={() => setAaOpen(false)}><X size={20} /></button>
            </div>

            {aaStep === 'form' ? (
              <form onSubmit={initiateAA} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="field">
                  <label>Financial Institution</label>
                  <select className="select" value={aaBank} onChange={(e) => setAaBank(e.target.value)}>
                    <option value="HDFC">HDFC Bank</option>
                    <option value="SBI">State Bank of India (SBI)</option>
                    <option value="ICICI">ICICI Bank</option>
                    <option value="Axis">Axis Bank</option>
                  </select>
                </div>
                <div className="field">
                  <label>Consent validity (days)</label>
                  <select className="select" value={aaRetention} onChange={(e) => setAaRetention(e.target.value)}>
                    <option value={90}>90 days</option>
                    <option value={180}>180 days (recommended)</option>
                    <option value={365}>365 days</option>
                  </select>
                </div>
                <div className="card-sage" style={{ padding: 14, fontSize: 12.5 }}>
                  <strong>Permissions requested:</strong> Read-only balance &amp; transaction ledger for spending categorization, EMI prediction, and credit health analysis. <strong>No payment initiation. No passwords, PINs, or OTPs.</strong>
                </div>
                <label style={{ display: 'flex', gap: 10, fontSize: 12.5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={aaConsent} onChange={(e) => setAaConsent(e.target.checked)} required />
                  <span>I explicitly consent to generating an encrypted Account Aggregator sandbox handle for {aaBank}.</span>
                </label>
                <button className="btn btn-primary btn-lg" disabled={busy}>
                  {busy ? 'Creating consent handle…' : 'Generate Consent Handle'}
                </button>
              </form>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="card-ivory" style={{ padding: 16 }}>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)', marginBottom: 6 }}>
                    CONSENT HANDLE ISSUED ({aaSession?.mode?.toUpperCase()})
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>
                    Institution: {aaSession?.institution} Bank
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--charcoal-mid)' }}>
                    Expires: {formatDate(aaSession?.expires_at)}
                  </div>
                  <p style={{ fontSize: 12.5, color: 'var(--amber)', marginTop: 10 }}>{aaSession?.note}</p>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => completeAA(false)} disabled={busy}>
                    Decline
                  </button>
                  <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => completeAA(true)} disabled={busy}>
                    {busy ? 'Linking…' : 'Approve Read-Only Feed'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <UploadStatementModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={load} />
    </div>
  );
}
