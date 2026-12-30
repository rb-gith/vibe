'use strict';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- Settings (only the language is kept) ---------- */
const KEY = 'vibe-settings';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* first use */ }
let lang = saved.lang === 'en' || saved.lang === 'it' ? saved.lang : /^it\b/i.test(navigator.language || '') ? 'it' : 'en';
const tr = (key, ...args) => args.reduce((s, a) => s.replace('{}', () => a), TEXT[lang][key]);
function setLang(next) {
  lang = next;
  try { localStorage.setItem(KEY, JSON.stringify({ lang })); } catch (e) { /* works without saving */ }
  renderMenu(); render();
}
const decimals = (v, n) => { const s = v.toFixed(n); return lang === 'it' ? s.replace('.', ',') : s; };

/* ---------- Measuring ---------- */
const COUNT = 2;                 // seconds to lay the phone down
const CUT = 1;                   // the last second is left out: the tap on Stop shakes the phone
const ENOUGH = 3;                // seconds that must remain
const SHOWN = 3;                 // seconds in the graph
const TURNS_FROM = 3;            // slower rhythms (steps, a train) are hardly something turning

let state = 'idle';              // idle | asking | count | on | done
let problem = null, run = 0, wake = null;
let countEnd = 0, countTimer = null, tickTimer = null, frame = 0;
let resting = [];                // readings during the countdown, to know where "down" is
let shake = null, from = 0;      // from: when the measurement began, in seconds
let live = null;                 // { strength, hz, listening }
let found = [];                  // the last rhythms, so the number doesn't jump
let done = null;                 // { strength, hz, seconds, wave, at }
let pressedAt = null;            // when the finger touched Stop

function onMove(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null || a.y === null || a.z === null) return;
  const t = e.timeStamp / 1000, v = [a.x, a.y, a.z];
  if (state === 'count') {
    resting.push({ t, v });
    while (resting[0].t < t - 0.5) resting.shift();
  } else if (state === 'on') {
    if (!from) from = t;
    shake.add(t, v);
  }
}

const isApple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
async function start() {
  if (state !== 'idle' && state !== 'done') return;
  const mine = ++run;
  state = 'asking'; problem = null; done = null;
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    let answer = 'denied';
    try { answer = await DeviceMotionEvent.requestPermission(); } catch (e) { /* counts as no */ }
    if (mine !== run) return;
    if (answer !== 'granted') { state = 'idle'; problem = isApple ? 'deniedApple' : 'denied'; render(); return; }
  }
  if (document.hidden) { state = 'idle'; render(); return; }
  state = 'count'; resting = [];
  addEventListener('devicemotion', onMove);
  countEnd = performance.now() + COUNT * 1000;
  countTimer = setInterval(countdown, 100);
  keepAwake();
  render();
}
function countdown() {
  const left = countEnd - performance.now();
  if (left > 0) { $('count-num').textContent = Math.ceil(left / 1000); return; }
  clearInterval(countTimer);
  if (!resting.length) { sensorsOff(); state = 'idle'; problem = 'noSensor'; render(); return; }
  shake = newShake([0, 1, 2].map(i => resting.reduce((s, r) => s + r.v[i], 0) / resting.length));
  from = 0; live = { strength: 0, hz: null, listening: true }; found = []; pressedAt = null;
  state = 'on';
  tickTimer = setInterval(tick, 500);
  frame = requestAnimationFrame(animate);
  render();
}
function tick() {
  live.strength = shake.strength();
  if (shake.lastTime() - from >= 2) {
    found.push(shake.listen());
    if (found.length > 5) found.shift();
    const clear = found.filter(f => f).sort((a, b) => a - b);
    live.hz = clear.length > found.length / 2 ? clear[clear.length >> 1] : null;
    live.listening = false;
  }
  renderNumbers();
}
function animate() {
  if (state !== 'on') return;
  drawGraph();
  frame = requestAnimationFrame(animate);
}
function sensorsOff() {
  removeEventListener('devicemotion', onMove);
  clearInterval(countTimer); clearInterval(tickTimer); cancelAnimationFrame(frame);
  if (wake) { wake.release().catch(() => {}); wake = null; }
}
// Stops everything. Keeps the result when there is enough of it.
function stop(touchedAt) {
  if (state !== 'on') { cancel(); return; }
  run++;
  sensorsOff();
  const last = shake.lastTime();
  const end = last === null ? 0 : Math.min(last, touchedAt / 1000) - CUT;
  const seconds = end - from;
  const r = from && seconds >= ENOUGH ? shake.result(end) : null;
  if (r) { done = { ...r, seconds, wave: shake.wave(end, SHOWN), at: new Date() }; state = 'done'; }
  else { state = 'idle'; toast(tr('tooSoon')); }
  shake = null;
  render();
}
function cancel() {
  if (state !== 'asking' && state !== 'count') return;
  run++; sensorsOff(); state = 'idle'; render();
}
async function keepAwake() {
  try {
    const w = await navigator.wakeLock.request('screen');
    if ((state === 'count' || state === 'on') && !wake) wake = w; else w.release();
  } catch (e) { /* not available: the screen may dim */ }
}

