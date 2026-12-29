import { ART } from './art.js';
import { WORDS } from './words.js';
import { HABITS, TASKS, LOW, CUSTOM_SEAL } from './tasks.js';

const KEY = 'ottisk-v1';
const PLATES = 6;
const TAU = 9;
const PAPER = [236, 229, 211];
const DAY_STARTS_AT = 4; // до четырёх утра ещё идёт вчерашний день
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const $ = (s, r = document) => r.querySelector(s);

/* ---------- разметка без innerHTML: всё, что введено руками, попадает только в текст ---------- */
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((x) => x != null && x !== false));
  return n;
}

/* ---------- даты ---------- */
const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const todayKey = () => keyOf(new Date(Date.now() - DAY_STARTS_AT * 36e5));
const shiftDay = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
const fmt = (k, o) => dateOf(k).toLocaleDateString('ru-RU', o);
const plural = (n, a, b, c) => {
  const t = n % 100, u = n % 10;
  return t > 10 && t < 20 ? c : u === 1 ? a : u > 1 && u < 5 ? b : c;
};

/* ---------- состояние ---------- */
const fresh = () => ({ v: 1, habits: HABITS.map((h) => ({ id: h.id, on: true, name: h.name, min: h.min })), days: {}, now: {}, skip: {} });
const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

function clean(raw) {
  const s = fresh();
  if (!raw || typeof raw !== 'object') return s;
  if (Array.isArray(raw.habits)) {
    const seen = new Set();
    const list = raw.habits.slice(0, 16).filter((h) => h && /^[a-z0-9]{1,24}$/.test(h.id) && !seen.has(h.id) && seen.add(h.id))
      .map((h) => ({ id: h.id, on: h.on !== false, name: str(h.name, 40), min: int(h.min, 1, 240, 10) }));
    for (const h of s.habits) if (!seen.has(h.id)) list.push(h);
    s.habits = list;
  }
  for (const [k, d] of Object.entries(raw.days || {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || !d || !Array.isArray(d.done)) continue;
    s.days[k] = {
      done: [...new Set(d.done.filter((x) => typeof x === 'string' && /^[a-z0-9]{1,24}$/.test(x)))].slice(0, 16),
      n: int(d.n, 1, 16, 6), low: d.low === true, art: d.art == null ? null : int(d.art, 0, 99999, 0),
    };
  }
  for (const h of ['read', 'watch']) s.now[h] = str(raw.now?.[h], 80);
  for (const [k, v] of Object.entries(raw.skip || {})) if (/^[a-z0-9]{1,24}$/.test(k)) s.skip[k] = int(v, 0, 9999, 0);
  return s;
}

let S = fresh();
try { S = clean(JSON.parse(localStorage.getItem(KEY))); } catch { /* пустое или битое хранилище: начинаем с чистого листа */ }
let saveFailed = false;
function save() {
  const t = S.days[now]; // выключила или добавила дело: сегодняшний лист считает по-новому
  if (t?.done.length) t.n = new Set([...active().map((h) => h.id), ...t.done]).size;
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch { saveFailed = true; }
  $('#warn').hidden = !saveFailed;
}

let now = todayKey();
let view = now;
let tab = 'today';
let open = null;
const shown = new Set();

const active = () => S.habits.filter((h) => h.on);
const meta = (id) => HABITS.find((h) => h.id === id) || { ...CUSTOM_SEAL, id, low: 5 };
const nameOf = (h) => h.name || meta(h.id).name || 'Без названия';
const day = (k) => S.days[k] || { done: [], n: active().length || 1, low: false, art: null };
const nextArt = () => Math.max(-1, ...Object.values(S.days).filter((d) => d.done.length).map((d) => d.art ?? -1)) + 1;
const artOf = (k) => (day(k).done.length && day(k).art != null ? day(k).art : nextArt()) % ART.length;
function platesOf(d) {
  const n = d.done.length;
  if (!n) return 0;
  return n >= d.n ? PLATES : Math.min(PLATES - 1, Math.ceil((PLATES * n) / d.n));
}
const doneBefore = (id, k) => Object.entries(S.days).filter(([x, d]) => x < k && d.done.includes(id)).length;

function taskFor(h, k, low) {
  const list = TASKS[h.id];
  if (low) return LOW[h.id] || ['Самая маленькая часть', 'Сделай пять минут и остановись.'];
  if (!list) return ['', ''];
  return list[(doneBefore(h.id, k) + (S.skip[h.id] || 0)) % list.length];
}
function wordsFor(k) {
  const sets = WORDS.length / 5;
  const i = ((doneBefore('korean', k) + (S.skip.korean || 0)) % sets) * 5;
  return WORDS.slice(i, i + 5);
}
const minutes = (h, low) => (low ? meta(h.id).low : h.min);

/* ---------- печать гравюры ---------- */
const cache = new Map();
function prepare(i, small) {
  const id = i + (small ? 's' : '');
  if (cache.has(id)) return cache.get(id);
  const job = (async () => {
    const img = new Image();
    img.src = `art/${id}.webp`;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight, N = w * h;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, w, h).data;
    const C = ART[i].c, q = new Float32Array(7);
    const cum = new Uint8Array(N * (PLATES - 1)); // видимость точки после 1..5 досок
    for (let p = 0; p < N; p++) {
      const o = p * 4;
      let min = 1e9, sum = 0;
      for (let j = 0; j < 7; j++) {
        const a = px[o] - C[j][0], b = px[o + 1] - C[j][1], d = px[o + 2] - C[j][2];
        q[j] = Math.sqrt(a * a + b * b + d * d);
        if (q[j] < min) min = q[j];
      }
      for (let j = 0; j < 7; j++) { q[j] = Math.exp((min - q[j]) / TAU); sum += q[j]; }
      let run = 0;
      for (let s = 1; s < PLATES; s++) { run += q[s]; cum[p * (PLATES - 1) + s - 1] = (255 * (run + (q[0] * s) / PLATES)) / sum; }
    }
    return { w, h, px, cum };
  })();
  job.catch(() => cache.delete(id));
  cache.set(id, job);
  if (!small && [...cache.keys()].filter((k) => !String(k).endsWith('s')).length > 3) {
    const old = [...cache.keys()].find((k) => !String(k).endsWith('s') && k !== id);
    cache.delete(old);
  }
  return job;
}
function paint(canvas, art, s) {
  canvas.width = art.w; canvas.height = art.h;
  const g = canvas.getContext('2d'), out = g.createImageData(art.w, art.h), d = out.data, { px, cum } = art;
  for (let p = 0, N = art.w * art.h; p < N; p++) {
    const o = p * 4, a = s >= PLATES ? 1 : s <= 0 ? 0 : cum[p * (PLATES - 1) + s - 1] / 255;
    d[o] = PAPER[0] + (px[o] - PAPER[0]) * a;
    d[o + 1] = PAPER[1] + (px[o + 1] - PAPER[1]) * a;
    d[o + 2] = PAPER[2] + (px[o + 2] - PAPER[2]) * a;
    d[o + 3] = 255;
  }
  g.putImageData(out, 0, 0);
}

