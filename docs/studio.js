import { open, RATE, sceneAt } from './engine.js'
import { EFFECTS } from './effects.js'
import { KINDS, save } from './save.js'
const $ = id => document.getElementById(id), make = (tag, more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), more); e.append(...inside); return e }
const svg = d => `<svg viewBox="0 0 16 16"><path d="${d}"/></svg>`, PLAY = svg('M4 2.500v11l9-5.500Z'), KEY = svg('M8 1.500 14.500 8 8 14.500 1.500 8Z'), PAUSE = svg('M3.500 3h3v10h-3ZM9.500 3h3v10h-3Z')
// name, key, least, most, then: 'look' only redraws, 'flow' changes the physics, 'start' changes how it begins
const PANELS = {
  Fire: [['Size', 'size', .5, 1.6, 'start'], ['Brightness', 'fire', 0, 14, 'look'], ['Burn speed', 'burn', 1, 12, 'flow'], ['Cooling', 'cool', 0, 3, 'flow'], ['Soot crust', 'crust', 0, 10, 'flow'], ['Smoke made', 'soot', 0, 1.5, 'flow'], ['Sparks', 'sparks', 0, 1, 'flow']],
  Motion: [['Blast force', 'swell', 0, 7, 'flow'], ['Rise', 'lift', -20, 140, 'flow'], ['Swirl', 'curl', 0, 18, 'flow'], ['Fine detail', 'detail', 0, 3, 'flow'], ['Air drag', 'drag', 0, 2, 'flow'], ['Wind', 'wind', -26, 26, 'flow'], ['Speed', 'speed', .15, 1.6, 'flow']],
  Smoke: [['Thickness', 'dense', 5, 200, 'look'], ['Fading', 'fade', 0, 2, 'flow']],
  Light: [['Lamp', 'sun', 0, 6, 'look'], ['Lamp direction', 'turn', -180, 180, 'look'], ['Glow', 'glow', 0, 2.5, 'look']],
  Camera: [['Turn', 'yaw', -180, 180, 'look'], ['Tilt', 'pitch', 0, 80, 'look'], ['Distance', 'far', .7, 3.5, 'look'], ['Height', 'high', .1, .8, 'look']]
}
const TINTS = [['Natural', ''], ['Blood', '#ff0a1e'], ['Blue', '#2a7bff'], ['Green', '#35ff4a'], ['Purple', '#a83bff']]
const ALL = Object.values(PANELS).flat(), FRAMES = { '16:9': [16, 9], '1:1': [1, 1], '9:16': [9, 16] }
const tidy = s => { // a link can hold anything, so only known things in known ranges get through
  const name = Object.hasOwn(EFFECTS, s?.effect) ? s.effect : 'explosion', out = { effect: name, ...structuredClone(EFFECTS[name].scene) }, num = (v, lo, hi, or) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or, hex = v => /^#[0-9a-f]{6}$/i.test(v)
  for (const [, k, lo, hi] of [...ALL, [, 'length', 1, 10]]) out[k] = num(s?.[k], lo, hi, out[k])
  if (Object.hasOwn(FRAMES, s?.frame)) out.frame = s.frame; if (['studio', 'clear', 'paper', 'photo'].includes(s?.back)) out.back = s.back; if (typeof s?.loop === 'boolean') out.loop = s.loop; if (typeof s?.warm === 'boolean' && out.clip) out.warm = s.warm
  for (const [, k, lo, hi, how] of ALL) { const marks = Object.hasOwn(s?.keys ?? {}, k) && how !== 'start' && Array.isArray(s.keys[k]) ? s.keys[k].slice(0, 40).filter(m => Number.isFinite(m?.[0]) && Number.isFinite(m?.[1])).map(([t, v]) => [num(t, 0, 10, 0), num(v, lo, hi, 0)]).sort((a, b) => a[0] - b[0]) : []; if (marks.length) out.keys[k] = marks }
  if (hex(s?.smoke)) out.smoke = s.smoke; if (hex(s?.paper)) out.paper = s.paper; if (s?.tint === '' || hex(s?.tint)) out.tint = s.tint
  if (Array.isArray(s?.blasts)) out.blasts = s.blasts.slice(0, 8).map(b => ({ t: num(b?.t, 0, 10, 0), x: num(b?.x, -.7, .7, 0), z: num(b?.z, -.7, .7, 0), size: num(b?.size, .3, 1.4, 1), seed: num(b?.seed, 0, 1e6, 1) | 0 }))
  if (out.clip && Array.isArray(s?.clip)) { const a = num(s.clip[0], 0, 10, 0); out.clip = [a, Math.max(a + .1, num(s.clip[1], 0, 99, 99))] }
  return out }