/* ---------- Screen ---------- */
const clock = s => { const n = Math.max(0, Math.floor(s)); return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
const amountOf = v => decimals(v, v < 9.995 ? 2 : 1) + ' m/s²';
const rhythmOf = hz => hz ? tr('perSecond', hz < 9.95 ? decimals(hz, 1) : Math.round(hz)) : tr('noRhythm');
const turnsOf = hz => hz && hz >= TURNS_FROM ? tr('perMinute', Math.round(hz * 6) * 10) : '–';

function render() {
  document.documentElement.lang = lang;
  $('menu-btn').setAttribute('aria-label', tr('menu'));
  const isOn = state === 'on', isDone = state === 'done', counting = state === 'count';
  $('intro').hidden = isOn || isDone || counting;
  $('count').hidden = !counting;
  $('meter').hidden = !isOn && !isDone;
  $('intro-text').textContent = tr('intro');
  $('intro-sensor').textContent = tr('introSensor');
  $('count-text').textContent = tr('lay');
  $('count-hands').textContent = tr('hands');
  if (counting) $('count-num').textContent = Math.max(1, Math.ceil((countEnd - performance.now()) / 1000));
  $('approx').textContent = tr(isDone ? 'average' : 'approx');
  $('caption').textContent = tr(isDone ? 'captionDone' : 'caption');
  $('graph').setAttribute('aria-label', tr('graph'));
  $('l-rhythm').textContent = tr('rhythm');
  $('l-turns').textContent = tr('turns');
  $('cut-note').hidden = !isDone;
  $('cut-note').textContent = tr('cutNote');
  $('problem').hidden = !problem;
  if (problem) $('problem').textContent = tr(problem);
  $('left').hidden = !isDone;
  $('left').textContent = tr('savePic');
  $('right').textContent = tr(isOn ? 'stop' : isDone ? 'again' : counting ? 'cancel' : 'start');
  $('right').classList.toggle('full', !counting);
  if (isOn || isDone) { renderNumbers(); drawGraph(); }
}
function renderNumbers() {
  const r = done || live;
  const seconds = done ? done.seconds : from ? shake.lastTime() - from : 0;
  $('status').textContent = tr(done ? 'result' : 'measuring', clock(seconds));
  const waiting = !done && live.listening;
  $('word').textContent = waiting ? '…' : tr(wordOf(r.strength));
  $('amount').textContent = waiting ? '–' : amountOf(r.strength);
  $('rhythm').textContent = waiting ? tr('listening') : rhythmOf(r.hz);
  $('turns').textContent = turnsOf(r.hz);
}

function drawGraph() {
  const cv = $('graph'), w = cv.clientWidth, h = cv.clientHeight;
  if (!w) return;
  const wave = done ? done.wave : shake.lastTime() === null ? [] : shake.wave(shake.lastTime(), SHOWN);
  paintGraph(sharp(cv, w, h), w, h, wave, !done);
}
// An empty canvas with one dot per screen pixel, so lines and letters are sharp
function sharp(cv, w, h) {
  const ratio = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * ratio) || cv.height !== Math.round(h * ratio)) {
    cv.width = Math.round(w * ratio); cv.height = Math.round(h * ratio);
  }
  const g = cv.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  return g;
}
// Also used for the saved picture. The scale grows with the shaking.
function paintGraph(g, w, h, wave, isLive) {
  const peak = wave.reduce((m, p) => Math.max(m, Math.abs(p.y)), 0);
  const scale = [0.2, 0.5, 1, 2, 5, 10, 20, 50].find(s => s >= peak) || 100;
  const L = 38, T = 8, B = h - 22, R = w - 6, M = (T + B) / 2;
  const Y = v => M - v / scale * (B - T) / 2;
  g.font = '12px "Segoe UI", Roboto, Arial, sans-serif';
  g.lineWidth = 1; g.strokeStyle = '#E2DCCF'; g.fillStyle = '#625E70';
  g.textBaseline = 'middle'; g.textAlign = 'left';
  for (const part of [1, 0.5, 0, -0.5, -1]) {
    const v = part * scale, y = Y(v);
    g.beginPath(); g.moveTo(L, y); g.lineTo(R, y); g.stroke();
    if (part % 1 === 0) g.fillText(part === 0 ? '0' : (part > 0 ? '+' : '−') + decimals(scale, scale < 1 ? 1 : 0), 0, y);
  }
  g.textBaseline = 'alphabetic';
  g.fillText(isLive ? tr('ago') : '0 s', L, h - 3);
  g.textAlign = 'right'; g.fillText(isLive ? tr('nowLabel') : '3 s', R, h - 3); g.textAlign = 'left';
  if (!wave.length) return;
  g.strokeStyle = '#3C3489'; g.lineWidth = 1.6; g.lineJoin = 'round';
  g.beginPath();
  wave.forEach((p, i) => { const x = L + p.x * (R - L); if (i) g.lineTo(x, Y(p.y)); else g.moveTo(x, Y(p.y)); });
  g.stroke();
}

