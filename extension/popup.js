const DEFAULT_API = 'http://127.0.0.1:8000';
const DEFAULT_WEB = 'http://localhost:5173';

const el = (id) => document.getElementById(id);

function formatINR(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

function showError(msg) {
  const box = el('errorBox');
  if (!msg) {
    box.classList.add('hidden');
    box.textContent = '';
  } else {
    box.textContent = msg;
    box.classList.remove('hidden');
  }
}

async function getConfig() {
  return chrome.storage.local.get({
    token: null,
    apiBase: DEFAULT_API,
    webBase: DEFAULT_WEB,
  });
}

async function apiFetch(path, options = {}) {
  const { token, apiBase } = await getConfig();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${apiBase.replace(/\/$/, '')}${path}`, { ...options, headers });
  if (res.status === 401) {
    await chrome.storage.local.remove('token');
    throw new Error('Session expired. Please sign in again.');
  }
  if (!res.ok) {
    let msg = `API error (${res.status})`;
    try {
      const data = await res.json();
      if (data.detail) msg = data.detail;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

function renderSignedOut() {
  el('authView').classList.remove('hidden');
  el('dashboardView').classList.add('hidden');
  el('logoutBtn').classList.add('hidden');
}

function renderDashboard(data) {
  el('authView').classList.add('hidden');
  el('dashboardView').classList.remove('hidden');
  el('logoutBtn').classList.remove('hidden');

  if (data.has_simulated_data) {
    el('simPill').classList.remove('hidden');
  } else {
    el('simPill').classList.add('hidden');
  }

  const k = data.kpis || {};
  el('scoreVal').textContent = k.estimated_score || '—';
  el('scoreBand').textContent = k.score_band || 'No data';
  el('utilVal').textContent = `${Number(k.utilization_pct || 0).toFixed(1)}%`;
  el('cashVal').textContent = formatINR(k.total_cash);
  el('dueVal').textContent = formatINR(k.upcoming_obligations_30d);

  const bar = el('utilBar');
  const util = Math.min(100, Math.max(0, Number(k.utilization_pct || 0)));
  bar.style.width = `${util}%`;
  bar.style.background = util >= 50 ? '#E38B78' : util >= 30 ? '#E5B96F' : '#C8F169';

  // Alerts
  const alerts = data.alerts || [];
  el('alertCountBadge').textContent = String(alerts.length);
  const alertsList = el('alertsList');
  alertsList.innerHTML = '';
  if (alerts.length === 0) {
    alertsList.innerHTML = '<div class="empty-msg">All clear — no urgent alerts.</div>';
  } else {
    alerts.slice(0, 4).forEach((a) => {
      const div = document.createElement('div');
      div.className = `alert-item ${a.severity === 'high' ? 'high' : ''}`;
      div.innerHTML = `<strong>${escapeHtml(a.title)}</strong><span>${escapeHtml(a.message)}</span>`;
      alertsList.appendChild(div);
    });
  }

  // Upcoming payments
  const upcomingList = el('upcomingList');
  upcomingList.innerHTML = '';
  const up = data.upcoming_obligations || [];
  if (up.length === 0) {
    upcomingList.innerHTML = '<div class="empty-msg">No upcoming obligations detected.</div>';
  } else {
    up.slice(0, 4).forEach((o) => {
      const row = document.createElement('div');
      row.className = 'upcoming-row';
      const dueTxt = o.days_until_due < 0 ? 'Overdue' : `${o.days_until_due}d left`;
      row.innerHTML = `
        <div>
          <div style="font-weight:600;">${escapeHtml(o.title)}</div>
          <div class="upcoming-meta">${escapeHtml(o.bank_name || '')} · ${dueTxt}</div>
        </div>
        <div class="amt">${formatINR(o.amount)}</div>
      `;
      upcomingList.appendChild(row);
    });
  }

  // Cache lightweight summary for content script & background alerts
  chrome.storage.local.set({
    cachedOverview: {
      estimated_score: k.estimated_score,
      score_band: k.score_band,
      utilization_pct: k.utilization_pct,
      upcoming_obligations_30d: k.upcoming_obligations_30d,
      upcoming_count_30d: k.upcoming_count_30d,
      alerts_count: alerts.length,
      has_simulated_data: data.has_simulated_data,
      cards: (data.accounts_snapshot || []).filter((a) => a.account_type === 'credit_card'),
      updated_at: Date.now(),
    },
  });
  chrome.runtime.sendMessage({ type: 'SYNC_ALERTS_NOW' }).catch(() => {});
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function loadOverview() {
  showError('');
  const { token } = await getConfig();
  if (!token) {
    renderSignedOut();
    return;
  }
  try {
    const data = await apiFetch('/api/analytics/overview');
    renderDashboard(data);
  } catch (err) {
    showError(err.message);
    if (err.message.includes('Session expired')) renderSignedOut();
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const cfg = await getConfig();
  el('apiUrlInput').value = cfg.apiBase;
  el('webUrlInput').value = cfg.webBase;

  el('saveUrlsBtn').addEventListener('click', async () => {
    await chrome.storage.local.set({
      apiBase: el('apiUrlInput').value.trim() || DEFAULT_API,
      webBase: el('webUrlInput').value.trim() || DEFAULT_WEB,
    });
    showError('');
    el('saveUrlsBtn').textContent = 'Saved ✓';
    setTimeout(() => (el('saveUrlsBtn').textContent = 'Save URLs'), 1400);
  });

  el('demoBtn').addEventListener('click', async () => {
    showError('');
    try {
      const data = await apiFetch('/api/auth/demo', { method: 'POST' });
      await chrome.storage.local.set({ token: data.access_token });
      await loadOverview();
    } catch (err) {
      showError(`Cannot reach CreditWise API. Start FastAPI on port 8000. (${err.message})`);
    }
  });

  el('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: el('emailInput').value.trim(),
          password: el('passwordInput').value,
        }),
      });
      await chrome.storage.local.set({ token: data.access_token });
      await loadOverview();
    } catch (err) {
      showError(err.message);
    }
  });

  el('refreshBtn').addEventListener('click', loadOverview);

  el('logoutBtn').addEventListener('click', async () => {
    await chrome.storage.local.remove(['token', 'cachedOverview']);
    chrome.action.setBadgeText({ text: '' });
    renderSignedOut();
  });

  el('openDashboardBtn').addEventListener('click', async () => {
    const { webBase } = await getConfig();
    chrome.tabs.create({ url: `${webBase.replace(/\/$/, '')}/overview` });
  });

  loadOverview();
});
