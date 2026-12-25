// import.js — парсер заметок о продажах → data/orders.json → POST в json-server
// Запуск из корня проекта plants-crm:
//   node scripts/import.js --dry-run     (только посмотреть)
//   node scripts/import.js --replace     (заменить всё в db.json)
//   node scripts/import.js --append      (добавить к существующим)
//   node scripts/import.js data/notes.txt --replace

const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(ROOT, 'db.json');
const OUT_FILE = path.join(DATA_DIR, 'orders.json');
const NOTES_FILE = (process.argv[2] && !process.argv[2].startsWith('--'))
  ? process.argv[2]
  : path.join(DATA_DIR, 'notes.txt');
const API_URL = process.env.API_URL || 'http://localhost:3000';
const MODE = process.argv.includes('--replace') ? 'replace'
           : process.argv.includes('--append')  ? 'append'
           : 'dry';

// ============================================================
// 1. КАНОНИЧЕСКИЙ СЛОВАРЬ СОРТОВ
// ============================================================
const CANONICAL = {
  'анторо': 'Анторо вельвет',
  'анторо вельвет': 'Анторо вельвет',
  'аргентея': 'Аргентея',
  'argentea': 'Аргентея',
  'азлани': 'Азлани',
  'бамбино': 'Бамбино',
  'бамбино аурея': 'Бамбино аурея',
  'бамбино голд': 'Бамбино аурея',
  'батвинг': 'Батвинг',
  'мышь': 'Батвинг',
  'берау': 'Берау',
  'биг форм': 'Ватсониана Биг Форм',
  'ватсониана биг форм': 'Ватсониана Биг Форм',
  'бисма': 'Бисма',
  'бисма платинум': 'Бисма платинум',
  'bisma platinum': 'Бисма платинум',
  'битое стекло': 'Хетерофилла Битое стекло',
  'хетера битое стекло': 'Хетерофилла Битое стекло',
  'хетерофилла битое стекло': 'Хетерофилла Битое стекло',
  'блек вельвет': 'Блек вельвет',
  'блэк вельвет': 'Блек вельвет',
  'блек вельвет пинк': 'Блек вельвет пинк',
  'блэк вельвет пинк': 'Блек вельвет пинк',
  'бвп': 'Блек вельвет пинк',
  'блек лиф': 'Ватсониана Блэк Лиф',
  'блэк лиф': 'Ватсониана Блэк Лиф',
  'ватсониана блэк лиф': 'Ватсониана Блэк Лиф',
  'блек стем': 'Макрориза Блек Стем',
  'блек стем зеленая': 'Макрориза Блек Стем',
  'макрориза блек стем': 'Макрориза Блек Стем',
  'макрориза блэк стэм': 'Макрориза Блек Стем',
  'блек стем альбо': 'Макрориза Блек Стем альбо',
  'блек стем вар': 'Макрориза Блек Стем альбо',
  'блек стем с варом': 'Макрориза Блек Стем альбо',
  'макрориза блек стем вар': 'Макрориза Блек Стем альбо',
  'брансифолия': 'Брансифолия',
  'веном': 'Веном',
  'вены': 'Ватсониана белые вены',
  'белые вены': 'Ватсониана белые вены',
  'ватсониана белые вены': 'Ватсониана белые вены',
  'ноид': 'Ватсониана ноид',
  'ватсониана ноид': 'Ватсониана ноид',
  'прайд': 'Ватсониана Прайд оф Куруп',
  'прайд оф куруп': 'Ватсониана Прайд оф Куруп',
  'ватсониана прайд оф куруп': 'Ватсониана Прайд оф Куруп',
  'ватсониана прайд': 'Ватсониана Прайд оф Куруп',
  'риплз': 'Ватсониана Риплз',
  'ватса риплз': 'Ватсониана Риплз',
  'ватсониана риплз': 'Ватсониана Риплз',
  'ватсона риплз': 'Ватсониана Риплз',
  'риплз пинк': 'Ватсониана Риплз пинк',
  'ripples pink': 'Ватсониана Риплз пинк',
  'тиффани': 'Ватсониана Тиффани',
  'ватсониана тиффани': 'Ватсониана Тиффани',
  'грааль': 'Грааль',
  'холи грейл': 'Грааль',
  'holy grail': 'Грааль',
  'драгон мун': 'Драгон Мун',
  'дыхание': 'Хетерофилла Дыхание дракона',
  'дыхание дракона': 'Хетерофилла Дыхание дракона',
  'хетерофилла дыхание дракона': 'Хетерофилла Дыхание дракона',
  'единорог': 'Единорог',
  'green unicorn': 'Единорог',
  'юникорн': 'Единорог',
  'жаклин': 'Жаклин',
  'жаклин аурея': 'Жаклин аурея',
  'зебрина': 'Зебрина',
  'инферналис': 'Инферналис',
  'калимантан': 'Ретикулата Калимантан',
  'ретикулата калимантан': 'Ретикулата Калимантан',
  'ретикулата': 'Ретикулата',
  'кальмар': 'Кальмар',
  'летающий кальмар': 'Кальмар',
  'кобра': 'Лонгилоба Кобра вариегатная',
  'кобра вар': 'Лонгилоба Кобра вариегатная',
  'лонгилоба кобра вар': 'Лонгилоба Кобра вариегатная',
  'кортхалси': 'Кортхалси',
  'кринкл': 'Кукулата Кринклс',
  'кринклс': 'Кукулата Кринклс',
  'кукулата кринклс': 'Кукулата Кринклс',
  'cucullata crinkles': 'Кукулата Кринклс',
  'кринклс альбо': 'Кукулата Кринклс альбо',
  'кукулата кринклс альбо': 'Кукулата Кринклс альбо',
  'cucullata crinkles albo': 'Кукулата Кринклс альбо',
  'принц': 'Принц Курупа',
  'принц курупа': 'Принц Курупа',
  'куруп': 'Принц Курупа',
  'лейла': 'Лейла',
  'lailah': 'Лейла',
  'локо': 'Локо',
  'loco': 'Локо',
  'лоуи': 'Лонгилоба Лоуи Комплекс',
  'лоуи комплекс': 'Лонгилоба Лоуи Комплекс',
  'лоуи компоекс': 'Лонгилоба Лоуи Комплекс',
  'longiloba lowii complex': 'Лонгилоба Лоуи Комплекс',
  'лонгилоба лоуи': 'Лонгилоба Лоуи Комплекс',
  'лонгилоба лоуи комплекс': 'Лонгилоба Лоуи Комплекс',
  'милк': 'Лонгилоба милк',
  'сп милк': 'Лонгилоба милк',
  'лонгилоба милк': 'Лонгилоба милк',
  'лонгилоба сп милк': 'Лонгилоба милк',
  'макрориза': 'Макрориза альбо',
  'макрориза вар': 'Макрориза альбо',
  'макрориза альбо': 'Макрориза альбо',
  'махарани': 'Махарани',
  'махарани альбо': 'Махарани альбо',
  'мело': 'Мело',
  'мело альбо': 'Мело альбо',
  'металлик блю': 'Хетерофилла металлик блю',
  'хетерофилла металлик блю': 'Хетерофилла металлик блю',
  'металлик блю аурея': 'Хетерофилла металлик блю аурея',
  'хетерофилла металлик блю аурея': 'Хетерофилла металлик блю аурея',
  'нэрроу борнео': 'Лонгилоба нэрроу сп Борнео',
  'сп борнео': 'Лонгилоба нэрроу сп Борнео',
  'лонгилоба нэрроу сп борнео': 'Лонгилоба нэрроу сп Борнео',
  'небула': 'Небула',
  'небула империалис': 'Небула',
  'небула элейн': 'Небула элейн',
  'нобилис': 'Нобилис',
  'нобилис новый': 'Нобилис',
  'нобилис пинк': 'Нобилис пинк',
  'одора': 'Одора батик',
  'одора батик': 'Одора батик',
  'олани': 'Олани',
  'полли': 'Полли',
  'полли аурея': 'Полли аурея',
  'полли минт': 'Полли минт',
  'портора': 'Портора',
  'полтора': 'Портора',
  'принцепс': 'Принцепс',
  'пунчак': 'Пунчак',
  'пунчак борнео': 'Пунчак Борнео',
  'ред вейн': 'Лонгилоба Ред Вейн',
  'лонгилоба ред вейн': 'Лонгилоба Ред Вейн',
  'ред грей': 'Ред Грей',
  'ред секрет': 'Купрея',
  'регал шилдс': 'Регал Шилдс',
  'регал': 'Регал Шилдс',
  'регал шилдс аурея': 'Регал Шилдс аурея',
  'регал аурея': 'Регал Шилдс аурея',
  'регал аурея зеленая': 'Регал Шилдс аурея',
  'регал зеленый аурея': 'Регал Шилдс аурея',
  'реверса': 'Реверса',
  'сабрина': 'Сабрина',
  'сабрина старая': 'Сабрина',
  'забрина': 'Сабрина',
  'седении': 'Седении',
  'сухирманиана': 'Седении',
  'лонгилоба сильвер': 'Лонгилоба Сильвер',
  'сильвер драгон': 'Серебряный Дракон аурея',
  'сильвер драгон аурея': 'Серебряный Дракон аурея',
  'silver dragon': 'Серебряный Дракон аурея',
  'симпо': 'Симпо',
  'симпо альбо': 'Симпо альбо',
  'синуата': 'Синуата',
  'скальпрум': 'Скальпрум',
  'скат': 'Стингрей',
  'стингрей': 'Стингрей',
  'стингрей вар': 'Стингрей вар',
  'таринг харимау': 'Таринг харимау',
  'телепузик': 'Телепузик',
  'тини дансер': 'Тини Дансер',
  'танцор': 'Тини Дансер',
  'хетерофилла сильвер': 'Хетерофилла Сильвер',
  'хетерофила сильвер': 'Хетерофилла Сильвер',
  'фрайдек': 'Фрайдек',
  'фрайдек тату': 'Фрайдек Тату',
  'чайи': 'Чайи',
  'чаи': 'Чайи',
  'чаии': 'Чайи',
  'чантриери': 'Чантриери',
  'чантри': 'Чантриери',
  'чантриери пинк': 'Чантриери пинк',
  'шкура дракона': 'Шкура дракона',
  'шкура': 'Шкура дракона',
  'шкура дракона аурея': 'Шкура дракона аурея',
  'шкура дракона ауреа': 'Шкура дракона аурея',
  'шкура минт': 'Шкура дракона минт',
  'принцесса юкатан пинк': 'Принцесса Юкатан Пинк',
  'юкатан пинк': 'Принцесса Юкатан Пинк',
  'марк': 'Марк Кемпбелл',
  'марк кемпбелл': 'Марк Кемпбелл',
  'лонгилоба': 'Лонгилоба',
  'ватсу блэк лиф': 'Ватсониана Блэк Лиф',
  'ватсу блек лиф': 'Ватсониана Блэк Лиф',
  'ватса прайд': 'Ватсониана Прайд оф Куруп',
  'лаутер': 'Лаутербахиана',
  'лаутербахиана': 'Лаутербахиана',
  'портей': 'Портей',
  'ниндзя': 'Ниндзя',
  'перпл': 'Лонгилоба Перпл',
  'телетубис': 'Телепузик',
  'розовый дракон': 'Розовый Дракон',
  'нью гвинея голд': 'Нью Гвинея голд',
  'плюмбея нигра': 'Плюмбея Нигра',
  'балун харт': 'Балун Харт',
  'единорога': 'Единорог',
  'рэд грей': 'Ред Грей',
  'рэд сикрет': 'Купрея',
  'ред сикрет': 'Купрея',
  'рэд секрет': 'Купрея',
  'шилдс': 'Регал Шилдс',
  'макроризы': 'Макрориза альбо',
  'макроризы вар': 'Макрориза альбо',
  'тини': 'Тини Дансер',
  'лайтнинг': 'Ватсониана Лайтнинг',
  'стекло': 'Хетерофилла Битое стекло',
  'таринг': 'Таринг харимау',
  'телепузики': 'Телепузик',
  'веномы': 'Веном',
  'аrgеntea': 'Аргентея',
  'bаllоon нeart': 'Балун Харт',
  'nоbilis pink': 'Нобилис пинк',
  'drаgоn sсаlе mint': 'Шкура дракона минт',
  'бpaнcифoлия': 'Брансифолия',
  'cкaльпрум': 'Скальпрум',
  'беpау': 'Берау',
  'лейлa': 'Лейла',
  'ватсониана блек лиф': 'Ватсониана Блэк Лиф',
  'нерроу борнео': 'Лонгилоба нэрроу сп Борнео',
  'лонгилоба нерроу сп борнео': 'Лонгилоба нэрроу сп Борнео',
  'небула елейн': 'Небула элейн',
};

