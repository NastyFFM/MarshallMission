// Editor forms for a trigger zone: name, trigger, hint, prerequisites, once/glow and its action list.
// Writes straight into the zone object (layout contract shape) and calls changed() after every edit.
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// select of the files of the given kinds plus "— keins —"; a value that isn't in the list (missing file) stays selectable
export function fileSelect(files, kinds, value, onSet) {
  const s = el('select');
  s.add(new Option('— keins —', ''));
  for (const f of files) if (kinds.includes(f.kind)) s.add(new Option(f.name, f.name));
  if (value && ![...s.options].some((o) => o.value === value)) s.add(new Option(value + ' (fehlt)', value));
  s.value = value || '';
  s.onchange = () => onSet(s.value);
  return s;
}

const ACTIONS = {
  tvVideo: ['TV-Video', () => ({ file: '' })],
  wait: ['Warten', () => ({ seconds: 1 })],
  phoneMessage: ['Handy-Nachricht', () => ({ kind: 'text', file: '', text: '', tvVideoOnOpen: '' })],
  call: ['Anruf', () => ({ file: '' })],
  hint: ['Hinweis', () => ({ text: '', seconds: 5 })],
  done: ['Etappe geschafft', () => ({ title: '', text: '', seconds: 3 })],
  sync: ['Box synchronisieren', () => ({ speaker: '' })],
  playlist: ['Playlist', () => ({ title: '', cover: '', tracks: [] })],
  win: ['Gewonnen', () => ({})],
};
const TRIGGERS = { enter: 'Betreten', leave: 'Verlassen', action: 'SYNC-/ACTION-Knopf' };
const KINDS = { text: 'Text', image: 'Bild', video: 'Video' };

const options = (map, value, onSet) => {
  const s = el('select');
  for (const [k, label] of Object.entries(map)) s.add(new Option(label, k));
  s.value = value;
  s.onchange = () => onSet(s.value);
  return s;
};

