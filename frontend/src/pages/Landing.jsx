import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  Chrome,
  FileSpreadsheet,
  FlaskConical,
  Landmark,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AuthModal from '../components/AuthModal.jsx';
import { BankMonogram } from '../components/EditorialUI.jsx';

export default function Landing() {
  const { isAuthenticated, enterDemo } = useAuth();
  const navigate = useNavigate();
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('register');
  const [demoLoading, setDemoLoading] = useState(false);

  const openAuth = (mode) => {
    setAuthMode(mode);
    setAuthOpen(true);
  };

  const launchDemo = async () => {
    setDemoLoading(true);
    try {
      await enterDemo();
      navigate('/overview');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--ivory)' }}>
      {/* Editorial Navigation */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 30,
          background: 'rgba(247, 244, 236, 0.9)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--rule)',
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: '0 auto',
            padding: '16px 32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="brand-glyph">C</span>
            <span className="brand-word" style={{ color: 'var(--forest)' }}>CreditWise</span>
            <span className="mono" style={{ fontSize: 10, color: 'var(--charcoal-muted)', letterSpacing: '0.08em', marginLeft: 4 }}>
              EST. 2026
            </span>
          </div>

          <nav style={{ display: 'flex', alignItems: 'center', gap: 22 }} className="landing-nav-links">
            <a href="#platform" style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--charcoal-mid)' }}>Platform</a>
            <a href="#integrations" style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--charcoal-mid)' }}>Integrations</a>
            <a href="#extension" style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--charcoal-mid)' }}>Extension</a>
            <a href="#security" style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--charcoal-mid)' }}>Security</a>
          </nav>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {isAuthenticated ? (
              <button className="btn btn-primary" onClick={() => navigate('/overview')}>
                Open Dashboard <ArrowRight size={15} />
              </button>
            ) : (
              <>
                <button className="btn btn-ghost" onClick={() => openAuth('login')}>Sign in</button>
                <button className="btn btn-primary" onClick={() => openAuth('register')}>
                  Get started
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Asymmetric Editorial Hero */}
      <section style={{ maxWidth: 1280, margin: '0 auto', padding: '72px 32px 64px' }}>
        <div className="grid-12" style={{ alignItems: 'center', gap: 36 }}>
          <div className="col-7">
            <span className="eyebrow" style={{ marginBottom: 18 }}>
              Universal Personal Credit Intelligence
            </span>
            <h1
              style={{
                fontSize: 'clamp(3.1rem, 6.2vw, 5.4rem)',
                lineHeight: 0.96,
                letterSpacing: '-0.035em',
                marginBottom: 24,
              }}
            >
              Calm clarity over <em style={{ fontStyle: 'italic', color: 'var(--forest-mid)' }}>every rupee</em> you owe &amp; spend.
            </h1>
            <p
              style={{
                fontSize: 17,
                lineHeight: 1.6,
                color: 'var(--charcoal-mid)',
                maxWidth: 560,
                marginBottom: 34,
              }}
            >
              CreditWise unifies your HDFC, SBI, ICICI, and Axis accounts into a quiet editorial ledger. Track obligations before they surprise you, understand utilisation in plain language, and rehearse decisions with a real financial simulator.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 26 }}>
              <button className="btn btn-primary btn-lg" onClick={launchDemo} disabled={demoLoading}>
                <Sparkles size={17} />
                {demoLoading ? 'Preparing demo ledger…' : 'Launch Interactive Demo'}
              </button>
              <a href="#extension" className="btn btn-secondary btn-lg">
                <Chrome size={17} />
                Install Chrome Extension
              </a>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, color: 'var(--charcoal-muted)', fontSize: 12.5 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={15} color="var(--forest-mid)" /> Read-only consent model
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Lock size={15} color="var(--forest-mid)" /> Never asks for bank passwords or OTPs
              </span>
            </div>
          </div>

          {/* Editorial Live Snapshot Card */}
          <div className="col-5">
            <div className="card-forest" style={{ padding: 30, position: 'relative' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
                <span className="mono" style={{ fontSize: 10.5, letterSpacing: '0.12em', color: 'rgba(247,244,236,0.62)' }}>
                  LIVE PREVIEW · SIMULATED LEDGER
                </span>
                <span className="tag tag-lime">30% Target</span>
              </div>

              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 12.5, color: 'rgba(247,244,236,0.68)', marginBottom: 4 }}>
                  CreditWise Habit Estimate
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
                  <span className="serif" style={{ fontSize: 64, lineHeight: 1, color: '#F7F4EC' }}>
                    764
                  </span>
                  <span className="mono" style={{ fontSize: 12, color: '#C8F169' }}>
                    STRONG · 29.9% UTIL
                  </span>
                </div>
              </div>

              <div
                style={{
                  borderTop: '1px solid rgba(247,244,236,0.14)',
                  paddingTop: 18,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                {[
                  { bank: 'HDFC', label: 'Regalia Gold ••7712', util: 43.2, amt: '₹86,400' },
                  { bank: 'ICICI', label: 'Amazon Pay ••3304', util: 19.3, amt: '₹28,900' },
                  { bank: 'Axis', label: 'Atlas Travel ••6091', util: 19.5, amt: '₹19,500' },
                ].map((c) => (
                  <div key={c.label} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <BankMonogram bank={c.bank} size={32} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                        <span style={{ color: '#F7F4EC', fontWeight: 500 }}>{c.label}</span>
                        <span className="mono" style={{ color: 'rgba(247,244,236,0.75)' }}>{c.amt}</span>
                      </div>
                      <div style={{ height: 5, borderRadius: 99, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${c.util}%`,
                            height: '100%',
                            background: c.util > 35 ? '#E3B06B' : '#C8F169',
                            borderRadius: 99,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  marginTop: 22,
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'rgba(200,241,105,0.1)',
                  border: '1px solid rgba(200,241,105,0.2)',
                  fontSize: 12.5,
                  color: '#EAF3EC',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>Next 30d EMIs &amp; bills detected</span>
                <strong className="mono" style={{ color: '#C8F169' }}>₹84,590</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Sample Banks Ticker */}
      <section style={{ borderTop: '1px solid var(--rule)', borderBottom: '1px solid var(--rule)', background: 'var(--ivory-soft)' }}>
        <div
          style={{
            maxWidth: 1280,
            margin: '0 auto',
            padding: '22px 32px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 20,
          }}
        >
          <span className="mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: 'var(--charcoal-muted)' }}>
            SAMPLE FORMATS &amp; CONTEXTUAL SUPPORT
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28, alignItems: 'center' }}>
            {['HDFC Bank', 'State Bank of India', 'ICICI Bank', 'Axis Bank'].map((b) => (
              <span key={b} className="serif" style={{ fontSize: 20, color: 'var(--forest)' }}>
                {b}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Platform Pillars */}
      <section id="platform" style={{ maxWidth: 1280, margin: '0 auto', padding: '88px 32px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, marginBottom: 42 }}>
          <div style={{ maxWidth: 640 }}>
            <span className="eyebrow" style={{ marginBottom: 12 }}>Editorial Intelligence</span>
            <h2 style={{ fontSize: 'clamp(2.2rem, 4.2vw, 3.6rem)', lineHeight: 1.04 }}>
              Built like a private financial brief, not a noisy dashboard.
            </h2>
          </div>
          <p style={{ maxWidth: 380, color: 'var(--charcoal-mid)' }}>
            Every number traces back to your normalized transaction ledger — powered by Pandas and Scikit-learn, with transparent formulas and zero black-box hype.
          </p>
        </div>

        <div className="grid-12">
          <div className="col-4 card card-hover">
            <CalendarClock size={22} color="var(--forest)" style={{ marginBottom: 18 }} />
            <h3 style={{ fontSize: 26, marginBottom: 10 }}>Payment Radar</h3>
            <p style={{ color: 'var(--charcoal-mid)' }}>
              Automatically detects recurring EMIs, card bills, utilities, and subscriptions with confidence scores and plots them on an interactive monthly calendar.
            </p>
          </div>
          <div className="col-4 card-sage">
            <Sparkles size={22} color="var(--forest)" style={{ marginBottom: 18 }} />
            <h3 style={{ fontSize: 26, marginBottom: 10 }}>AI Credit Coach</h3>
            <p style={{ color: 'var(--charcoal-mid)' }}>
              Pairs live utilisation math with clear, prioritised action plans. Connects to an OpenAI-compatible LLM when you opt in, or runs our deterministic rule-based coach locally.
            </p>
          </div>
          <div className="col-4 card card-hover">
            <SlidersHorizontal size={22} color="var(--forest)" style={{ marginBottom: 18 }} />
            <h3 style={{ fontSize: 26, marginBottom: 10 }}>What-If Simulator</h3>
            <p style={{ color: 'var(--charcoal-mid)' }}>
              Test a new car EMI, lump-sum card paydown, extra prepayment, or 15% spending cut and inspect your projected cashflow, utilisation, and DTI side-by-side.
            </p>
          </div>
        </div>
      </section>

      {/* Three Data Integration Methods */}
      <section id="integrations" style={{ background: 'var(--paper)', borderTop: '1px solid var(--rule)', borderBottom: '1px solid var(--rule)' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '88px 32px' }}>
          <span className="eyebrow" style={{ marginBottom: 12 }}>Three Safe Ways to Connect</span>
          <h2 style={{ fontSize: 'clamp(2rem, 3.8vw, 3.2rem)', marginBottom: 38, maxWidth: 720 }}>
            Choose your comfort level — from instant demo to authorised aggregation.
          </h2>

          <div className="grid-12">
            {[
              {
                num: '01',
                icon: Landmark,
                title: 'Account Aggregator',
                desc: 'Consent-driven, purpose-bound, time-limited handle flow designed for Sahamati/AA ecosystems. Revoke access anytime with one click.',
                tag: 'Sandbox Ready',
              },
              {
                num: '02',
                icon: FileSpreadsheet,
                title: 'PDF / CSV Statements',
                desc: 'Drop statements from HDFC, SBI, ICICI, or Axis. Pandas normalizes dates, merchants, and categories, then immediately discards the raw file.',
                tag: 'Zero Live Links',
              },
              {
                num: '03',
                icon: FlaskConical,
                title: 'Simulated Demo Data',
                desc: 'Explore 6 months of realistic transactions, EMIs, and cards across four sample banks. Clearly badged throughout the web app and extension.',
                tag: 'Instant Explore',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.num} className="col-4 card-ivory" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="serif" style={{ fontSize: 32, color: 'var(--sage)' }}>{item.num}</span>
                    <span className="tag tag-sage">{item.tag}</span>
                  </div>
                  <Icon size={20} color="var(--forest)" />
                  <h3 style={{ fontSize: 24 }}>{item.title}</h3>
                  <p style={{ color: 'var(--charcoal-mid)', fontSize: 14 }}>{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Chrome Extension Section */}
      <section id="extension" style={{ maxWidth: 1280, margin: '0 auto', padding: '88px 32px' }}>
        <div className="grid-12" style={{ alignItems: 'center', gap: 32 }}>
          <div className="col-6">
            <span className="eyebrow" style={{ marginBottom: 12 }}>Chrome Extension · Manifest V3</span>
            <h2 style={{ fontSize: 'clamp(2.1rem, 3.8vw, 3.3rem)', lineHeight: 1.05, marginBottom: 18 }}>
              Credit awareness right beside your bank tabs.
            </h2>
            <p style={{ color: 'var(--charcoal-mid)', fontSize: 15.5, marginBottom: 24 }}>
              Our Manifest V3 extension shares the exact same FastAPI backend as the website. Get live utilisation alerts, upcoming EMI badges, and a minimal, non-intrusive contextual companion on HDFC, SBI, ICICI, and Axis websites — without ever scraping pages or touching credentials.
            </p>
            <div className="card-ivory" style={{ padding: 20 }}>
              <div className="mono" style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--forest)', marginBottom: 10 }}>
                LOAD LOCALLY IN 30 SECONDS
              </div>
              <ol style={{ margin: 0, paddingLeft: 18, color: 'var(--charcoal-mid)', fontSize: 13.5, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>Open <code className="mono">chrome://extensions</code> in Chrome.</li>
                <li>Enable <strong>Developer mode</strong> in the top-right corner.</li>
                <li>Click <strong>Load unpacked</strong> and select the <code className="mono">extension/</code> folder.</li>
                <li>Click the CreditWise icon to sign in or tap <strong>Demo Workspace</strong>.</li>
              </ol>
            </div>
          </div>

          <div className="col-6">
            <div
              className="card-forest"
              style={{
                maxWidth: 400,
                margin: '0 auto',
                padding: 22,
                borderRadius: 24,
                boxShadow: 'var(--shadow-modal)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="brand-glyph" style={{ width: 26, height: 26, fontSize: 14 }}>C</span>
                  <span className="serif" style={{ fontSize: 17, color: '#F7F4EC' }}>CreditWise</span>
                </div>
                <span className="tag tag-lime" style={{ fontSize: 10 }}>MV3 LIVE</span>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 14, marginBottom: 12 }}>
                <div style={{ fontSize: 11, color: 'rgba(247,244,236,0.6)', fontFamily: 'var(--font-mono)' }}>
                  CREDIT UTILISATION
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
                  <span className="serif" style={{ fontSize: 34, color: '#F7F4EC' }}>29.9%</span>
                  <span style={{ fontSize: 12, color: '#C8F169' }}>Score ~764</span>
                </div>
              </div>
              <div style={{ background: '#F7F4EC', color: '#1C211E', borderRadius: 14, padding: 14 }}>
                <div className="mono" style={{ fontSize: 10, color: '#A86C1F', letterSpacing: '0.08em', marginBottom: 6 }}>
                  UPCOMING ALERTS
                </div>
                <div style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <strong>ICICI Amazon Card</strong>
                  <span className="mono">₹28,900</span>
                </div>
                <div style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between' }}>
                  <strong>SBI Home Loan EMI</strong>
                  <span className="mono">₹31,800</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Security Manifesto */}
      <section id="security" style={{ background: 'var(--forest)', color: 'var(--ivory)' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', padding: '72px 32px' }}>
          <div className="grid-12" style={{ alignItems: 'center', gap: 28 }}>
            <div className="col-7">
              <span className="mono" style={{ fontSize: 11, letterSpacing: '0.12em', color: '#C8F169' }}>
                — SECURITY &amp; PRIVACY COVENANT
              </span>
              <h2 className="serif" style={{ fontSize: 'clamp(2rem, 3.8vw, 3.1rem)', color: '#F7F4EC', marginTop: 12, marginBottom: 14 }}>
                Zero passwords. Zero scraping. Full deletion on demand.
              </h2>
              <p style={{ color: 'rgba(247,244,236,0.78)', maxWidth: 580, fontSize: 15 }}>
                CreditWise is strictly read-only. We never initiate payments, never capture banking PINs or OTPs, and never scrape private banking pages. Sensitive handles are Fernet-encrypted at rest, passwords use PBKDF2-HMAC-SHA256, and you can export or permanently delete your entire ledger anytime.
              </p>
            </div>
            <div className="col-5" style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'flex-start' }}>
              <button className="btn btn-lime btn-lg" onClick={() => openAuth('register')}>
                Create your private workspace <ArrowRight size={17} />
              </button>
              <button className="btn btn-ghost" style={{ color: 'rgba(247,244,236,0.85)' }} onClick={launchDemo}>
                Or try the simulated demo first
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer style={{ borderTop: '1px solid var(--rule)', padding: '28px 32px', background: 'var(--ivory)' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14, fontSize: 12.5, color: 'var(--charcoal-muted)' }}>
          <span>© 2026 CreditWise · Editorial Financial Intelligence</span>
          <span className="mono">FastAPI · PostgreSQL · React · Pandas · Scikit-learn · Chrome MV3</span>
        </div>
      </footer>

      <style>{`
        @media (max-width: 820px) {
          .landing-nav-links { display: none !important; }
        }
      `}</style>

      <AuthModal
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
        onSuccess={() => {
          setAuthOpen(false);
          navigate('/overview');
        }}
      />
    </div>
  );
}
