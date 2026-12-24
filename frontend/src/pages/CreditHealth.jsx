import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Info, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../api.js';
import {
  BankMonogram,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
  UtilizationGauge,
} from '../components/EditorialUI.jsx';
import { formatINR, utilizationColor } from '../utils/format.js';

export default function CreditHealth() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/analytics/credit-health');
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <LoadingPanel label="Analyzing credit health & risk drivers…" />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  if (!data || data.estimated_score === 0) {
    return (
      <>
        <PageHeader eyebrow="Credit Analysis" title="Credit Health" />
        <EmptyState
          icon={Info}
          title="Connect accounts to measure credit health"
          description="Link your cards, loans, or sample bank dataset to unlock utilisation tracking, repayment analysis, and risk scoring."
          action={<Link to="/banks" className="btn btn-primary">Connect Banks</Link>}
        />
      </>
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Utilisation & Repayment Intelligence"
        title="Credit Health"
        subtitle="Real-time credit utilisation math, repayment pattern consistency, and actionable risk drivers derived from your connected ledger."
        simulated={data.has_simulated_data}
        actions={
          <Link to="/simulator?preset=card_payoff" className="btn btn-primary btn-sm">
            <SlidersHorizontal size={14} /> Simulate Paydown
          </Link>
        }
      />

      <div className="grid-12">
        {/* Forest Score Panel */}
        <div className="col-5 card-forest" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <span className="mono" style={{ fontSize: 10.5, letterSpacing: '0.1em', color: 'rgba(247,244,236,0.65)' }}>
                ESTIMATED HABIT SCORE
              </span>
              <span className="tag tag-lime">{data.score_band}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
              <span className="serif" style={{ fontSize: 80, lineHeight: 0.92, color: '#F7F4EC' }}>
                {data.estimated_score}
              </span>
              <span className="mono" style={{ color: 'rgba(247,244,236,0.65)' }}>/ 900</span>
            </div>

            <div style={{ marginTop: 22, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}>
                <div className="mono" style={{ fontSize: 10, color: 'rgba(247,244,236,0.6)' }}>ON-TIME RATIO</div>
                <div className="serif" style={{ fontSize: 26, color: '#C8F169' }}>{data.on_time_ratio_pct}%</div>
              </div>
              <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}>
                <div className="mono" style={{ fontSize: 10, color: 'rgba(247,244,236,0.6)' }}>DEBT-TO-INCOME</div>
                <div className="serif" style={{ fontSize: 26, color: '#F7F4EC' }}>{data.debt_to_income_pct}%</div>
              </div>
            </div>
          </div>

          <p style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.12)', fontSize: 11.5, color: 'rgba(247,244,236,0.62)', lineHeight: 1.45 }}>
            {data.score_disclaimer}
          </p>
        </div>

        {/* Utilization Gauge */}
        <div className="col-7 card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 20 }}>
            <div style={{ flex: '1 1 220px' }}>
              <span className="eyebrow" style={{ marginBottom: 6 }}>Aggregate Revolving Credit</span>
              <h2 style={{ fontSize: 28, marginBottom: 10 }}>Credit Utilisation</h2>
              <p style={{ fontSize: 13.5, color: 'var(--charcoal-mid)', marginBottom: 16 }}>
                You are using <strong>{formatINR(data.total_card_balance)}</strong> of your <strong>{formatINR(data.total_credit_limit)}</strong> combined limit ({formatINR(data.total_available_credit)} available).
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="card-ivory" style={{ padding: 12 }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--charcoal-muted)' }}>TO REACH 30%</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--forest)', marginTop: 3 }}>
                    {data.paydown_to_30_pct > 0 ? `Pay ${formatINR(data.paydown_to_30_pct)}` : 'Achieved'}
                  </div>
                </div>
                <div className="card-sage" style={{ padding: 12 }}>
                  <div className="mono" style={{ fontSize: 10, color: 'var(--forest-mid)' }}>TO REACH 10%</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--forest)', marginTop: 3 }}>
                    {data.paydown_to_10_pct > 0 ? `Pay ${formatINR(data.paydown_to_10_pct)}` : 'Achieved'}
                  </div>
                </div>
              </div>
            </div>
            <UtilizationGauge pct={data.total_utilization_pct} threshold={data.utilization_threshold_pct} size={220} />
          </div>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--rule)', display: 'flex', flexWrap: 'wrap', gap: 24, fontSize: 12.5, color: 'var(--charcoal-mid)' }}>
            <span>Total Loan Balance: <strong className="mono">{formatINR(data.total_loan_balance)}</strong></span>
            <span>Monthly EMIs: <strong className="mono">{formatINR(data.monthly_emi_total)}</strong></span>
            <span>Cash Runway: <strong className="mono">{data.cash_runway_months} mos</strong></span>
          </div>
        </div>

        {/* Per-Card Utilisation Breakdown */}
        <div className="col-7 card">
          <span className="eyebrow" style={{ marginBottom: 6 }}>Card-by-Card</span>
          <h2 style={{ fontSize: 24, marginBottom: 16 }}>Revolving Credit Exposure</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {data.cards.map((c) => (
              <div key={c.id} className="card-ivory" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <BankMonogram bank={c.bank_name} size={34} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>
                        {c.account_label} <span className="mono" style={{ fontSize: 11.5, color: 'var(--charcoal-muted)' }}>{c.account_mask}</span>
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--charcoal-muted)' }}>
                        Due day {c.due_day || '—'} · APR {c.interest_rate_apr || 40}% · Min due {formatINR(c.minimum_due)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`tag ${c.status_band === 'healthy' ? 'tag-ok' : c.status_band === 'elevated' ? 'tag-amber' : 'tag-risk'}`}
                  >
                    {c.utilization_pct}%
                  </span>
                </div>
                <div className="util-track" style={{ marginBottom: 6 }}>
                  <div className="util-fill" style={{ width: `${Math.min(100, c.utilization_pct)}%`, background: utilizationColor(c.utilization_pct) }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--charcoal-muted)' }} className="mono">
                  <span>Used: {formatINR(c.balance)}</span>
                  <span>Limit: {formatINR(c.credit_limit)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Risk Drivers */}
        <div className="col-5 card">
          <span className="eyebrow" style={{ marginBottom: 6 }}>ML Diagnostics</span>
          <h2 style={{ fontSize: 24, marginBottom: 16 }}>Risk Drivers &amp; Actions</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {data.risk_drivers.map((rd, idx) => (
              <div
                key={idx}
                style={{
                  padding: 14,
                  borderRadius: 12,
                  border: '1px solid var(--rule)',
                  background: rd.severity === 'high' ? 'var(--risk-bg)' : rd.severity === 'medium' ? 'var(--amber-bg)' : 'var(--ok-bg)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {rd.severity === 'low' ? <CheckCircle2 size={15} color="var(--ok)" /> : <AlertCircle size={15} color={rd.severity === 'high' ? 'var(--risk)' : 'var(--amber)'} />}
                    {rd.title}
                  </span>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{rd.metric}</span>
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--charcoal-mid)', marginBottom: 6 }}>{rd.detail}</p>
                <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--forest)' }}>→ {rd.action}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 6-Month Utilisation & Repayment Chart */}
        <div className="col-12 card">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginBottom: 18 }}>
            <div>
              <span className="eyebrow" style={{ marginBottom: 6 }}>Repayment Discipline</span>
              <h2 style={{ fontSize: 24 }}>6-Month Utilisation &amp; Timeliness</h2>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {data.monthly_history.map((mh) => (
                <div
                  key={mh.month}
                  title={`${mh.month}: ${mh.on_time ? 'On-time' : 'Late/Fee detected'}`}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 10px',
                    borderRadius: 99,
                    background: mh.on_time ? 'var(--ok-bg)' : 'var(--risk-bg)',
                    color: mh.on_time ? 'var(--ok)' : 'var(--risk)',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                  {mh.month.slice(2)}
                </div>
              ))}
            </div>
          </div>

          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={data.monthly_history} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DEC8" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#6E7570', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <YAxis unit="%" domain={[0, 100]} tick={{ fill: '#6E7570', fontSize: 11.5 }} axisLine={false} tickLine={false} width={44} />
                <Tooltip
                  formatter={(v) => [`${v}%`, 'Est. Utilisation']}
                  contentStyle={{ background: '#FFFDF8', border: '1px solid #C8C0AE', borderRadius: 12, fontSize: 12.5 }}
                />
                <Bar dataKey="estimated_utilization_pct" name="Estimated Utilisation" fill="#143126" radius={[8, 8, 0, 0]} maxBarSize={54} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
