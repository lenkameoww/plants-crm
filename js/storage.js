// js/storage.js — работа с localStorage: настройки и кэш

const SETTINGS_KEY = "app_settings";
const ORDERS_CACHE_KEY = "orders_cache";

/**
 * Настройки по умолчанию.
 * Если в localStorage ничего нет — используем эти значения.
 */
const DEFAULT_SETTINGS = {
  discount: 10,                                   // скидка в % при покупке от 2 растений
  companies: ["СДЭК", "5Post", "Почта России", "Озон"],
  theme: "light",                                 // "light" | "dark"
  statsPeriod: "month",                           // выбранный период на странице статистики
};

/**
 * Загружает настройки из localStorage.
 * Если чего-то не хватает — добирает из DEFAULT_SETTINGS.
 */
export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch (e) {
    console.warn("Не удалось прочитать настройки, использую значения по умолчанию", e);
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Сохраняет настройки целиком.
 */
export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch (e) {
    console.error("Не удалось сохранить настройки", e);
    return false;
  }
}

/**
 * Применяет тему (light/dark) к <body>.
 * Вызывается на каждой странице при загрузке.
 */
export function applyTheme(theme) {
  const t = theme === "dark" ? "dark" : "light";
  document.body.classList.toggle("dark-theme", t === "dark");
}

/**
 * Кэш заказов — последний успешный ответ API.
 * Нужен как fallback, если json-server недоступен.
 */
export function saveOrdersCache(orders) {
  try {
    localStorage.setItem(ORDERS_CACHE_KEY, JSON.stringify(orders));
  } catch (e) {
    console.warn("Не удалось сохранить кэш заказов", e);
  }
}

export function loadOrdersCache() {
  try {
    const raw = localStorage.getItem(ORDERS_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn("Не удалось прочитать кэш заказов", e);
    return null;
  }
}

/**
 * Полная очистка пользовательских данных (кнопка «Сбросить всё»).
 * НЕ трогает json-server — только localStorage.
 */
export function clearAllStorage() {
  localStorage.removeItem(SETTINGS_KEY);
  localStorage.removeItem(ORDERS_CACHE_KEY);
  // на всякий случай — старый ключ из первой версии
  localStorage.removeItem("customers");
}