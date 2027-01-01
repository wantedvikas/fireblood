// The gas physics runs in Blood (worker.js) on a small grid. The graphics card carries fine smoke along that flow and draws it.
export const SIZE = [48, 64, 48], RATE = 60
const WARM = 100, STEP = 2 / RATE, LIGHT = [60, 80, 60]

const HEAD = `#version 300 es
precision highp float; precision highp sampler3D;
`
const FLOW = `in vec2 at; out vec4 o; uniform float layer, dt, part, detail, time; uniform sampler3D now, before, after, noise;
vec3 flow(vec3 p){ vec4 a = mix(texture(before, p), texture(after, p), part);
  // Fine whirls the small grid cannot hold, strongest where the gas spins hardest.
  vec3 q = p * vec3(.75, 1, .75); float s = min(a.w, 30.) * detail;
  vec3 n = texture(noise, q * 2.3 + vec3(0, -time * .25, 0)).xyz * .6 + texture(noise, q * 5.1 + vec3(time * .2, 0, .3)).xyz * .45;
  return (a.xyz + n * s) / vec3(${SIZE}); }
// Most of the box is empty air: a far smaller copy of the smoke tells where nothing can arrive.
bool air(vec3 p){ vec4 v = textureLod(now, p, 4.); return v.x + v.y + v.z < 1e-5; }
vec3 back(vec3 p, float d){ vec3 m = p - flow(p) * d * .5; return p - flow(m) * d; }
`
const CARRY = FLOW + `void main(){ vec3 p = vec3(at, layer); if (air(p)) { o = vec4(0); return; } o = texture(now, back(p, dt)); }`
const BURN = FLOW + `uniform sampler3D guess, source; uniform float burn, cool, crust, soot, fade; uniform vec3 feed;
void main(){ vec3 p = vec3(at, layer); if (air(p) && texture(source, p).x < .02) { o = vec4(0); return; } vec3 q = back(p, dt); vec4 v = texture(guess, p) + .5 * (texture(now, p) - texture(guess, back(p, -dt)));
  ivec3 size = textureSize(now, 0), top = size - 1, c = ivec3(floor(q * vec3(size) - .5)); vec4 lo = vec4(1e9), hi = vec4(-1e9);
  for (int i = 0; i < 8; i++) { vec4 t = texelFetch(now, clamp(c + ivec3(i & 1, i >> 1 & 1, i >> 2), ivec3(0), top), 0); lo = min(lo, t); hi = max(hi, t); }
  v = clamp(v, lo, hi);
  // A steady fire is fed unevenly, so the flames lick instead of standing still.
  float on = texture(source, p).x; if (on > .02) { on = smoothstep(.25, .6, on + texture(noise, p * vec3(3.2, 2.2, 3.2) - vec3(0, time * 1.7, time * .5)).w * .55); v.yzx = max(v.yzx, feed * on); }
  float used = v.y > .1 ? v.z * (1. - exp(-burn * dt)) : 0.;
  v.z -= used; v.y += used * 1.5;
  // Gas at the skin mixes with cold air and turns to soot first; the fire lives on in the folds.
  float deep = textureLod(now, q, 2.6).y / max(v.y, .05), patchy = texture(noise, q * vec3(1.5, 2, 1.5)).w;
  v.y /= 1. + dt * (cool * (.25 + v.y * v.y) + crust * smoothstep(.95, .35, deep + patchy * .35)); v.x = min(v.x + used * soot, 1.5) * (1. - dt * fade);
  // Smoke thins out at the walls of the box instead of being cut off.
  vec3 e = min(p, 1. - p); float wall = smoothstep(0., .15, min(min(e.x, e.z), 1. - p.y) + texture(noise, p * vec3(2.1, 2.8, 2.1)).w * .05); v.xz *= mix(1. - min(dt * 9., 1.), 1., wall);
  o = v; }`
