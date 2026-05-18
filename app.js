// ── Storage ───────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'trading_diary_v1';

function loadTrades() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}

function saveTrades(trades) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trades));
}

let trades = loadTrades();

// ── Helpers ───────────────────────────────────────────────────────────────────
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function calcPnl(trade) {
  if (!trade.exitPrice || trade.status === 'open') return null;
  const diff = trade.direction === 'long'
    ? trade.exitPrice - trade.entryPrice
    : trade.entryPrice - trade.exitPrice;
  return diff * trade.quantity;
}

function calcRR(trade) {
  if (!trade.stopLoss || !trade.entryPrice) return null;
  const risk = Math.abs(trade.entryPrice - trade.stopLoss);
  if (risk === 0) return null;
  if (trade.takeProfit) {
    const reward = Math.abs(trade.takeProfit - trade.entryPrice);
    return reward / risk;
  }
  return null;
}

function outcome(pnl) {
  if (pnl === null) return 'open';
  if (pnl > 0) return 'win';
  if (pnl < 0) return 'loss';
  return 'breakeven';
}

function fmt(n, digits = 2) {
  if (n === null || n === undefined) return '—';
  const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (n < 0 ? '-$' : '$') + s;
}

function fmtPct(n) {
  if (n === null || n === undefined) return '—';
  return (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// ── Stats ─────────────────────────────────────────────────────────────────────
function computeStats(tradeList) {
  const closed = tradeList.filter(t => t.status === 'closed' && t.exitPrice);
  const pnls = closed.map(t => calcPnl(t)).filter(p => p !== null);
  const wins = pnls.filter(p => p > 0).length;
  const total = pnls.reduce((a, b) => a + b, 0);
  const winRate = closed.length ? (wins / closed.length) * 100 : 0;
  const best = pnls.length ? Math.max(...pnls) : 0;
  const worst = pnls.length ? Math.min(...pnls) : 0;
  const rrs = tradeList.map(t => calcRR(t)).filter(r => r !== null);
  const avgRR = rrs.length ? rrs.reduce((a, b) => a + b, 0) / rrs.length : 0;
  return { total, winRate, totalTrades: tradeList.length, avgRR, best, worst, wins, losses: closed.length - wins };
}

// ── Charts ────────────────────────────────────────────────────────────────────
let pnlChartInst = null;
let winLossChartInst = null;
let monthlyChartInst = null;
let strategyChartInst = null;
let symbolChartInst = null;

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: true,
  plugins: { legend: { labels: { color: '#94a3b8', font: { size: 12 } } } },
  scales: {
    x: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.05)' } },
    y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(255,255,255,0.05)' } },
  },
};

function destroyChart(inst) { if (inst) inst.destroy(); }

