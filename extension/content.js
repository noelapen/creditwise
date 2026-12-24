/**
 * CreditWise Contextual Companion (Manifest V3 Content Script)
 *
 * Security design:
 * - Strictly read-only, zero DOM scraping, zero form/input/password/OTP reading.
 * - Matches only public bank domain hostnames to identify which sample bank tab is open.
 * - Displays cached CreditWise credit utilisation & tip from chrome.storage inside an isolated Shadow DOM.
 */
(() => {
  if (document.getElementById('creditwise-companion-host')) return;

  const host = window.location.hostname.toLowerCase();
  let bankName = null;
  if (host.includes('hdfcbank')) bankName = 'HDFC';
  else if (host.includes('onlinesbi') || host.includes('sbi.co.in')) bankName = 'SBI';
  else if (host.includes('icicibank')) bankName = 'ICICI';
  else if (host.includes('axisbank')) bankName = 'Axis';

  if (!bankName) return;

  chrome.storage.local.get({ cachedOverview: null, dismissedHosts: {} }, ({ cachedOverview, dismissedHosts }) => {
    if (dismissedHosts[bankName]) return;

    const container = document.createElement('div');
    container.id = 'creditwise-companion-host';
    container.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483640;';
    const shadow = container.attachShadow({ mode: 'closed' });

    const bankCards = (cachedOverview?.cards || []).filter((c) => c.bank_name === bankName);
    const cardSummary = bankCards[0]
      ? `${bankName} card utilisation: ${bankCards[0].utilization_pct}%`
      : cachedOverview
      ? `Overall utilisation: ${cachedOverview.utilization_pct}%`
      : 'Open popup to connect your CreditWise overview';

    const style = document.createElement('style');
    style.textContent = `
      .pill {
        display: flex;
        align-items: center;
        gap: 10px;
        background: #143126;
        color: #F7F4EC;
        border: 1px solid rgba(200, 241, 105, 0.35);
        border-radius: 999px;
        padding: 9px 14px;
        box-shadow: 0 12px 32px rgba(20, 49, 38, 0.28);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        font-size: 12px;
        cursor: pointer;
      }
      .dot {
        width: 22px;
        height: 22px;
        border-radius: 7px;
        background: #C8F169;
        color: #143126;
        display: grid;
        place-items: center;
        font-family: Georgia, serif;
        font-weight: 700;
        font-size: 13px;
      }
      .close {
        background: transparent;
        border: none;
        color: rgba(247,244,236,0.65);
        cursor: pointer;
        font-size: 14px;
        padding: 0 2px;
        margin-left: 4px;
      }
      .panel {
        position: absolute;
        bottom: 48px;
        right: 0;
        width: 270px;
        background: #F7F4EC;
        color: #1C211E;
        border: 1px solid #C8C0AE;
        border-radius: 16px;
        padding: 14px;
        box-shadow: 0 18px 42px rgba(20, 49, 38, 0.22);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        display: none;
      }
      .panel.open { display: block; }
      .panel h4 { margin: 0 0 6px; font-family: Georgia, serif; font-size: 16px; color: #143126; }
      .panel p { margin: 0 0 10px; font-size: 12px; color: #474F4A; line-height: 1.45; }
      .meta { font-size: 10px; color: #6E7570; font-family: ui-monospace, monospace; margin-bottom: 10px; }
      .cta {
        width: 100%;
        border: none;
        border-radius: 99px;
        padding: 8px 12px;
        background: #143126;
        color: #F7F4EC;
        font-weight: 600;
        font-size: 12px;
        cursor: pointer;
      }
    `;

    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.innerHTML = `
      <div class="meta">CREDITWISE · ${bankName} CONTEXT</div>
      <h4>${cardSummary}</h4>
      <p>Read-only companion. CreditWise never inspects this page, forms, passwords, or OTPs.</p>
      <button class="cta" id="cw-open">Open CreditWise Dashboard ↗</button>
    `;

    const pill = document.createElement('div');
    pill.className = 'pill';
    pill.innerHTML = `
      <span class="dot">C</span>
      <span><strong>CreditWise</strong> · ${bankName}</span>
      <button class="close" title="Dismiss on ${bankName}" aria-label="Dismiss">×</button>
    `;

    pill.addEventListener('click', (e) => {
      if (e.target.classList.contains('close')) {
        container.remove();
        dismissedHosts[bankName] = true;
        chrome.storage.local.set({ dismissedHosts });
        return;
      }
      panel.classList.toggle('open');
    });

    panel.querySelector('#cw-open').addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD', route: '/credit-health' });
    });

    shadow.appendChild(style);
    shadow.appendChild(panel);
    shadow.appendChild(pill);
    document.body.appendChild(container);
  });
})();
