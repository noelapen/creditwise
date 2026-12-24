import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  CalendarClock,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { SimulatedBadge } from './EditorialUI.jsx';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/overview', label: 'Overview', icon: LayoutDashboard },
      { to: '/banks', label: 'My Banks', icon: Landmark },
      { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
      { to: '/payment-radar', label: 'Payment Radar', icon: CalendarClock },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/credit-health', label: 'Credit Health', icon: Activity },
      { to: '/coach', label: 'AI Credit Coach', icon: Sparkles },
      { to: '/simulator', label: 'What-If Simulator', icon: SlidersHorizontal },
    ],
  },
  {
    label: 'Trust',
    items: [
      { to: '/settings', label: 'Settings & Privacy', icon: Settings },
    ],
  },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="app-shell">
      {mobileOpen && (
        <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} aria-hidden="true" />
      )}

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <NavLink to="/" className="brand-mark" onClick={() => setMobileOpen(false)}>
              <span className="brand-glyph">C</span>
              <span className="brand-word">CreditWise</span>
            </NavLink>
            <button
              className="btn-ghost mobile-only"
              style={{ color: 'var(--ivory)', padding: 6 }}
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X size={20} />
            </button>
          </div>

          <nav aria-label="Primary">
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="nav-section-label">{group.label}</div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                    >
                      <Icon size={17} strokeWidth={1.9} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>

        <div
          style={{
            borderTop: '1px solid rgba(247, 244, 236, 0.12)',
            paddingTop: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div
            style={{
              background: 'rgba(200, 241, 105, 0.08)',
              border: '1px solid rgba(200, 241, 105, 0.18)',
              borderRadius: 12,
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
            }}
          >
            <ShieldCheck size={15} color="#C8F169" style={{ marginTop: 2, flexShrink: 0 }} />
            <div style={{ fontSize: 11.5, color: 'rgba(247, 244, 236, 0.82)', lineHeight: 1.4 }}>
              Read-only vault. Encrypted tokens. Zero credentials stored.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 6px' }}>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--ivory)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user?.full_name}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: 'rgba(247, 244, 236, 0.56)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {user?.is_demo ? 'Demo Workspace' : user?.email}
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="btn-ghost"
              title="Sign out"
              style={{ color: 'rgba(247, 244, 236, 0.72)', padding: 7 }}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              className="btn-secondary btn-sm mobile-only"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={16} />
            </button>
            <span className="mono" style={{ fontSize: 11.5, color: 'var(--charcoal-muted)', letterSpacing: '0.06em' }}>
              {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {user?.is_demo && <SimulatedBadge text="Demo · Sample Banks" />}
            <button className="btn btn-secondary btn-sm" onClick={() => navigate('/simulator')}>
              <SlidersHorizontal size={14} />
              Quick Simulate
            </button>
          </div>
        </header>

        <main className="page-container fade-in">{children}</main>
      </div>
    </div>
  );
}
