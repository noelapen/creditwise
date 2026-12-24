import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
} from '../components/EditorialUI.jsx';
import { formatINR, formatShortDate } from '../utils/format.js';

const TYPE_META = {
  emi: { label: 'Loan EMI', color: '#143126' },
  credit_card_bill: { label: 'Card Bill', color: '#A64332' },
  utility_bill: { label: 'Utility', color: '#7A9483' },
  subscription: { label: 'Subscription', color: '#A86C1F' },
  rent: { label: 'Rent', color: '#4E3142' },
};

export default function PaymentRadar() {
  const { notify } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDay, setSelectedDay] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    merchant: '',
    obligation_type: 'subscription',
    amount: '',
    due_date: new Date().toISOString().slice(0, 10),
    frequency: 'monthly',
    bank_name: 'HDFC',
    auto_debit: false,
  });

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/obligations');
      setItems(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const refreshML = async () => {
    setRefreshing(true);
    try {
      const res = await apiRequest('/api/obligations/refresh', { method: 'POST' });
      notify(`Pattern detection refreshed: ${res.recurring_groups} recurring groups, ${res.anomalies_flagged} anomalies flagged.`);
      await load();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const toggleStatus = async (item) => {
    const next = item.status === 'paid' ? 'upcoming' : 'paid';
    try {
      await apiRequest(`/api/obligations/${item.id}/status`, {
        method: 'PATCH',
        body: { status: next },
      });
      notify(next === 'paid' ? `Marked "${item.title}" as paid.` : `Reopened "${item.title}".`);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const removeItem = async (item) => {
    try {
      await apiRequest(`/api/obligations/${item.id}`, { method: 'DELETE' });
      notify(`Removed "${item.title}".`);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const createManual = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/obligations', {
        method: 'POST',
        body: { ...form, amount: Number(form.amount) },
      });
      notify('Obligation added to Payment Radar.');
      setAddOpen(false);
      setForm({ ...form, title: '', merchant: '', amount: '' });
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  // Calendar builder
  const monthLabel = new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const firstDayWeekday = new Date(viewMonth.year, viewMonth.month, 1).getDay();
  const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();

  const itemsByDay = useMemo(() => {
    const map = {};
    items.forEach((it) => {
      const d = new Date(it.due_date);
      if (d.getFullYear() === viewMonth.year && d.getMonth() === viewMonth.month) {
        const dayNum = d.getDate();
        if (!map[dayNum]) map[dayNum] = [];
        map[dayNum].push(it);
      }
    });
    return map;
  }, [items, viewMonth]);

  const totalPending30d = items
    .filter((i) => i.status !== 'paid' && i.days_until_due <= 30)
    .reduce((acc, i) => acc + i.amount, 0);
  const dueSoonCount = items.filter((i) => i.status === 'due_soon' || i.status === 'overdue').length;
  const visibleItems = selectedDay ? (itemsByDay[selectedDay] || []) : items;

  const shiftMonth = (delta) => {
    setSelectedDay(null);
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  if (loading) return <LoadingPanel label="Scanning recurring obligations…" />;

  return (
    <div>
      <PageHeader
        eyebrow="EMI · Bill · Subscription Calendar"
        title="Payment Radar"
        subtitle="Predicted and manual obligations plotted ahead of time so late fees and surprise debits never catch you off guard."
        simulated={items.some((i) => i.is_simulated)}
        actions={
          <>
            <button className="btn btn-secondary btn-sm" onClick={refreshML} disabled={refreshing}>
              <RefreshCw size={14} /> {refreshing ? 'Analyzing…' : 'Refresh ML Radar'}
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>
              <Plus size={14} /> Add Obligation
            </button>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={load} />

      <div className="grid-12" style={{ marginBottom: 22 }}>
        <div className="col-4 card-forest">
          <div className="mono" style={{ fontSize: 10.5, color: 'rgba(247,244,236,0.65)', letterSpacing: '0.1em' }}>
            UPCOMING (30 DAYS)
          </div>
          <div className="serif tabular" style={{ fontSize: 40, color: '#F7F4EC', marginTop: 6 }}>
            {formatINR(totalPending30d)}
          </div>
          <div style={{ fontSize: 12.5, color: '#C8F169', marginTop: 8 }}>
            {items.filter((i) => i.status !== 'paid').length} unpaid obligations tracked
          </div>
        </div>
        <div className="col-4 card">
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)', letterSpacing: '0.1em' }}>
            ATTENTION NEEDED
          </div>
          <div className="serif tabular" style={{ fontSize: 40, color: dueSoonCount > 0 ? 'var(--amber)' : 'var(--ok)', marginTop: 6 }}>
            {dueSoonCount}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--charcoal-mid)', marginTop: 8 }}>
            Due within 5 days or overdue
          </div>
        </div>
        <div className="col-4 card-sage">
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--forest-mid)', letterSpacing: '0.1em' }}>
            SETTLED THIS CYCLE
          </div>
          <div className="serif tabular" style={{ fontSize: 40, color: 'var(--forest)', marginTop: 6 }}>
            {items.filter((i) => i.status === 'paid').length}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--forest-mid)', marginTop: 8 }}>
            Read-only tracking (CreditWise never pays bills)
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Radar is quiet"
          description="Import bank statements or load sample data, then click Refresh ML Radar to predict EMIs, bills, and subscriptions."
          action={<button className="btn btn-primary" onClick={() => setAddOpen(true)}>Add manual bill</button>}
        />
      ) : (
        <div className="grid-12">
          {/* Interactive Monthly Calendar */}
          <div className="col-7 card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ fontSize: 26 }}>{monthLabel}</h2>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                  <ChevronLeft size={15} />
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => shiftMonth(1)} aria-label="Next month">
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, marginBottom: 8 }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="mono" style={{ textAlign: 'center', fontSize: 10.5, color: 'var(--charcoal-muted)', paddingBottom: 6 }}>
                  {d}
                </div>
              ))}
              {Array.from({ length: firstDayWeekday }).map((_, i) => <div key={`empty-${i}`} />)}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const dayItems = itemsByDay[dayNum] || [];
                const isSelected = selectedDay === dayNum;
                const now = new Date();
                const isToday = now.getFullYear() === viewMonth.year && now.getMonth() === viewMonth.month && now.getDate() === dayNum;

                return (
                  <button
                    key={dayNum}
                    onClick={() => setSelectedDay(isSelected ? null : dayNum)}
                    style={{
                      minHeight: 62,
                      padding: 8,
                      borderRadius: 12,
                      border: isSelected ? '1.5px solid var(--forest)' : isToday ? '1.5px solid var(--lime-deep)' : '1px solid var(--rule)',
                      background: isSelected ? 'var(--sage-wash)' : dayItems.length > 0 ? 'var(--paper)' : 'var(--ivory-soft)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      cursor: 'pointer',
                    }}
                  >
                    <span className="mono" style={{ fontSize: 11.5, fontWeight: isToday || isSelected ? 700 : 500, color: 'var(--charcoal)' }}>
                      {dayNum}
                    </span>
                    {dayItems.length > 0 && (
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {dayItems.slice(0, 4).map((it) => (
                          <span
                            key={it.id}
                            title={`${it.title}: ${formatINR(it.amount)}`}
                            style={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              background: it.status === 'paid' ? 'var(--sage-light)' : (TYPE_META[it.obligation_type]?.color || '#143126'),
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--rule)', fontSize: 11.5, color: 'var(--charcoal-muted)' }}>
              {Object.entries(TYPE_META).map(([key, meta]) => (
                <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color }} />
                  {meta.label}
                </span>
              ))}
            </div>
          </div>

          {/* Obligation List */}
          <div className="col-5 card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ fontSize: 22 }}>
                {selectedDay ? `Due on ${selectedDay} ${monthLabel.split(' ')[0]}` : 'All Obligations'}
              </h2>
              {selectedDay && (
                <button className="btn-ghost btn-sm" onClick={() => setSelectedDay(null)}>Show all</button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 490, overflowY: 'auto' }}>
              {visibleItems.length === 0 ? (
                <p style={{ color: 'var(--charcoal-muted)', fontSize: 13.5, padding: '20px 0' }}>
                  No obligations scheduled on this date.
                </p>
              ) : (
                visibleItems.map((it) => (
                  <div
                    key={it.id}
                    style={{
                      padding: 13,
                      borderRadius: 12,
                      background: it.status === 'paid' ? 'var(--ivory-soft)' : 'var(--paper)',
                      border: '1px solid var(--rule)',
                      opacity: it.status === 'paid' ? 0.68 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 13.5, textDecoration: it.status === 'paid' ? 'line-through' : 'none' }}>
                          {it.title}
                        </div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--charcoal-muted)', marginTop: 2 }}>
                          {formatShortDate(it.due_date)} · {it.bank_name || 'Account'} · {Math.round(it.confidence_score * 100)}% conf.
                        </div>
                      </div>
                      <div className="mono" style={{ fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap' }}>
                        {formatINR(it.amount)}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          className={`tag ${
                            it.status === 'paid'
                              ? 'tag-ok'
                              : it.status === 'overdue'
                              ? 'tag-risk'
                              : it.status === 'due_soon'
                              ? 'tag-amber'
                              : 'tag-sage'
                          }`}
                          style={{ fontSize: 10 }}
                        >
                          {it.status.replace('_', ' ')}
                        </span>
                        {it.auto_debit && <span className="tag tag-stone" style={{ fontSize: 10 }}>Auto-debit</span>}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => toggleStatus(it)} style={{ padding: '4px 10px', fontSize: 11.5 }}>
                          <CheckCircle2 size={13} /> {it.status === 'paid' ? 'Reopen' : 'Mark paid'}
                        </button>
                        <button className="btn-ghost btn-sm" onClick={() => removeItem(it)} style={{ padding: 5, color: 'var(--risk)' }} title="Delete">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Obligation Modal */}
      {addOpen && (
        <div className="modal-backdrop" onClick={() => setAddOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <h2 style={{ fontSize: 26 }}>Track a new obligation</h2>
              <button className="btn-ghost" onClick={() => setAddOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={createManual} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label>Title</label>
                <input className="input" required placeholder="Term Life Insurance Premium" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="field">
                <label>Merchant / Biller</label>
                <input className="input" required placeholder="HDFC Life" value={form.merchant} onChange={(e) => setForm({ ...form, merchant: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="field">
                  <label>Type</label>
                  <select className="select" value={form.obligation_type} onChange={(e) => setForm({ ...form, obligation_type: e.target.value })}>
                    <option value="emi">Loan EMI</option>
                    <option value="credit_card_bill">Credit Card Bill</option>
                    <option value="utility_bill">Utility Bill</option>
                    <option value="subscription">Subscription</option>
                    <option value="rent">Rent</option>
                  </select>
                </div>
                <div className="field">
                  <label>Amount (₹)</label>
                  <input className="input" type="number" min="1" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="field">
                  <label>Due date</label>
                  <input className="input" type="date" required value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>Bank</label>
                  <select className="select" value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })}>
                    <option value="HDFC">HDFC</option>
                    <option value="SBI">SBI</option>
                    <option value="ICICI">ICICI</option>
                    <option value="Axis">Axis</option>
                  </select>
                </div>
              </div>
              <label style={{ display: 'flex', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={form.auto_debit} onChange={(e) => setForm({ ...form, auto_debit: e.target.checked })} />
                <span>Auto-debit enabled on bank account</span>
              </label>
              <button className="btn btn-primary btn-lg" type="submit" style={{ marginTop: 6 }}>Save to Radar</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
