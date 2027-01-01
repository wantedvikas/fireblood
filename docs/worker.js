// Runs the Blood physics away from the page, so drawing never waits for it. Messages are handled strictly in order.
let w, h, n, listAt, outAt, setAt
const kept = new Map(), list = (data, call) => { new Float32Array(w.memory.buffer, listAt, n).set(data); call(h, listAt, n) }
const handle = async d => {
  if (d.code) {
    w = (await WebAssembly.instantiate(d.code, {})).instance.exports
    const [x, y, z] = d.size
    n = x * y * z; h = w.fire_open(x, y, z)
    listAt = w.blood_alloc(n * 4, 16) >>> 0; outAt = w.blood_alloc(n * 16, 16) >>> 0; setAt = w.blood_alloc(64, 16) >>> 0
  }
  if (d.keep != null) return void kept.set(d.keep, new Uint8Array(w.memory.buffer).slice())
  if (d.back != null) return void new Uint8Array(w.memory.buffer).set(kept.get(d.back))
  if (d.forget) return void kept.clear()
  if (d.clear != null) w.fire_clear(h, d.clear)
  if (d.feed) list(d.feed, w.fire_feed)
  for (const fuel of d.fuel ?? []) list(fuel, w.fire_light)
  if (!d.dt) return
  const t = performance.now()
  new Float32Array(w.memory.buffer, setAt, d.set.length).set(d.set)
  const heat = w.fire_step(h, d.dt, setAt, d.set.length, outAt, n * 4)
  return { speed: new Float32Array(w.memory.buffer, outAt, n * 4).slice(), heat, ms: performance.now() - t }
}
let line = Promise.resolve()
onmessage = ({ data }) => { line = line.then(() => handle(data)).then(r => postMessage(r ?? {}, r ? [r.speed.buffer] : []), e => postMessage({ error: String(e) })) }