const read = text => { try { return JSON.parse(decodeURIComponent(text)) } catch { return null } }
const stored = () => { try { return JSON.parse(localStorage.getItem('fireblood')) } catch { return null } }
let scene = tidy(read(location.hash.slice(1)) ?? stored()), engine, playing = true, chosen = -1, photo = null, working = false, line = Promise.resolve(), wanted = null, home
let past = [], future = [], known = JSON.stringify(scene)
const say = t => { $('note').textContent = t; $('note').classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => $('note').classList.remove('on'), 3200) }
const broke = e => { console.error(e); playing = false; $('wait').hidden = false; $('waiting').textContent = e.message; $('bar').hidden = $('stop').hidden = true }
/// Everything that touches the physics waits its turn here.
const queue = job => line = line.then(job).catch(broke)
const commit = () => { const now = JSON.stringify(scene); if (now === known) return; past.push(known); if (past.length > 100) past.shift(); future = []; known = now; kept() }
const kept = () => { $('undo').disabled = !past.length; $('redo').disabled = !future.length; try { localStorage.setItem('fireblood', known) } catch {} }
const end = () => Math.round(scene.length * RATE / 2) * 2
let dirty = true
/// Goes to a moment; only the newest request counts.
const go = (to, again) => { const mine = wanted = { to: Math.max(0, Math.min(end(), Math.round(to / 2) * 2)) }; return queue(async () => { if (wanted !== mine) return; if (again) await engine.start(); await engine.seek(mine.to, () => wanted !== mine); if (wanted === mine) wanted = null; dirty = true }) }
const changed = how => { engine?.set(scene); dirty = true; if (!engine || how === 'look') return
  if (how === 'start') return void go(playing ? 0 : Math.max(engine.tick, 2), true)
  engine.forget(); if (!playing) go(engine.tick, true) }
const load = (s, fresh) => { scene = tidy(s); chosen = -1; draw(); engine.set(scene); size(); if (fresh) playing = true; buttons(); go(playing ? 0 : engine.tick, true) }

// ---- marks: a slider can hold different values at different moments
const moment = () => Math.round(Math.min(wanted?.to ?? engine?.tick ?? 0, end()) / RATE * 30) / 30
const near = (k, t = moment()) => scene.keys[k]?.findIndex(m => Math.abs(m[0] - t) < .017) ?? -1
const value = k => scene.keys[k] ? sceneAt(scene, moment())[k] : scene[k]
/// Sets a number; once it has marks, the change belongs to this moment.
const put = (k, v) => { const marks = scene.keys[k]; if (!marks) { scene[k] = v; return } const i = near(k); if (i >= 0) marks[i][1] = v; else { marks.push([moment(), v]); marks.sort((a, b) => a[0] - b[0]); keyLane() } }
const mark = k => { const i = near(k), v = value(k); if (i >= 0) { scene.keys[k].splice(i, 1); if (!scene.keys[k].length) { delete scene.keys[k]; scene[k] = v } } else { scene.keys[k] ??= []; put(k, v) } commit(); keyLane(); showMoving(); changed(ALL.find(a => a[1] === k)[4]) }
let rows = []
const showMoving = () => { for (const r of rows) r.show() }