// ============================================================
// 2. ХЕЛПЕРЫ
// ============================================================
function normalizeName(s) {
  return s.toLowerCase()
    .replace(/[ёэ]/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalize(name) {
  if (!name) return null;
  const norm = normalizeName(name);
  if (CANONICAL[norm]) return CANONICAL[norm];

  // убрать скобочное уточнение: "локо (узкая нарроу)" → "локо"
  const noParen = norm.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  if (CANONICAL[noParen]) return CANONICAL[noParen];

  // префиксное совпадение: "сильвер драгон кл" → "сильвер драгон" (берём самый длинный ключ)
  let best = null;
  let bestLen = 0;
  for (const [key, val] of Object.entries(CANONICAL)) {
    if (norm === key || norm.startsWith(key + ' ')) {
      if (key.length > bestLen) { best = val; bestLen = key.length; }
    }
  }
  return best;
}

// Границы слова для кириллицы: \b в JS работает только с ASCII
const ADDRESS_RE = /(?<![\p{L}\p{N}])(ул|улица|проспект|пр-т|пр|дом|кв|мкр|мкрн|район|область|обл|г\.|город|переулок|шоссе|бульвар|б-р|микрорайон|республика|край)(?![\p{L}\p{N}])/iu;
const SHIPPING_RE = /(?<![\p{L}\p{N}])(ОТПРАВКА|ПОЧТА|ОЗОН|СДЭК|5\s*ПОСТ|5POST|ДОСТАВКА)(?![\p{L}\p{N}])/iu;
const SWAP_RE = /(?<![\p{L}\p{N}])меняем\s+на(?![\p{L}\p{N}])/iu;
const STATUS_WORDS_RE = /(?<![\p{L}\p{N}])(ОПЛАЧЕНО|ОПЛАЧЕНА|ОПЛАЧЕЧНО|ОПЛАЧПНО|ОПЛАЧЕН|УПЛОЧЕНО|УПЛАЧЕНО|САМОВЫВОЗ|САМОВЫОВОЗ|ОТПРАВКА|ПРОДАНО|ПРОДАН|БРОНЬ|БРОНИРОВАТЬ|ЖДУ\s+ОПЛАТУ|ЖД[ЕЁ]Т|ПРЕДОПЛАТА|ПАМЯТКА|ПРИСЛАТЬ|ФОТО\s+ВЫБРАТЬ|ДОПЛАТА|ОПЛАТА|ПОЧТА|ОЗОН|СДЭК|5\s*ПОСТ|5POST|АЛТ|ДОСТАВКА|СЕГОДНЯ|ПОДЕЛИТЬ|ОТДЕЛЬНО)(?![\p{L}\p{N}])/iu;
const PHONE_RE = /\+?\d[\d\s().\-]{8,}\d/;
const PHONE_ONLY_RE = /^\+?[\d\s().\-]{9,}$/;
const DIMS_RE = /\d+\s*[*хx×]\s*\d+\s*[*хx×]\s*\d+/i;
const WEEKDAY_RE = /(?<![\p{L}\p{N}])(ПН|ВТ|СР|ЧТ|ПТ|СБ|ВС)(?![\p{L}\p{N}])/iu;
const FULLNAME_RE = /^[А-ЯЁ][а-яё]+(?:\s+[А-ЯЁ][а-яё]+){1,2}$/;
const NOISE_RE = /^(оплата\s+сразу|доставка(\s+сразу|\s+оплачена)?|5\s*пост|5post|попробовать\s+озон|подписать|также|без\s+всего|самовывоз|11ого|она|пользователь)(\s|$)/i;

function looksLikePhone(s) {
  const t = s.trim();
  if (!/\d{7,}/.test(t.replace(/\D/g, ''))) return false;
  if (/^\+?[\d\s().\-]+$/.test(t) && t.replace(/\D/g, '').length >= 10) return true;
  const m = t.match(PHONE_RE);
  if (!m) return false;
  const digits = m[0].replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 12;
}

function isGroupLabel(line) {
  return /^(клубни|детки|клубень|детка)\s*:?\s*$/i.test(line.trim());
}

function isNoiseLine(line) {
  return NOISE_RE.test(line.trim()) || isGroupLabel(line) || /^[а-яё]+$/.test(line.trim());
}

function isCalcLine(line) {
  const t = line.trim();
  if (/^итого(?![а-яё])/iu.test(t)) return true;
  if (/\d\s*%/.test(t) && /[=₽]/.test(t)) return true;
  if (/\d\s*\+\s*\d/.test(t) && /=/.test(t)) return true;
  if (/^со\s+скидкой/iu.test(t)) return true;
  if (/^[\d\s]+₽?$/.test(t) && t.replace(/\D/g, '').length >= 4) return true;
  return false;
}

// Определяем, является ли строка «служебной» (доставка/упаковка/адрес)
function isPureStatusLine(line) {
  const t = line.trim();
  if (!STATUS_WORDS_RE.test(t)) return false;
  const rest = t.replace(new RegExp(STATUS_WORDS_RE.source, 'giu'), ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return rest === '';
}

function isDeliveryLine(line) {
  const l = line.toLowerCase();
  const t = line.trim();
  if (l.includes('газета') || l.includes('слоя') || l.includes('слой')) return true;
  if (l.includes('утеплител')) return true;
  if (l.includes('сдэк') || l.includes('сдек') || l.includes('5пост') || l.includes('5 пост') || l.includes('озон')) return true;
  if (l.includes('пвз')) return true;
  if (looksLikePhone(t)) return true;
  if (/^\d{5,6}$/.test(t)) return true;
  if (ADDRESS_RE.test(line)) return true;
  if (/адрес|фио|телефон|^тел/i.test(line) || /тел\.?\s*[:.]/i.test(line)) return true;
  if (FULLNAME_RE.test(t.replace(/[,.\s]+$/, ''))) return true;
  if (DIMS_RE.test(t)) return true;
  if (/^\d+\s*[хx×]\s*\d+$/.test(t)) return true; // размеры
  if (/\b\d{1,2}[:\-]\d{2}\b/.test(line) && !/\d{2,5}\s*₽/.test(line)) return true; // время
  return false;
}

function looksLikeAddress(line) {
  const t = line.trim();
  if (ADDRESS_RE.test(t)) return true;
  if (/\d/.test(t) && /,/.test(t)) return true; // "Зеленоград, савелкинский 12"
  if (/\d+\s*[ак](?![а-яё])/i.test(t)) return true; // 14к5, 25 к1, 15-а
  if (/\d+\s*(?:стр|корп|корпус|оф)\.?\s*\d+/i.test(t)) return true;
  if (/^[А-ЯЁ][А-ЯЁа-яё\-]+\s+(?:[А-ЯЁа-яё\-]+\s+){0,2}\d+[а-яё]?\s*$/.test(t)) return true;
  return false;
}

const NAME_WORD_RE = /^[А-ЯЁ][а-яё]*(?:\s*\.)?(?:\s+[А-ЯЁ][а-яё]*(?:\s*\.)?){1,2}$/;
const FIO_3_RE = /[А-ЯЁ][а-яё\-]+\s+[А-ЯЁ][а-яё\-]+\s+[А-ЯЁ][а-яё\-]+/g;
const FIO_INIT_RE = /[А-ЯЁ][а-яё\-]+\s+[А-ЯЁ]\.\s*[А-ЯЁ]\./;
const SURNAME_RE = /(?:ов|ев|ёв|ин|ын|ова|ева|ёва|ина|ына|ская|цкая|ая|яя|ко|ук|юк|ич|ян|дзе|швили|их|ых)$/i;

// ФИО из строки адреса/телефона: "… Логинова Олеся Александровна, 8950…", "Калиновская О. С."
function extractFullname(text) {
  const m3 = text.match(FIO_3_RE);
  if (m3) {
    for (const s of m3) {
      const w = s.split(/\s+/);
      if (SURNAME_RE.test(w[0]) || /(?:вич|вна|чна|ична)$/.test(w[1])) return s;
    }
  }
  const mi = text.match(FIO_INIT_RE);
  if (mi) return mi[0];
  return '';
}

// Транспортная компания: 5Post / СДЭК / Озон / Почта России (по первому упоминанию)
function detectCompany(text) {
  const m = text.match(/(5\s*пост|5post|сдэк|сдек|озон|почт[а-яё]*)/i);
  if (!m) return '';
  const v = m[1].toLowerCase();
  if (/^5/.test(v)) return '5Post';
  if (/^сд/.test(v)) return 'СДЭК';
  if (/^оз/.test(v)) return 'Озон';
  return 'Почта России';
}

function absorbDelivery(line, d) {
  const t = line.trim();
  if (!d.phone) {
    const m = t.match(PHONE_RE);
    if (m) {
      const digits = m[0].replace(/\D/g, '');
      if (digits.length >= 10 && digits.length <= 12) d.phone = m[0].trim();
    }
  }
  const maybeName = t
    .replace(PHONE_RE, ' ')
    .replace(/^фио\s*:?\s*/i, '')
    .replace(/^тел[а-я.]*\s*:?\s*/i, '')
    .replace(/\bмой номер телефона\b/iu, ' ')
    .replace(/[,.\s]+$/, '')
    .trim();
  if (!d.fullname) {
    if (NAME_WORD_RE.test(maybeName)) d.fullname = maybeName;
    else {
      const fio = extractFullname(t);
      if (fio) d.fullname = fio;
    }
  }
  if (ADDRESS_RE.test(t) && !d.pvz) d.pvz = t;
  if (!d.company) d.company = detectCompany(t);
}

function cleanPlantName(name) {
  return name
    .replace(/#\d+/g, ' ')
    .replace(/№\s*\d+/g, ' ')
    .replace(/(?<![\p{L}\p{N}])фото\s*\d*(?![\p{L}\p{N}])/giu, ' ')
    .replace(/\s+с\s+.+$/iu, ' ')
    .replace(/[\-–—,]+\s*$/, ' ')
    .replace(/^\d+\s*[.)]?\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Парсим строку с растением
function parsePlantLine(rawLine) {
  let line = rawLine.trim()
    .replace(/₽/g, '')
    .replace(/(\d)\s*р\.?$/i, '$1')
    .replace(/\s*\.\s*$/, '')
    .trim();

  // ведущее количество: "3 ред секрет", "1 клубень ..."
  // (нумерация списка "1. Сильвер Драгон" количеством не считается)
  let count = 1;
  const lead = line.match(/^(\d+)(\s*[.)])?\s+(?=\S)/);
  if (lead) {
    if (!lead[2]) count = parseInt(lead[1], 10);
    line = line.slice(lead[0].length).trim();
  }

  // слова «клубень/детка» — указание типа посадочного материала, не часть названия
  line = line.replace(/(?<![\p{L}\p{N}])(клубень|клубни|клубня|детка|детки|детку)(?![\p{L}\p{N}])/giu, ' ')
    .replace(/\s+/g, ' ').trim();

  // "N шт по price" / "N шт price"
  let m = line.match(/^(.+?)\s+(\d+)\s*шт\.?\s*(?:по\s*)?(\d+)\s*$/i);
  if (m) {
    return { name: cleanPlantName(m[1]), price: parseInt(m[3], 10), count: parseInt(m[2], 10) * count };
  }

  // "N шт" (без цены)
  m = line.match(/^(.+?)\s+(\d+)\s*шт\.?$/i);
  if (m) return { name: cleanPlantName(m[1]), price: null, count: parseInt(m[2], 10) * count };

  // "меняем на X" → берём X как растение
  if (SWAP_RE.test(line)) {
    const after = line.split(SWAP_RE)[1].trim();
    if (after) {
      const r = parsePlantLine(after);
      if (r) { r.count = count; }
      return r;
    }
  }

  // "по price" при явном количестве: "2 ред секрет по 400"
  m = line.match(/^(.+?)\s+по\s+(\d+)\s*$/i);
  if (m && count > 1) return { name: cleanPlantName(m[1]), price: parseInt(m[2], 10), count };

  // Ищем последнее число в диапазоне цены (50–20000)
  const nums = [...line.matchAll(/\b(\d{2,5})\b/g)];
  let price = null;
  let priceIdx = -1;
  for (let i = nums.length - 1; i >= 0; i--) {
    const n = parseInt(nums[i][1], 10);
    if (n >= 50 && n <= 20000) { price = n; priceIdx = nums[i].index; break; }
  }

  // Имя = всё до цены
  let name = price !== null ? line.slice(0, priceIdx).trim() : line;
  name = cleanPlantName(name);

  return { name, price, count };
}

// Парсим «шапку» заказа: никнейм + флаги
function parseHeader(line) {
  const l = line;
  const m = l.match(STATUS_WORDS_RE);

  let nickname = m ? l.slice(0, m.index).trim() : l.trim();
  const rest = m ? l.slice(m.index) : '';

  // убрать хвостовые скобки из ника: "Анна (девушка сердечки)"
  // — оставляем как есть, но добавим в ник
  nickname = nickname.replace(/[:,]+$/, '').trim();
  nickname = nickname.replace(/\s+(ПН|ВТ|СР|ЧТ|ПТ|СБ|ВС)$/iu, '').trim();
  nickname = nickname.replace(/[,\s]+$/, '').trim() || 'Без имени';

  // Определяем тип
  let type = 'pickup';
  if (SHIPPING_RE.test(rest) || SHIPPING_RE.test(nickname)) {
    type = 'delivery';
  }
  // "САМОВЫВОЗ" в rest → pickup

  // Оплата
  let isPaid = (/ОПЛАЧЕНО|УПЛОЧЕНО|ОПЛАЧЕЧНО|ОПЛАЧЕН|ПРОДАНО/i.test(rest)) && !/ЖДУ\s+ОПЛАТУ|ПРЕДОПЛАТА/i.test(rest);
  if (/ЖДУ\s+ОПЛАТУ|ПРЕДОПЛАТА/i.test(rest)) isPaid = false;
  if (/ФОТО\s+ВЫБРАТЬ|ПРИСЛАТЬ\s+ФОТО/i.test(rest)) isPaid = false;
  if (/БРОНЬ/i.test(rest)) isPaid = false;

  // Памятка
  let isMemoOffered = !/ПАМЯТКА\s+НЕ/i.test(rest);

  // Статус
  let status = 'В ПРОЦЕССЕ';
  if (/БРОНЬ/i.test(rest)) status = 'В ПРОЦЕССЕ';
  if (/ЖДУ\s+ОПЛАТУ|ПРЕДОПЛАТА/i.test(rest)) status = 'В ПРОЦЕССЕ';
  if (/ПРИСЛАТЬ\s+ФОТО|ФОТО\s+ВЫБРАТЬ/i.test(rest)) status = 'ОЖИДАЕТ СБОРКИ';
  if (/ПРОДАНО/i.test(rest) && isPaid) status = 'ПОЛУЧЕНО';
  if (/ПРОДАН(?!О)/i.test(rest)) status = 'В ПРОЦЕССЕ';

  return { nickname, type, isPaid, isMemoOffered, status, rest };
}

// Похожа ли строка на начало нового заказа (ник + флаги/размеры/день недели)
function isNewOrderStart(line, block) {
  if (!block || !block.lines.length) return false;
  const t = line.trim();
  if (isNoiseLine(t) || isCalcLine(t) || isPureStatusLine(t)) return false;

  const blockHasPlants = block.lines.some((l) => {
    if (isDeliveryLine(l)) return false;
    const p = parsePlantLine(l);
    return p && p.name && canonicalize(p.name);
  });

  const sm = t.match(STATUS_WORDS_RE);
  if (sm) {
    if (sm.index === 0) return false; // строка начинается с флага — это служебная строка
    const prefix = t.slice(0, sm.index).trim();
    const prefPlant = parsePlantLine(prefix);
    if (prefPlant && prefPlant.name && canonicalize(prefPlant.name)) return false; // "Регал Шилдс ФОТО ВЫБРАТЬ"
    if (/^(пункт|адрес|тк|фио|тел|мой номер|выдать|выдача)/i.test(t)) return false; // "Пункт СДЭК: ...", "Адрес СДЭК: ..."
    if (ADDRESS_RE.test(t) || (/\d/.test(t) && /,/.test(t))) return false; // "Пенза, Суворова 111А (СДЭК)"
    return true;
  }

  // заголовок с габаритами посылки: "Настя 18*12*8", "Важничина ... 16*8*8"
  if (DIMS_RE.test(t) && /[A-Za-zА-Яа-яЁё]/.test(t) && !/слой|газет/i.test(t)) return true;

  // день недели/время в шапке: "Покупатель СР 17-17:30"
  if (WEEKDAY_RE.test(t) && blockHasPlants) return true;

  // ник без флагов: "Иван", "Анна", "nickname", "Покупатель тг"
  if (blockHasPlants) {
    const bare = t.replace(/\s+тг$/iu, '').trim();
    const barePlant = parsePlantLine(bare);
    if (/^[A-ZА-ЯЁ][A-Za-zА-ЯЁа-яё.\-]*(?:\s+[A-Za-zА-ЯЁа-яё][A-Za-zА-ЯЁа-яё.\-]*){0,2}$/.test(bare)
        && !/\d/.test(bare)
        && !canonicalize(bare)
        && !(barePlant && barePlant.name && canonicalize(barePlant.name))
        && !isDeliveryLine(bare)) {
      return true;
    }
  }
  return false;
}

// ============================================================
// 3. ПАРСЕР ЗАМЕТОК
// ============================================================
function parseNotes(text) {
  // убрать telegram-префиксы "[24.12.2026 23:00] Elena Kalinkina: "
  text = text.replace(/^\[\d+\.\d+\.\d+ \d+:\d+\] [^:]+:\s*/gm, '');

  const lines = text.split('\n');
  const blocks = [];
  let currentMonth = null;
  let currentBlock = null;

  const monthRe = /Покупател[а-яё]*\s*2?\s*(август|сентябрь|октябрь|ноябрь|декабрь)/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    const mm = line.match(monthRe);
    if (mm) {
      currentMonth = mm[1].toLowerCase();
      if (currentBlock) { blocks.push(currentBlock); currentBlock = null; }
      continue;
    }

    if (line === '') {
      if (currentBlock) { blocks.push(currentBlock); currentBlock = null; }
      continue;
    }

    if (isCalcLine(line)) continue;

    if (!currentMonth) continue; // до первого месяца — пропускаем

    if (currentBlock && isNewOrderStart(line, currentBlock)) {
      blocks.push(currentBlock);
      currentBlock = null;
    }

    if (!currentBlock) currentBlock = { month: currentMonth, lines: [] };
    currentBlock.lines.push(line);
  }
  if (currentBlock) blocks.push(currentBlock);

  return blocks;
}

// ============================================================
// 4. ПОСТ-ОБРАБОТКА: даты, цены, суммы
// ============================================================
const MONTH_NUM = { 'август': 8, 'сентябрь': 9, 'октябрь': 10, 'ноябрь': 11, 'декабрь': 12 };
const YEAR = 2026;

function assignDates(orders) {
  // группируем по месяцу
  const byMonth = {};
  orders.forEach((o) => {
    const m = o._month;
    if (!byMonth[m]) byMonth[m] = [];
    byMonth[m].push(o);
  });

  for (const [month, list] of Object.entries(byMonth)) {
    const m = MONTH_NUM[month];
    const daysInMonth = new Date(YEAR, m, 0).getDate();
    const spreadFrom = m === 12 ? 1 : 3;
    const spreadTo = m === 12 ? 24 : daysInMonth - 1;

    list.forEach((o, i) => {
      const day = spreadFrom + Math.round((i / Math.max(1, list.length - 1)) * (spreadTo - spreadFrom));
      const hour = 10 + (i % 10);
      const minute = (i * 7) % 60;
      const pad = (n) => String(n).padStart(2, '0');

      o.createdAt = `${YEAR}-${pad(m)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;

      // Явная дата ("25 дек") или день недели из заметок — только для актуальных
      // (последних декабрьских) заказов. У завершённых заказов дата синтетическая,
      // но не позже 24 декабря.
      const WD_OFFSET = { 'ЧТ': 0, 'ПТ': 1, 'СБ': 2, 'ВС': 3, 'ПН': 4, 'ВТ': 5, 'СР': 6 };
      let hasPlannedDate = false;
      if (o._tail && o._explicitDay) {
        o.createdAt = `${YEAR}-12-${pad(o._explicitDay)}T${pad(hour)}:${pad(minute)}`;
        hasPlannedDate = true;
      } else if (o._tail && !o._explicitDay && o._explicitWeekday && m === 12 && WD_OFFSET[o._explicitWeekday] !== undefined) {
        const day = 24 + WD_OFFSET[o._explicitWeekday];
        o.createdAt = `${YEAR}-12-${pad(day)}T${pad(hour)}:${pad(minute)}`;
        hasPlannedDate = true;
      }

      // Незавершённые заказы без указанной даты получения/отправки не планируем
      if (o.status !== 'ПОЛУЧЕНО' && !hasPlannedDate) {
        if (o.type === 'pickup') o.pickupDate = ''; else o.deliveryDate = '';
        o.scheduledDate = '';
        return;
      }

      // deliveryDate/pickupDate = createdAt + 1-2 дня
      const created = new Date(o.createdAt);
      const plusDays = hasPlannedDate ? 0 : 1;
      created.setDate(created.getDate() + plusDays);
      const isoDate = created.toISOString().slice(0, 10);
      const isoDateTime = created.toISOString().slice(0, 16);

      if (o.type === 'pickup') {
        o.pickupDate = isoDateTime;
        o.scheduledDate = isoDateTime;
      } else {
        o.deliveryDate = isoDate;
        o.scheduledDate = isoDate;
      }
    });
  }
}

// Все заказы до последних DECEMBER_TAIL декабрьских записей считаем успешно завершёнными
const DECEMBER_TAIL = 8;

function applyCompletion(orders) {
  const dec = [];
  orders.forEach((o, i) => { if (o._month === 'декабрь') dec.push(i); });
  const tail = new Set(dec.slice(-DECEMBER_TAIL));
  orders.forEach((o, i) => {
    o._tail = tail.has(i);
    if (!o._tail) {
      o.status = 'ПОЛУЧЕНО';
      o.isPaid = true;
      o.isMemoOffered = true;
    }
  });
}

// Ручные цены для сортов, которых нет в явных ценах заметок (или для добивки пропусков)
const PRICE_OVERRIDES = {
  'Чантриери пинк': 3000,
  'Ватсониана белые вены': 700,
  'Ватсониана ноид': 1800,
};

function computePrices(orders) {
  // 1. собираем все цены по сорту
  const pricesBySort = {};
  orders.forEach((o) => {
    o.plants.forEach((p) => {
      if (p.price && p.price > 0) {
        if (!pricesBySort[p.name]) pricesBySort[p.name] = [];
        pricesBySort[p.name].push(p.price);
      }
    });
  });

  // 2. добиваем пропуски: ручная цена → медиана → 0
  const unknowns = [];
  orders.forEach((o) => {
    o.plants.forEach((p) => {
      if (!p.price || p.price <= 0) {
        if (PRICE_OVERRIDES[p.name] != null) {
          p.price = PRICE_OVERRIDES[p.name];
          p._priceSource = 'manual';
          return;
        }
        const arr = pricesBySort[p.name];
        if (arr && arr.length) {
          arr.sort((a, b) => a - b);
          p.price = arr[Math.floor(arr.length / 2)];
          p._priceSource = 'median';
        } else {
          p.price = 0;
          p._priceSource = 'unknown';
          unknowns.push({ order: o.nickname, plant: p.name });
        }
      }
    });
  });
  return unknowns;
}

function computeAmounts(orders) {
  orders.forEach((o) => {
    const subtotal = o.plants.reduce((s, p) => s + p.price * p.count, 0);
    const totalItems = o.plants.reduce((s, p) => s + p.count, 0);
    const discountPercent = totalItems >= 2 ? 10 : 0;
    const discount = subtotal * (discountPercent / 100);
    o.amount = Math.round(subtotal - discount);
    o.discount = discountPercent;
  });
}

// ============================================================
// 5. СБОРКА ЗАКАЗОВ
// ============================================================
function buildOrders(blocks) {
  const orders = [];
  const warnings = [];

  for (const block of blocks) {
    const lines = block.lines;
    if (!lines.length) continue;

    let headerLine = lines[0];
    let startIdx = 1;
    while (startIdx < lines.length && isPureStatusLine(lines[startIdx])) {
      headerLine += ' ' + lines[startIdx];
      startIdx++;
    }

    const header = parseHeader(headerLine);
    const plants = [];
    const delivery = { fullname: extractFullname(headerLine), phone: '', pvz: '', company: detectCompany(headerLine) };
    let explicitDay = null;
    let explicitWeekday = null;

    // явная дата из заголовка ("25 дек", "(26 дек)")
    const dm = headerLine.match(/\b(\d{1,2})\s*дек/i);
    if (dm) explicitDay = parseInt(dm[1], 10);

    // день недели в заголовке ("Покупатель САМОВЫВОЗ ПТ 18", "Имя Фамилия 12-13 ВТ")
    const wm = headerLine.match(WEEKDAY_RE);
    if (wm) explicitWeekday = wm[1].toUpperCase();

    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i];
      if (isGroupLabel(line)) continue;

      // "Ватсонианы (Вены, ноид)" — несколько сортов одной строкой
      if (/ватсониан/i.test(line)) {
        const extra = [];
        if (/вены/i.test(line)) extra.push('Ватсониана белые вены');
        if (/ноид/i.test(line)) extra.push('Ватсониана ноид');
        if (extra.length) {
          for (const n of extra) plants.push({ name: n, price: null, count: 1, _raw: line });
          continue;
        }
      }

      // 1) растение
      const parsed = parsePlantLine(line);
      const canonical = parsed && parsed.name ? canonicalize(parsed.name) : null;
      if (canonical) {
        plants.push({ name: canonical, price: parsed.price, count: parsed.count, _raw: line });
        continue;
      }

      // 2) доставка / адрес / телефон
      if (isNoiseLine(line) || isDeliveryLine(line) || looksLikeAddress(line) ||
          ((header.type === 'delivery' || delivery.phone || delivery.pvz) && /^[А-ЯЁ][а-яё\-]+\)?$/.test(line.trim()))) {
        absorbDelivery(line, delivery);
        continue;
      }

      warnings.push(`Не распознан сорт: "${line}" (в заказе "${header.nickname}")`);
    }

    if (plants.length === 0) {
      warnings.push(`Заказ без растений: "${lines[0]}"`);
      continue;
    }

    // определяем type: если есть адрес или телефон → delivery
    let type = header.type;
    if (delivery.pvz || delivery.phone || delivery.fullname) type = 'delivery';

    // если нет данных для отправки → pickup
    if (type === 'delivery' && !delivery.pvz && !delivery.phone && !delivery.fullname) {
      type = 'pickup';
    }

    const order = {
      nickname: header.nickname,
      plants,
      amount: 0,
      createdAt: '',
      type,
      status: header.status,
      isPaid: header.isPaid,
      isMemoOffered: header.isMemoOffered,
      _month: block.month,
      _explicitDay: explicitDay,
      _explicitWeekday: explicitWeekday,
    };

    if (type === 'pickup') {
      order.pickupDate = '';
      order.scheduledDate = '';
    } else {
      order.fullname = delivery.fullname;
      order.phone = delivery.phone;
      order.pvz = delivery.pvz;
      order.company = delivery.company || 'СДЭК';
      order.deliveryPayment = 'Оплата при получении';
      order.deliveryCost = 0;
      order.deliveryDate = '';
      order.scheduledDate = '';
    }

    orders.push(order);
  }

  return { orders, warnings };
}

// ============================================================
// 6. HTTP
// ============================================================
function request(method, url, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const bodyStr = body ? JSON.stringify(body) : null;
    const options = {
      hostname: u.hostname,
      port: u.port || 80,
      path: u.pathname + u.search,
      method,
      headers: bodyStr
        ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr) }
        : {},
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(data ? JSON.parse(data) : null); }
          catch { resolve(data); }
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

// ============================================================
// 7. MAIN
// ============================================================
async function main() {
  if (!fs.existsSync(NOTES_FILE)) {
    console.error(`❌ Файл не найден: ${NOTES_FILE}`);
    process.exit(1);
  }

  const text = fs.readFileSync(NOTES_FILE, 'utf8');
  console.log(`📖 Прочитано: ${NOTES_FILE} (${text.length} симв.)`);

  const blocks = parseNotes(text);
  console.log(`📦 Найдено блоков-заказов: ${blocks.length}`);

  const { orders, warnings } = buildOrders(blocks);
  console.log(`✅ Распознано заказов: ${orders.length}`);

  // пост-обработка
  const unknowns = computePrices(orders);
  applyCompletion(orders);
  assignDates(orders);
  computeAmounts(orders);

  console.log(`⚠️  Не распознано строк: ${warnings.length}`);
  if (warnings.length) {
    console.log('\n--- Предупреждения ---');
    warnings.slice(0, 30).forEach((w) => console.log('  • ' + w));
    if (warnings.length > 30) console.log(`  ... и ещё ${warnings.length - 30}`);
  }

  console.log(`\n💰 Сорта без цены (нужна ручная простановка): ${unknowns.length}`);
  if (unknowns.length) {
    unknowns.forEach((u) => console.log(`  • ${u.plant} (заказ: ${u.order})`));
  }

  // сводка
  const totalAmount = orders.reduce((s, o) => s + o.amount, 0);
  const totalPlants = orders.reduce((s, o) => s + o.plants.reduce((ps, p) => ps + p.count, 0), 0);
  console.log('\n--- Сводка ---');
  console.log(`  Заказов: ${orders.length}`);
  console.log(`  Растений (штук): ${totalPlants}`);
  console.log(`  Общая сумма: ${totalAmount.toLocaleString('ru-RU')} ₽`);
  console.log(`  Оплачено: ${orders.filter((o) => o.isPaid).length}`);
  console.log(`  Не оплачено: ${orders.filter((o) => !o.isPaid).length}`);
  console.log(`  Самовывоз: ${orders.filter((o) => o.type === 'pickup').length}`);
  console.log(`  Отправка: ${orders.filter((o) => o.type === 'delivery').length}`);

  // чистим служебные поля перед сохранением
  const cleanOrders = orders.map((o) => {
    const { _month, _explicitDay, _explicitWeekday, _tail, ...rest } = o;
    rest.plants = rest.plants.map(({ _raw, _priceSource, ...p }) => p);
    return rest;
  });

  // сохраняем локально как JSON
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(cleanOrders, null, 2), 'utf8');
  console.log(`\n💾 Сохранено локально: ${OUT_FILE}`);

  // dry-run → выходим
  if (MODE === 'dry') {
    console.log('\n🔍 Режим --dry-run: в API ничего не отправлено.');
    console.log('Запусти с --replace или --append, чтобы записать.');
    return;
  }

  // бэкап db.json
  if (fs.existsSync(DB_FILE)) {
    const backupName = path.join(ROOT, `db.backup.${Date.now()}.json`);
    fs.copyFileSync(DB_FILE, backupName);
    console.log(`\n🛡️  Бэкап: ${backupName}`);
  }

  // replace → удалить существующие orders
  if (MODE === 'replace') {
    console.log('\n🗑️  Удаляю существующие заказы...');
    let existing = [];
    try { existing = await request('GET', `${API_URL}/orders`); }
    catch (e) { console.error('Не удалось получить существующие заказы:', e.message); }
    for (const o of existing || []) {
      try { await request('DELETE', `${API_URL}/orders/${o.id}`); }
      catch (e) { console.error(`DELETE ${o.id}:`, e.message); }
    }
    console.log(`Удалено: ${(existing || []).length}`);
  }

  // POST все заказы
  console.log('\n⬆️  Загружаю заказы в json-server...');
  let ok = 0, fail = 0;
  for (let i = 0; i < cleanOrders.length; i++) {
    try {
      await request('POST', `${API_URL}/orders`, cleanOrders[i]);
      ok++;
      if ((i + 1) % 10 === 0 || i === cleanOrders.length - 1) {
        process.stdout.write(`\r  Загружено: ${ok}/${cleanOrders.length}`);
      }
    } catch (e) {
      fail++;
      console.error(`\n❌ Ошибка в заказе #${i + 1} (${cleanOrders[i].nickname}): ${e.message}`);
    }
  }
  console.log(`\n\n✅ Готово: ${ok} заказов загружено, ${fail} ошибок.`);
  console.log('Открой http://localhost:3000/index.html — заказы на месте.');
}

main().catch((e) => {
  console.error('💥 Ошибка:', e.message);
  process.exit(1);
});