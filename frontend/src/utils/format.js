export function formatINR(value, { compact = false, decimals = 0 } = {}) {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return '₹0';
  if (compact) {
    const abs = Math.abs(num);
    if (abs >= 1e7) return `${num < 0 ? '-' : ''}₹${(abs / 1e7).toFixed(2)}Cr`;
    if (abs >= 1e5) return `${num < 0 ? '-' : ''}₹${(abs / 1e5).toFixed(2)}L`;
    if (abs >= 1e3) return `${num < 0 ? '-' : ''}₹${(abs / 1e3).toFixed(1)}K`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(num);
}

export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

export const BANK_STYLE = {
  HDFC: { bg: '#143126', fg: '#C8F169', name: 'HDFC Bank' },
  SBI: { bg: '#2C4A3E', fg: '#F7F4EC', name: 'State Bank of India' },
  ICICI: { bg: '#6E3B2E', fg: '#F7F4EC', name: 'ICICI Bank' },
  Axis: { bg: '#4E3142', fg: '#F7F4EC', name: 'Axis Bank' },
  Other: { bg: '#575E59', fg: '#F7F4EC', name: 'Other Bank' },
};

export const CATEGORIES = [
  'Income',
  'Housing',
  'EMI & Loans',
  'Credit Card',
  'Utilities',
  'Subscriptions',
  'Groceries',
  'Dining',
  'Transport',
  'Healthcare',
  'Shopping',
  'Investments',
  'Travel',
  'Cash & Fees',
  'Miscellaneous',
];

export function utilizationColor(pct) {
  if (pct >= 50) return 'var(--risk)';
  if (pct >= 30) return 'var(--amber)';
  return 'var(--ok)';
}

export function sourceLabel(source) {
  if (source === 'account_aggregator') return 'AA Consent';
  if (source === 'statement_upload') return 'Uploaded Statement';
  return 'Simulated Demo';
}