function renderDashboardCharts() {
  const closed = trades
    .filter(t => t.status === 'closed' && t.exitPrice)
    .sort((a, b) => a.date.localeCompare(b.date));

  // Cumulative P&L line chart
  let cum = 0;
  const cumData = closed.map(t => { cum += calcPnl(t); return cum; });
  const labels = closed.map(t => t.date);

  destroyChart(pnlChartInst);
  pnlChartInst = new Chart(document.getElementById('pnlChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Cumulative P&L',
        data: cumData,
        borderColor: '#4f8ef7',
        backgroundColor: 'rgba(79,142,247,0.08)',
        fill: true,
        tension: 0.3,
        pointRadius: closed.length > 30 ? 0 : 4,
        pointHoverRadius: 6,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
      scales: {
        x: { ...CHART_DEFAULTS.scales.x, display: closed.length > 0 },
        y: {
          ...CHART_DEFAULTS.scales.y,
          ticks: { ...CHART_DEFAULTS.scales.y.ticks, callback: v => '$' + v.toLocaleString() },
        },
      },
    },
  });

  // Win/Loss doughnut
  const stats = computeStats(trades);
  destroyChart(winLossChartInst);
  winLossChartInst = new Chart(document.getElementById('winLossChart'), {
    type: 'doughnut',
    data: {
      labels: ['Wins', 'Losses', 'Breakeven'],
      datasets: [{
        data: [stats.wins, stats.losses, closed.length - stats.wins - stats.losses],
        backgroundColor: ['#22c55e', '#ef4444', '#64748b'],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      cutout: '65%',
      plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', font: { size: 12 } } } },
    },
  });
}

function renderAnalyticsCharts() {
  const closed = trades.filter(t => t.status === 'closed' && t.exitPrice);

  // Monthly P&L
  const monthlyMap = {};
  closed.forEach(t => {
    const month = t.date.slice(0, 7);
    monthlyMap[month] = (monthlyMap[month] || 0) + calcPnl(t);
  });
  const monthLabels = Object.keys(monthlyMap).sort();
  const monthValues = monthLabels.map(m => monthlyMap[m]);

  destroyChart(monthlyChartInst);
  monthlyChartInst = new Chart(document.getElementById('monthlyChart'), {
    type: 'bar',
    data: {
      labels: monthLabels,
      datasets: [{
        label: 'Monthly P&L',
        data: monthValues,
        backgroundColor: monthValues.map(v => v >= 0 ? 'rgba(34,197,94,0.6)' : 'rgba(239,68,68,0.6)'),
        borderRadius: 4,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
      scales: {
        ...CHART_DEFAULTS.scales,
        y: { ...CHART_DEFAULTS.scales.y, ticks: { callback: v => '$' + v.toLocaleString() } },
      },
    },
  });

  // P&L by strategy
  const stratMap = {};
  closed.forEach(t => {
    const key = t.strategy || 'Untagged';
    stratMap[key] = (stratMap[key] || 0) + calcPnl(t);
  });
  const stratEntries = Object.entries(stratMap).sort((a, b) => b[1] - a[1]).slice(0, 8);

  destroyChart(strategyChartInst);
  strategyChartInst = new Chart(document.getElementById('strategyChart'), {
    type: 'bar',
    data: {
      labels: stratEntries.map(e => e[0]),
      datasets: [{
        data: stratEntries.map(e => e[1]),
        backgroundColor: stratEntries.map(e => e[1] >= 0 ? 'rgba(34,197,94,0.6)' : 'rgba(239,68,68,0.6)'),
        borderRadius: 4,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      indexAxis: 'y',
      plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
      scales: {
        x: { ...CHART_DEFAULTS.scales.x, ticks: { callback: v => '$' + v.toLocaleString() } },
        y: { ...CHART_DEFAULTS.scales.y },
      },
    },
  });

  // P&L by symbol
  const symMap = {};
  closed.forEach(t => {
    symMap[t.symbol] = (symMap[t.symbol] || 0) + calcPnl(t);
  });
  const symEntries = Object.entries(symMap).sort((a, b) => b[1] - a[1]).slice(0, 8);

  destroyChart(symbolChartInst);
  symbolChartInst = new Chart(document.getElementById('symbolChart'), {
    type: 'bar',
    data: {
      labels: symEntries.map(e => e[0]),
      datasets: [{
        data: symEntries.map(e => e[1]),
        backgroundColor: symEntries.map(e => e[1] >= 0 ? 'rgba(79,142,247,0.7)' : 'rgba(239,68,68,0.6)'),
        borderRadius: 4,
      }],
    },
    options: {
      ...CHART_DEFAULTS,
      indexAxis: 'y',
      plugins: { ...CHART_DEFAULTS.plugins, legend: { display: false } },
      scales: {
        x: { ...CHART_DEFAULTS.scales.x, ticks: { callback: v => '$' + v.toLocaleString() } },
        y: { ...CHART_DEFAULTS.scales.y },
      },
    },
  });
}

// ── Render Stats ──────────────────────────────────────────────────────────────
function renderStats() {
  const s = computeStats(trades);

  const pnlEl = document.getElementById('stat-pnl');
  pnlEl.textContent = fmt(s.total);
  pnlEl.className = 'stat-value ' + (s.total > 0 ? 'positive' : s.total < 0 ? 'negative' : '');

  document.getElementById('stat-winrate').textContent = s.winRate.toFixed(1) + '%';
  document.getElementById('stat-total').textContent = s.totalTrades;
  document.getElementById('stat-rr').textContent = s.avgRR.toFixed(2);

  const bestEl = document.getElementById('stat-best');
  bestEl.textContent = fmt(s.best);
  bestEl.className = 'stat-value positive';

  const worstEl = document.getElementById('stat-worst');
  worstEl.textContent = fmt(s.worst);
  worstEl.className = 'stat-value negative';
}

// ── Render Recent Trades ──────────────────────────────────────────────────────
function renderRecentTrades() {
  const list = document.getElementById('recentTradesList');
  const recent = [...trades].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  if (!recent.length) {
    list.innerHTML = '<p style="color:var(--text-muted);padding:16px 0">No trades yet.</p>';
    return;
  }

  list.innerHTML = recent.map(t => {
    const pnl = calcPnl(t);
    const pnlClass = pnl === null ? 'neutral' : pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral';
    return `
      <div class="recent-card" data-id="${t.id}" onclick="openDetail('${t.id}')">
        <span class="recent-symbol">${esc(t.symbol)}</span>
        <span class="recent-dir ${t.direction === 'long' ? 'dir-long' : 'dir-short'}">${t.direction}</span>
        <span class="recent-meta">${t.date}${t.strategy ? ' &middot; ' + esc(t.strategy) : ''}</span>
        <span class="recent-pnl ${pnlClass}">${pnl !== null ? fmt(pnl) : t.status === 'open' ? 'Open' : '—'}</span>
      </div>`;
  }).join('');
}

// ── Render Trade Table ────────────────────────────────────────────────────────
function getFilteredTrades() {
  const search = document.getElementById('searchInput').value.toLowerCase();
  const dir = document.getElementById('filterDirection').value;
  const oc = document.getElementById('filterOutcome').value;
  const st = document.getElementById('filterStatus').value;

  return trades.filter(t => {
    if (search && !t.symbol.toLowerCase().includes(search)) return false;
    if (dir && t.direction !== dir) return false;
    if (st && t.status !== st) return false;
    if (oc) {
      const pnl = calcPnl(t);
      if (oc !== outcome(pnl)) return false;
    }
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date));
}

function renderTradeTable() {
  const filtered = getFilteredTrades();
  const tbody = document.getElementById('tradeTableBody');
  const empty = document.getElementById('emptyState');

  if (!filtered.length) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  tbody.innerHTML = filtered.map(t => {
    const pnl = calcPnl(t);
    const pnlClass = pnl === null ? 'neu' : pnl > 0 ? 'pos' : 'neg';
    const pnlText = pnl !== null ? fmt(pnl) : t.status === 'open' ? '—' : '—';

    return `
      <tr onclick="openDetail('${t.id}')">
        <td>${t.date}</td>
        <td><strong>${esc(t.symbol)}</strong></td>
        <td><span class="badge badge-${t.direction}">${t.direction}</span></td>
        <td>$${parseFloat(t.entryPrice).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
        <td>${t.exitPrice ? '$' + parseFloat(t.exitPrice).toLocaleString('en-US', { minimumFractionDigits: 2 }) : '—'}</td>
        <td>${t.quantity}</td>
        <td class="pnl-cell ${pnlClass}">${pnlText}</td>
        <td>${t.strategy ? esc(t.strategy) : '—'}</td>
        <td><span class="badge badge-${t.status}">${t.status}</span></td>
        <td onclick="event.stopPropagation()">
          <button class="btn-icon" onclick="openEdit('${t.id}')">&#9998;</button>
          <button class="btn-icon danger" onclick="deleteTrade('${t.id}')">&#128465;</button>
        </td>
      </tr>`;
  }).join('');
}

// ── Detail Modal ──────────────────────────────────────────────────────────────
function openDetail(id) {
  const t = trades.find(x => x.id === id);
  if (!t) return;
  const pnl = calcPnl(t);
  const rr = calcRR(t);

  document.getElementById('detailTitle').textContent = `${t.symbol} — ${t.direction} — ${t.date}`;
  document.getElementById('detailBody').innerHTML = `
    <div class="detail-row"><label>Symbol</label><span><strong>${esc(t.symbol)}</strong></span></div>
    <div class="detail-row"><label>Direction</label><span class="badge badge-${t.direction}">${t.direction}</span></div>
    <div class="detail-row"><label>Date</label><span>${t.date}</span></div>
    <div class="detail-row"><label>Status</label><span class="badge badge-${t.status}">${t.status}</span></div>
    <div class="detail-row"><label>Entry Price</label><span>$${parseFloat(t.entryPrice).toFixed(4)}</span></div>
    <div class="detail-row"><label>Exit Price</label><span>${t.exitPrice ? '$' + parseFloat(t.exitPrice).toFixed(4) : '—'}</span></div>
    <div class="detail-row"><label>Quantity</label><span>${t.quantity}</span></div>
    <div class="detail-row"><label>P&amp;L</label><span class="${pnl !== null ? (pnl >= 0 ? 'positive' : 'negative') : ''}">${fmt(pnl)}</span></div>
    <div class="detail-row"><label>Stop Loss</label><span>${t.stopLoss ? '$' + parseFloat(t.stopLoss).toFixed(4) : '—'}</span></div>
    <div class="detail-row"><label>Take Profit</label><span>${t.takeProfit ? '$' + parseFloat(t.takeProfit).toFixed(4) : '—'}</span></div>
    <div class="detail-row"><label>R:R</label><span>${rr !== null ? rr.toFixed(2) : '—'}</span></div>
    <div class="detail-row"><label>Strategy</label><span>${t.strategy ? esc(t.strategy) : '—'}</span></div>
    <div class="detail-row full"><label>Tags</label><span>${t.tags && t.tags.length ? t.tags.map(g => `<span class="badge badge-closed">${esc(g)}</span>`).join(' ') : '—'}</span></div>
    <div class="detail-row full"><label>Notes</label><span class="notes-text">${t.notes ? esc(t.notes) : '—'}</span></div>
  `;
  document.getElementById('detailBackdrop').classList.remove('hidden');
}

document.getElementById('closeDetail').addEventListener('click', () => {
  document.getElementById('detailBackdrop').classList.add('hidden');
});
document.getElementById('detailBackdrop').addEventListener('click', e => {
  if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden');
});

// ── Modal ─────────────────────────────────────────────────────────────────────
function openModal(trade = null) {
  const form = document.getElementById('tradeForm');
  form.reset();
  document.getElementById('pnlPreview').classList.remove('show');
  document.getElementById('pnlPreview').textContent = '';
  document.getElementById('modalTitle').textContent = trade ? 'Edit Trade' : 'New Trade';

  if (trade) {
    document.getElementById('tradeId').value = trade.id;
    document.getElementById('tradeDate').value = trade.date;
    document.getElementById('tradeSymbol').value = trade.symbol;
    document.getElementById('tradeDirection').value = trade.direction;
    document.getElementById('tradeEntry').value = trade.entryPrice;
    document.getElementById('tradeExit').value = trade.exitPrice || '';
    document.getElementById('tradeQty').value = trade.quantity;
    document.getElementById('tradeStopLoss').value = trade.stopLoss || '';
    document.getElementById('tradeTakeProfit').value = trade.takeProfit || '';
    document.getElementById('tradeStatus').value = trade.status;
    document.getElementById('tradeStrategy').value = trade.strategy || '';
    document.getElementById('tradeTags').value = trade.tags ? trade.tags.join(', ') : '';
    document.getElementById('tradeNotes').value = trade.notes || '';
    updatePnlPreview();
  } else {
    document.getElementById('tradeId').value = '';
    document.getElementById('tradeDate').value = todayStr();
  }

  document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
}

document.getElementById('addTradeBtn').addEventListener('click', () => openModal());
document.getElementById('closeModal').addEventListener('click', closeModal);
document.getElementById('cancelModal').addEventListener('click', closeModal);
document.getElementById('modalBackdrop').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeModal();
});

// ── P&L Preview ───────────────────────────────────────────────────────────────
function updatePnlPreview() {
  const entry = parseFloat(document.getElementById('tradeEntry').value);
  const exit = parseFloat(document.getElementById('tradeExit').value);
  const qty = parseFloat(document.getElementById('tradeQty').value);
  const dir = document.getElementById('tradeDirection').value;
  const preview = document.getElementById('pnlPreview');

  if (!isNaN(entry) && !isNaN(exit) && !isNaN(qty) && qty > 0) {
    const diff = dir === 'long' ? exit - entry : entry - exit;
    const pnl = diff * qty;
    const pct = (diff / entry) * 100;
    preview.classList.add('show');
    preview.style.borderColor = pnl >= 0 ? 'var(--positive)' : 'var(--negative)';
    preview.innerHTML = `P&amp;L: <strong style="color:${pnl >= 0 ? 'var(--positive)' : 'var(--negative)'}">${fmt(pnl)} (${fmtPct(pct)})</strong>`;
  } else {
    preview.classList.remove('show');
  }
}

['tradeEntry', 'tradeExit', 'tradeQty', 'tradeDirection'].forEach(id => {
  document.getElementById(id).addEventListener('input', updatePnlPreview);
});

// ── Form Submit ───────────────────────────────────────────────────────────────
document.getElementById('tradeForm').addEventListener('submit', e => {
  e.preventDefault();

  const id = document.getElementById('tradeId').value;
  const trade = {
    id: id || uid(),
    date: document.getElementById('tradeDate').value,
    symbol: document.getElementById('tradeSymbol').value.toUpperCase().trim(),
    direction: document.getElementById('tradeDirection').value,
    entryPrice: parseFloat(document.getElementById('tradeEntry').value),
    exitPrice: parseFloat(document.getElementById('tradeExit').value) || null,
    quantity: parseFloat(document.getElementById('tradeQty').value),
    stopLoss: parseFloat(document.getElementById('tradeStopLoss').value) || null,
    takeProfit: parseFloat(document.getElementById('tradeTakeProfit').value) || null,
    status: document.getElementById('tradeStatus').value,
    strategy: document.getElementById('tradeStrategy').value.trim(),
    tags: document.getElementById('tradeTags').value.split(',').map(t => t.trim()).filter(Boolean),
    notes: document.getElementById('tradeNotes').value.trim(),
    updatedAt: Date.now(),
  };

  if (!id) trade.createdAt = Date.now();

  if (id) {
    const idx = trades.findIndex(t => t.id === id);
    if (idx !== -1) trades[idx] = { ...trades[idx], ...trade };
  } else {
    trades.push(trade);
  }

  saveTrades(trades);
  closeModal();
  refresh();
});

// ── Edit & Delete ─────────────────────────────────────────────────────────────
function openEdit(id) {
  const trade = trades.find(t => t.id === id);
  if (trade) openModal(trade);
}

function deleteTrade(id) {
  if (!confirm('Delete this trade?')) return;
  trades = trades.filter(t => t.id !== id);
  saveTrades(trades);
  refresh();
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    if (tab.dataset.tab === 'analytics') renderAnalyticsCharts();
  });
});

// ── Filters ───────────────────────────────────────────────────────────────────
['searchInput', 'filterDirection', 'filterOutcome', 'filterStatus'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderTradeTable);
});

// ── Full Refresh ──────────────────────────────────────────────────────────────
function refresh() {
  renderStats();
  renderRecentTrades();
  renderTradeTable();
  renderDashboardCharts();
}

// ── XSS-safe escape ───────────────────────────────────────────────────────────
function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
refresh();
