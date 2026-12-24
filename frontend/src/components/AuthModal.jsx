import React, { useEffect, useState } from 'react';
import { ShieldCheck, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthModal({ open, initialMode = 'login', onClose, onSuccess }) {
  const { login, register, enterDemo } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [loadDemo, setLoadDemo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return undefined;
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({
          full_name: fullName,
          email,
          password,
          consent_accepted: consent,
          load_demo_data: loadDemo,
        });
      }
      onSuccess?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async () => {
    setError('');
    setBusy(true);
    try {
      await enterDemo();
      onSuccess?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
          <div>
            <span className="eyebrow" style={{ marginBottom: 8 }}>
              {mode === 'login' ? 'Welcome Back' : 'Create Vault'}
            </span>
            <h2 style={{ fontSize: 30 }}>{mode === 'login' ? 'Enter CreditWise' : 'Open your ledger'}</h2>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <button
          type="button"
          className="btn btn-lime"
          style={{ width: '100%', marginBottom: 18 }}
          onClick={handleDemo}
          disabled={busy}
        >
          <Sparkles size={16} />
          Explore Instant Demo (HDFC, SBI, ICICI &amp; Axis)
        </button>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginBottom: 18,
            color: 'var(--charcoal-muted)',
            fontSize: 12,
          }}
        >
          <span style={{ flex: 1, height: 1, background: 'var(--rule)' }} />
          <span className="mono">OR WITH EMAIL</span>
          <span style={{ flex: 1, height: 1, background: 'var(--rule)' }} />
        </div>

        {error && (
          <div
            style={{
              background: 'var(--risk-bg)',
              color: 'var(--risk)',
              padding: '10px 14px',
              borderRadius: 10,
              fontSize: 13,
              marginBottom: 14,
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'register' && (
            <div className="field">
              <label htmlFor="cw-name">Full name</label>
              <input
                id="cw-name"
                className="input"
                placeholder="Riya Sharma"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="cw-email">Email address</label>
            <input
              id="cw-email"
              className="input"
              type="email"
              placeholder="you@domain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="cw-password">Password</label>
            <input
              id="cw-password"
              className="input"
              type="password"
              minLength={mode === 'register' ? 8 : 1}
              placeholder={mode === 'register' ? 'At least 8 characters' : 'Your CreditWise password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {mode === 'register' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
              <label style={{ display: 'flex', gap: 10, fontSize: 12.5, color: 'var(--charcoal-mid)', cursor: 'pointer' }}>
                <input type="checkbox" checked={loadDemo} onChange={(e) => setLoadDemo(e.target.checked)} />
                <span>Preload clearly labeled sample data (HDFC, SBI, ICICI, Axis) so I can explore immediately.</span>
              </label>
              <label style={{ display: 'flex', gap: 10, fontSize: 12.5, color: 'var(--charcoal)', cursor: 'pointer' }}>
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
                <span>
                  I grant explicit read-only consent for CreditWise to store normalized records with encrypted handles. CreditWise will never ask for bank passwords, PINs, or OTPs.
                </span>
              </label>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg" disabled={busy} style={{ marginTop: 6 }}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create encrypted account'}
          </button>
        </form>

        <div style={{ marginTop: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
          <span style={{ color: 'var(--charcoal-muted)' }}>
            {mode === 'login' ? 'New to CreditWise?' : 'Already have an account?'}
          </span>
          <button
            type="button"
            className="btn-ghost btn-sm"
            style={{ color: 'var(--forest)', fontWeight: 600 }}
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
            }}
          >
            {mode === 'login' ? 'Create account' : 'Sign in instead'}
          </button>
        </div>

        <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--rule)', display: 'flex', gap: 8, alignItems: 'center', fontSize: 11.5, color: 'var(--charcoal-muted)' }}>
          <ShieldCheck size={14} color="var(--forest-mid)" />
          <span>PBKDF2-SHA256 password hashing · Fernet encryption · Instant data deletion</span>
        </div>
      </div>
    </div>
  );
}
