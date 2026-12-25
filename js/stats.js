// js/stats.js — страница «Статистика»

import { fetchOrders } from "./api.js";
import { loadSettings, saveSettings, applyTheme, saveOrdersCache, loadOrdersCache } from "./storage.js";
import { escapeHtml, formatMoney, showToast } from "./utils.js";

const $ = (id) => document.getElementById(id);
const periodTabs = document.querySelectorAll(".period-btn");
const statsContent = $("stats-content");

let settings = loadSettings();
let orders = [];
let currentPeriod = settings.statsPeriod || "month";
let chart = null;

const STATUSES = ["В ПРОЦЕССЕ", "ОЖИДАЕТ СБОРКИ", "ОТПРАВЛЕНО", "ПОЛУЧЕНО"];
const MONTHS_SHORT = ["Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"];
const DAYS_SHORT = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];

// ---------- ПЕРИОДЫ ----------
function getPeriodRange(period) {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (period) {
    case "week": {
      const dow = (now.getDay() + 6) % 7;
      const monday = new Date(startOfDay);
      monday.setDate(monday.getDate() - dow);
      const sunday = new Date(monday);
      sunday.setDate(sunday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);
      return { from: monday, to: sunday };
    }
    case "month":
      // весь текущий календарный месяц, включая заказы с датой конца месяца
      return {
        from: new Date(now.getFullYear(), now.getMonth(), 1),
        to: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
      };
    case "year":
      return {
        from: new Date(now.getFullYear(), 0, 1),
        to: new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999),
      };
    default:
      return { from: null, to: null };
  }
}

function filterByPeriod(list, period) {
  const { from, to } = getPeriodRange(period);
  if (!from) return list;
  return list.filter((o) => {
    if (!o.createdAt) return false;
    const d = new Date(o.createdAt);
    return !isNaN(d) && d >= from && d <= to;
  });
}

// ---------- АГРЕГАЦИИ ----------
function calcKPI(list) {
  const paid = list.filter((o) => o.isPaid);
  const revenue = paid.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const unpaid = list.filter((o) => !o.isPaid).reduce((s, o) => s + (Number(o.amount) || 0), 0);
  return {
    totalOrders: list.length,
    revenue,
    unpaid,
    paidCount: paid.length,
    avgCheck: paid.length ? revenue / paid.length : 0,
  };
}

function getChartData(list, period) {
  if (period === "week") {
    const values = new Array(7).fill(0);
    list.forEach((o) => {
      const d = new Date(o.createdAt);
      if (!isNaN(d)) values[(d.getDay() + 6) % 7] += Number(o.amount) || 0;
    });
    return { labels: DAYS_SHORT, values };
  }
  if (period === "month") {
    const now = new Date();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const labels = Array.from({ length: days }, (_, i) => String(i + 1));
    const values = new Array(days).fill(0);
    list.forEach((o) => {
      const d = new Date(o.createdAt);
      if (!isNaN(d)) values[d.getDate() - 1] += Number(o.amount) || 0;
    });
    return { labels, values };
  }
  if (period === "year") {
    const values = new Array(12).fill(0);
    list.forEach((o) => {
      const d = new Date(o.createdAt);
      if (!isNaN(d)) values[d.getMonth()] += Number(o.amount) || 0;
    });
    return { labels: MONTHS_SHORT, values };
  }
  // all — по месяцам от минимальной даты до максимальной
  const dates = list.map((o) => new Date(o.createdAt)).filter((d) => !isNaN(d));
  if (!dates.length) return { labels: [], values: [] };

  const min = new Date(Math.min(...dates));
  const max = new Date(Math.max(...dates));
  const labels = [];
  const values = [];
  const cur = new Date(min.getFullYear(), min.getMonth(), 1);
  const end = new Date(max.getFullYear(), max.getMonth(), 1);

  while (cur <= end) {
    labels.push(`${MONTHS_SHORT[cur.getMonth()]} ${String(cur.getFullYear()).slice(2)}`);
    const mStart = new Date(cur);
    const mEnd = new Date(cur.getFullYear(), cur.getMonth() + 1, 0, 23, 59, 59);
    values.push(
      list.filter((o) => {
        const d = new Date(o.createdAt);
        return d >= mStart && d <= mEnd;
      }).reduce((s, o) => s + (Number(o.amount) || 0), 0)
    );
    cur.setMonth(cur.getMonth() + 1);
  }
  return { labels, values };
}

