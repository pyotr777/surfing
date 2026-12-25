(() => {
  'use strict';
  const form = document.querySelector('#history-controls');
  const root = document.querySelector('[data-forecast][data-mode="history"]');
  if (!form || !root) return;
  const spot = form.elements.namedItem('spot');
  const date = form.elements.namedItem('date');
  const time = form.elements.namedItem('time');
  const dayInJapan = ms => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
  date.max = dayInJapan(Date.now() - 86400000);
  date.value = dayInJapan(Date.now() - 7 * 86400000);
  const params = new URLSearchParams(location.search);
  if ([...spot.options].some(option => option.value === params.get('spot'))) spot.value = params.get('spot');
  if (/^\d{4}-\d{2}-\d{2}$/.test(params.get('date') || '')) date.value = params.get('date');
  if (/^(?:[01]\d|2[0-3]):00$/.test(params.get('time') || '')) time.value = params.get('time');
  const show = () => {
    if (!form.reportValidity()) return;
    const option = spot.selectedOptions[0];
    const timestamp = Date.parse(`${date.value}T${time.value}:00+09:00`) / 1000;
    if (!Number.isFinite(timestamp)) return;
    for (const key of ['lat', 'lon', 'cleanWind', 'swellRange']) root.dataset[key] = option.dataset[key] || '';
    root.dataset.date = date.value;
    root.dataset.timestamp = String(timestamp);
    root.querySelector('h2').textContent = `${root.dataset.result}: ${option.dataset.name}`;
    root.hidden = false;
    const query = new URLSearchParams({spot: spot.value, date: date.value, time: time.value});
    window.history.replaceState(null, '', `${location.pathname}?${query}`);
    document.querySelectorAll('.languages a').forEach(a => {
      const url = new URL(a.href); url.search = query.toString(); a.href = url.href;
    });
    root.dispatchEvent(new Event('forecast:load'));
  };
  form.addEventListener('submit', event => { event.preventDefault(); show(); });
  show();
})();