const ADD = `in vec2 at; out vec4 o; uniform float layer; uniform sampler3D now, guess; void main(){ vec3 p = vec3(at, layer); o = max(texture(now, p), texture(guess, p)); }`
const EMPTY = `in vec2 at; out vec4 o; uniform float layer; void main(){ o = vec4(0); }`
const SMOKE = `uniform float raw, dense; uniform vec3 sunward; const vec3 SPAN = vec3(.75, 1, .75);
// Nothing may touch the walls of the box, or its flat sides would show.
float inside(vec3 p){ vec3 e = min(p, 1. - p); return smoothstep(.0, .07, min(min(e.x, e.z), 1. - p.y)); }
float thick(vec4 v){ return smoothstep(.06, .75, v.x + v.z * raw); }
`
const SHADE = SMOKE + `in vec2 at; out vec4 o; uniform float layer; uniform sampler3D now;
float clear(vec3 p, vec3 d){ float sum = 0., t = .008, s = .012; for (int i = 0; i < 14; i++) { vec3 q = p + d * t / SPAN; if (any(lessThan(q, vec3(0))) || any(greaterThan(q, vec3(1)))) break; sum += thick(textureLod(now, q, float(i) * .16)) * s; t += s; s *= 1.2; } return sum * dense; }
void main(){ vec3 p = vec3(at, layer); vec4 v = textureLod(now, p, 3.); if (v.x + v.z < 1e-5) { o = vec4(0); return; } o = vec4(clear(p, sunward), clear(p, vec3(0, 1, 0)), clear(p, normalize(vec3(-sunward.x, .3, -sunward.z))), 1); }`
const SCENE = SMOKE + `in vec2 at; out vec4 o; uniform sampler3D now, lit, noise; uniform vec3 eye, aim, paint, hot1, hot2, hot3; uniform vec2 screen; uniform float fire, flame, sun, cutout, pace, tinted;
vec3 glow(float t){ t = clamp(t, 0., 2.2); return hot1 * pow(t, 4.) * .55 + hot2 * pow(max(t - .75, 0.), 2.) * 2.2 + hot3 * pow(max(t - 1.35, 0.), 2.) * 2.; }
vec2 box(vec3 p, vec3 d){ vec3 a = (vec3(-.375, 0, -.375) - p) / d, b = (vec3(.375, 1, .375) - p) / d, l = min(a, b), h = max(a, b); return vec2(max(max(l.x, l.y), max(l.z, 0.)), min(h.x, min(h.y, h.z))); }
vec3 uvw(vec3 p){ return (p + vec3(.375, 0, .375)) / SPAN; }
float speck(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
void main(){
  vec2 s = (gl_FragCoord.xy - screen * .5) / min(screen.x, screen.y); vec3 f = normalize(aim - eye), r = normalize(cross(f, vec3(0, 1, 0))), d = normalize(f * 1.75 + r * s.x + cross(r, f) * s.y);
  vec3 day1 = vec3(1., .93, .84) * sun, sky = vec3(.34, .42, .56) * .35 * sun, rim = vec3(.85, .55, .42) * .15 * sun;
  vec2 b = box(eye, d); float left = 1.; vec3 c = vec3(0);
  float ground = d.y < 0. ? -eye.y / d.y : 1e9;
  if (b.y > b.x) {
    float ds = pace, t = b.x + ds * speck();
    for (int i = 0; i < 320 && t < b.y && left > .01; i++) {
      vec3 p = uvw(eye + d * t); vec4 far = textureLod(now, p, 2.5);
      if (far.x + far.y + far.z < .012) { t += ds * 3.; continue; }
      // Finer wisps than the volume can hold; they also hide its cells.
      p += (texture(noise, p * vec3(3.4, 4.5, 3.4)).xyz * .0032 + texture(noise, p * vec3(8.2, 11., 8.2)).xyz * .0016);
      vec4 v = textureLod(now, p, 0.); float in1 = inside(p), solid = thick(v) * dense * in1, burning = smoothstep(.25, .8, v.y) * flame * in1, a = solid + burning;
      if (a > .05) {
        float keep = exp(-a * ds); vec3 l = textureLod(lit, p, 0.).xyz;
        // Light bounces inside smoke, so the shadow side never goes fully black.
        vec3 day = day1 * (exp(-l.x) * .75 + exp(-l.x * .22) * .25) + sky * (exp(-l.y * .6) + .12) + rim * exp(-l.z * .5);
        // White light on burning smoke would wash a chosen fire colour out to pink.
        day *= 1. - tinted * .85 * smoothstep(.15, .8, v.y);
        vec3 near = glow(textureLod(now, p, 2.6).y) * .05 + glow(textureLod(now, p, 4.).y * 1.5) * .07;
        c += left * (1. - keep) * (paint * (day + near * fire * 2.) * solid / a + glow(v.y) * fire); left *= keep;
      }
      t += ds;
    }
  }
  if (cutout > .5) { o = vec4(c, 1. - left); return; }
  vec3 wall = mix(vec3(.020, .016, .019), vec3(.050, .036, .040), exp(-dot(s, s) * 3.));
  if (ground < 1e8) {
    vec3 g = eye + d * ground; float shadow = 0.; vec2 h = box(g, sunward); float ds = (h.y - h.x) / 20.;
    if (h.y > h.x) for (int i = 0; i < 20; i++) shadow += thick(textureLod(now, uvw(g + sunward * (h.x + ds * (float(i) + .5))), 2.)) * ds;
    vec3 heat = vec3(0); for (int i = 0; i < 6; i++) { float y = (float(i) + .5) / 6.; vec3 q = vec3(0, y, 0) - g; float n = dot(q, q) + .03; heat += glow(textureLod(now, vec3(.5, y, .5), 4.).y * 1.3) * q.y / (n * sqrt(n)) * .012; }
    float grain = texture(noise, g * 2.1).w * .5 + texture(noise, g * 7.3).w * .5;
    wall = mix(wall, (.075 + grain * .012) * (vec3(.9, .85, .8) * exp(-shadow * dense) * .24 * sun + .1 + heat * fire), exp(-length(g) * 1.1));
  }
  o = vec4(c + wall * left, 1); }`