/* ---------- Saved picture ---------- */
let name = '';                   // remembered until the app is closed
function openSave() {
  $('save-title').textContent = tr('savePic');
  $('save-cancel').textContent = tr('cancel');
  $('save-ok').textContent = tr('save');
  $('name-label').textContent = tr('nameLabel');
  $('name').value = name;
  $('save-note').textContent = tr('saveNote');
  $('save-box').showModal();
}
function fit(g, text, width) {
  if (g.measureText(text).width <= width) return text;
  const t = [...text];
  while (t.length && g.measureText(t.join('') + '…').width > width) t.pop();
  return t.join('') + '…';
}
function makePicture() {
  const W = 360, top = name ? 34 : 0, H = 410 + top, scale = 3, P = 20;
  const cv = document.createElement('canvas');
  cv.width = W * scale; cv.height = H * scale;
  const g = cv.getContext('2d');
  g.scale(scale, scale);
  const face = '"Segoe UI", Roboto, Arial, sans-serif';
  const put = (text, x, y, size, color, align, bold) => {
    g.font = (bold ? '600 ' : '') + size + 'px ' + face;
    g.fillStyle = color; g.textAlign = align || 'left';
    g.fillText(fit(g, text, W - 2 * P), x, y);
  };
  g.fillStyle = '#FBF8F2'; g.fillRect(0, 0, W, H);
  const phone = navigator.language || '';
  const when = done.at.toLocaleString(phone.toLowerCase().startsWith(lang) ? phone : lang === 'it' ? 'it-IT' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  put('Vibe', P, 36, 20, '#26215C', 'left', true);
  put(when, W - P, 36, 12, '#625E70', 'right');
  if (name) put(name, W / 2, 74, 17, '#26215C', 'center');
  put(tr(wordOf(done.strength)), W / 2, 84 + top, 32, '#3C3489', 'center', true);
  put(amountOf(done.strength), W / 2, 110 + top, 17, '#26215C', 'center');
  g.save();
  g.translate(P, 124 + top);
  paintGraph(g, W - 2 * P, 180, done.wave, false);
  g.restore();
  [['rhythm', rhythmOf(done.hz)], ['turns', turnsOf(done.hz)]].forEach(([k, text], i) => {
    const x = P + i * 165;
    g.fillStyle = '#EEEDFE'; g.beginPath(); g.roundRect(x, 318 + top, 155, 52, 10); g.fill();
    put(tr(k), x + 12, 337 + top, 12, '#3C3489');
    put(text, x + 12, 358 + top, 15, '#26215C', 'left', true);
  });
  put(tr('picNote', clock(done.seconds)), W / 2, H - 14, 11, '#625E70', 'center');
  return cv;
}
function savePicture() {
  name = $('name').value.trim();
  $('save-box').close();
  if (!done) return;
  const d = done.at, two = n => String(n).padStart(2, '0');
  makePicture().toBlob(blob => {
    if (!blob) { toast(tr('picFailed')); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vibe-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast(tr('picSaved'));
  }, 'image/png');
}

/* ---------- Menu ---------- */
function renderMenu() {
  $('menu').innerHTML = `<header class="topbar">
      <button class="icon-btn back" id="menu-back" aria-label="${esc(tr('back'))}">‹</button><h2>${esc(tr('menu'))}</h2>
    </header>
    <h3>${esc(tr('language'))}</h3>
    <div class="seg">
      <button data-lang="en" aria-pressed="${lang === 'en'}">English</button>
      <button data-lang="it" aria-pressed="${lang === 'it'}">Italiano</button>
    </div>
    <h3>${esc(tr('howTitle'))}</h3>
    <ol>${TEXT[lang].how.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    ${TEXT[lang].notes.map(s => `<p>${esc(s)}</p>`).join('')}
    <p class="credit">${esc(tr('madeBy'))} · <a href="https://buymeacoffee.com/gionzana" target="_blank" rel="noopener">${esc(tr('coffee'))}</a><br>
      ${esc(tr('more'))} <a href="https://rb-gith.github.io/" target="_blank" rel="noopener">${esc(tr('moreLink'))}</a><br>
      <span id="version"></span></p>`;
  showVersion();
}
// The version really stored on this phone: the offline helper (sw.js) names its storage "vibe-v1".
// While an update is arriving there are two for a moment; the lower one is still in use.
async function showVersion() {
  try {
    const all = (await caches.keys()).map(k => /^vibe-v(\d+)$/.exec(k)).filter(Boolean).map(m => Number(m[1]));
    const el = $('version');
    if (el && all.length) el.textContent = tr('version', Math.min(...all));
  } catch (e) { /* no offline storage: nothing to show */ }
}
function showMenu(on) {
  if (on) { if (state === 'on') stop(pressedAt || performance.now()); else cancel(); renderMenu(); }
  $('menu').hidden = !on;
  $('home').hidden = on;
  scrollTo(0, 0);
  if (!on) render();
}

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), 2500);
}

/* ---------- Taps ---------- */
addEventListener('pointerdown', () => { pressedAt = performance.now(); });
$('right').addEventListener('click', e => {
  if (state === 'on') stop(e.detail && pressedAt ? pressedAt : performance.now());
  else if (state === 'count') cancel();
  else start();
});
$('left').addEventListener('click', openSave);
$('save-cancel').addEventListener('click', () => $('save-box').close());
$('save-form').addEventListener('submit', e => { e.preventDefault(); savePicture(); });
$('menu-btn').addEventListener('click', () => { history.pushState({ menu: true }, ''); showMenu(true); });
$('menu').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'menu-back') history.back();
  else if (b.dataset.lang) setLang(b.dataset.lang);
});
addEventListener('popstate', () => showMenu(false));
addEventListener('resize', () => { if (state === 'on' || state === 'done') drawGraph(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'on') stop(performance.now()); else if (state === 'count') cancel(); } });

if (history.state && history.state.menu) history.replaceState(null, '');
render();

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && state === 'idle') location.reload(); });
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
