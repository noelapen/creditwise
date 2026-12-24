import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bookmark, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBanner, PageHeader } from '../components/EditorialUI.jsx';
import { formatINR } from '../utils/format.js';

const SCENARIO_TABS = [
  { id: 'card_payoff', label: 'Card Payoff' },
  { id: 'new_emi', label: 'New Loan EMI' },
  { id: 'extra_emi', label: 'Extra EMI Prepay' },
  { id: 'spending_cut', label: 'Spending Cut' },
  { id: 'income_change', label: 'Income Change' },
];

const DEFAULT_PARAMS = {
  card_payoff: { lump_sum_payment: 35000, monthly_extra_payment: 6000, avg_card_apr: 40 },
  new_emi: { loan_amount: 500000, interest_rate_apr: 11.2, tenure_months: 36 },
  extra_emi: { extra_monthly_amount: 8000, loan_apr: 9.0 },
  spending_cut: { reduction_pct: 15, apply_savings_to_cards: true },
  income_change: { monthly_income_delta: 25000 },
};

export default function WhatIfSimulator() {
  const { notify } = useAuth();
  const [searchParams] = useSearchParams();
  const initialPreset = searchParams.get('preset');
  const [type, setType] = useState(
    SCENARIO_TABS.some((t) => t.id === initialPreset) ? initialPreset : 'card_payoff'
  );
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const runSim = useCallback(async (scenarioType, scenarioParams) => {
    setError('');
    try {
      const res = await apiRequest('/api/simulator/run', {
        method: 'POST',
        body: { scenario_type: scenarioType, params: scenarioParams, save: false },
      });
      setResult(res);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  const loadSaved = async () => {
    try {
      const list = await apiRequest('/api/simulator/scenarios');
      setSaved(list);
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    loadSaved();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      runSim(type, params[type]);
    }, 160);
    return () => clearTimeout(timer);
  }, [type, params, runSim]);

  const updateField = (key, val) => {
    setParams((prev) => ({
      ...prev,
      [type]: { ...prev[type], [key]: val },
    }));
  };

  const saveScenario = async () => {
    setSaving(true);
    try {
      await apiRequest('/api/simulator/run', {
        method: 'POST',
        body: {
          scenario_type: type,
          params: params[type],
          name: result?.headline,
          save: true,
        },
      });
      notify('Scenario saved for comparison.');
      loadSaved();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteScenario = async (id) => {
    try {
      await apiRequest(`/api/simulator/scenarios/${id}`, { method: 'DELETE' });
      setSaved((prev) => prev.filter((s) => s.id !== id));
      notify('Scenario deleted.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const cur = params[type];
  const chartKeys = result?.projection_curve?.[0]
    ? Object.keys(result.projection_curve[0]).filter((k) => k !== 'month' && k !== 'remaining_balance')
    : [];

  return (
    <div>
      <PageHeader
        eyebrow="Decision Rehearsal"
        title="What-If Simulator"
        subtitle="Model financial moves against your actual balances, income, and EMIs before committing a rupee."
        simulated={result?.has_simulated_data}
        actions={
          <button className="btn btn-primary btn-sm" onClick={saveScenario} disabled={saving || !result}>
            <Bookmark size={14} /> {saving ? 'Saving…' : 'Save Scenario'}
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => runSim(type, params[type])} />

      {/* Scenario Selector Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 22 }}>
        {SCENARIO_TABS.map((t) => (
          <button
            key={t.id}
            className={`btn btn-sm ${type === t.id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setType(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid-12">
        {/* Controls */}
        <div className="col-5 card" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <span className="eyebrow" style={{ marginBottom: 6 }}>Scenario Inputs</span>
            <h2 style={{ fontSize: 24 }}>{SCENARIO_TABS.find((t) => t.id === type)?.label}</h2>
          </div>

          {type === 'card_payoff' && (
            <>
              <SliderField
                label="Lump-sum paydown"
                value={cur.lump_sum_payment}
                min={0}
                max={150000}
                step={2500}
                display={formatINR(cur.lump_sum_payment)}
                onChange={(v) => updateField('lump_sum_payment', v)}
              />
              <SliderField
                label="Extra monthly payment"
                value={cur.monthly_extra_payment}
                min={0}
                max={30000}
                step={1000}
                display={formatINR(cur.monthly_extra_payment)}
                onChange={(v) => updateField('monthly_extra_payment', v)}
              />
              <SliderField
                label="Average card APR"
                value={cur.avg_card_apr}
                min={18}
                max={48}
                step={1}
                display={`${cur.avg_card_apr}%`}
                onChange={(v) => updateField('avg_card_apr', v)}
              />
            </>
          )}

          {type === 'new_emi' && (
            <>
              <SliderField
                label="Loan principal"
                value={cur.loan_amount}
                min={50000}
                max={3500000}
                step={25000}
                display={formatINR(cur.loan_amount)}
                onChange={(v) => updateField('loan_amount', v)}
              />
              <SliderField
                label="Interest rate (APR)"
                value={cur.interest_rate_apr}
                min={7}
                max={22}
                step={0.2}
                display={`${Number(cur.interest_rate_apr).toFixed(1)}%`}
                onChange={(v) => updateField('interest_rate_apr', v)}
              />
              <SliderField
                label="Tenure (months)"
                value={cur.tenure_months}
                min={6}
                max={120}
                step={6}
                display={`${cur.tenure_months} mo`}
                onChange={(v) => updateField('tenure_months', v)}
              />
            </>
          )}

          {type === 'extra_emi' && (
            <>
              <SliderField
                label="Extra monthly prepayment"
                value={cur.extra_monthly_amount}
                min={1000}
                max={50000}
                step={1000}
                display={formatINR(cur.extra_monthly_amount)}
                onChange={(v) => updateField('extra_monthly_amount', v)}
              />
              <SliderField
                label="Loan APR"
                value={cur.loan_apr}
                min={7}
                max={16}
                step={0.25}
                display={`${Number(cur.loan_apr).toFixed(2)}%`}
                onChange={(v) => updateField('loan_apr', v)}
              />
            </>
          )}

          {type === 'spending_cut' && (
            <>
              <SliderField
                label="Spending reduction"
                value={cur.reduction_pct}
                min={5}
                max={40}
                step={1}
                display={`${cur.reduction_pct}%`}
                onChange={(v) => updateField('reduction_pct', v)}
              />
              <label style={{ display: 'flex', gap: 10, fontSize: 13.5, cursor: 'pointer', marginTop: 4 }}>
                <input
                  type="checkbox"
                  checked={cur.apply_savings_to_cards}
                  onChange={(e) => updateField('apply_savings_to_cards', e.target.checked)}
                />
                <span>Redirect freed cashflow to pay down credit card balances</span>
              </label>
            </>
          )}

          {type === 'income_change' && (
            <SliderField
              label="Monthly income change"
              value={cur.monthly_income_delta}
              min={-60000}
              max={120000}
              step={5000}
              display={`${cur.monthly_income_delta >= 0 ? '+' : ''}${formatINR(cur.monthly_income_delta)}`}
              onChange={(v) => updateField('monthly_income_delta', v)}
            />
          )}

          {result?.narrative && (
            <div className="card-sage" style={{ padding: 14, marginTop: 6 }}>
              <div className="mono" style={{ fontSize: 10, color: 'var(--forest-mid)', marginBottom: 6 }}>
                IMPACT SUMMARY
              </div>
              <ul style={{ margin: 0, paddingLeft: 16, fontSize: 13, color: 'var(--charcoal)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                {result.narrative.map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </div>
          )}
        </div>

        {/* Results */}
        <div className="col-7" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {result && (
            <>
              <div className="card-forest">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                  <span className="mono" style={{ fontSize: 10.5, letterSpacing: '0.1em', color: 'rgba(247,244,236,0.65)' }}>
                    PROJECTED OUTCOME
                  </span>
                  <span className={`tag ${result.verdict === 'positive' ? 'tag-lime' : result.verdict === 'caution' ? 'tag-amber' : 'tag-risk'}`}>
                    {result.verdict.toUpperCase()}
                  </span>
                </div>
                <h2 className="serif" style={{ fontSize: 'clamp(1.45rem, 2.5vw, 2rem)', color: '#F7F4EC', marginBottom: 20 }}>
                  {result.headline}
                </h2>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 12 }}>
                  <DeltaTile
                    label="EST. SCORE"
                    before={result.baseline.estimated_score}
                    after={result.projected.estimated_score}
                    delta={`${result.projected.score_delta >= 0 ? '+' : ''}${result.projected.score_delta} pts`}
                  />
                  <DeltaTile
                    label="UTILISATION"
                    before={`${result.baseline.utilization_pct}%`}
                    after={`${result.projected.utilization_pct}%`}
                  />
                  <DeltaTile
                    label="DTI RATIO"
                    before={`${result.baseline.dti_pct}%`}
                    after={`${result.projected.dti_pct}%`}
                  />
                  <DeltaTile
                    label="MONTHLY SURPLUS"
                    before={formatINR(result.baseline.monthly_surplus, { compact: true })}
                    after={formatINR(result.projected.monthly_surplus, { compact: true })}
                  />
                </div>
              </div>

              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
                  <h3 style={{ fontSize: 22 }}>12-Month Trajectory</h3>
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--charcoal-muted)' }}>
                    {chartKeys.map((k, idx) => (
                      <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: idx === 0 ? '#7A9483' : '#143126' }} />
                        {k.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer>
                    <LineChart data={result.projection_curve}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E4DEC8" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: '#6E7570', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} tick={{ fill: '#6E7570', fontSize: 11.5 }} axisLine={false} tickLine={false} width={58} />
                      <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ background: '#FFFDF8', border: '1px solid #C8C0AE', borderRadius: 12, fontSize: 12.5 }} />
                      {chartKeys.map((k, idx) => (
                        <Line
                          key={k}
                          type="monotone"
                          dataKey={k}
                          stroke={idx === 0 ? '#7A9483' : '#143126'}
                          strokeWidth={idx === 0 ? 2 : 2.8}
                          strokeDasharray={idx === 0 ? '5 4' : undefined}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Saved Scenarios */}
        {saved.length > 0 && (
          <div className="col-12 card">
            <h2 style={{ fontSize: 22, marginBottom: 14 }}>Saved Scenarios</h2>
            <div className="grid-12">
              {saved.map((s) => (
                <div key={s.id} className="col-4 card-ivory" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <span className="tag tag-sage" style={{ fontSize: 10 }}>{s.scenario_type.replace('_', ' ')}</span>
                    <button className="btn-ghost btn-sm" onClick={() => deleteScenario(s.id)} style={{ padding: 4, color: 'var(--risk)' }}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13.5, marginTop: 8, marginBottom: 6 }}>{s.name}</div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--charcoal-mid)' }}>
                    Score {s.results?.baseline?.estimated_score} → {s.results?.projected?.estimated_score} · Util {s.results?.projected?.utilization_pct}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SliderField({ label, value, min, max, step, display, onChange }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--charcoal-mid)' }}>{label}</label>
        <span className="mono" style={{ fontSize: 14, fontWeight: 700, color: 'var(--forest)' }}>{display}</span>
      </div>
      <input
        type="range"
        className="editorial-range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function DeltaTile({ label, before, after, delta }) {
  return (
    <div style={{ padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.06)' }}>
      <div className="mono" style={{ fontSize: 10, color: 'rgba(247,244,236,0.58)' }}>{label}</div>
      <div className="serif tabular" style={{ fontSize: 24, color: '#F7F4EC', marginTop: 2 }}>{after}</div>
      <div className="mono" style={{ fontSize: 11, color: '#C8F169' }}>
        was {before}{delta ? ` (${delta})` : ''}
      </div>
    </div>
  );
}