let onSheet = { art: -1, s: -1 };
let printing = 0;
let wanted = '';
async function printSheet() {
  const i = artOf(view), s = platesOf(day(view));
  if (wanted === `${i}/${s}`) return; // этот лист уже печатается или напечатан
  wanted = `${i}/${s}`;
  const turn = ++printing;
  const base = $('#base'), wet = $('#wet'), fig = $('#print');
  const before = onSheet;
  fig.style.setProperty('--ratio', `640 / ${ART[i].h}`);
  let art;
  try { art = await prepare(i); fig.classList.remove('failed'); } catch { if (turn === printing) { fig.classList.add('failed'); wanted = ''; } return; }
  if (turn !== printing) return;
  onSheet = { art: i, s };
  wet.getAnimations().forEach((a) => a.cancel());
  if (before.art === i && s > before.s && !calm.matches) {
    paint(base, art, before.s);
    paint(wet, art, s);
    wet.hidden = false;
    const m = 'linear-gradient(100deg, #000 40%, transparent 60%)';
    wet.style.maskImage = m; wet.style.webkitMaskImage = m;
    const run = wet.animate([{ maskPosition: '100% 0', webkitMaskPosition: '100% 0' }, { maskPosition: '0% 0', webkitMaskPosition: '0% 0' }], { duration: 900, easing: 'cubic-bezier(.22,1,.36,1)' });
    try { await run.finished; } catch { return; }
    if (turn !== printing) return;
  }
  paint(base, art, s);
  wet.hidden = true;
}

/* ---------- экран «Сегодня» ---------- */
const icon = (id) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#' + id); s.append(u);
  return s;
};

