// js/orders.js — страница «Заказы»: CRUD через json-server, фильтры, поиск

import {
  fetchOrders, createOrder, updateOrder, deleteOrder,
} from "./api.js";
import { loadSettings, saveOrdersCache, loadOrdersCache, applyTheme } from "./storage.js";
import {
  escapeHtml, debounce, formatDateTime, formatMoney, showToast,
} from "./utils.js";

// ---------- 1. ССЫЛКИ НА DOM ----------
const $ = (id) => document.getElementById(id);

const modalOverlay   = $("modal-overlay");
const btnOpenModal   = $("btn-open-modal");
const btnCloseModal  = $("btn-close-modal");
const form           = $("customer-form");
const container      = $("customers-container");
const modalTitle     = $("modal-title");
const editIdInput    = $("edit-id");
const btnDeleteOrder = $("btn-delete-order");
const pageState      = $("page-state");           // новый блок для loading/error
const emptyMessage   = $("empty-message");
const tableEl        = document.querySelector(".orders-table");

const filterBtns             = document.querySelectorAll(".filter-btn");
const filterPaid             = $("filter-paid");
const filterUnpaid           = $("filter-unpaid");
const filterMemo             = $("filter-memo");
const filterDeliveryUnpaid   = $("filter-delivery-unpaid");
const filterDate             = $("filter-date");
const btnResetDate           = $("btn-reset-date");
const searchInput            = $("search-input");

const radioType             = document.getElementsByName("delivery-type");
const blockPickup           = $("block-pickup");
const blockDelivery         = $("block-delivery");
const selectStatusPickup    = $("select-status-pickup");
const selectStatusDelivery  = $("select-status-delivery");

const plantList   = $("plant-list");
const calcTotal   = $("calc-total");
const calcDiscount = $("calc-discount");
const discountText = $("discount-text");
const plantWrapper = document.querySelector(".plant-table-wrapper");
const discountPercent = $("discount-percent");

// ---------- 2. СОСТОЯНИЕ СТРАНИЦЫ ----------
let orders = [];                 // текущий список заказов (из API или кэша)
let currentFilterStatus = "all";
let settings = loadSettings();   // { discount, companies, theme, ... }
let isFromCache = false;         // true, если данные взяты из кэша (API недоступен)
let currentDiscount = Number(settings.discount) || 0; // скидка для открытого заказа (новая — из настроек, старая — из самого заказа)

// ---------- 3. ЗАГРУЗКА ДАННЫХ С FALLBACK ----------
async function loadOrders() {
  // показываем loading
  if (pageState) {
    pageState.innerHTML = `
      <div class="state-block loading-state">
        <div class="spinner"></div>
        <p>Загружаем заказы…</p>
      </div>`;
  }
  tableEl.classList.add("hidden");
  emptyMessage.classList.add("hidden");

  try {
    orders = await fetchOrders();
    saveOrdersCache(orders);     // обновляем кэш при успехе
    isFromCache = false;
  } catch (error) {
    // API недоступен — пытаемся взять кэш
    const cached = loadOrdersCache();
    if (cached) {
      orders = cached;
      isFromCache = true;
      showToast("Сервер недоступен. Показаны сохранённые данные.", "info");
    } else {
      // и кэша нет — показываем ошибку с кнопкой «Повторить»
      pageState.innerHTML = `
        <div class="state-block error-state">
          <p>⚠️ Не удалось загрузить заказы. Проверьте, запущен ли json-server.</p>
          <button type="button" class="btn primary" id="btn-retry">Повторить</button>
        </div>`;
      pageState.querySelector("#btn-retry").addEventListener("click", loadOrders);
      return;
    }
  }

  if (pageState) pageState.innerHTML = "";
  renderOrders();
}

// ---------- 4. РАСЧЁТ ИТОГА ПО ЗАКАЗУ ----------
function calculateOrderAmount(plantsArray, discountPercent = currentDiscount) {
  const subtotal = plantsArray.reduce((s, p) => s + p.price * p.count, 0);
  const totalItems = plantsArray.reduce((s, p) => s + p.count, 0);
  const rate = (Number(discountPercent) || 0) / 100;
  const discount = totalItems >= 2 ? subtotal * rate : 0;
  return {
    subtotal,
    discount,
    totalItems,
    amount: Math.round(subtotal - discount),
  };
}