// ---- controls
const slider = (label, lo, hi, get, set, how, key) => { const input = make('input', { type: 'range', min: lo, max: hi, step: (hi - lo) / 200 }), out = make('output'), dot = key && how !== 'start' ? make('button', { className: 'dot', innerHTML: KEY, title: 'Hold this value at this moment', ariaLabel: `Mark ${label} at this moment`, onclick: () => mark(key) }) : '', row = make('div', { className: 'slide' }, make('span', { textContent: label }), out, dot, input); input.ariaLabel = label
  row.show = () => { if (dot) { dot.classList.toggle('some', !!scene.keys[key]); dot.setAttribute('aria-pressed', near(key) >= 0) } input.value = get(); out.textContent = lo < 0 && hi === -lo ? Math.round(get() / hi * 100) : Math.round((get() - lo) / (hi - lo) * 100) }; rows.push(row)
  input.oninput = () => { set(+input.value); row.show(); if (how === 'look') changed(how); else if (playing && how === 'flow') changed(how) }
  input.onchange = () => { if (how === 'start' || !playing && how === 'flow') changed(how); commit() }
  return row }
const draw = () => {
  const box = $('controls'), top = box.scrollTop; box.replaceChildren(); rows = []
  const group = (name, ...inside) => { const f = make('fieldset', {}, make('legend', { textContent: name }), ...inside); box.append(f); for (const r of inside) r.show?.(); return f }
  const press = (b, on) => b.setAttribute('aria-pressed', on)
  const picker = (name, key, how) => make('input', { type: 'color', value: scene[key] || '#ff7a1a', ariaLabel: name, oninput: e => { scene[key] = e.target.value; changed(how) }, onchange: () => { commit(); draw() } })
  const blast = scene.blasts[chosen]
  if (blast) { const b = scene.blasts[chosen], kill = make('button', { textContent: 'Remove blast', onclick: () => remove() }); group('Selected blast', slider('Size', .3, 1.4, () => b.size, v => { b.size = v }, 'start'), slider('Left to right', -.7, .7, () => b.x, v => { b.x = v }, 'start'), slider('Back to front', -.7, .7, () => b.z, v => { b.z = v }, 'start'), make('button', { textContent: 'Another shape', onclick: () => { b.seed = Math.random() * 1e6 | 0; commit(); changed('start') } }), kill) }
  const tints = make('div', { className: 'colour' }, make('span', { textContent: 'Fire colour' }))
  for (const [name, c] of TINTS) { const b = make('button', { title: name, ariaLabel: name, onclick: () => { scene.tint = c; commit(); changed('look'); draw() } }); b.style.background = c || 'linear-gradient(#ffd977,#ff6a13 55%,#a11200)'; press(b, scene.tint === c); tints.append(b) }
  tints.append(picker('Any fire colour', 'tint', 'look'))
  const smoke = make('div', { className: 'colour' }, make('span', { textContent: 'Smoke colour' }), picker('Smoke colour', 'smoke', 'look'))
  for (const [name, list] of Object.entries(PANELS)) group(name, ...(name === 'Fire' ? [tints] : name === 'Smoke' ? [smoke] : []), ...list.map(([label, k, lo, hi, how]) => slider(label, lo, hi, () => value(k), v => put(k, v), how, k)), ...(name === 'Fire' && scene.clip ? [make('label', { className: 'check' }, make('input', { type: 'checkbox', checked: scene.warm, onchange: e => { scene.warm = e.target.checked; commit(); changed('start') } }), 'Already burning at the start')] : []))
  const backs = make('div', { className: 'choice' })
  for (const [k, name] of [['studio', 'Studio'], ['clear', 'Clear'], ['paper', 'Colour'], ['photo', 'Picture']]) { const b = make('button', { textContent: name, onclick: () => { if (k === 'photo' && (!photo || scene.back === 'photo')) return $('file').click(); scene.back = k; commit(); changed('look'); size(); draw() } }); press(b, scene.back === k); backs.append(b) }
  group('Background', backs, ...(scene.back === 'paper' ? [make('div', { className: 'colour' }, make('span', { textContent: 'Background colour' }), make('input', { type: 'color', value: scene.paper, ariaLabel: 'Background colour', oninput: e => { scene.paper = e.target.value; size() }, onchange: commit }))] : []))
  box.append(make('button', { textContent: 'Reset this effect', onclick: () => { commit(); scene = tidy({ effect: scene.effect, frame: scene.frame }); commit(); load(scene, true) } }), make('p', { className: 'foot' }, 'Everything runs on your own device. The gas physics is written in Blood. ', make('a', { href: 'https://github.com/wantedvikas/fireblood', textContent: 'Code on GitHub' })))
  box.scrollTop = top
  for (const b of $('effects').children) press(b, b.dataset.name === scene.effect)
  $('frame').value = scene.frame; $('loop').checked = scene.loop; $('length').value = scene.length; lane()
}
for (const [k, e] of Object.entries(EFFECTS)) { const b = make('button', { title: e.about, onclick: () => { load({ effect: k, frame: scene.frame, back: scene.back, paper: scene.paper }, true); commit() } }, make('img', { src: `thumbs/${k}.webp`, alt: '', width: 320, height: 160 }), make('span', { textContent: e.name })); b.dataset.name = k; $('effects').append(b) }

