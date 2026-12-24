import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Landmark,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { apiRequest } from '../api.js';
import {
  BankMonogram,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
} from '../components/EditorialUI.jsx';
import { formatINR, formatShortDate, utilizationColor } from '../utils/format.js';

export default function Overview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/analytics/overview');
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

  if (loading) return <LoadingPanel label="Computing financial overview…" />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  if (!data?.has_data) {
    return (
      <>
        <PageHeader eyebrow="Overview" title="Your financial brief awaits." />
        <EmptyState
          icon={Landmark}
          title="No bank accounts connected yet"
          description="Connect via Account Aggregator, upload a CSV/PDF statement, or load our clearly labeled sample dataset for HDFC, SBI, ICICI, and Axis."
          action={<Link to="/banks" className="btn btn-primary">Connect Accounts <ArrowRight size={15} /></Link>}
        />
      </>
    );
  }

  const { kpis, monthly_series, category_breakdown, accounts_snapshot, upcoming_obligations, recent_transactions, anomalies } = data;

  return (
    <div>
      <PageHeader
        eyebrow="Overview Ledger"
        title="Financial Overview"
        subtitle="A consolidated snapshot of cashflow, liabilities, credit habits, and upcoming commitments across your connected banks."
        simulated={data.has_simulated_data}
        actions={
          <>
            <Link to="/coach" className="btn btn-secondary btn-sm">
              <Sparkles size={14} /> Ask AI Coach
            </Link>
            <Link to="/banks" className="btn btn-primary btn-sm">
              <Landmark size={14} /> Manage Banks
            </Link>
          </>
        }
      />

      <div className="grid-12">
        {/* Hero Forest Card: Credit Health Pulse */}
        <div className="col-5 card-forest" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 230 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span className="mono" style={{ fontSize: 10.5, letterSpacing: '0.1em', color: 'rgba(247,244,236,0.65)' }}>
                CREDITWISE HABIT ESTIMATE
              </span>
              <span className="tag tag-lime">{kpis.score_band}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
              <span className="serif" style={{ fontSize: 72, lineHeight: 0.95, color: '#F7F4EC' }}>
                {kpis.estimated_score || '—'}
              </span>
              <span className="mono" style={{ fontSize: 12, color: 'rgba(247,244,236,0.72)' }}>
                / 900
              </span>
            </div>
            <p style={{ marginTop: 12, fontSize: 13, color: 'rgba(247,244,236,0.74)' }}>
              Aggregate card utilisation stands at <strong style={{ color: '#C8F169' }}>{kpis.utilization_pct}%</strong> across {kpis.connected_banks_count} bank{kpis.connected_banks_count === 1 ? '' : 's'}.
            </p>
          </div>
          <div style={{ marginTop: 20, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.12)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11.5, color: 'rgba(247,244,236,0.58)' }}>Internal estimate · Not a bureau pull</span>
            <Link to="/credit-health" style={{ color: '#C8F169', fontSize: 12.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Details <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>

        {/* Right Asymmetric KPI Quartet */}
        <div className="col-7" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 20 }}>
          <div className="card">
            <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'var(--charcoal-muted)', marginBottom: 8 }}>
              LIQUID CASH
            </div>
            <div className="serif tabular" style={{ fontSize: 34, lineHeight: 1.05 }}>{formatINR(kpis.total_cash)}</div>
            <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--charcoal-mid)' }}>
              {kpis.connected_accounts_count} active account{kpis.connected_accounts_count === 1 ? '' : 's'} · {kpis.connected_banks_count} banks
            </div>
          </div>

          <div className="card">
            <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'var(--charcoal-muted)', marginBottom: 8 }}>
              MONTHLY SPENDING
            </div>
            <div className="serif tabular" style={{ fontSize: 34, lineHeight: 1.05 }}>{formatINR(kpis.monthly_spending)}</div>
            <div style={{ marginTop: 10, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 5, color: kpis.spend_delta_pct > 0 ? 'var(--risk)' : 'var(--ok)' }}>
              {kpis.spend_delta_pct > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              <span>{Math.abs(kpis.spend_delta_pct)}% vs previous month</span>
            </div>
          </div>

          <div className="card">
            <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'var(--charcoal-muted)', marginBottom: 8 }}>
              NEXT 30D OBLIGATIONS
            </div>
            <div className="serif tabular" style={{ fontSize: 34, lineHeight: 1.05 }}>{formatINR(kpis.upcoming_obligations_30d)}</div>
            <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--charcoal-mid)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <CalendarClock size={14} color="var(--forest)" />
              {kpis.upcoming_count_30d} predicted EMIs, bills &amp; subs
            </div>
          </div>

          <div className="card-sage">
            <div className="mono" style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'var(--forest-mid)', marginBottom: 8 }}>
              SAVINGS RATE
            </div>
            <div className="serif tabular" style={{ fontSize: 34, lineHeight: 1.05, color: 'var(--forest)' }}>
              {kpis.savings_rate_pct}%
            </div>
            <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--forest-mid)' }}>
              Income {formatINR(kpis.monthly_income, { compact: true })} this month
            </div>
          </div>
        </div>

        {/* Income vs Spending Chart */}
        <div className="col-8 card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
            <div>
              <span className="eyebrow" style={{ marginBottom: 6 }}>Cashflow Rhythm</span>
              <h2 style={{ fontSize: 24 }}>Income vs. Spending</h2>
            </div>
            <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--charcoal-mid)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#143126' }} /> Income
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#A8C37A' }} /> Spending
              </span>
            </div>
          </div>
          <div style={{ width: '100%', height: 270 }}>
            <ResponsiveContainer>
              <AreaChart data={monthly_series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="cwInc" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#143126" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#143126" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="cwSpd" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8AA868" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#8AA868" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4DEC8" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#6E7570', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fill: '#6E7570', fontSize: 11.5 }} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  formatter={(value) => formatINR(value)}
                  contentStyle={{
                    background: '#FFFDF8',
                    border: '1px solid #C8C0AE',
                    borderRadius: 12,
                    fontSize: 12.5,
                  }}
                />
                <Area type="monotone" dataKey="income" name="Income" stroke="#143126" strokeWidth={2.4} fill="url(#cwInc)" />
                <Area type="monotone" dataKey="spending" name="Spending" stroke="#7A9483" strokeWidth={2.2} fill="url(#cwSpd)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Allocation */}
        <div className="col-4 card">
          <span className="eyebrow" style={{ marginBottom: 6 }}>This Month</span>
          <h2 style={{ fontSize: 24, marginBottom: 18 }}>Top Categories</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            {category_breakdown.map((cat) => (
              <div key={cat.category}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 5 }}>
                  <span style={{ fontWeight: 500 }}>{cat.category}</span>
                  <span className="mono" style={{ color: 'var(--charcoal-mid)' }}>
                    {formatINR(cat.amount)} <span style={{ color: 'var(--charcoal-muted)' }}>({cat.share_pct}%)</span>
                  </span>
                </div>
                <div className="util-track" style={{ height: 6 }}>
                  <div className="util-fill" style={{ width: `${Math.min(100, cat.share_pct)}%`, background: 'var(--forest-mid)' }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Connected Accounts Strip */}
        <div className="col-7 card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div>
              <span className="eyebrow" style={{ marginBottom: 4 }}>Consolidated Vault</span>
              <h2 style={{ fontSize: 22 }}>Connected Accounts</h2>
            </div>
            <Link to="/banks" className="btn btn-ghost btn-sm">View all <ArrowRight size={14} /></Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {accounts_snapshot.map((acc) => (
              <div
                key={acc.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '11px 14px',
                  borderRadius: 12,
                  background: 'var(--ivory-soft)',
                  border: '1px solid var(--rule)',
                }}
              >
                <BankMonogram bank={acc.bank_name} size={34} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span>{acc.account_label}</span>
                    {acc.is_simulated && <span className="tag tag-amber" style={{ fontSize: 9.5, padding: '1px 7px' }}>SIM</span>}
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--charcoal-muted)' }}>
                    {acc.bank_name} · {acc.account_mask} · {acc.account_type.replace('_', ' ')}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="mono" style={{ fontWeight: 600, fontSize: 13.5 }}>{formatINR(acc.balance)}</div>
                  {acc.utilization_pct !== null && (
                    <div className="mono" style={{ fontSize: 11, color: utilizationColor(acc.utilization_pct) }}>
                      {acc.utilization_pct}% util
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming Payment Radar & Anomaly Watch */}
        <div className="col-5" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 22 }}>Due Soon</h2>
              <Link to="/payment-radar" className="btn btn-ghost btn-sm">Calendar <ArrowRight size={14} /></Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {upcoming_obligations.slice(0, 4).map((ob) => (
                <div key={ob.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottom: '1px solid var(--rule)' }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600 }}>{ob.title}</div>
                    <div className="mono" style={{ fontSize: 11, color: ob.days_until_due <= 5 ? 'var(--amber)' : 'var(--charcoal-muted)' }}>
                      {formatShortDate(ob.due_date)} · {ob.days_until_due < 0 ? 'Overdue' : `${ob.days_until_due}d left`}
                    </div>
                  </div>
                  <div className="mono" style={{ fontWeight: 600 }}>{formatINR(ob.amount)}</div>
                </div>
              ))}
            </div>
          </div>

          {anomalies.length > 0 && (
            <div className="card-ivory" style={{ borderColor: 'rgba(166, 67, 50, 0.25)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, color: 'var(--risk)' }}>
                <AlertTriangle size={16} />
                <span className="mono" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em' }}>
                  ML ANOMALY WATCH
                </span>
              </div>
              {anomalies.slice(0, 2).map((a) => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0' }}>
                  <span>
                    <strong>{a.merchant}</strong> <span style={{ color: 'var(--charcoal-muted)' }}>· {formatShortDate(a.txn_date)}</span>
                  </span>
                  <span className="mono" style={{ color: 'var(--risk)', fontWeight: 600 }}>{formatINR(a.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Ledger */}
        <div className="col-12 card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ fontSize: 22 }}>Recent Ledger Entries</h2>
            <Link to="/transactions" className="btn btn-ghost btn-sm">Full Ledger <ArrowRight size={14} /></Link>
          </div>
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Merchant</th>
                  <th>Bank</th>
                  <th>Category</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {recent_transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--charcoal-muted)' }}>{formatShortDate(t.txn_date)}</td>
                    <td style={{ fontWeight: 600 }}>
                      {t.merchant}
                      {t.is_recurring && <span className="tag tag-sage" style={{ marginLeft: 8, fontSize: 10 }}>Recurring</span>}
                    </td>
                    <td>{t.bank_name}</td>
                    <td><span className="tag tag-stone">{t.category}</span></td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600, color: t.direction === 'credit' ? 'var(--ok)' : 'var(--charcoal)' }}>
                      {t.direction === 'credit' ? '+' : '−'}{formatINR(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