// Скидка заказа: сохранённая в заказе, а для старых записей без поля discount —
// фактическая, восстановленная из суммы заказа
function getOrderDiscount(order) {
  if (order && order.discount !== undefined && order.discount !== null && order.discount !== "") {
    const d = Number(order.discount);
    if (!Number.isNaN(d)) return d;
  }
  const plants = Array.isArray(order && order.plants) ? order.plants : [];
  const subtotal = plants.reduce((s, p) => s + (Number(p.price) || 0) * (Number(p.count) || 1), 0);
  const totalItems = plants.reduce((s, p) => s + (Number(p.count) || 1), 0);
  if (subtotal > 0 && totalItems >= 2 && order.amount != null) {
    const rate = (1 - Number(order.amount) / subtotal) * 100;
    return Math.max(0, Math.round(rate));
  }
  return 0;
}

// ---------- 5. РАБОТА С РАСТЕНИЯМИ В ФОРМЕ ----------
function updatePlantNumbers() {
  plantList.querySelectorAll("tr").forEach((row, i) => {
    const cell = row.querySelector(".row-number");
    if (cell) cell.textContent = i + 1;
  });
}

function addPlantRow(name = "", price = "", count = 1, scroll = false) {
  const tr = document.createElement("tr");
  // экранируем name/price/count на случай кавычек
  tr.innerHTML = `
    <td class="row-number" style="text-align:center;color:#888;font-size:13px;"></td>
    <td><input type="text" class="plant-name" placeholder="Название" value="${escapeHtml(name)}"></td>
    <td><input type="number" class="plant-count" placeholder="1" min="1" value="${escapeHtml(count)}"></td>
    <td><input type="number" class="plant-price" placeholder="0" min="0" value="${escapeHtml(price)}"></td>
    <td><button type="button" class="btn-remove-plant" title="Удалить">✖</button></td>`;
  plantList.appendChild(tr);
  updatePlantNumbers();
  if (scroll) plantWrapper.scrollTop = plantWrapper.scrollHeight;

  const nameInput  = tr.querySelector(".plant-name");
  const countInput = tr.querySelector(".plant-count");
  const priceInput = tr.querySelector(".plant-price");

  countInput.addEventListener("input", calculateTotal);
  priceInput.addEventListener("input", calculateTotal);

  tr.querySelector(".btn-remove-plant").addEventListener("click", () => {
    tr.remove();
    updatePlantNumbers();
    calculateTotal();
    ensureEmptyRow(false);
  });

  const onInput = () => {
    if (tr === plantList.lastElementChild) ensureEmptyRow(true);
  };
  [nameInput, countInput, priceInput].forEach((inp) => inp.addEventListener("input", onInput));

  // Enter — переход к следующему полю / следующей строке
  [nameInput, countInput, priceInput].forEach((input, idx, arr) => {
    input.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (idx < arr.length - 1) {
        arr[idx + 1].focus();
      } else if (tr.nextElementSibling) {
        tr.nextElementSibling.querySelector(".plant-name").focus();
        tr.nextElementSibling.scrollIntoView({ block: "nearest" });
      }
    });
  });

  calculateTotal();
}

function ensureEmptyRow(scroll = false) {
  const rows = plantList.querySelectorAll("tr");
  if (rows.length === 0) {
    addPlantRow("", "", 1, scroll);
    return;
  }
  const last = rows[rows.length - 1];
  const nameVal  = last.querySelector(".plant-name").value.trim();
  const priceVal = last.querySelector(".plant-price").value.trim();
  const countVal = Number(last.querySelector(".plant-count").value);
  if (nameVal !== "" || priceVal !== "" || countVal > 1) {
    addPlantRow("", "", 1, scroll);
  }
}

