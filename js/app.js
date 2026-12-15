/* Beach Day: fetches Open-Meteo forecasts for a set of KZN beaches,
   scores each day for swimming or surfing, and renders the page. */
(() => {
  'use strict';

  // Approximate beach-front coordinates.
  const BEACHES = [
    { id: 'umhlanga', name: 'uMhlanga', lat: -29.7265, lon: 31.088 },
    { id: 'north-beach', name: 'North Beach', lat: -29.8515, lon: 31.0375 },
    { id: 'ballito', name: 'Ballito', lat: -29.5385, lon: 31.215 },
    { id: 'salt-rock', name: 'Salt Rock', lat: -29.4985, lon: 31.242 },
    { id: 'amanzimtoti', name: 'Amanzimtoti', lat: -30.056, lon: 30.892 },
    { id: 'scottburgh', name: 'Scottburgh', lat: -30.286, lon: 30.757 },
  ];
  const MODES = ['swim', 'surf'];
  const TZ = 'Africa/Johannesburg';
  const CACHE_KEY = 'beachday:forecast:v1';
  const PREFS_KEY = 'beachday:prefs:v1';
  const CACHE_MS = 30 * 60 * 1000;
  const FETCH_TIMEOUT_MS = 12000;

  const coords = `latitude=${BEACHES.map((b) => b.lat).join(',')}&longitude=${BEACHES.map((b) => b.lon).join(',')}`;
  const common = `timezone=${encodeURIComponent(TZ)}&forecast_days=7`;
  const WEATHER_URL = `https://api.open-meteo.com/v1/forecast?${coords}&${common}` +
    '&daily=temperature_2m_max,uv_index_max,precipitation_probability_max,wind_speed_10m_max,wind_direction_10m_dominant' +
    '&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_direction_10m';
  const MARINE_URL = `https://marine-api.open-meteo.com/v1/marine?${coords}&${common}` +
    '&daily=wave_height_max,wave_period_max&hourly=wave_height,wave_period,sea_surface_temperature';

  const $ = (sel) => document.querySelector(sel);
  const el = {
    controls: $('#controls'), chips: $('#beach-chips'), status: $('#status'),
    card: $('#day-card'), ring: $('#score-ring'), scoreValue: $('#score-value'),
    dayLabel: $('#day-label'), heading: $('#day-heading'), note: $('#day-note'), bestTime: $('#best-time'),
    chart: $('#chart'), week: $('#week'), ranking: $('#ranking-list'), rankMode: $('#rank-mode'),
    locate: $('#locate-btn'), share: $('#share-btn'),
  };

  /* ---------- Small helpers ---------- */
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const pad = (n) => String(n).padStart(2, '0');
  const get = (arr, i) => (Array.isArray(arr) && isNum(arr[i]) ? arr[i] : null);
  const toArray = (json) => (Array.isArray(json) ? json : [json]);

  const store = {
    read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode or full */ } },
  };

  // 100 at `good`, falling to 0 at `bad`. Works whichever side `bad` is on.
  function lin(v, good, bad) {
    if (!isNum(v)) return null;
    return clamp(100 * (1 - (v - good) / (bad - good)), 0, 100);
  }
  // 100 inside [lo, hi], falling to 0 at zeroLo / zeroHi.
  function band(v, lo, hi, zeroLo, zeroHi) {
    if (!isNum(v)) return null;
    if (v < lo) return lin(v, lo, zeroLo);
    if (v > hi) return lin(v, hi, zeroHi);
    return 100;
  }

  /* ---------- Dates (always in Johannesburg time) ---------- */
  const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const nowHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const addDays = (s, n) => { const d = parseDate(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const fmt = (s, opts) => new Intl.DateTimeFormat('en-ZA', { timeZone: 'UTC', ...opts }).format(parseDate(s));
  function dayName(s) {
    const today = todayStr();
    if (s === today) return 'Today';
    if (s === addDays(today, 1)) return 'Tomorrow';
    return fmt(s, { weekday: 'long' });
  }
  const shortDate = (s) => fmt(s, { day: 'numeric', month: 'short' });
  const clock = (ms) => new Intl.DateTimeFormat('en-ZA', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));

  /* ---------- Scoring ---------- */
  function windKind(dir) {
    if (!isNum(dir)) return null;
    // The KZN coast faces roughly east-south-east, so westerly winds blow off the land.
    if (dir >= 225 && dir <= 335) return 'offshore';
    if (dir >= 45 && dir <= 155) return 'onshore';
    return 'cross-shore';
  }

  function scoreParts(r, mode) {
    const rain = isNum(r.rain) ? 100 - clamp(r.rain, 0, 100) : null;
    if (mode === 'surf') {
      const kind = windKind(r.windDir);
      const wind = kind === 'offshore' ? lin(r.wind, 25, 50)
        : kind === 'onshore' ? lin(r.wind, 8, 30) : lin(r.wind, 12, 35);
      return [
        { label: 'the swell size', value: band(r.wave, 1, 2.2, 0.4, 3.5), weight: 35 },
        { label: 'a short wave period', value: lin(r.period, 10, 5), weight: 15 },
        { label: 'the wind', value: wind, weight: 30 },
        { label: 'rain', value: rain, weight: 10 },
        { label: 'the temperature', value: band(r.temp, 20, 32, 14, 38), weight: 10 },
      ];
    }
    return [
      { label: 'big waves', value: lin(r.wave, 1, 2.5), weight: 25 },
      { label: 'the wind', value: lin(r.wind, 12, 40), weight: 25 },
      { label: 'rain', value: rain, weight: 30 },
      { label: 'the temperature', value: band(r.temp, 24, 31, 18, 36), weight: 20 },
    ];
  }

  function score(r, mode) {
    const parts = scoreParts(r, mode).filter((p) => p.value !== null);
    if (!parts.length) return { score: null, weakest: null };
    const total = parts.reduce((s, p) => s + p.weight, 0);
    const value = Math.round(parts.reduce((s, p) => s + p.value * p.weight, 0) / total);
    const weakest = parts.reduce((a, b) => (b.value < a.value ? b : a));
    return { score: value, weakest };
  }

  function verdict(s, mode = state.mode) {
    const surf = mode === "surf";
    if (!isNum(s)) return { cls: '', title: 'No forecast', short: 'No data' };
    if (s >= 80) return { cls: 'v-great', title: surf ? "Paddle out, it's firing" : "Pack the cooler box", short: 'Great' };
    if (s >= 60) return { cls: 'v-good', title: surf ? "Worth a surf" : "Good beach day", short: 'Good' };
    if (s >= 40) return { cls: 'v-meh', title: 'Could go either way', short: 'So-so' };
    return { cls: 'v-bad', title: surf ? "Flat or messy, skip it" : "Maybe stay in", short: 'Poor' };
  }

  /* ---------- Shaping the API data ---------- */
  function buildBeach(index, data, mode) {
    const w = data.weather?.[index];
    const m = data.marine?.[index];
    if (!w?.daily?.time) return [];

    const marineDay = new Map((m?.daily?.time || []).map((t, i) => [t, i]));
    const marineHour = new Map((m?.hourly?.time || []).map((t, i) => [t, i]));
    const today = todayStr();

    const hoursFor = (date) => {
      const out = [];
      (w.hourly?.time || []).forEach((t, i) => {
        if (!t.startsWith(date)) return;
        const mi = marineHour.get(t);
        out.push({
          hour: Number(t.slice(11, 13)),
          temp: get(w.hourly.temperature_2m, i),
          rain: get(w.hourly.precipitation_probability, i),
          wind: get(w.hourly.wind_speed_10m, i),
          windDir: get(w.hourly.wind_direction_10m, i),
          wave: mi === undefined ? null : get(m.hourly.wave_height, mi),
          period: mi === undefined ? null : get(m.hourly.wave_period, mi),
          sea: mi === undefined ? null : get(m.hourly.sea_surface_temperature, mi),
        });
      });
      out.forEach((h) => { h.score = score(h, mode).score; });
      return out;
    };

    return w.daily.time
      .map((date, i) => ({ date, i }))
      .filter(({ date }) => date >= today) // a cache from yesterday must not show past days
      .map(({ date, i }) => {
        const mi = marineDay.get(date);
        const hours = hoursFor(date);
        const seaTemps = hours.filter((h) => h.hour >= 6 && h.hour <= 18 && isNum(h.sea)).map((h) => h.sea);
        const day = {
          date,
          temp: get(w.daily.temperature_2m_max, i),
          uv: get(w.daily.uv_index_max, i),
          rain: get(w.daily.precipitation_probability_max, i),
          wind: get(w.daily.wind_speed_10m_max, i),
          windDir: get(w.daily.wind_direction_10m_dominant, i),
          wave: mi === undefined ? null : get(m.daily.wave_height_max, mi),
          period: mi === undefined ? null : get(m.daily.wave_period_max, mi),
          sea: seaTemps.length ? seaTemps.reduce((a, b) => a + b, 0) / seaTemps.length : null,
          hours,
        };
        Object.assign(day, score(day, mode));
        return day;
      });
  }

  // Best 3-hour stretch between 06:00 and 18:00 (only hours still to come, for today).
  function bestWindow(day) {
    const from = day.date === todayStr() ? Math.max(6, nowHour() + 1) : 6;
    let best = null;
    for (let start = from; start <= 15; start += 1) {
      const slice = day.hours.filter((h) => h.hour >= start && h.hour < start + 3 && isNum(h.score));
      if (slice.length < 3) continue;
      const avg = slice.reduce((s, h) => s + h.score, 0) / slice.length;
      if (!best || avg > best.avg) best = { start, end: start + 3, avg };
    }
    return best;
  }

  /* ---------- State ---------- */
  const params = new URLSearchParams(location.search);
  const prefs = store.read(PREFS_KEY) || {};
  const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
  const beachIds = BEACHES.map((b) => b.id);
  const state = {
    beach: pick(params.get('beach'), beachIds, pick(prefs.beach, beachIds, 'umhlanga')),
    mode: pick(params.get('mode'), MODES, pick(prefs.mode, MODES, 'swim')),
    day: clamp(parseInt(params.get('day'), 10) || 0, 0, 6),
  };
  let data = null;

  function saveState() {
    store.write(PREFS_KEY, { beach: state.beach, mode: state.mode });
    const q = new URLSearchParams({ beach: state.beach, mode: state.mode });
    if (state.day) q.set('day', state.day);
    try { history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`); } catch { /* sandboxed frame */ }
  }

  /* ---------- Fetching ---------- */
  async function getJSON(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json || json.error) throw new Error(json?.reason || `HTTP ${res.status}`);
      return json;
    } finally {
      clearTimeout(timer);
    }
  }

  function setStatus(text, { error = false, retry = false } = {}) {
    el.status.textContent = text;
    el.status.classList.toggle('is-error', error);
    if (retry) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-small';
      btn.textContent = 'Try again';
      btn.addEventListener('click', () => load(true));
      el.status.append(btn);
    }
  }

  async function load(force = false) {
    const cached = store.read(CACHE_KEY);
    const fresh = cached && Date.now() - cached.savedAt < CACHE_MS;
    if (!force && fresh) {
      data = cached;
      render();
      setStatus(`Forecast updated at ${clock(data.savedAt)}.`);
      return;
    }

    setStatus('Fetching the latest forecast…');
    el.card.setAttribute('aria-busy', 'true');
    try {
      let marineFailed = false;
      const [weather, marine] = await Promise.all([
        getJSON(WEATHER_URL),
        getJSON(MARINE_URL).catch(() => { marineFailed = true; return null; }),
      ]);
      data = { savedAt: Date.now(), weather: toArray(weather), marine: marine ? toArray(marine) : null };
      if (!marineFailed) store.write(CACHE_KEY, data);
      render();
      setStatus(marineFailed
        ? 'Wave data is unavailable right now, so scores use weather only.'
        : `Forecast updated at ${clock(data.savedAt)}.`, { error: marineFailed, retry: marineFailed });
    } catch (err) {
      if (cached) {
        data = cached;
        render();
        setStatus(`Couldn't reach the forecast service. Showing the forecast from ${clock(cached.savedAt)}.`, { error: true, retry: true });
      } else {
        el.card.setAttribute('aria-busy', 'false');
        el.dayLabel.textContent = 'Forecast unavailable';
        el.heading.textContent = 'No signal from the ocean';
        el.note.textContent = 'Check your connection and try again.';
        setStatus("Couldn't load the forecast.", { error: true, retry: true });
      }
    }
  }

  /* ---------- Rendering ---------- */
  const beachById = (id) => BEACHES.find((b) => b.id === id);
  const round = (v) => (isNum(v) ? Math.round(v) : null);

  function renderChips() {
    el.chips.replaceChildren(...BEACHES.map((b) => {
      const label = document.createElement('label');
      label.className = 'chip';
      label.innerHTML = '<input type="radio" name="beach"><span></span>';
      const input = label.querySelector('input');
      input.value = b.id;
      input.checked = b.id === state.beach;
      label.querySelector('span').textContent = b.name;
      return label;
    }));
    el.controls.querySelector(`input[name="mode"][value="${state.mode}"]`).checked = true;
  }

  function syncControls() {
    el.controls.querySelectorAll('input[name="beach"]').forEach((i) => { i.checked = i.value === state.beach; });
    el.controls.querySelectorAll('input[name="mode"]').forEach((i) => { i.checked = i.value === state.mode; });
  }

  function setStat(key, main, sub, cls) {
    const dd = el.card.querySelector(`[data-stat="${key}"]`);
    dd.textContent = main ?? '–';
    dd.className = cls || '';
    if (sub && main) {
      const small = document.createElement('small');
      small.textContent = sub;
      dd.append(small);
    }
  }

  function uvLabel(uv) {
    if (uv >= 11) return 'Extreme';
    if (uv >= 8) return 'Very high';
    if (uv >= 6) return 'High';
    if (uv >= 3) return 'Moderate';
    return 'Low';
  }

  function renderDay(day, beach) {
    const v = verdict(day.score);
    el.card.setAttribute('aria-busy', 'false');
    el.ring.className = `ring ${v.cls}`;
    el.ring.style.setProperty('--score', day.score ?? 0);
    el.scoreValue.textContent = day.score ?? '–';
    el.dayLabel.textContent = `${dayName(day.date)} ${shortDate(day.date)} · ${beach.name} · ${state.mode === 'surf' ? 'Surf' : 'Swim'}`;
    el.heading.textContent = v.title;
    el.note.textContent = !isNum(day.score) ? 'No forecast data for this day.'
      : day.score >= 80 ? 'Everything lines up nicely.' : `Held back mostly by ${day.weakest.label}.`;

    const win = bestWindow(day);
    if (win) el.bestTime.textContent = `Best time: ${pad(win.start)}:00–${pad(win.end)}:00`;
    else if (day.date === todayStr()) el.bestTime.textContent = 'The best daylight hours have passed for today.';
    else el.bestTime.textContent = '';

    const kind = windKind(day.windDir);
    setStat('air', isNum(day.temp) ? `${round(day.temp)}°C` : null, 'max');
    setStat('sea', isNum(day.sea) ? `${round(day.sea)}°C` : null, 'daytime');
    setStat('waves', isNum(day.wave) ? `${day.wave.toFixed(1)} m` : null, isNum(day.period) ? `${round(day.period)} s period` : '');
    setStat('wind', isNum(day.wind) ? `${round(day.wind)} km/h` : null, kind || '');
    setStat('rain', isNum(day.rain) ? `${round(day.rain)}%` : null, '');
    setStat('uv', isNum(day.uv) ? `${round(day.uv)}` : null, isNum(day.uv) ? uvLabel(day.uv) : '', day.uv >= 8 ? 'uv-high' : '');

    renderChart(day, win);
  }

  function svg(tag, attrs, text) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([k, val]) => node.setAttribute(k, val));
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderChart(day, win) {
    const hours = day.hours.filter((h) => h.hour >= 5 && h.hour <= 19);
    const temps = hours.filter((h) => isNum(h.temp));
    if (temps.length < 2) {
      const p = document.createElement('p');
      p.className = 'chart-empty';
      p.textContent = 'No hourly data for this day.';
      el.chart.replaceChildren(p);
      return;
    }

    // Draw at the real pixel width so labels stay readable on phones.
    const W = Math.round(clamp(el.chart.clientWidth || 640, 300, 760));
    const every = W < 520 ? 3 : 2;
    const H = W < 520 ? 200 : 220, L = 10, R = 10, T = 26, B = 26;
    const plotW = W - L - R, plotH = H - T - B;
    const step = plotW / hours.length;
    const x = (i) => L + step * (i + 0.5);
    const lo = Math.floor(Math.min(...temps.map((h) => h.temp))) - 2;
    const hi = Math.ceil(Math.max(...temps.map((h) => h.temp))) + 2;
    const yT = (t) => T + plotH * (1 - (t - lo) / (hi - lo));

    const rainy = hours.filter((h) => isNum(h.rain)).reduce((a, b) => (!a || b.rain > a.rain ? b : a), null);
    const label = `Hourly forecast from ${pad(hours[0].hour)}:00 to ${pad(hours.at(-1).hour)}:00. ` +
      `Air temperature between ${round(Math.min(...temps.map((h) => h.temp)))} and ${round(Math.max(...temps.map((h) => h.temp)))} °C.` +
      (rainy ? ` Highest rain chance ${rainy.rain}% at ${pad(rainy.hour)}:00.` : '') +
      (win ? ` Best window ${pad(win.start)}:00 to ${pad(win.end)}:00.` : '');

    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });

    if (win) {
      const first = hours.findIndex((h) => h.hour === win.start);
      if (first >= 0) root.append(svg('rect', { class: 'best', x: x(first) - step / 2, y: T - 18, width: step * 3, height: plotH + 18, rx: 6 }));
    }
    root.append(svg('line', { class: 'grid', x1: L, x2: W - R, y1: T + plotH, y2: T + plotH }));
    root.append(svg('line', { class: 'grid', x1: L, x2: W - R, y1: T + plotH / 2, y2: T + plotH / 2, 'stroke-dasharray': '3 4' }));
    root.append(svg('text', { class: 'axis-label', x: L + 2, y: T + plotH / 2 - 4, 'text-anchor': 'start' }, '50% rain'));

    hours.forEach((h, i) => {
      if (isNum(h.rain) && h.rain > 0) {
        const bh = (plotH * h.rain) / 100;
        root.append(svg('rect', { class: 'rain-bar', x: x(i) - step * 0.28, y: T + plotH - bh, width: step * 0.56, height: bh, rx: 3 }));
      }
      if (i % every === 0) root.append(svg('text', { class: 'axis-label', x: x(i), y: H - 6, 'text-anchor': 'middle' }, `${pad(h.hour)}:00`));
    });

    const pts = hours.map((h, i) => (isNum(h.temp) ? [x(i), yT(h.temp)] : null));
    let d = '';
    pts.forEach((p, i) => { if (p) d += `${d && pts[i - 1] ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; });
    root.append(svg('path', { class: 'temp-line', d }));
    pts.forEach((p, i) => {
      if (!p) return;
      root.append(svg('circle', { class: 'temp-dot', cx: p[0], cy: p[1], r: 3.5 }));
      if (i % every === 0) root.append(svg('text', { class: 'temp-label', x: p[0], y: p[1] - 9, 'text-anchor': 'middle' }, `${round(hours[i].temp)}°`));
    });

    el.chart.replaceChildren(root);
  }

  function renderWeek(days, focus) {
    el.week.replaceChildren(...days.map((day, i) => {
      const v = verdict(day.score);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'day-btn';
      b.dataset.index = i;
      b.setAttribute('aria-pressed', String(i === state.day));
      b.setAttribute('aria-label', `${dayName(day.date)} ${shortDate(day.date)}: score ${day.score ?? 'unknown'}, ${v.title}`);
      const meta = [isNum(day.temp) ? `${round(day.temp)}°` : null, isNum(day.wave) ? `${day.wave.toFixed(1)} m` : null].filter(Boolean).join(' · ');
      b.innerHTML = '<span class="d-name"></span><span class="d-date"></span><span class="d-score"></span><span class="d-meta"></span>';
      const name = dayName(day.date);
      b.querySelector('.d-name').textContent = name === 'Today' ? 'Today' : name === 'Tomorrow' ? 'Tmrw' : fmt(day.date, { weekday: 'short' });
      b.querySelector('.d-date').textContent = shortDate(day.date);
      const sc = b.querySelector('.d-score');
      sc.textContent = day.score ?? '–';
      sc.className = `d-score ${v.cls}`;
      b.querySelector('.d-meta').textContent = meta;
      return b;
    }));
    if (focus) el.week.querySelector(`[data-index="${state.day}"]`)?.focus();
  }

  function renderRanking() {
    el.rankMode.textContent = state.mode === 'surf' ? 'surfing' : 'swimming';
    const rows = BEACHES.map((beach, bi) => {
      const days = buildBeach(bi, data, state.mode);
      const best = days.reduce((a, d, i) => (isNum(d.score) && (!a || d.score > a.score) ? { ...d, index: i } : a), null);
      return { beach, best };
    }).sort((a, b) => (b.best?.score ?? -1) - (a.best?.score ?? -1));

    el.ranking.replaceChildren(...rows.map(({ beach, best }) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = '<span class="r-name"></span><span class="r-when"></span>';
      btn.querySelector('.r-name').textContent = beach.name;
      btn.querySelector('.r-when').textContent = best
        ? `Best: ${dayName(best.date)} ${shortDate(best.date)} · ${verdict(best.score).title}`
        : 'No forecast available';
      btn.addEventListener('click', () => {
        state.beach = beach.id;
        state.day = best ? best.index : 0;
        update();
        document.getElementById('forecast').scrollIntoView();
        el.heading.setAttribute('tabindex', '-1');
        el.heading.focus({ preventScroll: true });
      });
      const sc = document.createElement('span');
      sc.className = `r-score ${verdict(best?.score).cls}`;
      sc.textContent = best?.score ?? '–';
      li.append(btn, sc);
      return li;
    }));
  }

  function render(focusWeek = false) {
    if (!data) return;
    const beachIndex = BEACHES.findIndex((b) => b.id === state.beach);
    const days = buildBeach(beachIndex, data, state.mode);
    if (!days.length) {
      el.card.setAttribute('aria-busy', 'false');
      el.heading.textContent = 'No forecast for this beach';
      el.week.replaceChildren();
      renderRanking();
      return;
    }
    state.day = clamp(state.day, 0, days.length - 1);
    renderDay(days[state.day], BEACHES[beachIndex]);
    renderWeek(days, focusWeek);
    renderRanking();
  }

  function update(focusWeek) {
    saveState();
    syncControls();
    render(focusWeek);
  }

  /* ---------- Events ---------- */
  el.controls.addEventListener('submit', (e) => e.preventDefault());
  el.controls.addEventListener('change', (e) => {
    if (e.target.name === 'beach') state.beach = e.target.value;
    if (e.target.name === 'mode') state.mode = e.target.value;
    update();
  });

  el.week.addEventListener('click', (e) => {
    const btn = e.target.closest('.day-btn');
    if (!btn) return;
    state.day = Number(btn.dataset.index);
    update(true);
  });
  el.week.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const count = el.week.children.length;
    state.day = (state.day + (e.key === 'ArrowRight' ? 1 : count - 1)) % count;
    e.preventDefault();
    update(true);
  });

  function distanceKm(a, b) {
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  }

  el.locate.addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      setStatus("Your browser can't share your location. Pick a beach instead.", { error: true });
      return;
    }
    el.locate.disabled = true;
    setStatus('Finding the nearest beach…');
    navigator.geolocation.getCurrentPosition((pos) => {
      el.locate.disabled = false;
      const me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      const nearest = BEACHES.map((b) => ({ b, km: distanceKm(me, b) })).sort((a, b) => a.km - b.km)[0];
      state.beach = nearest.b.id;
      update();
      setStatus(nearest.km > 100
        ? `You're about ${Math.round(nearest.km)} km from the coast. The closest beach here is ${nearest.b.name}.`
        : `Nearest beach: ${nearest.b.name}, about ${Math.round(nearest.km)} km away.`);
    }, (err) => {
      el.locate.disabled = false;
      setStatus(err.code === err.PERMISSION_DENIED
        ? 'Location access was blocked. Pick a beach instead.'
        : "Couldn't find your location. Pick a beach instead.", { error: true });
    }, { timeout: 10000, maximumAge: 10 * 60 * 1000 });
  });

  el.share.addEventListener('click', async () => {
    saveState();
    const url = location.href.split('#')[0];
    const text = `${el.heading.textContent} at ${beachById(state.beach).name} (${el.scoreValue.textContent}/100)`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Beach Day', text, url }); return; }
      await navigator.clipboard.writeText(url);
      setStatus('Link copied. Paste it anywhere to share this view.');
    } catch (err) {
      if (err?.name !== 'AbortError') setStatus(`Copy this link to share: ${url}`);
    }
  });

  // Redraw the chart when the width changes (e.g. phone rotated).
  let lastWidth = el.chart.clientWidth;
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (el.chart.clientWidth !== lastWidth) { lastWidth = el.chart.clientWidth; render(); }
    }, 150);
  });

  // Refresh when someone comes back to an old tab.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && data && Date.now() - data.savedAt > CACHE_MS) load(true);
  });

  renderChips();
  saveState();
  load();
})();
