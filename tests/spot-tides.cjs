// Run with node tests/spot-tides.cjs. Uses checked-in JMA tables; no network.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const base = path.resolve(__dirname, '..');
const tideSource = fs.readFileSync(path.join(base, 'rawsite/js/spot-tides.js'), 'utf8');
const forecastSource = fs.readFileSync(path.join(base, 'rawsite/js/spot-forecast.js'), 'utf8');
const stamp = text => Date.parse(text + '+09:00') / 1000;
const fixedNow = stamp('2026-12-26T12:00:00') * 1000;
class FixedDate extends Date { static now() { return fixedNow; } }
const tick = () => new Promise(resolve => setImmediate(resolve));
function tideContext(fetcher) {
  const calls = [], window = {};
  const fetch = async url => {
    calls.push(String(url));
    if (fetcher) return fetcher(url);
    const file = path.join(base, 'rawsite', new URL(url).pathname);
    return fs.existsSync(file) ? {ok: true, text: async () => fs.readFileSync(file, 'ascii')} : {ok: false, status: 404};
  };
  vm.runInNewContext(tideSource, {window, document: {currentScript: {src: 'https://example.test/js/spot-tides.js'}}, fetch, URL, AbortSignal});
  return {api: window.SpotTides, calls};
}
class Element {
  constructor(tag = 'div') { this.tag = tag; this.children = []; this.dataset = {}; this.style = {}; this.attrs = {}; this.listeners = {}; this.textContent = ''; }
  append(el) { this.children.push(el); }
  replaceChildren() { this.children = []; this.textContent = ''; }
  setAttribute(key, value) { this.attrs[key] = String(value); }
  addEventListener(key, fn) { this.listeners[key] = fn; }
}
const all = el => [el, ...el.children.flatMap(all)];
const text = el => all(el).map(el => el.textContent).join(' ');
function renderer(api, lang = 'ru', mode = 'live', weatherFails = false) {
  const root = new Element(), content = new Element();
  root.dataset = {lang, mode, lat: '35.182143', lon: '140.355927', cleanWind: 'NNW-NNE', swellRange: 'E-SSW', date: '2026-12-19', timestamp: String(stamp('2026-12-19T09:00:00'))};
  root.querySelector = () => content;
  const calls = [];
  const fetch = async url => {
    calls.push(String(url));
    if (weatherFails) throw Error('offline');
    const fields = new URL(url).searchParams.get('hourly').split(',');
    const times = mode === 'history' ? [Number(root.dataset.timestamp)] : [15, 18, 21].map(h => stamp(`2026-12-26T${h}:00:00`));
    const hourly = {time: times};
    for (const field of fields) {
      const value = field.startsWith('secondary_swell_wave_') ? (field.endsWith('direction') ? 135 : field.endsWith('period') ? 11.2 : .45) : field.includes('direction') ? 180 : field.includes('period') ? 9 : 1;
      hourly[field] = times.map(() => value);
    }
    return {ok: true, json: async () => ({hourly})};
  };
  vm.runInNewContext(forecastSource, {window: {SpotTides: api}, document: {querySelector: () => root, createElement: t => new Element(t), createElementNS: (_, t) => new Element(t)}, fetch, URL, URLSearchParams, Date: FixedDate, Intl, AbortSignal});
  return {root, content, calls, load: () => root.listeners['forecast:load']()};
}
(async () => {
  const {api, calls} = tideContext();
  const times = [15, 18, 21].map(h => stamp(`2026-12-26T${h}:00:00`));
  const data = await api.load(35.182143, 140.355927, times);
  assert.equal(data.station.id, 'ZF');
  const frames = api.frames(data, times);
  assert.equal(frames[0].height, 1.31); // Independently verified against JMA's published 15:00 level.
  assert.equal(frames[1].height, 1.51);
  assert.equal(frames[2].height, .68);
  assert.equal(frames[0].trend, '↑'); assert.equal(frames[1].trend, '↓');
  frames.forEach((frame, i) => {
    assert.equal(frame.left, times[i] - 5400); assert.equal(frame.right, times[i] + 5400);
    assert.equal(frame.samples[36].h, frame.height); assert.equal(frame.samples[36].t, times[i]);
    assert.equal(frame.min, frames[0].min); assert.equal(frame.max, frames[0].max);
    if (i) { assert.equal(frames[i - 1].right, frame.left); assert.equal(frames[i - 1].samples.at(-1).h, frame.samples[0].h); }
  });
  const high = data.extrema.find(p => p.kind === 'high' && p.t === stamp('2026-12-26T17:12:00'));
  assert.equal(high.h, 1.55);
  assert.equal(api.frames(data, [high.t])[0].height, 1.55);
  assert.equal(frames[0].extrema[0].t, stamp('2026-12-26T11:51:00'));
  assert.equal(frames[0].extrema[1].t, high.t); // Labels outside the ±1.5 h window remain available.
  assert.equal(frames[2].extrema[1].t, stamp('2026-12-27T00:29:00'));
  await api.load(35.182143, 140.355927, times); assert.equal(calls.length, 1); // Reuse annual tables.
  const irregular = api.frames(data, [times[0], times[0] + 4*3600, times[0] + 6*3600]);
  assert.equal(irregular[0].right, irregular[1].left); assert.equal(irregular[1].right, irregular[2].left);
  const yearChange = await api.load(35.182143, 140.355927, [stamp('2026-12-31T23:00:00')]);
  const newYearFrame = api.frames(yearChange, [stamp('2026-12-31T23:00:00')])[0];
  assert(newYearFrame.samples.every(p => Number.isFinite(p.h)));
  assert(calls.some(url => url.endsWith('2027/ZF.txt')));
  const night = api.frames(data, [stamp('2026-12-26T00:00:00')])[0]; assert.equal(night.height, -.22);
  const gap = api.frames({points: [{t: times[0]-3600, h: 1}, {t: times[0]+3600, h: 2}], extrema: []}, [times[0]])[0];
  assert.equal(gap.height, null);
  // Check interpolation through every published knot and no overshoot between knots.
  const knots = data.points.toSorted((a,b) => a.t-b.t);
  const knotFrames = api.frames(data, knots.map(p => p.t));
  knotFrames.forEach((f,i) => assert.equal(f.height, knots[i].h));
  for (let i = 1; i < knots.length; i++) {
    const a = knots[i-1], b = knots[i];
    if (b.t-a.t > 3600) continue;
    const f = api.frames(data, [(a.t+b.t)/2], b.t-a.t)[0];
    for (const p of f.samples) assert(p.h >= Math.min(a.h,b.h)-1e-10 && p.h <= Math.max(a.h,b.h)+1e-10);
  }
  assert.equal((await api.load(35.695894, 140.722832, times)).station.id, 'CS');
  assert.equal((await api.load(34.978, 139.955, times)).station.id, 'MR');
  for (const lang of ['ru', 'en', 'ja']) {
    const view = renderer(api, lang); await tick(); await tick();
    const nodes = all(view.content), graphs = nodes.filter(e => e.attrs.class === 'forecast-tide');
    assert.equal(graphs.length, 3); assert.equal(nodes.filter(e => e.tag === 'tr').length, 15);
    assert.equal(graphs[0].attrs['data-end'], graphs[1].attrs['data-start']);
    assert.equal(graphs[0].attrs['data-max'], graphs[2].attrs['data-max']);
    assert(text(view.content).includes('1.31 m'));
    assert(text(view.content).includes({ru: 'Уровень воды', en: 'Tide level', ja: '潮位'}[lang]));
    assert(text(view.content).includes('00:29')); assert.equal(view.calls.length, 2);
    const marineFields = new URL(view.calls[1]).searchParams.get('hourly').split(',');
    for (const field of ['height', 'direction', 'period']) assert(marineFields.includes(`secondary_swell_wave_${field}`));
    const secondaryLabel = {ru: 'Вторичный свелл', en: 'Secondary swell', ja: '第2うねり'}[lang];
    for (const table of nodes.filter(e => e.tag === 'table')) {
      const rows = all(table).filter(e => e.tag === 'tr');
      const secondary = rows.filter(row => text(row.children[0]).trim() === secondaryLabel);
      assert.equal(secondary.length, 1);
      assert.equal(text(secondary[0].children[1]).trim(), 'SE · 0.45 m · 11.2 s');
      assert.equal(text(rows.at(-1).children[0]).trim(), {ru: 'Уровень воды', en: 'Tide level', ja: '潮位'}[lang]);
    }
  }
  const history = renderer(api, 'en', 'history'); assert.equal(history.calls.length, 0);
  history.load(); await tick(); await tick();
  assert.equal(all(history.content).filter(e => e.tag === 'tr').length, 8);
  assert.equal(all(history.content).filter(e => e.attrs.class === 'forecast-tide').length, 1);
  assert.equal(history.calls.length, 3);
  assert.equal(all(history.content).filter(e => e.tag === 'tr' && text(e.children[0]).trim() === 'Secondary swell').length, 1);
  const noTides = renderer({load: async () => null}); await tick(); await tick();
  assert.equal(all(noTides.content).filter(e => e.tag === 'tr').length, 15);
  assert.equal(all(noTides.content).filter(e => e.attrs.class === 'forecast-tide').length, 0);
  assert(text(noTides.content).includes('Нет данных о приливах'));
  const noWeather = renderer(api, 'en', 'live', true); await tick(); await tick();
  assert.equal(all(noWeather.content).filter(e => e.attrs.class === 'forecast-tide').length, 3);
  assert(text(noWeather.content).includes('1.31 m'));
  for (const row of all(noWeather.content).filter(e => e.tag === 'tr' && text(e.children[0]).trim() === 'Secondary swell')) assert.equal(text(row.children[1]).trim(), '—');
  const unavailable = tideContext(async () => ({ok: false, status: 404}));
  assert.equal(await unavailable.api.load(35.18, 140.35, times), null);
  assert.equal(await api.load(35.18, 140.35, [stamp('2028-06-01T12:00:00')]), null);
  console.log('Passed: JMA datum/levels/extrema, joining windows, common scale, interpolation, station selection, year/midnight boundaries, translations and missing-data isolation.');
})().catch(error => {console.error(error); process.exitCode = 1;});