function calculateTotal() {
  const plantsArray = [];
  plantList.querySelectorAll("tr").forEach((row) => {
    const name = row.querySelector(".plant-name").value.trim();
    const price = Number(row.querySelector(".plant-price").value) || 0;
    const count = Number(row.querySelector(".plant-count").value) || 1;
    if (name && price > 0) plantsArray.push({ name, price, count });
  });

  const { amount, discount } = calculateOrderAmount(plantsArray, currentDiscount);
  calcTotal.textContent = amount;

  if (discountPercent) discountPercent.textContent = currentDiscount;

  if (discount > 0) {
    calcDiscount.textContent = Math.round(discount);
    discountText.style.display = "block";
  } else {
    discountText.style.display = "none";
  }
}

// ---------- 6. МОДАЛЬНОЕ ОКНО ----------
function openModal(isEdit = false) {
  modalOverlay.classList.remove("hidden");
  if (isEdit) return;

  modalTitle.textContent = "Новый покупатель";
  editIdInput.value = "";
  btnDeleteOrder.classList.add("hidden");
  form.reset();
  plantList.innerHTML = "";
  currentDiscount = Number(settings.discount) || 0; // для нового заказа берём текущую скидку из настроек

  // дата создания = сейчас
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  $("input-created").value = now.toISOString().slice(0, 16);

  radioType[0].checked = true;
  toggleDeliveryType("pickup");

  // список ТК — из настроек
  fillCompanies(settings.companies);

  ensureEmptyRow(false);
}

function closeModal() {
  modalOverlay.classList.add("hidden");
}

function toggleDeliveryType(type) {
  const isPickup = type === "pickup";
  blockPickup.classList.toggle("hidden", !isPickup);
  blockDelivery.classList.toggle("hidden", isPickup);
  selectStatusPickup.classList.toggle("hidden", !isPickup);
  selectStatusDelivery.classList.toggle("hidden", isPickup);
}

function fillCompanies(companies) {
  const select = $("input-company");
  const current = select.value;
  select.innerHTML = `<option value="">-- Выберите --</option>`;
  (companies || []).forEach((c) => {
    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = c;
    select.appendChild(opt);
  });
  if (current) select.value = current;
}

// ---------- 7. СОХРАНЕНИЕ ФОРМЫ ----------
form.addEventListener("submit", async (e) => {
  e.preventDefault();

  // собираем растения
  const plantsArray = [];
  plantList.querySelectorAll("tr").forEach((row) => {
    const name = row.querySelector(".plant-name").value.trim();
    const price = Number(row.querySelector(".plant-price").value);
    const count = Number(row.querySelector(".plant-count").value);
    if (name && price > 0 && count > 0) plantsArray.push({ name, price, count });
  });

  if (plantsArray.length === 0) {
    showToast("Добавьте хотя бы одно растение (название и цена > 0)", "error");
    return;
  }

  // валидация
  const nickname = $("input-nickname").value.trim();
  if (!nickname) {
    showToast("Укажите никнейм", "error");
    return;
  }

  const { amount } = calculateOrderAmount(plantsArray, currentDiscount);
  const type = document.querySelector('input[name="delivery-type"]:checked').value;

  const data = {
    nickname,
    plants: plantsArray,
    amount,
    discount: currentDiscount,
    createdAt: $("input-created").value,
    type,
    status: type === "pickup" ? selectStatusPickup.value : selectStatusDelivery.value,
    isPaid: $("input-paid").checked,
    isMemoOffered: $("input-memo").checked,
  };

  if (type === "pickup") {
    data.pickupDate = $("input-pickup-date").value;
    data.scheduledDate = data.pickupDate;
  } else {
    data.fullname       = $("input-fullname").value.trim();
    data.phone          = $("input-phone").value.trim();
    data.pvz            = $("input-pvz").value.trim();
    data.company        = $("input-company").value;
    data.deliveryPayment = $("input-delivery-payment").value;
    data.deliveryCost   = Number($("input-delivery-cost").value) || 0;
    data.deliveryDate   = $("input-delivery-date").value;
    data.scheduledDate  = data.deliveryDate;
  }

  const editId = editIdInput.value;

  try {
    if (editId) {
      await updateOrder(editId, data);
      showToast("Заказ обновлён", "success");
    } else {
      await createOrder(data);
      showToast("Заказ добавлен", "success");
    }
    closeModal();
    await loadOrders();
  } catch (error) {
    showToast("Не удалось сохранить: " + error.message, "error");
  }
});

