// js/utils.js — общие утилиты, используются во всех модулях

/**
 * Экранирует HTML-спецсимволы, чтобы пользовательский ввод
 * нельзя было использовать для XSS-атаки.
 * Пример: "<img src=x onerror=alert(1)>" превратится в текст.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * "Задерживает" вызов функции: пока пользователь печатает,
 * функция не запускается на каждую букву, а ждёт паузу.
 * Нужно для поиска, чтобы не перерисовывать таблицу 20 раз.
 */
export function debounce(fn, delay = 300) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * Форматирует дату в вид "11 декабря" или "11 декабря, 15:30".
 * На вход — строка из input[type=datetime-local] или date.
 */
export function formatDateTime(dateTimeStr, showTime = false) {
  if (!dateTimeStr) return "Не указана";
  const [datePart, timePart] = String(dateTimeStr).split("T");
  if (!datePart) return "Не указана";

  const [year, month, day] = datePart.split("-");
  const months = [
    "января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря",
  ];
  const mStr = months[parseInt(month, 10) - 1];

  if (showTime && timePart) {
    return `${parseInt(day, 10)} ${mStr}, ${timePart.slice(0, 5)}`;
  }
  return `${parseInt(day, 10)} ${mStr}`;
}

/**
 * Форматирует деньги: 12345 -> "12 345 ₽".
 */
export function formatMoney(value) {
  const num = Number(value) || 0;
  return num.toLocaleString("ru-RU") + "\u00A0₽";
}

/**
 * Показывает всплывающее сообщение внизу экрана.
 * type: "success" | "error" | "info"
 */
export function showToast(message, type = "info") {
  let toast = document.getElementById("app-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "app-toast";
    document.body.appendChild(toast);
  }
  toast.className = `app-toast show ${type}`;
  toast.textContent = message;

  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.classList.remove("show");
  }, 3000);
}

/**
 * Показывает индикатор загрузки в контейнере.
 * Используется, пока идёт fetch.
 */
export function showLoading(container, text = "Загружаем данные...") {
  if (!container) return;
  container.innerHTML = `
    <div class="state-block loading-state">
      <div class="spinner"></div>
      <p>${escapeHtml(text)}</p>
    </div>
  `;
}

/**
 * Показывает блок ошибки с кнопкой "Повторить".
 * onRetry — функция, которая вызовется при клике на кнопку.
 */
export function showError(container, message, onRetry) {
  if (!container) return;
  container.innerHTML = `
    <div class="state-block error-state">
      <p>⚠️ ${escapeHtml(message)}</p>
      <button type="button" class="btn primary" id="btn-retry">Повторить</button>
    </div>
  `;
  if (typeof onRetry === "function") {
    container.querySelector("#btn-retry").addEventListener("click", onRetry);
  }
}