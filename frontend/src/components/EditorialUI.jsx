import React from 'react';
import { FlaskConical, ShieldCheck, AlertTriangle } from 'lucide-react';
import { BANK_STYLE } from '../utils/format.js';

export function BankMonogram({ bank = 'Other', size = 36 }) {
  const st = BANK_STYLE[bank] || BANK_STYLE.Other;
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: st.bg,
        color: st.fg,
        display: 'inline-grid',
        placeItems: 'center',
        fontFamily: 'var(--font-mono)',
        fontWeight: 600,
        fontSize: Math.round(size * 0.34),
        letterSpacing: '-0.04em',
        flexShrink: 0,
      }}
      title={st.name}
    >
      {bank.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function SimulatedBadge({ text = 'Simulated Sample Data' }) {
  return (
    <span className="sim-banner" title="Demonstration data clearly marked for transparency">
      <FlaskConical size={12} />
      {text}
    </span>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions, simulated }) {
  return (
    <header
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 20,
        paddingBottom: 24,
        marginBottom: 26,
        borderBottom: '1px solid var(--rule)',
      }}
    >
      <div style={{ maxWidth: 720 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 10 }}>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          {simulated && <SimulatedBadge />}
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 4vw, 3.1rem)', lineHeight: 1.05 }}>{title}</h1>
        {subtitle && (
          <p style={{ marginTop: 10, color: 'var(--charcoal-mid)', fontSize: 15, maxWidth: 620 }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>{actions}</div>}
    </header>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div
      className="card-ivory"
      style={{
        textAlign: 'center',
        padding: '56px 28px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {Icon && (
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            background: 'var(--sage-wash)',
            color: 'var(--forest)',
            display: 'grid',
            placeItems: 'center',
            marginBottom: 4,
          }}
        >
          <Icon size={24} />
        </div>
      )}
      <h3 style={{ fontSize: 24 }}>{title}</h3>
      <p style={{ color: 'var(--charcoal-mid)', maxWidth: 460 }}>{description}</p>
      {action && <div style={{ marginTop: 10 }}>{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
        padding: '12px 16px',
        borderRadius: 'var(--radius-md)',
        background: 'var(--risk-bg)',
        color: 'var(--risk)',
        border: '1px solid rgba(166, 67, 50, 0.25)',
        marginBottom: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <AlertTriangle size={16} />
        <span style={{ fontSize: 13.5, fontWeight: 500 }}>{message}</span>
      </div>
      {onRetry && (
        <button className="btn btn-sm btn-secondary" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingPanel({ label = 'Loading your ledger…' }) {
  return (
    <div className="card-ivory" style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--charcoal-muted)' }}>
      <div
        style={{
          width: 28,
          height: 28,
          border: '2.5px solid var(--rule-strong)',
          borderTopColor: 'var(--forest)',
          borderRadius: '50%',
          margin: '0 auto 14px',
          animation: 'cwSpin 0.8s linear infinite',
        }}
      />
      <style>{`@keyframes cwSpin { to { transform: rotate(360deg); } }`}</style>
      <p className="mono" style={{ fontSize: 12, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
        {label}
      </p>
    </div>
  );
}

export function UtilizationGauge({ pct = 0, threshold = 30, size = 210 }) {
  const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
  const r = 78;
  const circumference = Math.PI * r; // semicircle
  const dashOffset = circumference * (1 - clamped / 100);
  const stroke = clamped >= 50 ? '#A64332' : clamped >= threshold ? '#A86C1F' : '#1D4435';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg width={size} height={size * 0.62} viewBox="0 0 200 120" aria-label={`Credit utilisation ${clamped.toFixed(1)}%`}>
        <path
          d="M 22 104 A 78 78 0 0 1 178 104"
          fill="none"
          stroke="#E2DCCD"
          strokeWidth="16"
          strokeLinecap="round"
        />
        <path
          d="M 22 104 A 78 78 0 0 1 178 104"
          fill="none"
          stroke={stroke}
          strokeWidth="16"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.7s ease' }}
        />
        <text
          x="100"
          y="86"
          textAnchor="middle"
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: '38px',
            fill: 'var(--charcoal)',
          }}
        >
          {clamped.toFixed(1)}%
        </text>
        <text
          x="100"
          y="108"
          textAnchor="middle"
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            fill: 'var(--charcoal-muted)',
            letterSpacing: '0.1em',
          }}
        >
          TARGET &lt; {threshold}%
        </text>
      </svg>
    </div>
  );
}

export function TrustStrip() {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--charcoal-muted)', fontSize: 12 }}>
      <ShieldCheck size={14} color="var(--forest-mid)" />
      <span>Read-only · Zero bank passwords, PINs, or OTPs</span>
    </div>
  );
}

export function renderCoachMarkdown(text) {
  const blocks = (text || '').split('\n\n');
  return blocks.map((block, idx) => {
    const lines = block.split('\n').filter(Boolean);
    const isList = lines.length > 0 && lines.every((l) => l.trim().startsWith('- '));
    const formatInline = (str) =>
      str
        .split(/(\*\*[^*]+\*\*|_[^_]+_)/g)
        .map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={i}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('_') && part.endsWith('_')) {
            return <em key={i}>{part.slice(1, -1)}</em>;
          }
          return part;
        });

    if (isList) {
      return (
        <ul key={idx}>
          {lines.map((l, i) => (
            <li key={i}>{formatInline(l.trim().slice(2))}</li>
          ))}
        </ul>
      );
    }
    return <p key={idx}>{formatInline(block)}</p>;
  });
}