// ---- timeline
const spot = t => Math.min(100, t / scene.length * 100) + '%'
const dragging = (e, move, done) => { e.preventDefault(); const at = e.currentTarget, box = $('track').getBoundingClientRect(); at.focus(); at.setPointerCapture(e.pointerId); at.onpointermove = q => move(Math.round(Math.min(1, Math.max(0, (q.clientX - box.left) / box.width)) * scene.length * 30) / 30); at.onpointerup = at.onpointercancel = () => { at.onpointermove = at.onpointerup = at.onpointercancel = null; done() } }
const nudge = (e, by) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); by(d / 30 * (e.shiftKey ? 10 : 1)); commit(); changed('start') }
const lane = () => {
  const l = $('lane'); l.replaceChildren(); $('ruler').replaceChildren(...Array.from({ length: Math.ceil(scene.length) }, (_, i) => { const t = make('i', { textContent: i + ' s' }); t.style.left = spot(i); return t }))
  if (scene.clip) { const [a, b] = scene.clip, stop = Math.min(b, scene.length), bar = make('div', { className: 'bar', textContent: 'Fuel on' }), put = () => { bar.style.left = spot(scene.clip[0]); bar.style.width = `calc(${spot(Math.min(scene.clip[1], scene.length))} - ${spot(scene.clip[0])})`; g1.style.left = spot(scene.clip[0]); g2.style.left = `calc(${spot(Math.min(scene.clip[1], scene.length))} - 14px)` }
    const g1 = make('button', { className: 'grip', ariaLabel: 'Fuel starts' }), g2 = make('button', { className: 'grip', ariaLabel: 'Fuel stops' }), set = (i, t) => { const c = scene.clip = [scene.clip[0], Math.min(scene.clip[1], scene.length)]; c[i] = i ? Math.min(scene.length, Math.max(c[0] + .2, t)) : Math.max(0, Math.min(c[1] - .2, t)); if (c[1] >= scene.length) c[1] = 99; put() }
    for (const [g, i] of [[g1, 0], [g2, 1]]) { g.onpointerdown = e => dragging(e, t => set(i, t), () => { commit(); changed('start') }); g.onkeydown = e => nudge(e, d => set(i, Math.min(scene.clip[i], scene.length) + d)) }
    l.append(bar, g1, g2); put() }
  scene.blasts.forEach((b, i) => { const m = make('button', { className: 'mark', title: 'Blast: drag to move it in time' , ariaLabel: `Blast at ${b.t.toFixed(2)} seconds` }); m.style.left = spot(b.t); m.setAttribute('aria-pressed', i === chosen)
    const pick = () => { if (chosen === i) return; chosen = i; draw(); $('lane').querySelectorAll('.mark')[i].focus() }
    m.onpointerdown = e => { const was = b.t; dragging(e, t => { b.t = t; m.style.left = spot(t) }, () => { if (b.t !== was) { commit(); changed('start') } pick() }) }
    m.onkeydown = e => { if (e.key === 'Delete' || e.key === 'Backspace') { chosen = i; e.preventDefault(); return remove() } if (e.key === 'Enter') return pick(); nudge(e, d => { b.t = Math.max(0, Math.min(scene.length, b.t + d)); m.style.left = spot(b.t) }) }
    l.append(m) })
  $('scrub').max = scene.length; keyLane()
}
const keyLane = () => {
  const l = $('keys'), at = new Map(); for (const [k, marks] of Object.entries(scene.keys)) for (const m of marks) if (m[0] <= scene.length) at.set(m[0], [...(at.get(m[0]) ?? []), [k, m]])
  if (!at.size) return l.replaceChildren(make('p', { textContent: 'To change a slider over time, press the diamond beside it at two different moments.' }))
  l.replaceChildren(...[...at].map(([t, list]) => { const names = list.map(([k]) => ALL.find(a => a[1] === k)[0]).join(', '), b = make('button', { innerHTML: KEY, title: `${names}: drag to move, Delete to remove`, ariaLabel: `${names} at ${t.toFixed(2)} seconds` }); b.style.left = spot(t)
    const drop = () => { for (const [k, m] of list) { scene.keys[k] = scene.keys[k].filter(q => q === m || Math.abs(q[0] - m[0]) > .017).sort((a, b) => a[0] - b[0]) } commit(); keyLane(); changed('flow') }
    b.onpointerdown = e => { let moved = false; dragging(e, n => { moved = true; for (const [, m] of list) m[0] = n; b.style.left = spot(n) }, () => { if (moved) drop(); else { playing = false; buttons(); go(t * RATE) } }) }
    b.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); for (const [, m] of list) m[0] = Math.max(0, Math.min(scene.length, m[0] + d / 30)); drop() } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); for (const [k, m] of list) { scene.keys[k] = scene.keys[k].filter(q => q !== m); if (!scene.keys[k].length) { delete scene.keys[k]; scene[k] = m[1] } } commit(); keyLane(); showMoving(); changed('flow') } else if (e.key === 'Enter') go(t * RATE) }
    return b })) }
