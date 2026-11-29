// Editor form for a speaker (Box): name, colour, loop track, reach, wave tempo and the living-room flag.
// Writes straight into the speaker object (layout contract shape) and calls changed() after every edit.
import { fileSelect } from './editor-zones.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function speakerForm(box, speaker, { speakers, files, changed }) {
  const row = (label, input) => box.append(el('label', { className: 'one' }, label, input));
  const number = (key, min, max, step) => {
    const i = el('input', { type: 'number', min, max, step, value: speaker[key] });
    i.oninput = () => { const v = parseFloat(i.value); if (Number.isFinite(v)) { speaker[key] = Math.min(max, Math.max(min, v)); changed(); } };
    return i;
  };

  box.replaceChildren();
  const name = el('input', { value: speaker.name ?? '', maxLength: 60 });
  name.oninput = () => { speaker.name = name.value; changed(); };
  row('Name', name);
  const color = el('input', { type: 'color', value: speaker.color });
  color.oninput = () => { speaker.color = color.value; changed(); };
  row('Farbe', color);
  row('Track (Loop)', fileSelect(files, ['audio'], speaker.track, (v) => { speaker.track = v; changed(); }));
  row('Reichweite (m)', number('radius', 1, 30, 0.5));
  row('BPM (Wellen)', number('bpm', 40, 200, 1));
  // exactly one speaker is the living room: ticking one clears the others, unticking is not allowed
  const home = el('input', { type: 'checkbox', checked: speaker.home });
  home.onchange = () => {
    if (!home.checked) { home.checked = true; return; }
    for (const s of speakers) s.home = s === speaker;
    changed();
  };
  row('Wohnzimmer (Sync-Song)', home);
}