// mode 0: the studio; 1: see-through.
const FINISH = `in vec2 at; out vec4 o; uniform sampler2D hdr; uniform float shine, mode;
vec3 film(vec3 c){ c *= .9; return pow(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.), vec3(1. / 2.2)); }
vec3 soft(float l){ vec2 e = exp2(l) * .5 / vec2(textureSize(hdr, 0)); return (min(textureLod(hdr, at + e, l).rgb, 20.) + min(textureLod(hdr, at - e, l).rgb, 20.) + min(textureLod(hdr, at + vec2(e.x, -e.y), l).rgb, 20.) + min(textureLod(hdr, at + vec2(-e.x, e.y), l).rgb, 20.)) * .25; }
void main(){ vec4 h = textureLod(hdr, at, 0.); vec3 halo = (max(soft(3.) - .25, 0.) * .05 + max(soft(4.) - .25, 0.) * .05 + max(soft(5.) - .2, 0.) * .05 + max(soft(6.) - .15, 0.) * .04) * shine;
  if (mode < .5) { o = vec4(film(h.rgb + halo) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1); return; }
  // Colour is worked out before the edge fades, or soft edges get a pale rim.
  float a = clamp(h.a, 0., 1.); vec3 c = film(h.rgb / max(a, .001)), ring = max(film(halo) - .09, 0.); float most = max(ring.r, max(ring.g, ring.b)), all = a + most * (1. - a);
  vec3 mixed = min(c * a + ring * (1. - a), vec3(all));
  o = vec4(mixed, all); }`
const SPARK = `in vec3 dot; out vec4 o; uniform vec3 hot2; void main(){ float f = max(0., 1. - length(dot.xy)); f *= f * dot.z; o = vec4(mix(hot2, vec3(1), .25) * f * 9., min(f, 1.)); }`

// ---- what is set alight
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const N = 32, wrap = (x, y, z) => (x & 31) + (y & 31) * N + (z & 31) * N * N
const smooth = rnd => { let a = Float32Array.from({ length: N ** 3 }, () => rnd() * 2 - 1)
  for (const s of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { const b = new Float32Array(a.length); for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) b[wrap(x, y, z)] = a[wrap(x, y, z)] * .5 + (a[wrap(x + s[0], y + s[1], z + s[2])] + a[wrap(x - s[0], y - s[1], z - s[2])]) * .25; a = b }
  return a }
const whirls = ([a, b, c, d]) => { const out = new Float32Array(N ** 3 * 4); let sum = 0
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = wrap(x, y, z) * 4, X = f => f[wrap(x + 1, y, z)] - f[wrap(x - 1, y, z)], Y = f => f[wrap(x, y + 1, z)] - f[wrap(x, y - 1, z)], Z = f => f[wrap(x, y, z + 1)] - f[wrap(x, y, z - 1)]
    out[i] = Y(c) - Z(b); out[i + 1] = Z(a) - X(c); out[i + 2] = X(b) - Y(a); out[i + 3] = d[i / 4] * 2; sum += out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2 }
  const k = 1 / Math.sqrt(sum / N ** 3); for (let i = 0; i < out.length; i++) if (i % 4 < 3) out[i] *= k
  return out }