const remove = () => { if (!scene.blasts[chosen]) return; scene.blasts.splice(chosen, 1); chosen = -1; commit(); draw(); changed('start') }
$('blast').onclick = () => { if (scene.blasts.length >= 8) return say('Eight blasts is the most for one fire.'); const t = Math.min(scene.length - .1, engine.tick / RATE); scene.blasts.push({ t: Math.round(t * 30) / 30, x: Math.round((Math.random() - .5) * 90) / 100, z: Math.round((Math.random() - .5) * 60) / 100, size: .75, seed: Math.random() * 1e6 | 0 }); chosen = scene.blasts.length - 1; commit(); draw(); engine.set(scene); playing = true; buttons(); go(Math.max(0, t * RATE - 20), true) }
let drawn = -1
const clock = () => { const t = Math.min(wanted?.to ?? engine.tick, end()) / RATE; $('clock').textContent = t.toFixed(2) + ' s'; $('head').style.left = spot(t); if (Object.keys(scene.keys).length) showMoving(); if (document.activeElement !== $('scrub') || playing) $('scrub').value = t
  const h = engine.heat; if (h.length === drawn) return; drawn = h.length; const top = Math.max(1, ...h), n = end() / 2; $('graph').setAttribute('viewBox', `0 0 ${n} 1`); $('graph').firstChild.setAttribute('d', h.length ? `M0 1${h.slice(0, n).map((v, i) => `L${i} ${(1 - v / top).toFixed(3)}`).join('')}L${Math.min(n, h.length) - 1} 1Z` : '') }
const buttons = () => { $('play').innerHTML = playing ? PAUSE : PLAY; $('play').ariaLabel = playing ? 'Pause' : 'Play' }
const toggle = () => { playing = !playing; if (playing && engine.tick >= end()) go(0); buttons() }
$('play').onclick = toggle; $('again').onclick = () => go(0)
$('scrub').oninput = e => { playing = false; buttons(); go(+e.target.value * RATE) }
$('loop').onchange = e => { scene.loop = e.target.checked; commit() }
$('length').onchange = e => { scene.length = +e.target.value; for (const b of scene.blasts) b.t = Math.min(b.t, scene.length - .1); if (scene.clip) { scene.clip[0] = Math.min(scene.clip[0], scene.length - .3); scene.clip[1] = scene.clip[1] >= 99 ? 99 : Math.max(scene.clip[1], scene.clip[0] + .2) } drawn = -1; commit(); lane(); changed('start') }

// ---- stage
const size = () => { const [a, b] = FRAMES[scene.frame], k = 720 / Math.min(a, b), v = $('view'), w = Math.round(a * k / 2) * 2, h = Math.round(b * k / 2) * 2; if (v.width !== w || v.height !== h) { v.width = w; v.height = h }
  const s = $('sheet'); s.style.setProperty('--shape', `${a}/${b}`); s.style.setProperty('--wide', a / b); s.className = scene.back === 'clear' ? 'clear' : ''; s.style.backgroundColor = scene.back === 'paper' ? scene.paper : ''; s.style.backgroundImage = scene.back === 'photo' && photo ? `url(${photo.url})` : ''; dirty = true }