function toggle(id) {
  const d = structuredClone(day(view));
  const was = d.done.includes(id);
  if (!d.done.length) d.art = nextArt();
  d.done = was ? d.done.filter((x) => x !== id) : [...d.done, id];
  d.n = Math.max(1, new Set([...active().map((h) => h.id), ...d.done]).size);
  S.days[view] = d;
  if (!d.done.length && !d.low) delete S.days[view];
  save();
  if (!was && navigator.vibrate) navigator.vibrate(12);
  renderToday(was ? null : id);
  const n = d.done.length;
  $('#live').textContent = was ? 'Печать снята' : n >= d.n ? 'Лист готов, все дела сделаны' : `Сделано ${n} из ${d.n}`;
}

function row(h, stamped) {
  const m = meta(h.id), d = day(view), done = d.done.includes(h.id), low = d.low;
  const [short, long] = taskFor(h, view, low), min = minutes(h, low), isOpen = open === h.id;
  const sub = h.id === 'korean' && !low ? wordsFor(view).slice(0, 3).map((w) => w[0]).join(', ') : (h.id === 'read' || h.id === 'watch') && S.now[h.id] ? S.now[h.id] : short;
  const li = el('li', { class: 'row' + (done ? ' done' : '') + (isOpen ? ' open' : '') });
  li.append(
    el('button', {
      class: 'seal' + (stamped === h.id ? ' hit' : ''), type: 'button', id: 'seal-' + h.id, 'aria-pressed': String(done),
      'aria-label': `${nameOf(h)}: ${done ? 'сделано, снять печать' : 'поставить печать'}`, onclick: () => toggle(h.id),
    }, el('span', { class: 'ko', lang: 'ko' }, m.seal)),
    el('button', {
      class: 'what', type: 'button', id: 'what-' + h.id, 'aria-expanded': String(isOpen), 'aria-controls': 'more-' + h.id,
      onclick: () => { open = isOpen ? null : h.id; renderToday(); },
    }, el('span', { class: 'name' }, nameOf(h)), sub ? el('span', { class: 'sub' }, sub) : null, el('span', { class: 'min' }, `${min} мин`), icon('i-down')),
  );
  if (isOpen) li.append(more(h, m, low, short, long, min));
  return li;
}

function wordList(k, low) {
  return el('ul', { class: 'words' }, wordsFor(k).map(([ko, ru]) => {
    const right = el('span');
    const draw = () => { const v = low || shown.has(ko); b.setAttribute('aria-expanded', String(v)); right.textContent = v ? ru : 'перевод'; right.className = v ? 'ru' : 'ru off'; };
    const b = el('button', { type: 'button', onclick: () => { if (!shown.delete(ko)) shown.add(ko); draw(); } }, el('span', { lang: 'ko', class: 'w' }, ko), right);
    draw();
    return el('li', {}, b);
  }));
}

function more(h, m, low, short, long, min) {
  const box = el('div', { class: 'more', id: 'more-' + h.id });
  if (short && (h.id === 'korean' ? !low : S.now[h.id])) box.append(el('p', { class: 'task' }, short));
  if (long) box.append(el('p', {}, long));
  if (h.id === 'korean') box.append(wordList(view, low));
  if (h.id === 'read' || h.id === 'watch') {
    const f = 'now-' + h.id;
    box.append(el('label', { htmlFor: f }, h.id === 'read' ? 'Что сейчас читаю' : 'Что сейчас смотрю'),
      el('input', { id: f, type: 'text', maxLength: 80, value: S.now[h.id] || '', autocomplete: 'off', placeholder: h.id === 'read' ? 'Книга и страница' : 'Дорама или аниме, номер серии', oninput: (e) => { S.now[h.id] = e.target.value; save(); } }));
  }
  const acts = el('div', { class: 'acts' }, el('button', { class: 'btn quiet', type: 'button', onclick: () => startTimer(h, min, view, low) }, `Таймер, ${min} мин`));
  if (!low && TASKS[h.id]) {
    acts.append(el('button', { class: 'btn quiet', type: 'button', id: 'swap-' + h.id, 'aria-label': h.id === 'korean' ? 'Другие слова' : 'Другое задание', onclick: () => { S.skip[h.id] = (S.skip[h.id] || 0) + 1; save(); renderToday(); } }, h.id === 'korean' ? 'Другие' : 'Другое'));
  }
  box.append(acts);
  if (doneBefore(h.id, view) < 3) box.append(el('p', { class: 'means' }, el('span', { lang: 'ko' }, m.seal), ` на печати значит «${m.means}»`));
  return box;
}

