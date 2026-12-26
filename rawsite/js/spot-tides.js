(() => {
  'use strict';
  // JMA astronomical predictions, in metres above each station's tide-table datum.
  // Keep this separate from Open-Meteo's sea level above global MSL.
  const base = new URL('../tides/', document.currentScript.src);
  const stations = [
    {id: 'CS', lat: 35.75, lon: 140.866667, en: 'Choshi fishing port', ru: 'Тёси', ja: '銚子漁港'},
    {id: 'ZF', lat: 35.133333, lon: 140.25, en: 'Katsuura', ru: 'Кацуура', ja: '勝浦'},
    {id: 'MR', lat: 34.916667, lon: 139.833333, en: 'Mera', ru: 'Мэра', ja: '布良'}
  ];
  const hour = 3600, day = 24 * hour;
  const dateInJapan = time => new Date((time + 9 * hour) * 1000).toISOString().slice(0, 10);
  const cache = new Map();
  function nearest(lat, lon) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const rad = n => n * Math.PI / 180;
    const distance = s => Math.sin(rad(s.lat - lat) / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(s.lat)) * Math.sin(rad(s.lon - lon) / 2) ** 2;
    return stations.reduce((a, b) => distance(a) < distance(b) ? a : b);
  }
  function parse(text, station, year) {
    const points = new Map(), extrema = [];
    for (const line of text.split(/\r?\n/)) {
      if (line.length < 136 || line.slice(78, 80) !== station) continue;
      if (Number(line.slice(72, 74)) !== year % 100) continue;
      const month = Number(line.slice(74, 76)), date = Number(line.slice(76, 78));
      const midnight = Date.UTC(year, month - 1, date, -9) / 1000;
      if (dateInJapan(midnight) !== `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`) continue;
      for (let h = 0; h < 24; h++) {
        const raw = line.slice(h * 3, h * 3 + 3).trim();
        const cm = raw && Number(raw);
        if (raw && Number.isFinite(cm) && cm !== 999) points.set(midnight + h * hour, {t: midnight + h * hour, h: cm / 100});
      }
      for (const [offset, kind] of [[80, 'high'], [108, 'low']]) {
        for (let i = 0; i < 4; i++) {
          const start = offset + i * 7;
          const h = Number(line.slice(start, start + 2)), m = Number(line.slice(start + 2, start + 4));
          const cm = Number(line.slice(start + 4, start + 7));
          if (h >= 0 && h < 24 && m >= 0 && m < 60 && Number.isFinite(cm) && cm !== 999) extrema.push({t: midnight + h * hour + m * 60, h: cm / 100, kind});
        }
      }
    }
    // Exact published high/low points take precedence over hourly rounded values.
    extrema.forEach(point => points.set(point.t, point));
    return {points: [...points.values()], extrema};
  }
  function yearly(station, year) {
    const key = `${year}/${station}.txt`;
    if (!cache.has(key)) {
      const promise = fetch(new URL(key, base), {signal: AbortSignal.timeout(10000)})
        .then(response => { if (!response.ok) throw new Error(`Tides: HTTP ${response.status}`); return response.text(); })
        .then(text => { const data = parse(text, station, year); if (!data.points.length) throw new Error('Invalid tide table'); return data; });
      cache.set(key, promise);
      promise.catch(() => cache.delete(key));
    }
    return cache.get(key);
  }
  function series(points) {
    // Monotone cubic interpolation passes through the published levels and cannot
    // overshoot them. Published extrema have a horizontal tangent.
    const p = [...new Map(points.map(point => [point.t, point])).values()].sort((a, b) => a.t - b.t);
    const slope = p.slice(1).map((point, i) => (point.h - p[i].h) / (point.t - p[i].t));
    const tangent = p.map((point, i) => {
      if (point.kind) return 0;
      if (i === 0) return slope[0] || 0;
      if (i === p.length - 1) return slope[i - 1] || 0;
      const a = slope[i - 1], b = slope[i];
      if (a * b <= 0) return 0;
      const left = point.t - p[i - 1].t, right = p[i + 1].t - point.t;
      const w1 = 2 * right + left, w2 = right + 2 * left;
      return (w1 + w2) / (w1 / a + w2 / b);
    });
    return time => {
      let lo = 0, hi = p.length - 1;
      if (!p.length || time < p[lo].t || time > p[hi].t) return null;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p[mid].t <= time) lo = mid; else hi = mid; }
      if (p[lo].t === time) return p[lo].h;
      if (p[hi].t === time) return p[hi].h;
      const span = p[hi].t - p[lo].t;
      if (span > hour || span <= 0) return null; // Never interpolate across missing hours.
      const x = (time - p[lo].t) / span;
      return (2*x**3 - 3*x**2 + 1)*p[lo].h + (x**3 - 2*x**2 + x)*span*tangent[lo] + (-2*x**3 + 3*x**2)*p[hi].h + (x**3 - x**2)*span*tangent[hi];
    };
  }
  function frames(data, times, singleStep = 3 * hour) {
    const at = series(data.points);
    const extrema = [...data.extrema].sort((a, b) => a.t - b.t);
    const result = times.map((time, i) => {
      const left = time - (i > 0 ? time - times[i - 1] : times.length > 1 ? times[1] - time : singleStep) / 2;
      const right = time + (i + 1 < times.length ? times[i + 1] - time : i > 0 ? time - times[i - 1] : singleStep) / 2;
      const previous = extrema.filter(p => p.t <= time).at(-1);
      const next = extrema.find(p => p.t > time);
      // Preserve the exact endpoints shared by neighbouring cards. The selected
      // hour remains at x=180 even if future forecast spacing becomes uneven.
      const samples = Array.from({length: 73}, (_, x) => {
        const t = x <= 36 ? left + (time - left) * x / 36 : time + (right - time) * (x - 36) / 36;
        return {t, h: at(t), x: x * 5};
      });
      const height = at(time), before = at(time - 5 * 60), after = at(time + 5 * 60);
      const trend = before == null || after == null ? '' : after - before > .002 ? '↑' : before - after > .002 ? '↓' : '↔';
      return {time, left, right, height, trend, samples, extrema: [previous, next].filter(Boolean)};
    });
    const levels = result.flatMap(frame => [...frame.samples, ...frame.extrema]).map(p => p.h).filter(Number.isFinite);
    const min = levels.length ? Math.min(0, ...levels) : 0;
    const max = levels.length ? Math.max(.5, ...levels) : .5;
    // One scale for the entire forecast row, including labelled high/low water.
    const padding = Math.max(.1, (max - min) * .1);
    result.forEach(frame => { frame.min = min - padding; frame.max = max + padding; });
    return result;
  }
  async function load(lat, lon, times) {
    const station = nearest(lat, lon);
    if (!station || !times.length || times.some(t => !Number.isFinite(t))) return null;
    const first = Math.min(...times) - 36 * hour, last = Math.max(...times) + 36 * hour;
    const years = new Set([Number(dateInJapan(first).slice(0, 4)), Number(dateInJapan(last).slice(0, 4))]);
    const results = await Promise.allSettled([...years].map(year => yearly(station.id, year)));
    const available = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    if (!available.length) return null;
    const points = available.flatMap(d => d.points).filter(p => p.t >= first - day && p.t <= last + day);
    const extrema = available.flatMap(d => d.extrema).filter(p => p.t >= first && p.t <= last);
    return {station, points, extrema};
  }
  window.SpotTides = {load, frames};
})();