function getTopPlants(list) {
  const map = new Map();
  list.forEach((o) => (o.plants || []).forEach((p) => {
    if (!p.name) return;
    const cur = map.get(p.name) || { name: p.name, count: 0, revenue: 0 };
    cur.count += p.count || 0;
    cur.revenue += (p.price || 0) * (p.count || 0);
    map.set(p.name, cur);
  }));
  const all = [...map.values()];
  return {
    byRevenue: [...all].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
    byCount:   [...all].sort((a, b) => b.count - a.count).slice(0, 5),
  };
}

function getTopClients(list) {
  const map = new Map();
  list.forEach((o, idx) => {
    const fio = (o.fullname || '').trim().replace(/\s+/g, ' ');
    const nick = (o.nickname || '').trim();
    if (!fio && !nick) return;
    // без ФИО считаем каждый заказ отдельным покупателем (тёзок не склеиваем)
    const key = fio ? `fio:${fio.toLowerCase()}` : `order:${o.id != null ? o.id : idx}`;
    const name = fio || nick;
    const cur = map.get(key) || { nickname: name, orders: 0, revenue: 0 };
    cur.orders++;
    cur.revenue += Number(o.amount) || 0;
    map.set(key, cur);
  });
  return [...map.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
}

function getStatusDistribution(list) {
  const map = {};
  STATUSES.forEach((s) => (map[s] = { count: 0, amount: 0 }));
  list.forEach((o) => {
    if (map[o.status]) {
      map[o.status].count++;
      map[o.status].amount += Number(o.amount) || 0;
    }
  });
  return map;
}

function getTypeDistribution(list) {
  const sum = (arr) => arr.reduce((s, o) => s + (Number(o.amount) || 0), 0);
  const p = list.filter((o) => o.type === "pickup");
  const d = list.filter((o) => o.type === "delivery");
  return {
    pickup:   { count: p.length, amount: sum(p) },
    delivery: { count: d.length, amount: sum(d) },
  };
}

// ---------- ГРАФИК ----------
function getChartColors() {
  const dark = document.body.classList.contains("dark-theme");
  return {
    bg:     dark ? "rgba(74,222,128,0.55)" : "rgba(46,125,50,0.55)",
    border: dark ? "#4ade80" : "#2e7d32",
    text:   dark ? "#e4e8ef" : "#333",
    grid:   dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)",
  };
}

function renderChart(data) {
  const canvas = $("revenue-chart");
  if (!canvas) return;
  const c = getChartColors();
  if (chart) chart.destroy();

  chart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: data.labels,
      datasets: [{
        label: "Выручка, ₽",
        data: data.values,
        backgroundColor: c.bg,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: 4,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: (ctx) => formatMoney(ctx.parsed.y) } },
      },
      scales: {
        x: { ticks: { color: c.text, maxRotation: 0, autoSkip: true }, grid: { color: c.grid } },
        y: { beginAtZero: true, ticks: { color: c.text, callback: (v) => formatMoney(v) }, grid: { color: c.grid } },
      },
    },
  });
}

// ---------- РЕНДЕР ----------
function plantsTable(rows) {
  if (!rows.length) return '<p class="hint">Нет данных</p>';
  return `
    <table class="stat-table">
      <thead><tr><th>Растение</th><th>Кол-во</th><th>Сумма</th></tr></thead>
      <tbody>${rows.map((p) => `
        <tr>
          <td>${escapeHtml(p.name)}</td>
          <td>${escapeHtml(p.count)}</td>
          <td>${formatMoney(p.revenue)}</td>
        </tr>`).join("")}
      </tbody>
    </table>`;
}

function clientsTable(rows) {
  if (!rows.length) return '<p class="hint">Нет данных</p>';
  return `
    <table class="stat-table">
      <thead><tr><th>Клиент</th><th>Заказов</th><th>Сумма</th></tr></thead>
      <tbody>${rows.map((c) => `
        <tr>
          <td>${escapeHtml(c.nickname)}</td>
          <td>${c.orders}</td>
          <td>${formatMoney(c.revenue)}</td>
        </tr>`).join("")}
      </tbody>
    </table>`;
}