function renderToday(stamped) {
  const keep = document.activeElement?.id;
  const d = day(view), hs = active(), n = d.done.length, total = d.n;
  const rel = view === now ? 'Сегодня' : view === shiftDay(now, -1) ? 'Вчера' : fmt(view, { weekday: 'long' }).replace(/^./, (c) => c.toUpperCase());
  $('#rel').textContent = rel;
  $('#date').textContent = view === now || view === shiftDay(now, -1) ? fmt(view, { weekday: 'long', day: 'numeric', month: 'long' }) : fmt(view, { day: 'numeric', month: 'long' });
  $('#back').hidden = view === now;
  const s = platesOf(d);
  $('#caption').textContent = !hs.length ? 'Включи хотя бы одно дело во вкладке «Дела».' : !n ? 'Чистый лист. Сделай любое дело и нажми на его печать.'
    : s >= PLATES ? `Лист готов: «${ART[artOf(view)].t}».` : `Сделано ${n} из ${total}. Гравюра проявляется.`;
  $('#print').setAttribute('aria-label', n ? `Гравюра «${ART[artOf(view)].t}», напечатано слоёв: ${s} из ${PLATES}. Открыть крупно` : 'Чистый лист. Открыть крупно');

  const first = shiftDay(now, -6);
  $('#week').replaceChildren(...Array.from({ length: 7 }, (_, i) => {
    const k = shiftDay(first, i), x = day(k), f = x.done.length ? Math.max(0.15, platesOf(x) / PLATES) : 0;
    return el('li', {}, el('button', {
      type: 'button', id: 'd-' + k, class: (k === view ? 'cur' : '') + (k === now ? ' now' : ''), 'aria-current': k === view ? 'date' : null,
      'aria-label': `${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}: ${x.done.length ? `сделано ${x.done.length} из ${x.n}` : 'пусто'}`,
      onclick: () => { view = k; open = null; renderToday(); },
    }, el('span', { class: 'leaf', style: `--f:${f}` }), el('span', { class: 'dow' }, fmt(k, { weekday: 'short' }))));
  }));

  for (const b of document.querySelectorAll('#mode button')) b.setAttribute('aria-pressed', String((b.dataset.low === '1') === d.low));
  $('#list').replaceChildren(...hs.map((h) => row(h, stamped)));
  if (keep === 'back' && view === now) $('#d-' + now).focus({ preventScroll: true });
  else if (keep && document.activeElement?.id !== keep) document.getElementById(keep)?.focus({ preventScroll: true });
  $('#feed').hidden = view !== now || !hs.length;
  printSheet();
}

function setLow(low) {
  const d = structuredClone(day(view));
  d.low = low;
  if (low || d.done.length) S.days[view] = d; else delete S.days[view];
  save(); renderToday();
}

