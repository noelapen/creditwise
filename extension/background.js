const ALARM_NAME = 'creditwise-alert-poll';
const DEFAULT_API = 'http://127.0.0.1:8000';
const DEFAULT_WEB = 'http://localhost:5173';

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 30 });
  pollAlerts(false);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    pollAlerts(true);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'SYNC_ALERTS_NOW') {
    pollAlerts(false).then(() => sendResponse({ ok: true }));
    return true;
  }
  if (msg?.type === 'OPEN_DASHBOARD') {
    chrome.storage.local.get({ webBase: DEFAULT_WEB }, ({ webBase }) => {
      chrome.tabs.create({ url: `${webBase.replace(/\/$/, '')}${msg.route || '/overview'}` });
    });
    sendResponse({ ok: true });
    return false;
  }
  return false;
});

async function pollAlerts(notifyUser) {
  try {
    const { token, apiBase, lastNotifiedKey } = await chrome.storage.local.get({
      token: null,
      apiBase: DEFAULT_API,
      lastNotifiedKey: '',
    });
    if (!token) {
      chrome.action.setBadgeText({ text: '' });
      return;
    }

    const res = await fetch(`${apiBase.replace(/\/$/, '')}/api/analytics/alerts`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return;

    const data = await res.json();
    const alerts = data.alerts || [];
    const badgeCount = alerts.length;

    chrome.action.setBadgeText({ text: badgeCount > 0 ? String(badgeCount) : '' });
    chrome.action.setBadgeBackgroundColor({
      color: alerts.some((a) => a.severity === 'high') ? '#A64332' : '#143126',
    });

    // Notify on high-priority utilization or imminent payment alerts
    if (notifyUser && data.enable_browser_alerts && alerts.length > 0) {
      const top = alerts[0];
      const notifyKey = `${top.type}:${top.title}:${new Date().toISOString().slice(0, 10)}`;
      if (notifyKey !== lastNotifiedKey) {
        chrome.notifications.create({
          type: 'basic',
          iconUrl: 'icons/icon128.png',
          title: `CreditWise · ${top.title}`,
          message: top.message,
          priority: 1,
        });
        await chrome.storage.local.set({ lastNotifiedKey: notifyKey });
      }
    }
  } catch {
    // Backend may be offline locally; fail silently
  }
}