const fixed = random(7), lumps = smooth(fixed)
const lump = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, L = (c, d) => lumps[wrap(i, j + c, k + d)] * (1 - f) + lumps[wrap(i + 1, j + c, k + d)] * f; return (L(0, 0) * (1 - g) + L(1, 0) * g) * (1 - h) + (L(0, 1) * (1 - g) + L(1, 1) * g) * h }
const middle = shape => shape === 'air' ? .46 : .08
/// The fuel of one blast: a piece of the fine volume, where it goes, and the same fuel for the small grid.
const charge = ({ seed, x: cx, z: cz, size }, shape, scale, fine) => {
  const k = size * scale, rnd = random(seed), cy = shape === 'air' ? .46 : .08 * k, blobs = [[0, 0, 0, .075, 1]], off = rnd() * 32
  for (let i = 0; i < 14; i++) { const a = i * 2.4 + rnd() * .5, up = rnd(), far = (.06 + rnd() * .055) * (1.1 - up * .6); blobs.push([Math.cos(a) * far, shape === 'air' ? up * .18 - .09 : up * .13 - .045, Math.sin(a) * far, .02 + rnd() * .022, .7 + rnd() * .6]) }
  const [X, Y, Z] = fine, reach = .2 * k, lo = [cx * .375 + .375 - reach, cy - reach, cz * .375 + .375 - reach].map((v, i) => Math.max(0, Math.min(fine[i] - 1, Math.floor(v * Y)))), hi = [cx * .375 + .375 + reach, cy + reach, cz * .375 + .375 + reach].map((v, i) => Math.max(lo[i] + 1, Math.min(fine[i], Math.ceil(v * Y)))), box = hi.map((v, i) => v - lo[i])
  const big = new Float32Array(box[0] * box[1] * box[2] * 4), small = new Float32Array(SIZE[0] * SIZE[1] * SIZE[2]), share = (SIZE[1] / Y) ** 3
  let n = 0
  for (let z = lo[2]; z < hi[2]; z++) for (let y = lo[1]; y < hi[1]; y++) for (let x = lo[0]; x < hi[0]; x++, n += 4) {
    const px = ((x + .5) / Y - .375 - cx * .375) / k, py = ((y + .5) / Y - cy) / k, pz = ((z + .5) / Y - .375 - cz * .375) / k
    if (px * px + py * py + pz * pz > .042) continue
    const rough = lump(px * 55 + off, py * 55, pz * 55) * .022 + lump(px * 130, py * 130 + off, pz * 130) * .010
    // Blobs melt into each other, so no single ball shows.
    let sum = 0, mix = 0; for (const [bx, by, bz, r, s] of blobs) { const e = Math.exp((r - Math.hypot(px - bx, py - by, pz - bz)) * 75); sum += e; mix += e * s }
    const f = mix / sum * Math.min(1, Math.max(0, (Math.log(sum) / 75 + rough * 1.5 - .012) * 70)) * (1 + rough * 14)
    if (f <= 0) continue
    big[n + 1] = big[n + 2] = f; small[(x * SIZE[0] / X | 0) + (y * SIZE[1] / Y | 0) * SIZE[0] + (z * SIZE[2] / Z | 0) * SIZE[0] * SIZE[1]] += f * share
  }
  return { big, lo, box, small }
}
/// Where a steady fire is fed, from 0 to 1 in each cell of the small grid.
const source = (shape, k) => {
  const out = new Float32Array(SIZE[0] * SIZE[1] * SIZE[2]), part = { bonfire: [0, .025, .105, .028], torch: [0, .07, .026, .03], nozzle: [-.31, .2, .022, .026], column: [0, .03, .06, .03] }[shape]
  if (!part) return out
  const [cx, cy, r, h] = part; let n = 0
  for (let z = 0; z < SIZE[2]; z++) for (let y = 0; y < SIZE[1]; y++) for (let x = 0; x < SIZE[0]; x++) { const u = Math.hypot((x + .5) / 64 - .375 - cx, (z + .5) / 64 - .375) / (r * k), v = Math.abs((y + .5) / 64 - cy) / (h * Math.max(k, .8)); out[n++] = Math.max(0, Math.min(1, (1.25 - Math.hypot(u, v)) * 2)) }
  return out
}
/// The scene at one moment: a slider with marks glides from mark to mark.
export const valueAt = (marks, t) => { const i = marks.findIndex(m => m[0] > t); if (i < 0) return marks.at(-1)[1]; if (!i) return marks[0][1]; const [a, v] = marks[i - 1], [b, w] = marks[i], k = (t - a) / (b - a); return v + (w - v) * k * k * (3 - 2 * k) }
export const sceneAt = (s, t) => { const names = Object.keys(s.keys ?? {}); if (!names.length) return s; const out = { ...s }; for (const k of names) out[k] = valueAt(s.keys[k], t); return out }
const linear = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
const heats = tint => { if (!tint) return [[1, .20, .018], [1, .52, .12], [.6, .7, .7]]
  const c = linear(tint), top = Math.max(...c, .001), pure = c.map(v => v / top); return [pure.map(v => v ** 1.4), pure.map(v => v ** 1.2 * .95 + .001), pure.map(v => v * .8 + .008)] }