/* ---------- таймер ---------- */
const T = { id: null, day: null, name: '', left: 0, total: 1, end: 0, on: false, tick: 0, lock: null, want: false, pick: 0 };
const dlg = $('#timer');
async function wake(on) {
  T.want = on;
  try {
    if (!on) { const l = T.lock; T.lock = null; await l?.release(); return; }
    if (!('wakeLock' in navigator) || (T.lock && !T.lock.released)) return;
    const l = await navigator.wakeLock.request('screen');
    if (!T.want || (T.lock && !T.lock.released)) await l.release(); else T.lock = l;
  } catch { /* экран просто погаснет, таймер это переживёт */ }
}
let audio;
function chime() {
  try {
    const t = audio.currentTime;
    [523, 659].forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f; g.gain.setValueAtTime(0, t + i * 0.35);
      g.gain.linearRampToValueAtTime(0.07, t + i * 0.35 + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.35 + 1.6);
      o.connect(g).connect(audio.destination); o.start(t + i * 0.35); o.stop(t + i * 0.35 + 1.7);
    });
  } catch { /* без звука */ }
}
const TKEY = 'ottisk-timer';
function keepTimer() { // телефон может выгрузить страницу, пока идёт серия: таймер должен это пережить
  const { id, day: k, low, feed, total, left, end, on } = T;
  try { if (id) localStorage.setItem(TKEY, JSON.stringify({ id, k, low, feed, total, left, end, on })); else localStorage.removeItem(TKEY); } catch { /* без запаса */ }
}
function fillTimer(h, k, low, feed) {
  const [a, b] = taskFor(h, k, low);
  Object.assign(T, { id: h.id, day: k, low, feed, name: nameOf(h) });
  $('#t-title').textContent = feed && a ? `${nameOf(h)}: ${a[0].toLowerCase()}${a.slice(1)}` : a || nameOf(h);
  $('#t-text').textContent = b;
  $('#t-words').replaceChildren(...(h.id === 'korean' ? [wordList(k, low)] : []));
  $('#t-other').hidden = !feed || feedPool().length < 2;
  lead(feed ? 'Сначала вот это, потом лента, если ещё захочется.' : '');
}
const lead = (t) => { $('#t-lead').textContent = t; $('#t-lead').hidden = !t; };
function runTimer() { clearInterval(T.tick); T.tick = setInterval(tick, 250); wake(T.on); tick(); keepTimer(); }
function startTimer(h, min, k, low, feed) {
  if (!feed && T.id && T.left > 0) { // уже идёт: показать, а не сбросить
    if (T.id !== h.id || T.day !== k) lead('Этот таймер ещё идёт. Останови его, чтобы начать другой.');
    dlg.showModal(); tick(); return;
  }
  audio ||= new (window.AudioContext || window.webkitAudioContext || function () {})();
  audio.resume?.();
  fillTimer(h, k, low, feed);
  Object.assign(T, { total: min * 60, left: min * 60, end: Date.now() + min * 6e4, on: true });
  if (!dlg.open) dlg.showModal();
  runTimer();
}
function restoreTimer() {
  try {
    const t = JSON.parse(localStorage.getItem(TKEY)), h = t && S.habits.find((x) => x.id === t.id);
    if (!h || !/^\d{4}-\d\d-\d\d$/.test(t.k) || !(t.total > 0) || Date.now() - t.end > 12 * 36e5) { localStorage.removeItem(TKEY); return; }
    fillTimer(h, t.k, !!t.low, !!t.feed);
    Object.assign(T, { total: t.total, left: t.left, end: t.end, on: t.on });
    runTimer();
  } catch { /* старой записи нет */ }
}
function tick() {
  $('#mini').hidden = !T.id || dlg.open;
  if (!T.id) { document.title = 'Оттиск'; return; }
  if (T.on) T.left = Math.max(0, Math.ceil((T.end - Date.now()) / 1000));
  const t = `${Math.floor(T.left / 60)}:${pad(T.left % 60)}`, over = T.left === 0;
  if ($('#t-clock').textContent !== t) $('#t-clock').textContent = t;
  $('#t-bar').style.transform = `scaleX(${1 - T.left / T.total})`;
  $('#t-pause').textContent = T.on ? 'Пауза' : 'Продолжить';
  $('#t-pause').hidden = over;
  $('#mini-t').textContent = over ? 'Время вышло' : t;
  $('#mini-n').textContent = T.name;
  document.title = `${t} – Оттиск`;
  if (over && T.on) {
    T.on = false; clearInterval(T.tick); wake(false); keepTimer(); chime(); navigator.vibrate?.([80, 120, 80]);
    $('#live').textContent = 'Время вышло';
  }
}
function pause() {
  if (T.on) { T.left = Math.max(1, Math.ceil((T.end - Date.now()) / 1000)); T.on = false; } else { T.end = Date.now() + T.left * 1000; T.on = true; }
  wake(T.on); tick(); keepTimer();
}
function stopTimer() {
  T.id = null; T.on = false; clearInterval(T.tick); wake(false); keepTimer();
  if (dlg.open) dlg.close();
  tick();
}
// закрытое окно только сворачивает таймер, сбрасывает его одна кнопка «Остановить»
dlg.addEventListener('close', () => { tick(); if (!T.feed) lead(''); if (tab === 'today' && open === 'korean') renderToday(); });
$('#t-fold').onclick = () => dlg.close();
$('#mini').onclick = () => { dlg.showModal(); tick(); };
$('#t-pause').onclick = pause;
$('#t-stop').onclick = stopTimer;
$('#t-done').onclick = () => {
  const { id, day: k } = T;
  stopTimer();
  if (tab !== 'today') go('today');
  view = k; // начатое до четырёх утра засчитывается в тот день, когда началось
  if (day(k).done.includes(id)) renderToday(); else toggle(id);
  $('#top').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' });
};

