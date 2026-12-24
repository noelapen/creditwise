import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  Repeat,
  Search,
} from 'lucide-react';
import { apiRequest, downloadFile } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  BankMonogram,
  EmptyState,
  ErrorBanner,
  LoadingPanel,
  PageHeader,
} from '../components/EditorialUI.jsx';
import UploadStatementModal from '../components/UploadStatementModal.jsx';
import { CATEGORIES, formatDate, formatINR } from '../utils/format.js';

export default function Transactions() {
  const { notify } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [bank, setBank] = useState('ALL');
  const [category, setCategory] = useState('ALL');
  const [direction, setDirection] = useState('ALL');
  const [recurringOnly, setRecurringOnly] = useState(false);
  const [anomaliesOnly, setAnomaliesOnly] = useState(false);
  const [sort, setSort] = useState('date_desc');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        page_size: '20',
        sort,
      });
      if (search.trim()) qs.set('search', search.trim());
      if (bank !== 'ALL') qs.set('bank', bank);
      if (category !== 'ALL') qs.set('category', category);
      if (direction !== 'ALL') qs.set('direction', direction);
      if (recurringOnly) qs.set('recurring_only', 'true');
      if (anomaliesOnly) qs.set('anomalies_only', 'true');

      const res = await apiRequest(`/api/transactions?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, sort, search, bank, category, direction, recurringOnly, anomaliesOnly]);

  useEffect(() => {
    const timer = setTimeout(load, 180);
    return () => clearTimeout(timer);
  }, [load]);

  const handleCategoryChange = async (txnId, newCategory) => {
    try {
      await apiRequest(`/api/transactions/${txnId}`, {
        method: 'PATCH',
        body: { category: newCategory },
      });
      notify(`Recategorised to ${newCategory}.`);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleExport = async () => {
    try {
      await downloadFile('/api/transactions/export', 'creditwise-transactions.csv');
      notify('Exported transactions CSV.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const summary = data?.summary || { total_debits: 0, total_credits: 0, net_flow: 0, banks: [], categories: [] };
  const hasSimulated = data?.items?.some((t) => t.is_simulated);

  return (
    <div>
      <PageHeader
        eyebrow="Normalized Ledger"
        title="Transactions"
        subtitle="Search, filter, inspect ML anomaly flags, and recategorise transactions normalized across HDFC, SBI, ICICI, and Axis."
        simulated={hasSimulated}
        actions={
          <>
            <button className="btn btn-secondary btn-sm" onClick={handleExport}>
              <Download size={14} /> Export CSV
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setUploadOpen(true)}>
              <FileUp size={14} /> Upload Statement
            </button>
          </>
        }
      />

      {/* Filter Summary Bar */}
      <div className="grid-12" style={{ marginBottom: 20 }}>
        <div className="col-4 card-ivory" style={{ padding: 18 }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)' }}>MATCHED INFLOWS</div>
          <div className="serif tabular" style={{ fontSize: 28, color: 'var(--ok)', marginTop: 4 }}>
            {formatINR(summary.total_credits)}
          </div>
        </div>
        <div className="col-4 card-ivory" style={{ padding: 18 }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)' }}>MATCHED OUTFLOWS</div>
          <div className="serif tabular" style={{ fontSize: 28, marginTop: 4 }}>
            {formatINR(summary.total_debits)}
          </div>
        </div>
        <div className="col-4 card-ivory" style={{ padding: 18 }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)' }}>NET CASHFLOW</div>
          <div className="serif tabular" style={{ fontSize: 28, color: summary.net_flow >= 0 ? 'var(--ok)' : 'var(--risk)', marginTop: 4 }}>
            {summary.net_flow >= 0 ? '+' : ''}{formatINR(summary.net_flow)}
          </div>
        </div>
      </div>

      {/* Filters Card */}
      <div className="card" style={{ padding: 18, marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <div style={{ position: 'relative', gridColumn: 'span 2', minWidth: 200 }}>
            <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--charcoal-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              placeholder="Search merchant, narration, bank…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <select className="select" value={bank} onChange={(e) => { setBank(e.target.value); setPage(1); }}>
            <option value="ALL">All Banks</option>
            {(summary.banks.length ? summary.banks : ['HDFC', 'SBI', 'ICICI', 'Axis']).map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
          <select className="select" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="select" value={direction} onChange={(e) => { setDirection(e.target.value); setPage(1); }}>
            <option value="ALL">All Types</option>
            <option value="debit">Debits (Spend)</option>
            <option value="credit">Credits (Income)</option>
          </select>
          <select className="select" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="amount_desc">Largest amount</option>
            <option value="amount_asc">Smallest amount</option>
          </select>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12, alignItems: 'center' }}>
          <button
            className={`btn btn-sm ${recurringOnly ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => { setRecurringOnly(!recurringOnly); setPage(1); }}
          >
            <Repeat size={13} /> Recurring only
          </button>
          <button
            className={`btn btn-sm ${anomaliesOnly ? 'btn-danger' : 'btn-secondary'}`}
            onClick={() => { setAnomaliesOnly(!anomaliesOnly); setPage(1); }}
          >
            <AlertTriangle size={13} /> ML anomalies
          </button>
          <span className="mono" style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--charcoal-muted)' }}>
            {data?.total || 0} entries
          </span>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading && !data ? (
        <LoadingPanel label="Loading ledger…" />
      ) : data?.items?.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching transactions"
          description="Try broadening your filters or upload a fresh bank statement."
          action={<button className="btn btn-secondary" onClick={() => { setSearch(''); setBank('ALL'); setCategory('ALL'); setDirection('ALL'); setRecurringOnly(false); setAnomaliesOnly(false); }}>Reset filters</button>}
        />
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Merchant &amp; Narration</th>
                  <th>Bank</th>
                  <th>Category</th>
                  <th>Signals</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.id}>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--charcoal-muted)', whiteSpace: 'nowrap' }}>
                      {formatDate(t.txn_date)}
                    </td>
                    <td style={{ maxWidth: 320 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5 }}>{t.normalized_merchant}</div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.description}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                        <BankMonogram bank={t.bank_name} size={24} />
                        <span style={{ fontSize: 13 }}>{t.bank_name}</span>
                      </div>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ padding: '5px 8px', fontSize: 12, minWidth: 138 }}
                        value={t.category}
                        onChange={(e) => handleCategoryChange(t.id, e.target.value)}
                        aria-label={`Category for ${t.normalized_merchant}`}
                      >
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {t.is_recurring && <span className="tag tag-sage" style={{ fontSize: 10 }}>Recurring</span>}
                        {t.anomaly_score >= 0.72 && (
                          <span className="tag tag-risk" style={{ fontSize: 10 }} title={`IsolationForest score: ${t.anomaly_score}`}>
                            Unusual
                          </span>
                        )}
                        {t.is_simulated && <span className="tag tag-amber" style={{ fontSize: 10 }}>SIM</span>}
                      </div>
                    </td>
                    <td
                      className="mono"
                      style={{
                        textAlign: 'right',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        color: t.direction === 'credit' ? 'var(--ok)' : 'var(--charcoal)',
                      }}
                    >
                      {t.direction === 'credit' ? '+' : '−'}{formatINR(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 18px',
              borderTop: '1px solid var(--rule)',
              background: 'var(--ivory-soft)',
            }}
          >
            <span className="mono" style={{ fontSize: 12, color: 'var(--charcoal-muted)' }}>
              Page {data.page} of {data.total_pages}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                className="btn btn-secondary btn-sm"
                disabled={page >= data.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      <UploadStatementModal open={uploadOpen} onClose={() => setUploadOpen(false)} onUploaded={load} />
    </div>
  );
}
