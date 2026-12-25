// js/api.js — работа с REST API (json-server)

const BASE_URL = "http://localhost:3000";
const TIMEOUT_MS = 8000; // если сервер молчит дольше — считаем ошибкой

/**
 * Обёртка над fetch с таймаутом и проверкой ответа.
 * Бросает Error, если сеть недоступна, таймаут или статус не 2xx.
 */
async function request(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    // DELETE может вернуть пустое тело — не падаем на .json()
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Сервер не ответил вовремя. Проверьте, запущен ли json-server.");
    }
    if (err instanceof TypeError) {
      // fetch кидает TypeError, когда сервер недоступен
      throw new Error("Не удалось связаться с сервером. Запущен ли json-server на порту 3000?");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * GET /orders — получить все заказы.
 */
export async function fetchOrders() {
  const orders = await request(`${BASE_URL}/orders`);
  return Array.isArray(orders) ? orders : [];
}

/**
 * POST /orders — создать заказ.
 * Возвращает созданный объект (с id, который присвоил json-server).
 */
export async function createOrder(order) {
  return request(`${BASE_URL}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });
}

/**
 * PUT /orders/:id — обновить заказ целиком.
 */
export async function updateOrder(id, order) {
  return request(`${BASE_URL}/orders/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });
}

/**
 * DELETE /orders/:id — удалить заказ.
 */
export async function deleteOrder(id) {
  return request(`${BASE_URL}/orders/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}