// Every effect is only a set of numbers; the studio's sliders change the same ones.
const base = {
  size: 1, fire: 5, burn: 5, cool: .55, crust: 5.5, soot: 1.2, sparks: .35, flame: 0, raw: .8,
  swell: 4.6, lift: 23, curl: 8, detail: 1.25, drag: .5, wind: 0, speed: 1,
  dense: 110, fade: .16, smoke: '#4b4744', tint: '', sun: 2.3, turn: -53, glow: 1,
  shape: 'ground', jet: [0, 0], feed: [0, 0, 0], length: 4, loop: true, frame: '16:9',
  yaw: 0, pitch: 4, far: 1.75, high: .4, back: 'studio', paper: '#2b6cb0',
  blasts: [{ t: 0, x: 0, z: 0, size: 1, seed: 1 }], clip: null, warm: false, keys: {}
}
const steady = { blasts: [], clip: [0, 99], length: 5, raw: 0, warm: true }
const make = (name, about, more) => ({ name, about, scene: { ...base, ...more } })
export const EFFECTS = {
  explosion: make('Explosion', 'Fuel blast on the ground', {}),
  fireball: make('Fireball', 'Burst in mid-air', { shape: 'air', lift: 12, swell: 4.2, crust: 4, soot: .9, sparks: .7, blasts: [{ t: 0, x: 0, z: 0, size: 1, seed: 4 }], length: 3 }),
  mushroom: make('Mushroom cloud', 'Tall, slow and heavy', { lift: 46, size: .85, speed: .7, crust: 3.6, cool: .35, fade: .05, drag: .25, curl: 5, sparks: 0, length: 6, smoke: '#6a625c', blasts: [{ t: 0, x: 0, z: 0, size: 1, seed: 9 }], clip: [0, 2.5], feed: [1.2, 0, 1], shape: 'column' }),
  bonfire: make('Bonfire', 'Big open flames', { ...steady, shape: 'bonfire', size: 1.2, feed: [1, 1, 0], burn: 2.6, swell: .7, cool: 1.5, crust: 2.4, soot: .12, lift: 85, curl: 14, detail: 1.9, drag: .7, dense: 26, flame: 13, fire: 5.5, fade: .8, sparks: .5, far: 1.55, high: .37 }),
  torch: make('Torch', 'One narrow flame', { ...steady, shape: 'torch', feed: [1, 1, 0], burn: 2.6, swell: .3, cool: 1.2, crust: 1.3, soot: .05, lift: 75, curl: 8, detail: 1.1, drag: .9, dense: 14, flame: 26, fire: 6, fade: 1, sparks: .12, far: 1.05, high: .3 }),
  thrower: make('Flamethrower', 'A hard sideways jet', { ...steady, shape: 'nozzle', size: 1.15, feed: [1.3, 1.5, 0], jet: [270, 30], burn: 2.2, swell: 1.5, cool: .6, crust: 1.5, soot: .4, lift: 40, curl: 12, detail: 1.8, drag: .35, dense: 60, flame: 14, fire: 6, fade: .5, sparks: .4, clip: [.2, 2.6], warm: false, length: 4, far: 1.45, high: .33 }),
  smoke: make('Smoke column', 'Thick rising smoke', { ...steady, shape: 'column', size: 1.35, feed: [1.2, .55, 1.3], burn: 3, swell: 1.6, cool: .1, crust: .05, soot: .9, fire: 0, lift: 95, curl: 12, detail: 1.7, drag: .2, dense: 95, fade: .08, sparks: 0, smoke: '#4a4644', sun: 2.8, length: 6 }),
  mist: make('Blood mist', 'A cold burst of red', { shape: 'air', fire: 0, lift: -7, swell: 5, curl: 15, detail: 3, drag: 1.2, soot: .9, crust: 0, dense: 90, fade: .8, sparks: 0, smoke: '#780813', sun: 3.4, length: 3, glow: .3, blasts: [{ t: 0, x: 0, z: 0, size: .9, seed: 6 }] })
}
