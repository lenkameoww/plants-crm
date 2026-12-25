// js/settings.js — страница «Настройки»

import { loadSettings, saveSettings, applyTheme, clearAllStorage } from "./storage.js";
import { escapeHtml, showToast } from "./utils.js";

const form            = document.getElementById("settings-form");
const inputDiscount   = document.getElementById("setting-discount");
const companiesList   = document.getElementById("companies-list");
const inputNewCompany = document.getElementById("new-company");
const btnAddCompany   = document.getElementById("btn-add-company");
const companyError    = document.getElementById("company-error");
const themeRadios     = document.querySelectorAll('input[name="theme"]');
const btnResetAll     = document.getElementById("btn-reset-all");

let settings = loadSettings();
let workingCompanies = [...(settings.companies || [])];

// ---------- ИНИЦИАЛИЗАЦИЯ ФОРМЫ ----------
function init() {
  applyTheme(settings.theme);

  inputDiscount.value = settings.discount ?? 10;

  themeRadios.forEach((r) => {
    r.checked = r.value === (settings.theme || "light");
  });

  renderCompanies();
}

// ---------- СПИСОК ТК ----------
function renderCompanies() {
  companiesList.innerHTML = "";
  if (workingCompanies.length === 0) {
    companiesList.innerHTML =
      '<p class="hint">Список пуст. Добавьте хотя бы одну компанию.</p>';
    return;
  }

  workingCompanies.forEach((name, index) => {
    const row = document.createElement("div");
    row.className = "company-row";
    row.innerHTML = `
      <span>${escapeHtml(name)}</span>
      <button type="button" class="btn-remove-company" title="Удалить">✖</button>
    `;
    row.querySelector(".btn-remove-company").addEventListener("click", () => {
      workingCompanies.splice(index, 1);
      renderCompanies();
    });
    companiesList.appendChild(row);
  });
}

btnAddCompany.addEventListener("click", () => {
  const name = inputNewCompany.value.trim();
  companyError.textContent = "";

  if (!name) {
    companyError.textContent = "Введите название компании.";
    return;
  }
  if (name.length > 40) {
    companyError.textContent = "Слишком длинное название (макс. 40 символов).";
    return;
  }
  if (workingCompanies.some((c) => c.toLowerCase() === name.toLowerCase())) {
    companyError.textContent = "Такая компания уже есть в списке.";
    return;
  }

  workingCompanies.push(name);
  inputNewCompany.value = "";
  renderCompanies();
});

inputNewCompany.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    btnAddCompany.click();
  }
});

// ---------- СОХРАНЕНИЕ ----------
form.addEventListener("submit", (e) => {
  e.preventDefault();

  const discountRaw = Number(inputDiscount.value);
  if (Number.isNaN(discountRaw) || discountRaw < 0 || discountRaw > 50) {
    showToast("Скидка должна быть числом от 0 до 50", "error");
    inputDiscount.focus();
    return;
  }

  if (workingCompanies.length === 0) {
    showToast("Добавьте хотя бы одну транспортную компанию", "error");
    return;
  }

  const theme = document.querySelector('input[name="theme"]:checked')?.value || "light";

  const newSettings = {
    ...settings,
    discount: discountRaw,
    companies: [...workingCompanies],
    theme,
  };

  const ok = saveSettings(newSettings);
  if (!ok) {
    showToast("Не удалось сохранить настройки", "error");
    return;
  }

  settings = newSettings;
  applyTheme(theme);
  showToast("Настройки сохранены", "success");
});

// ---------- СБРОС ----------
btnResetAll.addEventListener("click", () => {
  if (!confirm("Удалить все настройки и локальный кэш?\n\nЗаказы на сервере (json-server) НЕ удаляются.")) {
    return;
  }
  clearAllStorage();
  showToast("Локальные данные сброшены. Перезагружаем…", "info");
  setTimeout(() => location.reload(), 800);
});

// ---------- СТАРТ ----------
init();