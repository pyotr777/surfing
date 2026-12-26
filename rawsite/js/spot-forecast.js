(() => {
  'use strict';
  const root = document.querySelector('[data-forecast]');
  if (!root) return;
  let requestNumber = 0;
  const load = () => {
    const request = ++requestNumber;
    const history = root.dataset.mode === 'history';
    const offsets = history ? [0] : [3, 6, 9];
    const forecastBase = Math.round(Date.now() / 3600000) * 3600;
    const timestamps = offsets.map(offset => history ? Number(root.dataset.timestamp) : forecastBase + offset * 3600);
    const tideAPI = window.SpotTides;
    const content = root.querySelector('.forecast-content');
    const lang = root.dataset.lang;
    const copy = {
      ru: {intro: 'Ближайшие прогнозные часы к +3, +6 и +9 часам от текущего времени. Время японское (JST).', wind: 'Ветер', windWaves: 'Ветровая волна', swell: 'Свелл', empty: 'Нет данных', errorWind: 'Не удалось загрузить данные о ветре.', errorSea: 'Не удалось загрузить данные о волнах.', note: 'Направление показывает, откуда приходит ветер или волна. Свелл в море не равен высоте прибоя на пляже.', source: 'Данные: Open-Meteo', coords: 'Координаты прогноза для волн'},
      en: {intro: 'Forecast hours nearest to 3, 6 and 9 hours from now. Times are Japan time (JST).', wind: 'Wind', windWaves: 'Wind waves', swell: 'Swell', empty: 'No data', errorWind: 'Wind data could not be loaded.', errorSea: 'Wave data could not be loaded.', note: 'Direction shows where wind or waves come from. Offshore swell height is not breaking wave height at the beach.', source: 'Data: Open-Meteo', coords: 'Wave model grid cell'},
      ja: {intro: '現在から3・6・9時間後に最も近い予報時刻です。時刻は日本時間です。', wind: '風', windWaves: '風波', swell: 'うねり', empty: 'データなし', errorWind: '風のデータを取得できませんでした。', errorSea: '波のデータを取得できませんでした。', note: '風向・波向は吹いてくる・波が来る方向です。沖合のうねりの高さは海岸で崩れる波の高さとは異なります。', source: 'データ：Open-Meteo', coords: '波浪モデルの格子点'}
    }[lang] || {};
    const locale = {ru: 'ru-RU', en: 'en-GB', ja: 'ja-JP'}[lang] || 'en-GB';
    const lat = root.dataset.lat, lon = root.dataset.lon;
    const common = {latitude: lat, longitude: lon, timezone: 'Asia/Tokyo', timeformat: 'unixtime', forecast_days: '2'};
    if (history) {
      delete common.forecast_days;
      common.start_date = root.dataset.date;
      common.end_date = root.dataset.date;
    }
    const weather = new URL(history ? 'https://historical-forecast-api.open-meteo.com/v1/forecast' : 'https://api.open-meteo.com/v1/forecast');
    weather.search = new URLSearchParams({...common, hourly: 'wind_speed_10m,wind_direction_10m', wind_speed_unit: 'ms'});
    const marine = new URL(history ? 'https://historical-forecast-api.open-meteo.com/v1/forecast' : 'https://marine-api.open-meteo.com/v1/marine');
    marine.search = new URLSearchParams({...common, hourly: 'wind_wave_height,wind_wave_direction,wind_wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,secondary_swell_wave_height,secondary_swell_wave_direction,secondary_swell_wave_period'});
    if (history) {
      marine.searchParams.set('models', 'meteofrance_wave');
      marine.searchParams.set('cell_selection', 'sea');
      marine.searchParams.set('hourly', marine.searchParams.get('hourly') + ',swell_wave_peak_period,wave_peak_period');
    }
    const peak = new URL('https://historical-forecast-api.open-meteo.com/v1/forecast');
    if (history) peak.search = new URLSearchParams({...common, models: 'ecmwf_wam', cell_selection: 'sea', hourly: 'wave_peak_period'});
    const waveLabels = {
      ru: {secondary: 'Вторичный свелл', swellPeak: 'Пиковый период свелла · MFWAM', wavePeak: 'Пиковый период волн · MFWAM', otherPeak: 'Пиковый период волн · ECMWF', note: 'Вторичный свелл: направление, высота и период. Пик свелла относится к свеллу, пик волн — ко всему волнению. Прочерк означает отсутствие данных.'},
      en: {secondary: 'Secondary swell', swellPeak: 'Swell peak period · MFWAM', wavePeak: 'Wave peak period · MFWAM', otherPeak: 'Wave peak period · ECMWF', note: 'Secondary swell: direction, height and period. Swell peak refers to swell; wave peak covers the combined sea state. A dash means no data is available.'},
      ja: {secondary: '第2うねり', swellPeak: 'うねりのピーク周期 · MFWAM', wavePeak: '全波のピーク周期 · MFWAM', otherPeak: '全波のピーク周期 · ECMWF', note: '第2うねりは波向・波高・周期を表示します。うねりのピーク周期と、風波を含む全波のピーク周期は異なります。「—」はデータなしを示します。'}
    }[lang];
    const tideCopy = {
      ru: {level: 'Уровень воды', high: 'Полная вода', low: 'Малая вода', source: 'Приливы: JMA', station: 'Опорный пункт', datum: 'Кривая построена по таблицам JMA. Высота от нуля таблиц приливов. Это расчёт прилива, а не измеренный уровень у пляжа.', legend: 'Фон показывает ход прилива слева направо. Центр — время прогноза, уровень в этот час указан в таблице. Окна соседних прогнозов стыкуются, масштаб высоты общий. Слева подписан прошедший экстремум, справа — следующий, даже если он за пределами окна. ↑ — вода прибывает, ↓ — убывает, ↔ — почти не меняется.', missing: 'Нет данных о приливах для выбранного времени.'},
      en: {level: 'Tide level', high: 'High tide', low: 'Low tide', source: 'Tides: JMA', station: 'Reference station', datum: 'Curve interpolated from JMA tide tables. Heights above the local tide-table datum. These are astronomical predictions, not observed beach water levels.', legend: 'The background traces the tide from left to right, with the forecast time at the centre and its level in the table. Adjacent forecast windows meet and share one height scale. The previous turning point is labelled on the left and the next on the right, even outside the visible window. ↑ rising, ↓ falling, ↔ nearly steady.', missing: 'Tide data is unavailable for the selected time.'},
      ja: {level: '潮位', high: '満潮', low: '干潮', source: '潮汐：気象庁', station: '参照地点', datum: '気象庁の潮位表を補間して作図しています。高さは各地点の潮位表基準面からの値です。天文潮位の予測であり、海岸の実測値ではありません。', legend: '背景の曲線は左から右への潮位の変化を表します。中央が予報時刻で、その時の潮位は表に表示します。隣り合う図の時間範囲はつながり、高さの縮尺は共通です。直前の満潮・干潮は左、次の満潮・干潮は右に、表示範囲外でも時刻と潮位を示します。↑上げ潮、↓下げ潮、↔ほぼ変化なし。', missing: '選択した時刻の潮汐データがありません。'}
    }[lang];
    const get = async url => {
      const response = await fetch(url, {signal: AbortSignal.timeout(20000)});
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data.hourly || !Array.isArray(data.hourly.time)) throw new Error('Invalid response');
      return data;
    };
    const add = (parent, tag, value, className) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      el.textContent = value;
      parent.append(el);
      return el;
    };
    const value = (data, name, timestamp) => {
      const i = data?.hourly?.time?.indexOf(timestamp) ?? -1;
      const n = i < 0 ? null : data.hourly[name]?.[i];
      return typeof n === 'number' && Number.isFinite(n) ? n : null;
    };
    const number = (n, digits = 1) => n == null ? '—' : n.toLocaleString(lang === 'ru' ? 'en-GB' : locale, {maximumFractionDigits: digits});
    const compassPoints = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const direction = n => n == null ? '—' : compassPoints[Math.round(((n % 360 + 360) % 360) / 22.5) % 16];
    // Direction intervals are inclusive and clockwise, including ranges crossing north.
    const bearing = degrees => ((degrees % 360) + 360) % 360;
    const parseRange = text => {
      const parts = (text || '').split('-').map(part => compassPoints.indexOf(part.trim()));
      if (parts.length < 1 || parts.length > 2 || parts.some(n => n < 0)) return null;
      return [parts[0] * 22.5, parts[parts.length - 1] * 22.5];
    };
    const inRange = (d, range) => bearing(d - range[0]) <= bearing(range[1] - range[0]);
    // Match the 16-point compass label displayed in the table, including edge sectors.
    const inCompassRange = (d, range) => inRange(Math.round(bearing(d) / 22.5) * 22.5, range);
    const valid = (...values) => values.every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0);
    const windStatus = (d, speed, range) => {
      if (!range || !valid(d, speed)) return 'grey';
      const offshore = inCompassRange(d, range);
      if (speed > (offshore ? 9 : 5)) return 'red';
      if (speed > (offshore ? 5 : 3)) return 'yellow';
      return 'green';
    };
    const windWaveStatus = (d, height, range) => {
      if (!range || !valid(d, height)) return 'grey';
      // Expand only the wind-wave exposure interval by one compass point per edge.
      const span = Math.min(360, bearing(range[1] - range[0]) + 45);
      const exposed = bearing(d - range[0] + 22.5) <= span;
      if (exposed && height > 0.5) return 'red';
      if (exposed && height >= 0.2) return 'yellow';
      return 'green';
    };
    const swellStatus = (d, height, period, range) => {
      if (!range || !valid(d, height, period)) return 'grey';
      if (!inCompassRange(d, range) || height < 0.2 || height > 2) return 'red';
      if (height < 0.3 || height >= 1.7 || period < 8) return 'yellow';
      return 'green';
    };
    const cleanWindRange = parseRange(root.dataset.cleanWind);
    const swellRange = parseRange(root.dataset.swellRange);
    const statusLabels = {
      ru: {red: 'Красный', yellow: 'Жёлтый', green: 'Зелёный', grey: 'Недостаточно данных'},
      en: {red: 'Red', yellow: 'Yellow', green: 'Green', grey: 'Insufficient data'},
      ja: {red: '赤', yellow: '黄', green: '緑', grey: 'データ不足'}
    }[lang];
    const statusLegend = {
      "ru": {
        "title": "Кружки в таблицах",
        "ranges": "Офшор — {wind}, подходящий свелл — {swell}. Направления: откуда.",
        "wind": [
          "Не офшор: скорость больше 5 м/с. Офшор: больше 9 м/с.",
          "Не офшор: скорость от 3 до 5 м/с. Офшор: от 5 до 9 м/с.",
          "Не офшор: скорость до 3 м/с. Офшор: до 5 м/с."
        ],
        "windWaves": [
          "Неблагоприятное направление, высота больше 0.5 м — могут заметно ухудшить качество волн.",
          "Неблагоприятное направление, высота 0.2–0.5 м — могут ухудшить качество волн.",
          "Скорее всего, не повлияют на условия: направление не мешает споту или высота меньше 0.2 м."
        ],
        "swell": [
          "Неподходящее направление, высота меньше 0.2 м или больше 2 м.",
          "Подходящее направление, высота от 0.2 до 0.3 м или от 1.7 до 2 м. При высоте от 0.2 до 2 м жёлтый также означает период меньше 8 с.",
          "Подходящее направление, высота от 0.3 до 1.7 м, период от 8 с."
        ],
        "grey": "Не хватает данных для оценки."
      },
      "en": {
        "title": "What the table colours mean",
        "ranges": "Offshore winds: {wind}. Favourable swell: {swell}. Directions show where the wind or swell comes from.",
        "wind": [
          "Offshore winds over 9 m/s, or other winds over 5 m/s.",
          "Offshore winds of 5–9 m/s, or other winds of 3–5 m/s.",
          "Offshore winds up to 5 m/s, or other winds up to 3 m/s."
        ],
        "windWaves": [
          "An unfavourable direction with waves over 0.5 m, likely to make the surf choppy.",
          "An unfavourable direction with waves of 0.2–0.5 m, which may affect the surf quality.",
          "Little effect on the surf is expected, either because of the direction or because the waves are under 0.2 m."
        ],
        "swell": [
          "An unfavourable direction, or swell under 0.2 m or over 2 m.",
          "A favourable direction, but swell is small (0.2–0.3 m) or large (1.7–2 m). Swell of 0.2–2 m is also yellow if the period is under 8 seconds.",
          "A favourable direction, swell of 0.3–1.7 m and a period of 8 seconds or more."
        ],
        "grey": "Not enough data to assess the conditions."
      },
      "ja": {
        "title": "表の丸印の見方",
        "ranges": "オフショアの風向：{wind}。このポイントに合ううねりの向き：{swell}。いずれも風や波が来る方向です。",
        "wind": [
          "オフショアは風速9 m/s超、それ以外の風は5 m/s超。",
          "オフショアは風速5〜9 m/s、それ以外の風は3〜5 m/s。",
          "オフショアは風速5 m/s以下、それ以外の風は3 m/s以下。"
        ],
        "windWaves": [
          "風波の向きが悪く、波高0.5 m超。波の面が大きく乱れる可能性があります。",
          "風波の向きが悪く、波高0.2〜0.5 m。波の面が乱れる可能性があります。",
          "波への影響が小さい向き、または波高0.2 m未満。"
        ],
        "swell": [
          "このポイントに合わない向き、または波高0.2 m未満・2 m超。",
          "向きは合っていても、波高が0.2〜0.3 mか1.7〜2 mの場合。波高0.2〜2 mでも、周期8秒未満なら黄色です。",
          "このポイントに合う向きで、波高0.3〜1.7 m、周期8秒以上。"
        ],
        "grey": "判定に必要なデータが不足しています。"
      }
    }[lang];
    const diagramCopy = {
      ru: {legend: 'Как читать диаграмму', layers: 'Внутри — свелл, снаружи — ветровая волна. Треугольники указывают, откуда идут волны: сплошной — свелл, контурный — ветровая волна.', period: 'Период: чем он больше, тем шире и реже линии.', height: 'Цвет — высота волн, м', wind: 'Стрелка показывает движение воздуха; число — скорость ветра, м/с.', north: 'С', east: 'В', south: 'Ю', west: 'З', aria: 'Волны, ветер и прилив'},
      en: {legend: 'Reading the diagram', layers: 'Inner disc: swell. Outer ring: wind waves. Triangles mark where waves come from: solid for swell, outlined for wind waves.', period: 'Longer periods have wider, more widely spaced lines.', height: 'Colour: wave height, m', wind: 'Arrow shows air movement; number is wind speed in m/s.', north: 'N', east: 'E', south: 'S', west: 'W', aria: 'Wave, wind and tide conditions'},
      ja: {legend: '図の見方', layers: '内側はうねり、外側は風波。三角は波が来る方向を示します。塗りつぶしはうねり、輪郭は風波です。', period: '周期が長いほど線が太く、間隔が広くなります。', height: '色：波高（m）', wind: '矢印は風が進む方向、数字は風速（m/s）です。', north: '北', east: '東', south: '南', west: '西', aria: '波・風・潮位の予報'}
    }[lang];
    const heights = [0, 0.3, 0.5, 0.7, 1, 1.3, 1.6, 2];
    const colours = ['#c0e0e0', '#a6ddda', '#75d3e1', '#2eb1e1', '#2c87e8', '#3950cc', '#ab61c8', '#bd3f28'];
    const waveColour = height => colours[heights.reduce((i, h, j) => (j === heights.length - 1 ? height > h : height >= h) ? j : i, 0)];
    const svgNS = 'http://www.w3.org/2000/svg';
    const svgElement = (parent, tag, attrs = {}, text = '') => {
      const el = document.createElementNS(svgNS, tag);
      for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
      el.textContent = text;
      parent.append(el);
      return el;
    };
    function drawDiagram(parent, id, wind, waves, tide) {
      const svg = svgElement(parent, 'svg', {viewBox: '0 0 360 360', class: 'forecast-diagram', role: 'img', 'aria-labelledby': `${id}-title`});
      svgElement(svg, 'title', {id: `${id}-title`}, diagramCopy.aria);
      const defs = svgElement(svg, 'defs');
      if (tide && tide.height != null && tide.samples.every(p => p.h != null)) {
        const clip = svgElement(defs, 'clipPath', {id: `${id}-tide`});
        svgElement(clip, 'rect', {width: 360, height: 360, rx: 14});
        const background = svgElement(svg, 'g', {'clip-path': `url(#${id}-tide)`, class: 'forecast-tide', 'data-start': tide.left, 'data-end': tide.right, 'data-min': tide.min, 'data-max': tide.max});
        svgElement(background, 'rect', {width: 360, height: 360, fill: '#f1f5f7'});
        const y = h => 315 - (h - tide.min) / (tide.max - tide.min) * 270;
        const curve = tide.samples.map((point, i) => `${i ? 'L' : 'M'}${point.x.toFixed(2)} ${y(point.h).toFixed(2)}`).join(' ');
        svgElement(background, 'path', {d: `${curve} L360 360 L0 360 Z`, fill: '#c7d5dd'});
        svgElement(background, 'path', {d: curve, fill: 'none', stroke: '#648494', 'stroke-width': 2});
        svgElement(svg, 'circle', {cx: 180, cy: 180, r: 120, fill: '#fff'});
        const clock = new Intl.DateTimeFormat(locale, {timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
        const date = new Intl.DateTimeFormat(locale, {timeZone: 'Asia/Tokyo', day: 'numeric', month: 'short'});
        const japanDay = t => new Date((t + 9 * 3600) * 1000).toISOString().slice(0, 10);
        for (const point of tide.extrema) {
          const past = point.t <= tide.time, high = point.kind === 'high';
          const x = past ? 26 : 350, lineHeight = 17;
          const lines = [clock.format(new Date(point.t * 1000)), `${number(point.h, 2)} m`];
          if (japanDay(point.t) !== japanDay(tide.time)) lines.unshift(date.format(new Date(point.t * 1000)));
          const y = high ? 19 : 350 - (lines.length - 1) * lineHeight;
          const label = svgElement(svg, 'text', {x, y, 'text-anchor': past ? 'start' : 'end', class: 'forecast-tide-label'});
          svgElement(label, 'title', {}, high ? tideCopy.high : tideCopy.low);
          const spans = lines.map((line, i) => svgElement(label, 'tspan', {x, dy: i ? lineHeight : 0}, line));
          // Match the digits' cap height and baseline; measure the time so the
          // right-aligned icon keeps the same gap across fonts and languages.
          const timeWidth = spans[lines.length - 2].getComputedTextLength?.() || 43;
          const iconX = past ? 10 : x - timeWidth - 16;
          const iconY = y + (lines.length - 2) * lineHeight - 9.5;
          svgElement(svg, 'path', {d: high ? 'M0 0H11M.75 8.5L5.5 3.75L10.25 8.5' : 'M.75 0L5.5 4.75L10.25 0M0 8.5H11', transform: `translate(${iconX} ${iconY})`, fill: 'none', stroke: '#243c39', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'});
        }
      }
      const inner = svgElement(defs, 'clipPath', {id: `${id}-swell`});
      svgElement(inner, 'circle', {cx: 180, cy: 180, r: 56});
      const outer = svgElement(defs, 'clipPath', {id: `${id}-wind-wave`});
      svgElement(outer, 'path', {d: 'M180 87a93 93 0 1 0 0 186a93 93 0 1 0 0 -186M180 114a66 66 0 1 1 0 132a66 66 0 1 1 0 -132', 'clip-rule': 'evenodd'});
      svgElement(svg, 'circle', {cx: 180, cy: 180, r: 93, fill: '#eef2f2'});
      svgElement(svg, 'circle', {cx: 180, cy: 180, r: 66, fill: '#fff'});
      svgElement(svg, 'circle', {cx: 180, cy: 180, r: 56, fill: '#eef2f2'});
      waves.forEach((wave, i) => {
        const {d, h, p} = wave;
        // Keep unknown data neutral; never turn missing values into calm conditions.
        if (d == null || h == null || p == null || h <= 0 || p <= 0) return;
        const colour = waveColour(h);
        const clipped = svgElement(svg, 'g', {'clip-path': `url(#${id}-${i === 0 ? 'wind-wave' : 'swell'})`});
        const crests = svgElement(clipped, 'g', {transform: `rotate(${d} 180 180)`, fill: 'none', stroke: colour, 'stroke-width': 1.5 + Math.min(p, 22) * 0.65});
        const spacing = 5 + Math.min(p, 22) * 1.35;
        for (let y = -80; y < 420; y += spacing) {
          svgElement(crests, 'path', {d: `M 45 ${y} Q 180 ${y + 45} 315 ${y}`});
        }
        const marker = svgElement(svg, 'g', {transform: `rotate(${d} 180 180)`});
        // Source bearing clockwise from north. Both triangles point toward the centre.
        const tip = i === 0 ? 76 : 62;
        svgElement(marker, 'path', {d: `M180 ${tip}l-7 -14h14z`, fill: i === 0 ? '#fff' : colour, stroke: i === 0 ? colour : '#000', 'stroke-width': i === 0 ? 2 : 1, 'stroke-linejoin': 'round'});
      });
      for (let angle = 0; angle < 360; angle += 22.5) {
        svgElement(svg, 'path', {d: `M180 80v${angle % 90 === 0 ? -8 : -4}`, transform: `rotate(${angle} 180 180)`, stroke: '#7a8583', 'stroke-width': angle % 90 === 0 ? 2 : 1});
      }
      [[diagramCopy.north,180,37],[diagramCopy.east,323,184],[diagramCopy.south,180,331],[diagramCopy.west,37,184]].forEach(([label,x,y]) => svgElement(svg, 'text', {x,y,'text-anchor':'middle',class:'forecast-compass'}, label));
      if (wind.d != null && wind.s != null && wind.s > 0) {
        // Append after both wave markers so wind stays on top when bearings coincide.
        const arrow = svgElement(svg, 'g', {transform: `rotate(${wind.d} 180 180)`, stroke: '#243c39', fill: '#243c39', 'stroke-width': 2.5, 'stroke-linecap': 'round'});
        svgElement(arrow, 'path', {d: 'M180 50v40M180 50l-9 -6M180 57l-9 -6', fill:'none'});
        svgElement(arrow, 'path', {d: 'M180 95l-5 -10h10z', stroke:'none'});
        const radians = wind.d * Math.PI / 180;
        svgElement(svg, 'text', {x:180 + 163 * Math.sin(radians), y:184 - 163 * Math.cos(radians), 'text-anchor':'middle', class:'forecast-wind-speed'}, number(wind.s));
      }
    }
    function drawLegend(parent) {
      const heightLegend = add(parent, 'div', '', 'forecast-height-legend');
      add(heightLegend, 'p', diagramCopy.height);
      const scale = add(heightLegend, 'div', '', 'forecast-colour-scale');
      colours.forEach((colour, i) => {
        const swatch = add(scale, 'span', '', 'forecast-colour-swatch');
        swatch.style.backgroundColor = colour;
        const range = i === heights.length - 1 ? `>${number(heights[i])}` : `${number(heights[i])}–${number(heights[i+1])}`;
        swatch.setAttribute('role', 'img');
        swatch.setAttribute('aria-label', `${range} m`);
        swatch.title = `${range} m`;
        if (i < colours.length - 1) {
          const boundary = add(swatch, 'span', number(heights[i + 1]), 'forecast-colour-boundary');
          boundary.setAttribute('aria-hidden', 'true');
        }
      });
      const legend = add(parent, 'details', '', 'forecast-legend');
      add(legend, 'summary', diagramCopy.legend);
      add(legend, 'p', diagramCopy.layers);
      add(legend, 'p', diagramCopy.period);
      add(legend, 'p', diagramCopy.wind);
      add(legend, 'p', tideCopy.legend);
      add(legend, 'h3', statusLegend.title);
      add(legend, 'p', statusLegend.ranges.replace('{wind}', root.dataset.cleanWind || '—').replace('{swell}', root.dataset.swellRange || '—'));
      for (const key of ['wind', 'windWaves', 'swell']) {
        add(legend, 'h4', copy[key]);
        const list = add(legend, 'ul', '', 'forecast-status-key');
        ['red', 'yellow', 'green'].forEach((colour, index) => {
          const item = add(list, 'li', '');
          const dot = add(item, 'span', '', `forecast-dot forecast-dot--${colour}`);
          dot.setAttribute('aria-hidden', 'true');
          add(item, 'strong', `${statusLabels[colour]}: `);
          add(item, 'span', statusLegend[key][index]);
        });
      }
      const missing = add(legend, 'p', '');
      const grey = add(missing, 'span', '', 'forecast-dot forecast-dot--grey');
      grey.setAttribute('aria-hidden', 'true');
      add(missing, 'strong', `${statusLabels.grey}: `);
      add(missing, 'span', statusLegend.grey);
    }
    const render = ([w, m, peakResult, tideResult]) => {
      if (request !== requestNumber) return;
      const wind = w.status === 'fulfilled' ? w.value : null;
      const sea = m.status === 'fulfilled' ? m.value : null;
      const peakData = peakResult?.status === 'fulfilled' ? peakResult.value : null;
      const tides = tideResult?.status === 'fulfilled' ? tideResult.value : null;
      const tideFrames = tides ? tideAPI.frames(tides, timestamps) : [];
      const hasTides = tideFrames.some(frame => frame.height != null);
      content.replaceChildren();
      add(content, 'p', history ? root.dataset.historyIntro : copy.intro, 'forecast-intro');
      if (!wind) add(content, 'p', copy.errorWind, 'forecast-status');
      if (!sea) add(content, 'p', copy.errorSea, 'forecast-status');
      const grid = add(content, 'div', '', history ? 'forecast-grid forecast-grid--history' : 'forecast-grid');
      // Hourly forecasts are rounded to the nearest hour; show the exact valid time.
      const format = new Intl.DateTimeFormat(locale, {timeZone: 'Asia/Tokyo', ...(history ? {year: 'numeric'} : {}), day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
      for (const [index, timestamp] of timestamps.entries()) {
        const offset = offsets[index];
        const card = add(grid, 'div', '', 'forecast-card');
        const timeLabel = format.format(new Date(timestamp * 1000));
        add(card, 'h3', history ? timeLabel : `+${offset} ч · ${timeLabel}`.replace(' ч', lang === 'ru' ? ' ч' : lang === 'ja' ? '時間' : ' h'));
        const windData = {s: value(wind, 'wind_speed_10m', timestamp), d: value(wind, 'wind_direction_10m', timestamp)};
        const waveData = ['wind_wave', 'swell_wave'].map(prefix => ({d:value(sea, `${prefix}_direction`, timestamp), h:value(sea, `${prefix}_height`, timestamp), p:value(sea, `${prefix}_period`, timestamp)}));
        drawDiagram(card, `forecast-${offset}`, windData, waveData, tideFrames[index]);
        const table = add(card, 'table', '', 'forecast-values');
        const body = add(table, 'tbody', '');
        const row = (label, text, status, abbreviation = null) => {
          const tr = add(body, 'tr', '');
          const th = add(tr, 'th', '');
          if (status) {
            const dot = add(th, 'span', '', `forecast-dot forecast-dot--${status}`);
            dot.setAttribute('role', 'img');
            dot.setAttribute('aria-label', statusLabels[status]);
            dot.title = statusLabels[status];
          }
          const name = add(th, abbreviation ? 'abbr' : 'span', abbreviation ? abbreviation.short : label);
          if (abbreviation) name.setAttribute('title', abbreviation.full);
          th.scope = 'row';
          add(tr, 'td', text);
        };
        const ws = value(wind, 'wind_speed_10m', timestamp), wd = value(wind, 'wind_direction_10m', timestamp);
        row(copy.wind, ws == null && wd == null ? copy.empty : `${direction(wd)} · ${number(ws)} m/s`, windStatus(wd, ws, cleanWindRange));
        for (const [label, prefix] of [[copy.windWaves, 'wind_wave'], [copy.swell, 'swell_wave']]) {
          const d = value(sea, `${prefix}_direction`, timestamp), h = value(sea, `${prefix}_height`, timestamp), p = value(sea, `${prefix}_period`, timestamp);
          const abbreviation = prefix === 'wind_wave' ? {ru: {short: 'В.волны', full: 'Ветровые волны'}, en: {short: 'W.waves', full: 'Wind waves'}}[lang] : null;
          row(label, d == null && h == null && p == null ? copy.empty : `${direction(d)} · ${number(h, 2)} m · ${number(p)} s`, !valid(p) ? 'grey' : prefix === 'wind_wave' ? windWaveStatus(d, h, swellRange) : swellStatus(d, h, p, swellRange), abbreviation);
        }
        const secondaryDirection = value(sea, 'secondary_swell_wave_direction', timestamp);
        const secondaryHeight = value(sea, 'secondary_swell_wave_height', timestamp);
        const secondaryPeriod = value(sea, 'secondary_swell_wave_period', timestamp);
        row(waveLabels.secondary, secondaryDirection == null && secondaryHeight == null && secondaryPeriod == null ? '—' : `${direction(secondaryDirection)} · ${number(secondaryHeight, 2)} m · ${number(secondaryPeriod, 2)} s`);
        if (history) {
          const periodText = n => n == null ? '—' : `${number(n, 2)} s`;
          row(waveLabels.swellPeak, periodText(value(sea, 'swell_wave_peak_period', timestamp)));
          row(waveLabels.wavePeak, periodText(value(sea, 'wave_peak_period', timestamp)));
          row(waveLabels.otherPeak, periodText(value(peakData, 'wave_peak_period', timestamp)));
        }
        const tide = tideFrames[index];
        row(tideCopy.level, tide?.height == null ? '—' : `${tide.trend ? tide.trend + ' ' : ''}${number(tide.height, 2)} m`);
      }
      if (history) add(content, 'p', waveLabels.note, 'forecast-note');
      if (!hasTides) add(content, 'p', tideCopy.missing, 'forecast-note');
      drawLegend(content);
      add(content, 'p', copy.note, 'forecast-note');
      if (sea && Number.isFinite(sea.latitude) && Number.isFinite(sea.longitude)) add(content, 'p', `${copy.coords}: ${sea.latitude.toFixed(3)}, ${sea.longitude.toFixed(3)}`, 'forecast-note');
      const p = add(content, 'p', '', 'forecast-source');
      const a = add(p, 'a', copy.source); a.href = 'https://open-meteo.com/';
      if (hasTides) {
        const note = add(content, 'p', '', 'forecast-note');
        const source = add(note, 'a', tideCopy.source);
        source.href = `https://www.data.jma.go.jp/kaiyou/db/tide/suisan/suisan.php?stn=${tides.station.id}`;
        add(note, 'span', lang === 'ja' ? ` · ${tideCopy.station}：${tides.station[lang]}。${tideCopy.datum}` : ` · ${tideCopy.station}: ${tides.station[lang]}. ${tideCopy.datum}`);
      }
    };
    content.textContent = history ? root.dataset.loading : content.textContent;
    const requests = [get(weather), get(marine), history ? get(peak) : Promise.resolve(null), tideAPI ? tideAPI.load(Number(lat), Number(lon), timestamps) : Promise.resolve(null)];
    Promise.allSettled(requests).then(render);
  };
  root.addEventListener('forecast:load', load);
  if (root.dataset.mode !== 'history') load();
})();
