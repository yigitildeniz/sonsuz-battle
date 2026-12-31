/** h('div.sınıf', { onclick, ... }, ...çocuklar). Metinler her zaman textContent olur. */
export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, q] of Object.entries(v)) el.style.setProperty(p, q);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
const ICONS = {
  wheel: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.4"/><path d="M12 3v6.6M12 14.4V21M3 12h6.6M14.4 12H21M5.6 5.6l4.7 4.7M13.7 13.7l4.7 4.7M18.4 5.6l-4.7 4.7M10.3 13.7l-4.7 4.7"/>',
  roster: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c0-4 3-6.4 6.5-6.4s6.5 2.4 6.5 6.4M16 5a3.4 3.4 0 0 1 0 6.4M18 14.4c2.2.8 3.5 2.8 3.5 5.6"/>',
  room: '<path d="M4 20V8l8-4.5L20 8v12M9.5 20v-6h5v6M3 20h18"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  dash: '<path d="M4 6l6 6-6 6M12 6l6 6-6 6"/>', shield: '<path d="M12 3l8 3v6c0 5-3.6 8-8 9.5C7.600 20 4 17 4 12V6z"/>', star: '<path d="M12 2.800l2.800 6 6.500.8-4.800 4.500 1.300 6.500L12 17.400 6.200 20.600l1.300-6.500L2.700 9.600l6.500-.8z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', skull: '<path d="M5 11a7 7 0 0 1 14 0c0 2.500-1 3.700-2.500 4.800V19h-9v-3.200C6 14.700 5 13.500 5 11zM9.500 11v.01M14.500 11v.01"/>',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('ico');
  s.innerHTML = ICONS[name];
  return s;
}
export function toast(text, kind = '') {
  const el = h(`div.toast${kind ? `.${kind}` : ''}`, {}, text);
  document.getElementById('toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3200);
}