export async function open(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
  if (!gl?.getExtension('EXT_color_buffer_float')) throw Error('This browser can’t draw the fire. It needs WebGL 2 with float pictures; try a recent Chrome, Edge, Firefox or Safari.')
  const program = (body, top = `#version 300 es
  out vec2 at; void main(){ at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(at * 2. - 1., 0, 1); }`) => {
    const p = gl.createProgram(), at = {}
    for (const [type, text] of [[gl.VERTEX_SHADER, top], [gl.FRAGMENT_SHADER, HEAD + body]]) {
      const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    }
    gl.bindAttribLocation(p, 0, 'spot'); gl.bindAttribLocation(p, 1, 'corner'); gl.linkProgram(p)
    const find = k => at[k] ??= gl.getUniformLocation(p, k)
    return { use(values) { gl.useProgram(p); let unit = 0; for (const k in values) { const v = values[k], l = find(k); if (v instanceof WebGLTexture) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(k === 'hdr' ? gl.TEXTURE_2D : gl.TEXTURE_3D, v); gl.uniform1i(l, unit++) } else if (v.length) gl[`uniform${v.length}fv`](l, v); else gl.uniform1f(l, v) } }, layer: v => gl.uniform1f(find('layer'), v) }
  }
  const volume = ([x, y, z], { repeat, mips } = {}) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, mips ? 6 : 1, gl.RGBA16F, x, y, z)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    for (const d of ['S', 'T', 'R']) gl.texParameteri(gl.TEXTURE_3D, gl['TEXTURE_WRAP_' + d], repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
    return t
  }
  const fill = (t, [x, y, z], data, lo = [0, 0, 0]) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.texSubImage3D(gl.TEXTURE_3D, 0, ...lo, x, y, z, gl.RGBA, gl.FLOAT, data) }
  const mips = (kind, t) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(kind, t); gl.generateMipmap(kind) }
  const buffer = gl.createFramebuffer(), layers = (p, to, [x, y, z]) => { gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.viewport(0, 0, x, y); for (let i = 0; i < z; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, to, 0, i); p.layer((i + .5) / z); gl.drawArrays(gl.TRIANGLES, 0, 3) } }
  const copy = (from, to, [x, y, z]) => { gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, to); for (let i = 0; i < z; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, from, 0, i); gl.copyTexSubImage3D(gl.TEXTURE_3D, 0, 0, 0, i, 0, 0, x, y) } }

  const carry = program(CARRY), burn = program(BURN), add = program(ADD), empty = program(EMPTY), shade = program(SHADE), draw = program(SCENE), finish = program(FINISH), spark = program(SPARK, `#version 300 es
  in vec4 spot; in vec2 corner; out vec3 dot; void main(){ gl_Position = vec4(spot.xy, 0, 1); dot = vec3(corner, spot.z); }`)
  const noise = volume([N, N, N], { repeat: true }); fill(noise, [N, N, N], whirls([smooth(fixed), smooth(fixed), smooth(fixed), smooth(fixed)]))
  let fine = [], now, next, guess, hdr, hdrSize = '', before = volume(SIZE), after = volume(SIZE); const lit = volume(LIGHT), fed = volume(SIZE)
  const plain = gl.createVertexArray(), sparkArray = gl.createVertexArray(), sparkData = gl.createBuffer()
  gl.bindVertexArray(sparkArray); gl.bindBuffer(gl.ARRAY_BUFFER, sparkData); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.bindVertexArray(plain)

  const worker = new Worker(new URL('worker.js', import.meta.url)), waiting = []
  worker.onmessage = e => { const [yes, no] = waiting.shift(); e.data.error ? no(Error(e.data.error)) : yes(e.data) }
  worker.onerror = e => { for (const [, no] of waiting.splice(0)) no(Error(e.message || 'The physics could not start.')) }
  const ask = m => new Promise((yes, no) => { waiting.push([yes, no]); worker.postMessage(m) })
  const code = await fetch(new URL('fire.wasm', import.meta.url)); if (!code.ok) throw Error('The physics file did not load.')
  await ask({ code: await code.arrayBuffer(), size: SIZE })

  let scene, tick = 0, gasTime = 0, feedTime = 0, lastGlow = 1, dice = 99, coming, flow, moves = [], charges = new Map(), feedKey = '', cells = [], feedNow
  const marks = new Map(), heat = []
  const quality = k => {
    const size = [120, 160, 120].map(v => Math.round(v * k / 8) * 8); if (size + '' === fine + '') return
    for (const t of [now, next, guess]) if (t) gl.deleteTexture(t)
    forget(); charges.clear(); fine = size; now = volume(fine, { mips: true }); next = volume(fine, { mips: true }); guess = volume(fine)
  }
  const forget = () => { if (!marks.size) return; for (const m of marks.values()) gl.deleteTexture(m.now); marks.clear(); ask({ forget: 1 }) }
  const evenly = t => Math.round(t * RATE / 2) * 2
  const blastsAt = at => scene.blasts.filter(b => evenly(b.t) === at)
  const fuelOf = b => { const shape = scene.shape === 'air' ? 'air' : 'ground', key = [b.seed, b.x, b.z, b.size, shape, scene.size, fine].join(); let c = charges.get(key); if (!c) { if (charges.size > 12) charges.clear(); charges.set(key, c = charge(b, shape, scene.size, fine)) } return c }
  const feeding = at => scene.clip && (at >= evenly(scene.clip[0]) || at < 0 && !scene.clip[0]) && at < evenly(scene.clip[1])
  const ready = () => { const key = scene.shape + scene.size; if (key === feedKey) return; feedKey = key; const s = source(scene.shape, scene.size), four = new Float32Array(s.length * 4); s.forEach((v, i) => { four[i * 4] = v }); fill(fed, SIZE, four); cells = [...s.keys()].filter(i => s[i]); feedNow = s }
  // The feed flickers from place to place; an even one would burn like a gas ring.
  const flicker = t => { ready(); const out = new Float32Array(feedNow.length); for (const i of cells) { const x = i % SIZE[0], y = (i / SIZE[0] | 0) % SIZE[1], z = i / (SIZE[0] * SIZE[1]) | 0; out[i] = feedNow[i] * Math.max(0, Math.min(1, .55 + lump(x * .28 + 3, y * .2 - t * 9, z * .28 + t * 3) * 2.2)) } return out }
  const request = at => { const f = feeding(at), s = sceneAt(scene, at / RATE), feed = f ? flicker(feedTime) : undefined; feedTime += STEP * s.speed; coming = ask({ feed, fuel: blastsAt(at).map(b => fuelOf(b).small), dt: STEP * s.speed, set: [s.burn, s.swell, s.cool, s.lift, s.curl, s.drag, s.soot, s.wind, f ? s.jet[0] : 0, f ? s.jet[1] : 0, ...(f ? s.feed : [0, 0, 0])] }); coming.at = at; coming.catch(() => {}) }

  // ---- sparks: thrown out by a blast or a flame, then carried by the gas
  const die = () => { const next = random(dice); dice = dice + 0x6D2B79F5 | 0; return next() }
  const throwSparks = (count, at, out, spread) => { for (let i = 0; i < count && moves.length < 700; i++) { const a = die() * 6.283, up = die() * 1.3 - .25, v = out * (.35 + die() * 1.1), side = Math.sqrt(Math.max(0, 1 - up * up * .6)); moves.push({ p: [at[0] + (die() - .5) * spread, at[1] + (die() - .5) * spread * .5, at[2] + (die() - .5) * spread], v: [Math.cos(a) * side * v, Math.max(up, -.05) * v, Math.sin(a) * side * v], age: 0, life: .4 + die() * 1.5, big: .6 + die() * .8 }) } }
  const moveSparks = (dt, s) => {
    for (const b of blastsAt(tick)) throwSparks(Math.round(260 * s.sparks * b.size), [b.x * .375, s.shape === 'air' ? .46 : .07, b.z * .375], .95, .1)
    if (feeding(tick) && s.sparks) { const at = { bonfire: [0, .06, 0], torch: [0, .1, 0], nozzle: [-.28, .2, 0], column: [0, .05, 0] }[s.shape] ?? [0, .05, 0], n = s.sparks * 3.2 * s.speed; throwSparks(Math.floor(n + die()), at, .22, s.shape === 'bonfire' ? .2 : .04) }
    for (const m of moves) {
      const [x, y, z] = [m.p[0] + .375, m.p[1], m.p[2] + .375].map((v, i) => Math.max(0, Math.min(SIZE[i] - 1, v * 64 | 0))), i = (x + y * SIZE[0] + z * SIZE[0] * SIZE[1]) * 4, pull = 1 - Math.exp(-dt * 2.4)
      for (let k = 0; k < 3; k++) { m.v[k] += ((flow?.[i + k] ?? 0) / 64 - m.v[k]) * pull + (k === 1 ? -dt * .55 : 0) + (die() - .5) * dt * 1.6; m.p[k] += m.v[k] * dt }
      if (m.p[1] < .003) { m.p[1] = .003; m.v[1] *= -.35 } m.age += dt
    }
    moves = moves.filter(m => m.age < m.life)
  }
  const camera = s => { const a = s.yaw * Math.PI / 180, b = s.pitch * Math.PI / 180, aim = [0, s.high, 0], eye = [Math.sin(a) * Math.cos(b) * s.far, Math.max(.02, s.high + Math.sin(b) * s.far - .17), Math.cos(a) * Math.cos(b) * s.far]; return { eye, aim } }
  const drawSparks = ({ eye, aim }, w, h) => {
    const unit = v => { const l = Math.hypot(...v); return v.map(q => q / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const f = unit(aim.map((v, i) => v - eye[i])), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), k = Math.min(w, h), put = p => { const q = p.map((v, i) => v - eye[i]), z = dot(q, f); return z > .1 ? [dot(q, r) / z * 1.75 * k * 2 / w, dot(q, u) / z * 1.75 * k * 2 / h, z] : null }
    const out = []
    for (const m of moves) { const a = put(m.p), b = put(m.p.map((v, i) => v - m.v[i] * .022)); if (!a || !b) continue
      let dx = (a[0] - b[0]) * w, dy = (a[1] - b[1]) * h; const l = Math.hypot(dx, dy) || 1, r1 = .0042 * m.big / a[2] * k, e = [dx / l * r1 / w, dy / l * r1 / h], s = [-dy / l * r1 / w, dx / l * r1 / h], bright = (1 - m.age / m.life) ** 1.5
      const c = [[b[0] - e[0] - s[0], b[1] - e[1] - s[1], -1, -1], [a[0] + e[0] - s[0], a[1] + e[1] - s[1], 1, -1], [b[0] - e[0] + s[0], b[1] - e[1] + s[1], -1, 1], [a[0] + e[0] + s[0], a[1] + e[1] + s[1], 1, 1]]
      for (const i of [0, 1, 2, 2, 1, 3]) out.push(c[i][0], c[i][1], bright, 0, c[i][2], c[i][3]) }
    if (!out.length) return
    spark.use({ hot2: heats(scene.tint)[1] }); gl.bindVertexArray(sparkArray); gl.bindBuffer(gl.ARRAY_BUFFER, sparkData); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STREAM_DRAW)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, out.length / 6); gl.disable(gl.BLEND); gl.bindVertexArray(plain)
  }

  const start = async () => {
    await coming?.catch(() => {}); forget()
    for (const t of [now, next, guess]) { empty.use({}); layers(empty, t, fine) }
    const air = new Float32Array(SIZE[0] * SIZE[1] * SIZE[2] * 4); for (let i = 0; i < air.length; i += 4) air[i] = scene.wind
    flow = air; for (const t of [before, after]) fill(t, SIZE, air)
    tick = 0; moves = []; heat.length = 0; gasTime = feedTime = 0; dice = 99; if (scene.warm) tick = -WARM; ask({ clear: scene.wind }); request(tick)
    while (tick < 0) await step()
  }
  /// One sixtieth of a second. The physics makes one step for every two of these, one step ahead of the picture.
  const step = async () => {
    if (tick % 2 === 0) {
      const gap = Math.max(RATE, Math.ceil(scene.length * RATE / 12) * 2)
      if (tick >= 0 && (tick || scene.warm) && tick % gap === 0 && !marks.has(tick)) { const saved = volume(fine); copy(now, saved, fine); const r = await coming; ask({ keep: tick }); marks.set(tick, { now: saved, flow, result: { ...r, speed: r.speed.slice() }, moves: structuredClone(moves), gasTime, feedTime, dice }) }
      const r = await coming; [before, after] = [after, before]; fill(after, SIZE, r.speed); flow = r.speed; if (tick >= 0) heat[tick / 2] = r.heat; step.ms = r.ms; request(tick + 2)
      for (const b of blastsAt(tick)) { const c = fuelOf(b); empty.use({}); layers(empty, guess, fine); fill(guess, c.box, c.big, c.lo); add.use({ now, guess }); layers(add, next, fine); [now, next] = [next, now]; mips(gl.TEXTURE_3D, now) }
    }
    const s = sceneAt(scene, tick / RATE), dt = s.speed / RATE, same = { now, before, after, noise, dt, part: tick % 2 / 2 + .25, detail: s.detail, time: gasTime }
    carry.use(same); layers(carry, guess, fine)
    burn.use({ ...same, guess, source: fed, burn: s.burn, cool: s.cool, crust: s.crust, soot: s.soot, fade: s.fade, feed: feeding(tick) ? s.feed : [0, 0, 0] }); layers(burn, next, fine); [now, next] = [next, now]; mips(gl.TEXTURE_3D, now)
    moveSparks(dt, s); gasTime += dt; tick++
  }
  const restore = async at => { const m = marks.get(at); await coming?.catch(() => {}); copy(m.now, now, fine); mips(gl.TEXTURE_3D, now); ask({ back: at }); flow = m.flow; fill(after, SIZE, flow); moves = structuredClone(m.moves); ({ gasTime, feedTime, dice } = m); tick = at; coming = Promise.resolve({ ...m.result, speed: m.result.speed.slice() }) }
  /// Goes to a moment: from the nearest saved one, then forward. `stop` is asked between steps.
  const seek = async (to, stop = () => false) => {
    const near = [...marks.keys()].filter(k => k <= to).sort((a, b) => b - a)[0]
    if (near !== undefined && (tick > to || near > tick)) await restore(near); else if (tick > to) await start()
    while (tick < to && !stop()) await step()
  }
  const paint = (cutout = scene.back !== 'studio') => {
    const { width: w, height: h } = canvas, s = sceneAt(scene, tick / RATE), view = camera(s), a = s.turn * Math.PI / 180, up = .75, len = Math.hypot(up, .69), sunward = [Math.sin(a) * .69 / len, up / len, Math.cos(a) * .69 / len]
    if (hdrSize !== w + 'x' + h) { if (hdr) gl.deleteTexture(hdr); hdrSize = w + 'x' + h; hdr = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hdr); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA16F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) }
    const same = { now, raw: s.raw, dense: s.dense, sunward }, [hot1, hot2, hot3] = heats(s.tint)
    shade.use(same); layers(shade, lit, LIGHT)
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hdr, 0); gl.viewport(0, 0, w, h)
    draw.use({ ...same, lit, noise, ...view, paint: linear(s.smoke), hot1, hot2, hot3, screen: [w, h], fire: s.fire, flame: s.flame, sun: s.sun, cutout: +cutout, tinted: +!!s.tint, pace: .0068 / Math.sqrt(fine[1] / 160) }); gl.drawArrays(gl.TRIANGLES, 0, 3)
    lastGlow = s.glow; drawSparks(view, w, h); mips(gl.TEXTURE_2D, hdr); show(+cutout)
  }
  const show = mode => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); finish.use({ hdr, shine: lastGlow, mode }); gl.drawArrays(gl.TRIANGLES, 0, 3) }
  quality(1)
  return { gl, canvas, heat, set: s => { scene = s }, start, step, seek, paint, quality, forget, get tick() { return tick }, get ms() { return step.ms } }
}
