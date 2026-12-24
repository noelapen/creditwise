import React, { useState } from 'react';
import { FileUp, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function UploadStatementModal({ open, onClose, onUploaded }) {
  const { notify } = useAuth();
  const [file, setFile] = useState(null);
  const [bankName, setBankName] = useState('Auto');
  const [accountType, setAccountType] = useState('savings');
  const [label, setLabel] = useState('Uploaded Statement');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!file) {
      setError('Select a .csv or text-based .pdf statement first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bank_name', bankName);
      formData.append('account_type', accountType);
      formData.append('account_label', label);
      formData.append('explicit_consent', String(consent));

      const result = await apiRequest('/api/transactions/upload', {
        method: 'POST',
        body: formData,
        isForm: true,
      });
      notify(`Imported ${result.inserted} transactions from ${result.bank_name} (${result.duplicates_skipped} duplicates skipped).`);
      setFile(null);
      setConsent(false);
      onUploaded?.(result);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <span className="eyebrow" style={{ marginBottom: 8 }}>Statement Upload</span>
            <h2 style={{ fontSize: 28 }}>Import CSV or PDF</h2>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <p style={{ fontSize: 13.5, color: 'var(--charcoal-mid)', marginBottom: 18 }}>
          Pandas automatically normalizes HDFC, SBI, ICICI, Axis, and standard CSV/PDF statement columns. Original files are discarded immediately after parsing.
        </p>

        {error && (
          <div style={{ background: 'var(--risk-bg)', color: 'var(--risk)', padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8,
              padding: '28px 18px',
              borderRadius: 'var(--radius-lg)',
              border: '1.5px dashed var(--rule-strong)',
              background: file ? 'var(--sage-wash)' : 'var(--ivory-soft)',
              cursor: 'pointer',
              textAlign: 'center',
            }}
          >
            <FileUp size={24} color="var(--forest)" />
            <span style={{ fontWeight: 600, fontSize: 14 }}>
              {file ? file.name : 'Choose a .csv or .pdf bank statement'}
            </span>
            <span className="mono" style={{ fontSize: 11, color: 'var(--charcoal-muted)' }}>
              {file ? `${(file.size / 1024).toFixed(1)} KB` : 'Max 10 MB · Text-based PDF or CSV'}
            </span>
            <input
              type="file"
              accept=".csv,.pdf"
              style={{ display: 'none' }}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div className="field">
              <label>Bank</label>
              <select className="select" value={bankName} onChange={(e) => setBankName(e.target.value)}>
                <option value="Auto">Auto-detect</option>
                <option value="HDFC">HDFC</option>
                <option value="SBI">SBI</option>
                <option value="ICICI">ICICI</option>
                <option value="Axis">Axis</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="field">
              <label>Account type</label>
              <select className="select" value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                <option value="savings">Savings Account</option>
                <option value="credit_card">Credit Card</option>
                <option value="loan">Loan Account</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label>Account label</label>
            <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} required />
          </div>

          <label style={{ display: 'flex', gap: 10, fontSize: 12.5, color: 'var(--charcoal)', cursor: 'pointer' }}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
            <span>I consent to one-time parsing of this file solely to populate my CreditWise ledger.</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--charcoal-muted)' }}>
              <ShieldCheck size={14} color="var(--forest-mid)" /> File discarded after import
            </span>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Normalizing…' : 'Import Statement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
