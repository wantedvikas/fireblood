// Turns the fire into files. Every picture is worked out in order, so a slow computer gets the same result, only later.
import { RATE } from './engine.js'
const noVideo = () => globalThis.VideoEncoder ? '' : 'This browser can’t make video files. Pictures and sprites still work.'
export const KINDS = [
  { id: 'webm', name: 'See-through video (WebM)', about: 'For websites and OBS. The background stays clear.', missing: noVideo },
  { id: 'mp4', name: 'Video with background (MP4)', about: 'For posts, phones and video editors.', missing: noVideo, solid: true },
  { id: 'zip', name: 'See-through pictures (PNG, zipped)', about: 'For video editors that don’t read WebM.' },
  { id: 'sheet', name: 'Sprite sheet (PNG)', about: '8 by 8 see-through pictures for games.', sizes: [128, 256] },
  { id: 'png', name: 'One see-through picture (PNG)', about: 'The moment you are looking at.', single: true }
]
// ---- bytes
const join = list => { const out = new Uint8Array(list.reduce((n, a) => n + a.length, 0)); let i = 0; for (const a of list) { out.set(a, i); i += a.length } return out }
const big = (v, n) => Uint8Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * (n - 1 - i))) & 255), text = s => new TextEncoder().encode(s)
const table = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n }), crc = d => { let c = -1; for (const b of d) c = table[(c ^ b) & 255] ^ c >>> 8; return ~c >>> 0 }
const small = (...pairs) => { const out = []; for (const [v, n] of pairs) for (let i = 0; i < n; i++) out.push(Math.floor(v / 2 ** (8 * i)) & 255); return new Uint8Array(out) }
/// A zip that only holds files; PNGs are already as small as they get. shortcut: no zip64, so 4 GB at most; upgrade if exports ever grow past ten seconds.
export const zip = files => { const parts = [], index = []; let at = 0
  for (const { name, data } of files) { const n = text(name), same = [[20, 2], [0, 2], [0, 2], [0, 2], [0x5C21, 2], [crc(data), 4], [data.length, 4], [data.length, 4], [n.length, 2], [0, 2]], head = join([small([0x04034b50, 4], ...same), n]); index.push(small([0x02014b50, 4], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n); parts.push(head, data); at += head.length + data.length }
  const list = join(index); return new Blob([...parts, list, small([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [list.length, 4], [at, 4], [0, 2])], { type: 'application/zip' }) }
const el = (id, ...inside) => { const body = join(inside), idBytes = big(id, id > 0xFFFFFF ? 4 : id > 0xFFFF ? 3 : id > 0xFF ? 2 : 1), size = big(body.length, 8); size[0] = 1; return join([idBytes, size, body]) }
const uint = (id, v) => el(id, big(v, 6)), float = (id, v) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return el(id, b) }
/// WebM keeps see-through-ness as a second, grey video beside the first.
export const webm = (frames, alphas, w, h, rate) => {
  const ms = i => Math.round(i * 1000 / rate), groups = [], cues = []
  frames.forEach((f, i) => { if (f.key) groups.push([]); groups.at(-1).push(i) })
  const info = el(0x1549A966, uint(0x2AD7B1, 1000000), float(0x4489, ms(frames.length)), el(0x4D80, text('FireBlood')), el(0x5741, text('FireBlood')))
  const track = el(0x1654AE6B, el(0xAE, uint(0xD7, 1), uint(0x73C5, 1), uint(0x83, 1), el(0x86, text('V_VP9')), uint(0x55EE, 1), uint(0x23E383, Math.round(1e9 / rate)), el(0xE0, uint(0xB0, w), uint(0xBA, h), uint(0x53C0, 1))))
  let at = info.length + track.length
  const clusters = groups.map(g => { const t0 = ms(g[0]); cues.push(el(0xBB, uint(0xB3, t0), el(0xB7, uint(0xF7, 1), uint(0xF1, at)))); const c = el(0x1F43B675, uint(0xE7, t0), ...g.map((i, n) => el(0xA0, el(0xA1, new Uint8Array([0x81, ...big(ms(i) - t0, 2), 0]), frames[i].data), el(0x75A1, el(0xA6, uint(0xEE, 1), el(0xA5, alphas[i].data))), ...(n ? [el(0xFB, big(65536 + ms(i - 1) - ms(i), 2))] : [])))); at += c.length; return c })
  return new Blob([el(0x1A45DFA3, uint(0x4286, 1), uint(0x42F7, 1), uint(0x42F2, 4), uint(0x42F3, 8), el(0x4282, text('webm')), uint(0x4287, 4), uint(0x4285, 2)), el(0x18538067, info, track, ...clusters, el(0x1C53BB6B, ...cues))], { type: 'video/webm' })
}
const box = (name, ...inside) => { const body = join(inside); return join([big(body.length + 8, 4), text(name), body]) }, full = (name, flags, ...inside) => box(name, big(flags, 4), ...inside)
export const mp4 = (frames, config, w, h, rate) => {
  const scale = 30000, step = scale / rate, long = frames.length * step, matrix = join([65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000].map(v => big(v, 4))), zero = n => new Uint8Array(n)
  const entry = box('avc1', zero(6), big(1, 2), zero(16), big(w, 2), big(h, 2), big(0x480000, 4), big(0x480000, 4), zero(4), big(1, 2), zero(32), big(24, 2), big(65535, 2), box('avcC', config))
  const keys = frames.flatMap((f, i) => f.key ? [i + 1] : []), ftyp = box('ftyp', text('isom'), big(512, 4), text('isomiso2avc1mp41'))
  const moov = at => box('moov', full('mvhd', 0, zero(8), big(scale, 4), big(long, 4), big(65536, 4), big(256, 2), zero(10), matrix, zero(24), big(2, 4)), box('trak', full('tkhd', 3, zero(8), big(1, 4), zero(4), big(long, 4), zero(8), zero(8), matrix, big(w * 65536, 4), big(h * 65536, 4)),
    box('mdia', full('mdhd', 0, zero(8), big(scale, 4), big(long, 4), big(0x55C4, 2), zero(2)), full('hdlr', 0, zero(4), text('vide'), zero(12), text('FireBlood\0')), box('minf', full('vmhd', 1, zero(8)), box('dinf', full('dref', 0, big(1, 4), full('url ', 1))),
      box('stbl', full('stsd', 0, big(1, 4), entry), full('stts', 0, big(1, 4), big(frames.length, 4), big(step, 4)), full('stss', 0, big(keys.length, 4), ...keys.map(k => big(k, 4))), full('stsc', 0, big(1, 4), big(1, 4), big(frames.length, 4), big(1, 4)), full('stsz', 0, zero(4), big(frames.length, 4), ...frames.map(f => big(f.data.length, 4))), full('stco', 0, big(1, 4), big(at, 4)))))))
  const head = moov(0), mdat = frames.reduce((n, f) => n + f.data.length, 8)
  return new Blob([ftyp, moov(ftyp.length + head.length + 8), big(mdat, 4), text('mdat'), ...frames.map(f => f.data)], { type: 'video/mp4' })
}
const encoder = async config => {
  if (!(await VideoEncoder.isConfigSupported(config)).supported) throw Error('this browser can’t make this video at this size.')
  const out = []; let failed, description
  const e = new VideoEncoder({ error: x => { failed = x }, output: (c, more) => { const data = new Uint8Array(c.byteLength); c.copyTo(data); out.push({ data, key: c.type === 'key' }); description ??= more.decoderConfig?.description } }); e.configure(config)
  const stand = async () => { while (e.encodeQueueSize > 4 && !failed) await new Promise(r => setTimeout(r, 4)); if (failed) throw failed }
  return { out, config: () => new Uint8Array(ArrayBuffer.isView(description) ? description.buffer.slice(description.byteOffset, description.byteOffset + description.byteLength) : description), async add(source, i, rate, raw) { await stand(); const f = new VideoFrame(source, { ...raw, timestamp: Math.round(i * 1e6 / rate), duration: Math.round(1e6 / rate) }); e.encode(f, { keyFrame: i % rate === 0 }); f.close() }, async end() { await e.flush(); e.close(); if (failed) throw failed }, drop() { if (e.state !== 'closed') e.close() } }
}
const shot = canvas => new Promise((yes, no) => canvas.toBlob(b => b ? yes(b) : no(Error('the picture came out empty.')), 'image/png'))
export const save = async (kind, { engine, scene, photo, rate, at, join, stop, progress }) => {
  const { canvas } = engine, { width: w, height: h } = canvas, name = 'fireblood-' + scene.effect, open = []
  const sheet = kind === 'sheet', count = sheet ? 64 : Math.round(scene.length * rate), tickOf = i => sheet ? Math.max(1, Math.round((i + .5) * scene.length * RATE / 64)) : (i + 1) * RATE / rate
  const flat = (more) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); return c.getContext('2d', more) }
  /// Hands over every picture in order. To loop without a jump, the fire burns on past its end while the first pictures fade back in over it.
  const walk = async (cutout, each) => {
    const melt = join ? Math.round(Math.min(sheet ? 10 : rate * .6, count / 3)) : 0, early = [], mix = melt && flat(); await engine.start()
    try { for (let i = 0; i < count + melt; i++) {
      while (engine.tick < tickOf(i)) { await engine.step(); if (stop()) return false }
      engine.paint(cutout); let from = canvas
      if (i < melt) { early.push(await createImageBitmap(canvas)); continue }
      if (i >= count) { const k = (i - count + 1) / (melt + 1); mix.globalCompositeOperation = 'copy'; mix.globalAlpha = 1 - k; mix.drawImage(canvas, 0, 0); mix.globalCompositeOperation = 'lighter'; mix.globalAlpha = k; mix.drawImage(early[i - count], 0, 0); from = mix.canvas }
      await each(i - melt, from); progress((i + 1) / (count + melt))
    } return true } finally { for (const b of early) b.close() } }
  try {
    if (kind === 'png') { await engine.start(); const to = Math.max(1, at); while (engine.tick < to) { await engine.step(); if (stop()) return null; progress(engine.tick / to) } engine.paint(true); return { blob: await shot(canvas), name: name + '.png' } }
    if (sheet) { const all = Object.assign(document.createElement('canvas'), { width: w * 8, height: h * 8 }), c = all.getContext('2d'); return await walk(true, (i, from) => { c.drawImage(from, i % 8 * w, (i >> 3) * h) }) ? { blob: await shot(all), name: name + '-8x8.png' } : null }
    if (kind === 'zip') { const files = []; return await walk(true, async (i, from) => { files.push({ name: `${name}-${String(i + 1).padStart(4, '0')}.png`, data: new Uint8Array(await (await shot(from)).arrayBuffer()) }) }) ? { blob: zip(files), name: name + '-pictures.zip' } : null }
    const rough = w * h * rate
    if (kind === 'webm') {
      const config = { codec: w * h > 1e6 ? 'vp09.00.41.08' : 'vp09.00.31.08', width: w, height: h, bitrate: rough * .16, framerate: rate }, colour = await encoder(config); open.push(colour); const grey = await encoder({ ...config, bitrate: rough * .08 }); open.push(grey)
      const c = flat({ willReadFrequently: true }), same = { codedWidth: w, codedHeight: h }
      if (!await walk(true, async (i, from) => { c.globalCompositeOperation = 'copy'; c.drawImage(from, 0, 0)
        // The grey video is written by hand: ordinary conversion squeezes black to 16, which would leave a haze over the clear parts.
        const { data } = c.getImageData(0, 0, w, h), solid = new Uint8Array(w * h * 1.5).fill(128); for (let p = 0, q = 3; p < w * h; p++, q += 4) { solid[p] = data[q]; data[q] = 255 }
        await colour.add(data, i, rate, { format: 'RGBX', ...same }); await grey.add(solid, i, rate, { format: 'I420', ...same }) })) return null
      await colour.end(); await grey.end(); return { blob: webm(colour.out, grey.out, w, h, rate), name: name + '.webm' }
    }
    const film = await encoder({ codec: 'avc1.64002a', width: w, height: h, bitrate: rough * .2, framerate: rate, avc: { format: 'avc' } }); open.push(film)
    const c = flat(), clear = scene.back !== 'studio'
    if (!await walk(clear, async (i, from) => {
      if (clear) { c.fillStyle = scene.back === 'paper' ? scene.paper : '#000'; c.fillRect(0, 0, w, h); if (scene.back === 'photo' && photo) { const k = Math.max(w / photo.width, h / photo.height); c.drawImage(photo, (w - photo.width * k) / 2, (h - photo.height * k) / 2, photo.width * k, photo.height * k) } c.drawImage(from, 0, 0); from = c.canvas }
      await film.add(from, i, rate) })) return null
    await film.end(); return { blob: mp4(film.out, film.config(), w, h, rate), name: name + '.mp4' }
  } finally { for (const e of open) e.drop() }
}