function renderStats() {
  const filtered = filterByPeriod(orders, currentPeriod);

  if (filtered.length === 0) {
    statsContent.innerHTML = `
      <div class="state-block">
        <p>За выбранный период заказов нет.</p>
        <p style="font-size:13px;color:#888;">Выберите другой период или добавьте заказы.</p>
      </div>`;
    return;
  }

  // выручка, график и топы считаются только по оплаченным заказам
  const paid = filtered.filter((o) => o.isPaid === true);
  const kpi = calcKPI(filtered);
  const chartData = getChartData(paid, currentPeriod);
  const topPlants = getTopPlants(paid);
  const topClients = getTopClients(paid);
  const statuses = getStatusDistribution(filtered);
  const types = getTypeDistribution(paid);

  statsContent.innerHTML = `
    <section class="stat-cards">
      <div class="stat-card">
        <span class="stat-label">Выручка</span>
        <span class="stat-value">${formatMoney(kpi.revenue)}</span>
        <span class="stat-sub">по оплаченным</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Заказов</span>
        <span class="stat-value">${kpi.totalOrders}</span>
        <span class="stat-sub">за период</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Средний чек</span>
        <span class="stat-value">${formatMoney(kpi.avgCheck)}</span>
        <span class="stat-sub">${kpi.paidCount} оплачено</span>
      </div>
      <div class="stat-card unpaid">
        <span class="stat-label">Не оплачено</span>
        <span class="stat-value">${formatMoney(kpi.unpaid)}</span>
        <span class="stat-sub">за период</span>
      </div>
    </section>

    <section class="stat-block">
      <h3>Выручка по времени</h3>
      ${chartData.labels.length
        ? `<div class="chart-wrap"><canvas id="revenue-chart"></canvas></div>`
        : '<p class="hint">Недостаточно данных для графика</p>'}
    </section>

    <div class="stat-two-col">
      <section class="stat-block"><h3>Топ растений по выручке</h3>${plantsTable(topPlants.byRevenue)}</section>
      <section class="stat-block"><h3>Топ растений по количеству</h3>${plantsTable(topPlants.byCount)}</section>
    </div>

    <section class="stat-block"><h3>Топ клиентов</h3>${clientsTable(topClients)}</section>

    <div class="stat-two-col">
      <section class="stat-block">
        <h3>По статусам</h3>
        <table class="stat-table">
          <thead><tr><th>Статус</th><th>Кол-во</th><th>Сумма</th></tr></thead>
          <tbody>${STATUSES.map((s) => `
            <tr>
              <td>${escapeHtml(s)}</td>
              <td>${statuses[s].count}</td>
              <td>${formatMoney(statuses[s].amount)}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </section>
      <section class="stat-block">
        <h3>Самовывоз / Отправка</h3>
        <table class="stat-table">
          <thead><tr><th>Тип</th><th>Кол-во</th><th>Сумма</th></tr></thead>
          <tbody>
            <tr><td>Самовывоз</td><td>${types.pickup.count}</td><td>${formatMoney(types.pickup.amount)}</td></tr>
            <tr><td>Отправка</td><td>${types.delivery.count}</td><td>${formatMoney(types.delivery.amount)}</td></tr>
          </tbody>
        </table>
      </section>
    </div>
  `;

  if (chartData.labels.length) renderChart(chartData);
}

// ---------- ЗАГРУЗКА ----------
async function loadData() {
  statsContent.innerHTML = `
    <div class="state-block loading-state">
      <div class="spinner"></div>
      <p>Загружаем статистику…</p>
    </div>`;

  try {
    orders = await fetchOrders();
    saveOrdersCache(orders);
  } catch (e) {
    const cached = loadOrdersCache();
    if (cached) {
      orders = cached;
      showToast("Сервер недоступен. Показаны сохранённые данные.", "info");
    } else {
      statsContent.innerHTML = `
        <div class="state-block error-state">
          <p>⚠️ Не удалось загрузить данные. Проверьте, запущен ли json-server.</p>
          <button type="button" class="btn primary" id="btn-retry">Повторить</button>
        </div>`;
      statsContent.querySelector("#btn-retry").addEventListener("click", loadData);
      return;
    }
  }

  periodTabs.forEach((b) => b.classList.toggle("active", b.dataset.period === currentPeriod));
  renderStats();
}

periodTabs.forEach((btn) => {
  btn.addEventListener("click", () => {
    periodTabs.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentPeriod = btn.dataset.period;
    settings.statsPeriod = currentPeriod;
    saveSettings(settings);
    renderStats();
  });
});

// ---------- СТАРТ ----------
applyTheme(settings.theme);
loadData();