function feedPool() {
  const done = day(now).done, order = ['draw', 'read', 'korean', 'body'];
  const left = active().filter((h) => !done.includes(h.id));
  const easy = left.filter((h) => order.includes(h.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return easy.length ? easy : left;
}
function insteadOfFeed(step) {
  if (!step && T.id) { dlg.showModal(); tick(); return; }
  view = now;
  const pool = feedPool();
  if (!pool.length) { $('#caption').textContent = 'Все дела на сегодня сделаны. Листай спокойно.'; $('#top').scrollIntoView(); return; }
  T.pick = step ? T.pick + 1 : 0;
  const h = pool[T.pick % pool.length];
  startTimer(h, meta(h.id).low, now, true, true);
}
$('#feed').onclick = () => insteadOfFeed(false);
$('#t-other').onclick = () => insteadOfFeed(true);

/* ---------- крупный просмотр ---------- */
const big = $('#big');
async function showBig(k) {
  const d = day(k), i = artOf(k), s = platesOf(d);
  const names = d.done.map((id) => S.habits.find((h) => h.id === id)).filter(Boolean).map(nameOf).join(', ').toLowerCase();
  $('#b-title').textContent = d.done.length ? ART[i].t : 'Чистый лист';
  $('#b-text').textContent = (d.done.length ? 'Утагава Хиросигэ, «Сто знаменитых видов Эдо», 1856–1858. ' : 'Сюжет откроется с первым сделанным делом. ')
    + (names ? `Сделано: ${names}.` : '');
  $('#b-day').textContent = fmt(k, { day: 'numeric', month: 'long', year: 'numeric' });
  $('#b-canvas').style.aspectRatio = `640 / ${ART[i].h}`;
  big.showModal();
  try { paint($('#b-canvas'), await prepare(i), s); } catch { $('#b-text').textContent = 'Картинка не загрузилась. Проверь интернет и открой её ещё раз.'; }
}
$('#print').onclick = () => showBig(view);
$('#b-close').onclick = () => big.close();
big.addEventListener('click', (e) => { if (e.target === big) big.close(); });

/* ---------- альбом ---------- */
let watcher;
function renderAlbum() {
  const keys = Object.keys(S.days).filter((k) => S.days[k].done.length).sort().reverse();
  const box = $('#sheets');
  watcher?.disconnect();
  watcher = new IntersectionObserver((es) => es.forEach(async (e) => {
    if (!e.isIntersecting) return;
    watcher.unobserve(e.target);
    try { paint(e.target, await prepare(+e.target.dataset.art, true), +e.target.dataset.s); } catch { /* останется чистый лист */ }
  }), { rootMargin: '300px' });
  $('#a-empty').hidden = keys.length > 0;
  $('#a-sum').hidden = !keys.length;
  const full = keys.filter((k) => platesOf(S.days[k]) >= PLATES).length;
  $('#a-days').textContent = `${keys.length} ${plural(keys.length, 'лист', 'листа', 'листов')}` + (full ? `, полностью ${plural(full, 'напечатан', 'напечатаны', 'напечатано')} ${full}` : '');
  $('#a-counts').replaceChildren(...S.habits.map((h) => [h, keys.filter((k) => S.days[k].done.includes(h.id)).length]).filter(([h, n]) => n || h.on)
    .map(([h, n]) => el('div', {}, el('dt', {}, nameOf(h)), el('dd', {}, `${n} ${plural(n, 'раз', 'раза', 'раз')}`))));
  const months = new Map();
  for (const k of keys) { const m = k.slice(0, 7); months.has(m) ? months.get(m).push(k) : months.set(m, [k]); }
  box.replaceChildren(...[...months].map(([m, ks]) => el('section', {}, el('h2', {}, fmt(m + '-01', { month: 'long', year: 'numeric' }).replace(' г.', '').replace(/^./, (c) => c.toUpperCase())),
    el('ul', { class: 'grid' }, ks.map((k) => {
      const i = artOf(k), c = el('canvas', { width: 176, height: 264 });
      c.dataset.art = i; c.dataset.s = platesOf(S.days[k]); c.style.aspectRatio = `640 / ${ART[i].h}`;
      watcher.observe(c);
      return el('li', {}, el('button', { type: 'button', 'aria-label': `${fmt(k, { day: 'numeric', month: 'long' })}, «${ART[i].t}», сделано ${S.days[k].done.length} из ${S.days[k].n}`, onclick: () => showBig(k) }, c, el('span', {}, String(dateOf(k).getDate()))));
    })))));
}

/* ---------- дела и перенос ---------- */
function renderHabits(focus) {
  $('#habits').replaceChildren(...S.habits.map((h) => {
    const f = 'h-' + h.id, custom = !HABITS.some((x) => x.id === h.id);
    return el('li', { class: h.on ? '' : 'off' },
      el('input', { type: 'checkbox', class: 'sw', checked: h.on, 'aria-label': `Показывать «${nameOf(h)}»`, onchange: (e) => { h.on = e.target.checked; e.target.closest('li').className = h.on ? '' : 'off'; save(); } }),
      el('input', { type: 'text', id: f, value: h.name, maxLength: 40, 'aria-label': 'Название дела', placeholder: 'Название', autocomplete: 'off', oninput: (e) => { h.name = e.target.value; save(); } }),
      el('input', { type: 'number', inputMode: 'numeric', min: 1, max: 240, value: h.min, 'aria-label': `Минут на «${nameOf(h)}»`, onchange: (e) => { h.min = int(e.target.value, 1, 240, 10); e.target.value = h.min; save(); } }),
      el('span', { class: 'unit' }, 'мин'),
      custom ? el('button', { type: 'button', class: 'icon', 'aria-label': `Удалить «${nameOf(h)}»`, onclick: () => removeHabit(h) }, icon('i-x')) : null);
  }));
  $('#habits').classList.toggle('own', S.habits.some((h) => !HABITS.some((x) => x.id === h.id)));
  $('#add').disabled = S.habits.length >= 12;
  if (focus) $('#h-' + focus)?.focus();
}
function removeHabit(h) {
  const at = S.habits.indexOf(h);
  S.habits = S.habits.filter((x) => x !== h); save(); renderHabits();
  const b = el('button', { type: 'button', class: 'link', onclick: () => { S.habits.splice(at, 0, h); save(); renderHabits(h.id); $('#undo').replaceChildren(); } }, 'Вернуть');
  $('#undo').replaceChildren(`Дело «${nameOf(h)}» удалено. `, b); b.focus();
}
$('#add').onclick = () => { const id = 'c' + Date.now().toString(36); S.habits.push({ id, on: true, name: '', min: 10 }); save(); renderHabits(id); };

const b64 = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const pipe = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
// Дни лежат столбцами чисел: так ссылка и через год помещается в одно сообщение.
const dayNum = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
function pack(s) {
  const ks = Object.keys(s.days).sort(), ids = [...new Set([...s.habits.map((h) => h.id), ...ks.flatMap((k) => s.days[k].done)])];
  let p = 0, a = -1;
  const rows = ks.map((k) => {
    const d = s.days[k], r = [dayNum(k) - p, d.done.reduce((m, id) => m + 2 ** ids.indexOf(id), 0), d.n, +d.low, d.art == null ? null : d.art - a];
    p = dayNum(k); if (d.art != null) a = d.art;
    return r;
  });
  return { v: 2, h: s.habits.map((h) => [h.id, +h.on, h.name, h.min]), i: ids, d: [0, 1, 2, 3, 4].map((j) => rows.map((r) => r[j])), w: s.now, s: s.skip };
}
function unpack(c) {
  const days = {}; let p = 0, a = -1;
  c.d[0].forEach((gap, j) => {
    const art = c.d[4][j];
    p += gap; if (art != null) a += art;
    days[new Date(p * 864e5).toISOString().slice(0, 10)] = { done: c.i.filter((_, b) => Math.floor(c.d[1][j] / 2 ** b) % 2), n: c.d[2][j], low: !!c.d[3][j], art: art == null ? null : a };
  });
  return clean({ habits: c.h.map(([id, on, name, min]) => ({ id, on: !!on, name, min })), days, now: c.w, skip: c.s });
}
// Складывает записи двух устройств: ни один день и ни одна печать не пропадают.
function merge(a, b) {
  const r = structuredClone(a), least = (x, y) => (x == null ? y : y == null ? x : Math.min(x, y));
  for (const h of b.habits) {
    const at = r.habits.findIndex((x) => x.id === h.id), std = fresh().habits.find((x) => x.id === h.id);
    if (at < 0) { if (r.habits.length < 16) r.habits.push(h); } else if (JSON.stringify(r.habits[at]) === JSON.stringify(std)) r.habits[at] = h; // здесь не трогали: берём настройку из ссылки
  }
  for (const [k, d] of Object.entries(b.days)) {
    const x = r.days[k];
    r.days[k] = x ? { done: [...new Set([...x.done, ...d.done])], n: Math.max(x.n, d.n), low: x.low && d.low, art: least(x.art, d.art) } : d;
  }
  const used = new Set(); let last = Math.max(-1, ...Object.values(r.days).map((d) => d.art ?? -1));
  for (const k of Object.keys(r.days).sort()) {
    const d = r.days[k]; d.n = Math.max(d.n, d.done.length);
    if (d.art != null && used.has(d.art)) d.art = ++last;
    used.add(d.art);
  }
  for (const h of ['read', 'watch']) r.now[h] ||= b.now[h];
  for (const [k, v] of Object.entries(b.skip)) r.skip[k] = Math.max(r.skip[k] || 0, v);
  return r;
}
async function makeLink() { return `${location.origin}${location.pathname}#k=${b64(await pipe(new TextEncoder().encode(JSON.stringify(pack(S))), new CompressionStream('deflate-raw')))}`; }
async function readCode(text) {
  const code = text.trim().split('#k=').pop();
  if (code.length > 400000) throw new Error('size');
  const raw = JSON.parse(new TextDecoder().decode(await pipe(unb64(code), new DecompressionStream('deflate-raw'))));
  if (raw?.v !== 2) throw new Error('version');
  return unpack(raw);
}
const say = (t) => { $('#m-say').textContent = t; };
$('#m-copy').onclick = async () => {
  try {
    // Safari пускает в буфер обмена только сразу после нажатия, поэтому ссылка передаётся обещанием
    if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': makeLink().then((u) => new Blob([u], { type: 'text/plain' })) })]);
    else await navigator.clipboard.writeText(await makeLink());
    say('Ссылка скопирована. Отправь её себе и открой на другом устройстве.');
  } catch {
    try { $('#m-in').value = await makeLink(); $('#m-in').select(); say('Скопировать само не вышло. Ссылка в поле выше: скопируй её вручную.'); }
    catch { say('Ссылка не получилась: браузер слишком старый. Обнови его и нажми ещё раз.'); }
  }
};
let incoming = null;
const untouched = () => !Object.values(S.days).some((d) => d.done.length) && JSON.stringify(S.habits) === JSON.stringify(fresh().habits);
async function offer(text) {
  try { incoming = await readCode(text); } catch { say('Это не похоже на ссылку переноса. Скопируй её целиком.'); return; }
  const cnt = (s) => Object.values(s.days).filter((d) => d.done.length).length, a = cnt(incoming), b = cnt(S);
  const inLink = `В ссылке ${a} ${plural(a, 'день', 'дня', 'дней')}`;
  const both = !untouched();
  $('#c-h').textContent = both ? 'Объединить записи?' : 'Перенести записи сюда?';
  $('#c-text').textContent = both ? `${inLink}, на этом устройстве ${b}. При объединении все печати и свои дела сохранятся. Если заменить, здешние записи пропадут.` : `${inLink}, здесь пока пусто.`;
  $('#c-yes').textContent = both ? 'Объединить' : 'Перенести';
  $('#c-all').hidden = !both;
  if (!$('#confirm').open) $('#confirm').showModal();
}
$('#m-form').onsubmit = (e) => { e.preventDefault(); const v = $('#m-in').value; if (v.trim()) offer(v); else say('Сначала вставь ссылку в поле.'); };
const accept = (s) => { S = s; view = now; save(); $('#confirm').close(); $('#m-in').value = ''; go('today'); $('#live').textContent = 'Готово, записи перенесены'; };
$('#c-yes').onclick = () => accept(untouched() ? incoming : merge(S, incoming));
$('#c-all').onclick = () => accept(incoming);
$('#c-no').onclick = () => $('#confirm').close();

/* ---------- вкладки ---------- */
function go(t) {
  tab = t;
  for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== t;
  for (const b of document.querySelectorAll('nav button')) t === b.dataset.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  $('#undo').replaceChildren(); say('');
  if (t === 'today') renderToday(); else if (t === 'album') renderAlbum(); else renderHabits();
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => go(b.dataset.tab);
for (const b of document.querySelectorAll('#mode button')) b.onclick = () => setLow(b.dataset.low === '1');
$('#back').onclick = () => { view = now; open = null; renderToday(); };

function newDay() {
  const t = todayKey();
  if (t === now) return;
  if (view === now) view = t;
  now = t; open = null; shown.clear();
  if (tab === 'today') renderToday();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { newDay(); if (T.on) wake(true); } });
setInterval(newDay, 60000);
addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) { try { S = clean(JSON.parse(e.newValue)); go(tab); } catch { /* ждём следующую запись */ } } });

go('today');
restoreTimer();
function fromLink() {
  const h = location.hash;
  if (!h.startsWith('#k=')) return;
  history.replaceState(null, '', location.pathname);
  for (const x of [dlg, big]) if (x.open) x.close();
  go('habit'); offer(h);
}
fromLink();
addEventListener('hashchange', fromLink);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
setTimeout(() => { for (const n of [1, 2]) fetch(`art/${(artOf(now) + n) % ART.length}.webp`).catch(() => {}); }, 3000);