export function zoneForm(box, zone, ctx) {
  const { zones, speakers = [], files, changed } = ctx;
  const render = () => zoneForm(box, zone, ctx);
  const row = (parent, label, input, tag = 'label') => parent.append(el(tag, { className: 'one' }, label, input));
  const text = (obj, key, max) => {
    const i = el('input', { value: obj[key] ?? '', maxLength: max });
    i.oninput = () => { obj[key] = i.value; changed(); };
    return i;
  };
  const number = (obj, key, min, max) => {
    const i = el('input', { type: 'number', min, max, step: 0.5, value: obj[key] });
    i.oninput = () => { const v = parseFloat(i.value); if (Number.isFinite(v)) { obj[key] = Math.min(max, Math.max(min, v)); changed(); } };
    return i;
  };
  const check = (checked, onSet) => { const c = el('input', { type: 'checkbox', checked }); c.onchange = () => { onSet(c.checked); changed(); }; return c; };
  const file = (obj, key, kinds) => fileSelect(files, kinds, obj[key], (v) => { obj[key] = v; changed(); });

  box.replaceChildren();
  row(box, 'Name', text(zone, 'name', 60));
  row(box, 'Auslöser', options(TRIGGERS, zone.trigger, (v) => { zone.trigger = v; changed(); }));
  row(box, 'Hinweis', text(zone, 'hint', 120));
  row(box, 'Knopf-Text (leer = Standard)', text(zone, 'label', 12));
  const others = zones.filter((z) => z !== zone);
  const after = el('div', { className: 'checks' }, ...others.map((z) => el('label', {},
    check(zone.after.includes(z.id), (on) => { zone.after = on ? [...zone.after, z.id] : zone.after.filter((id) => id !== z.id); }), z.name || z.id)));
  if (!others.length) after.append('—');
  row(box, 'Erst nach', after, 'div'); // the checkboxes carry their own labels
  row(box, 'Nur einmal', check(zone.once, (v) => { zone.once = v; }));
  row(box, 'Leuchten', check(zone.glow, (v) => { zone.glow = v; }));

  box.append(el('h3', { textContent: 'Aktionen (nacheinander)' }));
  zone.actions.forEach((a, n) => {
    const card = el('div', { className: 'action' });
    const move = (d) => { const k = n + d; if (k < 0 || k >= zone.actions.length) return; [zone.actions[n], zone.actions[k]] = [zone.actions[k], zone.actions[n]]; changed(); render(); };
    const btn = (t, title, fn) => el('button', { textContent: t, title, onclick: fn });
    card.append(el('div', { className: 'head' }, el('b', { textContent: `${n + 1}. ${ACTIONS[a.type]?.[0] ?? a.type}` }),
      btn('↑', 'nach oben', () => move(-1)), btn('↓', 'nach unten', () => move(1)),
      btn('✕', 'entfernen', () => { zone.actions.splice(n, 1); changed(); render(); })));
    if (a.type === 'tvVideo') row(card, 'Video', file(a, 'file', ['video']));
    if (a.type === 'call') row(card, 'Ton', file(a, 'file', ['audio']));
    if (a.type === 'wait') row(card, 'Sekunden', number(a, 'seconds', 0, 120));
    if (a.type === 'done') { row(card, 'Überschrift (leer = Objective complete)', text(a, 'title', 60)); row(card, 'Text', text(a, 'text', 120)); row(card, 'Sekunden', number(a, 'seconds', 1, 20)); }
    if (a.type === 'hint') { row(card, 'Text', text(a, 'text', 200)); row(card, 'Sekunden', number(a, 'seconds', 0, 60)); }
    if (a.type === 'phoneMessage') {
      row(card, 'Art', options(KINDS, a.kind, (v) => { a.kind = v; a.file = ''; a.tvVideoOnOpen = ''; changed(); render(); }));
      if (a.kind !== 'text') row(card, KINDS[a.kind], file(a, 'file', [a.kind]));
      row(card, 'Text', text(a, 'text', 500));
      // only a phone video can lead a TV film (the server drops it otherwise)
      if (a.kind === 'video') row(card, 'TV-Video beim Öffnen', file(a, 'tvVideoOnOpen', ['video']));
    }
    if (a.type === 'sync') {
      // the server drops a sync whose speaker doesn't exist, so an unpicked one is lost on save
      const s = el('select');
      s.add(new Option('— Box wählen —', ''));
      for (const sp of speakers) s.add(new Option(sp.name || sp.id, sp.id));
      s.value = a.speaker;
      s.onchange = () => { a.speaker = s.value; changed(); };
      row(card, 'Box', s);
    }
    if (a.type === 'playlist') {
      row(card, 'Titel', text(a, 'title', 60));
      row(card, 'Cover', file(a, 'cover', ['image']));
      // one track per line, "Titel – Künstler" (en dash or hyphen with spaces around it)
      const t = el('textarea', { rows: 5, placeholder: 'Titel – Künstler', value: a.tracks.map((x) => x.artist ? `${x.title} – ${x.artist}` : x.title).join('\n') });
      t.oninput = () => {
        a.tracks = t.value.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8).map((l) => {
          const m = l.match(/^(.*?)\s+[–-]\s+(.*)$/);
          return m ? { title: m[1].slice(0, 60), artist: m[2].slice(0, 60) } : { title: l.slice(0, 60), artist: '' };
        });
        changed();
      };
      row(card, 'Tracks (max. 8)', t);
    }
    box.append(card);
  });
  if (zone.actions.length < 20) {
    const type = options(Object.fromEntries(Object.entries(ACTIONS).map(([k, [label]]) => [k, label])), 'tvVideo', () => {});
    box.append(el('div', { className: 'row' }, type,
      el('button', { textContent: '+ Aktion', onclick: () => { zone.actions.push({ type: type.value, ...ACTIONS[type.value][1]() }); changed(); render(); } })));
  }
}
