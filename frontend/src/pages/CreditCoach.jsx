import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Send, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  ErrorBanner,
  LoadingPanel,
  PageHeader,
  renderCoachMarkdown,
} from '../components/EditorialUI.jsx';

const QUICK_PROMPTS = [
  'How do I bring my credit utilisation under 30%?',
  'Which EMIs and bills are due soon?',
  'Where can I trim monthly spending?',
  'Can I safely afford a new loan EMI?',
];

export default function CreditCoach() {
  const { notify } = useAuth();
  const [recsPayload, setRecsPayload] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [recs, hist] = await Promise.all([
        apiRequest('/api/coach/recommendations'),
        apiRequest('/api/coach/history'),
      ]);
      setRecsPayload(recs);
      setMessages(hist);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const ask = async (promptText) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setSending(true);
    const optimistic = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content: text,
      engine: 'user',
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const reply = await apiRequest('/api/coach/ask', {
        method: 'POST',
        body: { message: text },
      });
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    try {
      await apiRequest('/api/coach/history', { method: 'DELETE' });
      setMessages([]);
      notify('Coach conversation cleared.');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <LoadingPanel label="Preparing personalised credit guidance…" />;

  return (
    <div>
      <PageHeader
        eyebrow="Personalised Guidance"
        title="AI Credit Coach"
        subtitle="Prioritised credit habit recommendations grounded in your actual balances, utilisation ratios, and upcoming obligations."
        simulated={recsPayload?.has_simulated_data}
        actions={
          <span className={`tag ${recsPayload?.engine_mode === 'llm' ? 'tag-lime' : 'tag-sage'}`}>
            <Sparkles size={12} />
            {recsPayload?.engine_mode === 'llm' ? 'LLM Mode Active' : 'Deterministic Rule Engine'}
          </span>
        }
      />

      <ErrorBanner message={error} onRetry={load} />

      <div className="grid-12" style={{ alignItems: 'stretch' }}>
        {/* Left: Actionable Recommendations */}
        <div className="col-5" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: 24 }}>Priority Briefings</h2>
            <span className="mono" style={{ fontSize: 11, color: 'var(--charcoal-muted)' }}>
              {recsPayload?.recommendations?.length || 0} ACTIONS
            </span>
          </div>

          {(recsPayload?.recommendations || []).map((r) => (
            <div key={r.id} className="card card-hover" style={{ padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className={`tag ${r.priority === 'high' ? 'tag-risk' : r.priority === 'medium' ? 'tag-amber' : 'tag-sage'}`}>
                  {r.priority} · {r.category}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--forest)', fontWeight: 600 }}>
                  {r.impact}
                </span>
              </div>
              <h3 style={{ fontSize: 20, marginBottom: 6 }}>{r.title}</h3>
              <p style={{ fontSize: 13, color: 'var(--charcoal-mid)', marginBottom: 12 }}>{r.summary}</p>
              <Link
                to={r.action_route}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 600, color: 'var(--forest)' }}
              >
                {r.action_label} <ArrowRight size={14} />
              </Link>
            </div>
          ))}
        </div>

        {/* Right: Conversational Coach */}
        <div className="col-7 card" style={{ display: 'flex', flexDirection: 'column', minHeight: 580, maxHeight: 740, padding: 0, overflow: 'hidden' }}>
          <div
            style={{
              padding: '16px 22px',
              borderBottom: '1px solid var(--rule)',
              background: 'var(--ivory-soft)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <strong style={{ fontSize: 15 }}>CreditWise Conversation</strong>
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--charcoal-muted)' }}>
                {recsPayload?.llm_configured
                  ? (recsPayload?.llm_opt_in ? 'Connected to configured LLM API with rule-based fallback' : 'LLM available · Opt in under Settings to enable')
                  : 'Running built-in data-driven coach (add LLM_API_KEY in backend .env to upgrade)'}
              </div>
            </div>
            {messages.length > 0 && (
              <button className="btn-ghost btn-sm" onClick={clearHistory} title="Clear chat">
                <Trash2 size={14} />
              </button>
            )}
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {messages.length === 0 ? (
              <div style={{ margin: 'auto 0', textAlign: 'center', padding: '24px 12px' }}>
                <Sparkles size={26} color="var(--forest)" style={{ marginBottom: 10 }} />
                <h3 style={{ fontSize: 24, marginBottom: 6 }}>Ask anything about your credit posture</h3>
                <p style={{ color: 'var(--charcoal-muted)', fontSize: 13.5, maxWidth: 420, margin: '0 auto 20px' }}>
                  I read your live balances, card limits, and Payment Radar — never passwords, PINs, or OTPs.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                  {QUICK_PROMPTS.map((qp) => (
                    <button key={qp} className="btn btn-secondary btn-sm" onClick={() => ask(qp)}>
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '88%',
                    padding: '13px 16px',
                    borderRadius: 16,
                    background: m.role === 'user' ? 'var(--forest)' : 'var(--ivory-soft)',
                    color: m.role === 'user' ? 'var(--ivory)' : 'var(--charcoal)',
                    border: m.role === 'user' ? 'none' : '1px solid var(--rule)',
                    fontSize: 13.5,
                    lineHeight: 1.55,
                  }}
                  className="coach-prose"
                >
                  {m.role === 'assistant' ? renderCoachMarkdown(m.content) : m.content}
                  {m.role === 'assistant' && (
                    <div className="mono" style={{ fontSize: 9.5, color: 'var(--charcoal-muted)', marginTop: 8, letterSpacing: '0.06em' }}>
                      ENGINE: {m.engine === 'llm' ? 'LLM API' : 'RULE-BASED ANALYTICS'}
                    </div>
                  )}
                </div>
              ))
            )}
            {sending && (
              <div style={{ alignSelf: 'flex-start', padding: '12px 16px', borderRadius: 16, background: 'var(--sage-wash)', fontSize: 13, color: 'var(--forest)' }}>
                Analysing your ledger…
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); ask(); }}
            style={{
              padding: 14,
              borderTop: '1px solid var(--rule)',
              background: 'var(--paper)',
              display: 'flex',
              gap: 10,
            }}
          >
            <input
              className="input"
              placeholder="Ask about card paydown, EMIs, spending cuts, or loan affordability…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={sending || !input.trim()}>
              <Send size={15} /> Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