btnDeleteOrder.addEventListener("click", async () => {
  const id = editIdInput.value;
  if (!id) return;
  if (!confirm("Вы уверены, что хотите удалить этот заказ?")) return;

  try {
    await deleteOrder(id);
    showToast("Заказ удалён", "success");
    closeModal();
    await loadOrders();
  } catch (error) {
    showToast("Не удалось удалить: " + error.message, "error");
  }
});

// ---------- 8. ОТРИСОВКА СПИСКА ----------
function renderOrders() {
  container.innerHTML = "";

  const query = searchInput.value.toLowerCase().trim();

  const filtered = orders.filter((o) => {
    const matchStatus = currentFilterStatus === "all" || o.status === currentFilterStatus;
    const matchPaid   = !filterPaid.checked   || o.isPaid === true;
    const matchUnpaid = !filterUnpaid.checked || o.isPaid === false;
    const matchMemo   = !filterMemo.checked   || !o.isMemoOffered;

    let matchDeliveryUnpaid = true;
    if (filterDeliveryUnpaid.checked) {
      matchDeliveryUnpaid = o.type === "delivery" &&
        (!o.deliveryPayment || o.deliveryPayment === "Не оплачено");
    }

    const matchDate = !filterDate.value ||
      (o.scheduledDate && o.scheduledDate.startsWith(filterDate.value));

    const plantsString = Array.isArray(o.plants)
      ? o.plants.map((p) => p.name).join(" ").toLowerCase()
      : "";

    const matchQuery = !query ||
      (o.nickname && o.nickname.toLowerCase().includes(query)) ||
      plantsString.includes(query) ||
      (o.fullname && o.fullname.toLowerCase().includes(query)) ||
      String(o.amount).includes(query);

    return matchStatus && matchPaid && matchUnpaid && matchMemo &&
           matchDeliveryUnpaid && matchDate && matchQuery;
  }).sort((a, b) => {
    // заказы без даты получения/самовывоза — наверх, дальше свежие по дате создания
    const dateOf = (o) => o.scheduledDate || (o.type === "pickup" ? o.pickupDate : o.deliveryDate) || "";
    const da = dateOf(a);
    const db = dateOf(b);
    if (!da !== !db) return !da ? -1 : 1;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });

  emptyMessage.classList.toggle("hidden", filtered.length > 0);
  tableEl.classList.toggle("hidden", filtered.length === 0);

  filtered.forEach((o) => {
    const tr = document.createElement("tr");
    tr.dataset.id = o.id;

    // растения — экранируем
    const plantsHTML = Array.isArray(o.plants)
      ? o.plants.map((p, i) =>
          `${i + 1}. ${escapeHtml(p.name)} <span style="color:#888;font-size:12px;">(${escapeHtml(p.count || 1)} шт)</span> — ${formatMoney(p.price)}`
        ).join("<br>")
      : escapeHtml(o.plants || "");

    // доставка
    let deliveryHTML = "";
    if (o.type === "pickup") {
      deliveryHTML = `<strong>Самовывоз:</strong><br>${formatDateTime(o.pickupDate, true)}`;
    } else {
      const company = escapeHtml(o.company || "Отправка (не заполнено)");
      const name    = escapeHtml(o.fullname || "-");
      const phone   = escapeHtml(o.phone || "-");
      const pvz     = escapeHtml(o.pvz || "-");
      const delPay  = escapeHtml(o.deliveryPayment || "Не оплачено");
      const delCost = o.deliveryCost ? ` (${formatMoney(o.deliveryCost)})` : "";
      deliveryHTML = `
        <strong>${company}</strong><br>
        ${name}<br>
        ${phone}<br>
        ${pvz}<br>
        <span style="color:${delPay === "Оплачено" ? "#2e7d32" : "#888"};font-size:11px;">
          Доставка: ${delPay}${delCost}
        </span>`;
    }

    const transferDate = o.type === "pickup"
      ? formatDateTime(o.pickupDate, true)
      : formatDateTime(o.deliveryDate, false);

    const paymentBadge = o.isPaid
      ? '<span class="payment-badge paid">Оплачен</span>'
      : '<span class="payment-badge unpaid">Не оплачен</span>';

    tr.innerHTML = `
      <td data-label="Никнейм"><strong>${escapeHtml(o.nickname)}</strong></td>
      <td data-label="Растения" style="font-size:13px;">${plantsHTML}</td>
      <td data-label="Сумма" style="font-weight:bold;color:#2e7d32;">${formatMoney(o.amount)}</td>
      <td data-label="Статус"><span class="status-badge">${escapeHtml(o.status)}</span></td>
      <td data-label="Оплата">${paymentBadge}</td>
      <td data-label="Доставка" style="font-size:12px;line-height:1.4;">${deliveryHTML}</td>
      <td data-label="Дата передачи" style="font-size:13px;font-weight:bold;">${transferDate}</td>`;
    container.appendChild(tr);
  });
}