$('frame').onchange = e => { scene.frame = e.target.value; commit(); size() }
const view = $('view'), fingers = new Map()
view.onpointerdown = e => { view.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]) }
const zoom = k => { put('far', Math.min(3.5, Math.max(.7, value('far') * k))); changed('look'); showMoving() }
// Turning stays within half a turn each way, the same as its slider.
const turn = (yaw, pitch) => { const y = value('yaw') + yaw; put('yaw', scene.keys.yaw ? Math.max(-180, Math.min(180, y)) : ((y + 180) % 360 + 360) % 360 - 180); put('pitch', Math.min(80, Math.max(0, value('pitch') + pitch))); changed('look'); showMoving() }
view.onpointermove = e => { const was = fingers.get(e.pointerId); if (!was) return; const other = [...fingers].find(([k]) => k !== e.pointerId)?.[1], now = [e.clientX, e.clientY]; fingers.set(e.pointerId, now)
  if (other) return zoom(Math.hypot(was[0] - other[0], was[1] - other[1]) / Math.max(1, Math.hypot(now[0] - other[0], now[1] - other[1])))
  turn((was[0] - now[0]) * .35, (now[1] - was[1]) * .3) }
view.onpointerup = view.onpointercancel = e => { fingers.delete(e.pointerId); if (!fingers.size) commit() }
view.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .003)); clearTimeout(zoom.t); zoom.t = setTimeout(commit, 400) }, { passive: false })
view.onkeydown = e => { const k = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (k) { e.preventDefault(); turn(...k); commit() } else if (e.key === '+' || e.key === '=') { zoom(.9); commit() } else if (e.key === '-') { zoom(1.1); commit() } }
$('home').onclick = () => { const s = EFFECTS[scene.effect].scene; for (const k of ['yaw', 'pitch', 'far', 'high']) { delete scene.keys[k]; scene[k] = s[k] } changed('look'); commit(); keyLane(); showMoving() }
const usePhoto = async f => { if (!f?.type.startsWith('image/')) return say('That is not a picture.'); try { const picture = await createImageBitmap(f); if (photo) URL.revokeObjectURL(photo.url); photo = { url: URL.createObjectURL(f), picture }; scene.back = 'photo'; commit(); changed('look'); size(); draw() } catch { say('That picture could not be opened.') } }
$('file').onchange = e => { usePhoto(e.target.files[0]); e.target.value = '' }
ondragover = e => e.preventDefault(); ondrop = e => { e.preventDefault(); if (e.dataTransfer.files[0]) usePhoto(e.dataTransfer.files[0]) }

// ---- top bar
const travel = (from, to) => { commit(); if (!from.length || working) return; to.push(known); known = from.pop(); kept(); load(JSON.parse(known)) }
$('undo').onclick = () => travel(past, future); $('redo').onclick = () => travel(future, past)
$('link').onclick = async () => { const s = { ...scene }; if (s.back === 'photo') s.back = 'clear'; const url = location.href.split('#')[0] + '#' + encodeURIComponent(JSON.stringify(s)); try { await navigator.clipboard.writeText(url); say('Link copied. It holds all your settings.') } catch { location.hash = url.split('#')[1]; say('Copy the address from the top of the browser.') } }
onkeydown = e => { if ($('saver').open || working) return; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? $('redo').click() : $('undo').click() } else if (e.key === ' ' && !/BUTTON|SELECT/.test(e.target.tagName) && e.target.type !== 'checkbox') { e.preventDefault(); toggle() } }