// ---------- 9. РЕДАКТИРОВАНИЕ ----------
function openEdit(id) {
  const o = orders.find((x) => String(x.id) === String(id));
  if (!o) return;

  openModal(true);
  modalTitle.textContent = "Редактировать заказ";
  editIdInput.value = o.id;
  btnDeleteOrder.classList.remove("hidden");
  currentDiscount = getOrderDiscount(o); // у старого заказа — его собственная скидка, не из настроек

  $("input-nickname").value = o.nickname || "";
  $("input-created").value  = o.createdAt || "";
  $("input-paid").checked   = !!o.isPaid;
  $("input-memo").checked   = !!o.isMemoOffered;

  // заполняем список ТК из настроек, потом выставляем значение
  fillCompanies(settings.companies);

  if (o.type === "pickup") {
    radioType[0].checked = true;
    toggleDeliveryType("pickup");
    $("input-pickup-date").value = o.pickupDate ? o.pickupDate.slice(0, 16) : "";
    selectStatusPickup.value = o.status;
  } else {
    radioType[1].checked = true;
    toggleDeliveryType("delivery");
    $("input-fullname").value   = o.fullname || "";
    $("input-phone").value      = o.phone || "";
    $("input-pvz").value        = o.pvz || "";
    $("input-company").value    = o.company || "";
    $("input-delivery-payment").value = o.deliveryPayment || "Не оплачено";
    $("input-delivery-cost").value    = o.deliveryCost || 0;
    $("input-delivery-date").value    = o.deliveryDate ? o.deliveryDate.slice(0, 10) : "";
    selectStatusDelivery.value = o.status;
  }

  plantList.innerHTML = "";
  if (Array.isArray(o.plants)) {
    o.plants.forEach((p) => addPlantRow(p.name, p.price, p.count || 1, false));
  }
  ensureEmptyRow(false);
  calculateTotal();
}

// ---------- 10. СОБЫТИЯ ----------
btnOpenModal.addEventListener("click", () => openModal(false));
btnCloseModal.addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

radioType.forEach((r) => r.addEventListener("change", (e) => toggleDeliveryType(e.target.value)));

filterBtns.forEach((btn) => {
  btn.addEventListener("click", (e) => {
    filterBtns.forEach((b) => b.classList.remove("active"));
    e.target.classList.add("active");
    currentFilterStatus = e.target.getAttribute("data-filter");
    renderOrders();
  });
});

filterPaid.addEventListener("change", (e) => {
  if (e.target.checked) filterUnpaid.checked = false;
  renderOrders();
});
filterUnpaid.addEventListener("change", (e) => {
  if (e.target.checked) filterPaid.checked = false;
  renderOrders();
});
filterMemo.addEventListener("change", renderOrders);
filterDeliveryUnpaid.addEventListener("change", renderOrders);
filterDate.addEventListener("change", renderOrders);
btnResetDate.addEventListener("click", () => { filterDate.value = ""; renderOrders(); });

// поиск — через debounce (300 мс)
searchInput.addEventListener("input", debounce(renderOrders, 300));

container.addEventListener("click", (e) => {
  const tr = e.target.closest("tr");
  if (tr) openEdit(tr.dataset.id);
});

// ---------- 11. СТАРТ ----------
applyTheme(settings.theme);
loadOrders();