// ---- saving
for (const k of KINDS) $('kinds').append(make('label', {}, make('input', { type: 'radio', name: 'kind', value: k.id, checked: k === KINDS[0] }), make('b', { textContent: k.name }), make('small', { textContent: k.about })))
const kind = () => KINDS.find(k => k.id === $('kinds').querySelector(':checked').value)
/// Only a fire that never stops can melt its end into its start.
const steadyLoop = () => scene.clip && !scene.clip[0] && scene.clip[1] >= 99 && !scene.blasts.length
const sizes = () => { const [a, b] = FRAMES[scene.frame], was = $('big').value; $('big').replaceChildren(...(kind().sizes ?? [720, 1080]).map(s => make('option', { value: s, textContent: kind().sizes ? `${s * 8} × ${s * 8}, 64 pictures` : `${Math.round(a * s / Math.min(a, b) / 2) * 2} × ${Math.round(b * s / Math.min(a, b) / 2) * 2}` }))); if ([...$('big').options].some(o => o.value === was)) $('big').value = was; $('rate').disabled = !!kind().sizes || kind().single
  $('joinbox').hidden = !steadyLoop() || kind().single
  const reason = kind().missing?.(); $('go').disabled = !!reason; $('about').textContent = reason || (kind().solid && scene.back === 'clear' ? 'This kind can’t be see-through, so it gets a black background.' : '') }
$('kinds').onchange = sizes; $('save').onclick = () => { sizes(); $('saver').showModal() }
let quit = false; $('stop').onclick = () => { quit = true }
$('saver').onclose = () => { if ($('saver').returnValue !== 'go' || working) return; $('saver').returnValue = ''
  const k = kind(), back = engine.tick, was = playing, short = +$('big').value, rate = +$('rate').value, fine = $('fine').checked, [a, b] = FRAMES[scene.frame]; working = true; quit = false; wanted = null
  queue(async () => {
    $('wait').hidden = false; $('bar').hidden = $('stop').hidden = false; $('bar').value = 0; $('waiting').textContent = 'Saving…'; const began = performance.now()
    try {
      const edge = k.sizes ? [short, short] : [a, b].map(v => Math.round(v * short / Math.min(a, b) / 2) * 2); view.width = edge[0]; view.height = edge[1]; if (fine) engine.quality(1.4)
      const file = await save(k.id, { engine, scene, photo: photo?.picture, rate, at: back, join: steadyLoop() && $('join').checked, stop: () => quit, progress: v => { $('bar').value = v; const left = (performance.now() - began) / v * (1 - v) / 1000; if (v > .05) $('waiting').textContent = `Saving… about ${Math.max(1, Math.round(left))} s left` } })
      if (file) { const link = make('a', { href: URL.createObjectURL(file.blob), download: file.name }); link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 60000); say(`Saved ${file.name}`) } else say('Stopped. Nothing was saved.')
    } catch (e) { console.error(e); say('Saving failed: ' + e.message) }
    engine.quality(1); size(); await engine.start(); await engine.seek(Math.min(back, end())); $('wait').hidden = true; working = false; playing = was; dirty = true
  }) }

// ---- running
let last = 0, pace = 0, owed = 0, busy = false
const frame = async t => {
  requestAnimationFrame(frame); if (busy || working) return
  busy = true; const gone = Math.min(100, t - last); last = t
  // Jobs such as jumping in time go first; playing waits for them.
  await line; if (!working) try {
    owed = Math.min(owed + gone, 34); let moved = false
    if (playing && !wanted && owed >= 1000 / RATE - 2) { owed = Math.max(0, owed - 1000 / RATE)
      if (engine.tick >= end()) { if (scene.loop) go(0); else { playing = false; buttons() } } else { await engine.step(); moved = true } }
    if (moved || dirty) { dirty = false; engine.paint(); clock(); if (moved) { pace += (gone - pace) * .05; $('speed').textContent = Math.round(1000 / Math.max(pace, 1)) + ' frames a second' } }
  } catch (e) { broke(e) }
  busy = false
}
try {
  draw(); size(); kept(); buttons(); engine = await open(view); view.addEventListener('webglcontextlost', () => broke(Error('The graphics card stopped. Reload the page to go on; your settings are kept.'))); engine.set(scene); if (scene.back === 'photo') { scene.back = 'clear'; size(); draw(); known = JSON.stringify(scene) }
  await queue(() => engine.start()); $('wait').hidden = true; requestAnimationFrame(t => { last = t; frame(t) })
  globalThis.fireblood = { get scene() { return scene }, engine, idle: () => !wanted && !working, get playing() { return playing } }
} catch (e) { broke(e) }
