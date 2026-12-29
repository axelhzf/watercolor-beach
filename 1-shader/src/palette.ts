// Eight states of light. Each entry is the colour one wash leaves on the sheet, as seen by eye;
// it is converted to optical density so that washes overprint like real pigment.
const NAMES = [
  'TOP', 'MID', 'LOW', 'HORIZON', 'CLOUD', 'CLOUDLIT', 'SUN', 'GLOW',
  'FAR', 'NEAR', 'CLIFFL', 'CLIFFM', 'CLIFFD', 'ROCKL', 'ROCKM', 'ROCKD', 'MOSS', 'LINE',
  'SEAD', 'SEAL', 'PATH', 'FOAM', 'FOAMSH', 'WET', 'DRY', 'BIRD',
] as const
type Name = (typeof NAMES)[number]

export const PAPER = [0xf3, 0xea, 0xd8]
export const PALETTE_SIZE = NAMES.length
export const PALETTE_GLSL = NAMES.map((n, i) => `#define ${n} uPal[${i}]`).join('\n') + `\nuniform vec3 uPal[${NAMES.length}];\n`

//                 0 gold     .125      .25 dusk  .375      .5 blue   .625      .75 night .875 dawn
const KEYS: Record<Name, string> = {
  TOP:      '#3a6484 #35577f #2a4069 #26355f #1a2d57 #14244a #101d3e #5d7f9f',
  MID:      '#a9c3bf #b3b3b4 #a097ad #77709a #46669a #2f4f80 #274570 #b7c6cb',
  LOW:      '#ecd6a6 #ebc4a8 #e2aaa1 #c39197 #8aa3bb #57789c #486a90 #ead4c6',
  HORIZON:  '#f0c480 #f0c79c #f3cfae #dcaa9f #cdb0b2 #829bb1 #7f9cb3 #f2cbb4',
  CLOUD:    '#a9b0ac #a994a0 #7b7192 #5a5683 #3f5c8c #2b4873 #2b4872 #a8b4c0',
  CLOUDLIT: '#f6e3bd #f6cfa3 #f2cfbb #d69b96 #a3b5c5 #7f9ab4 #a3b5bd #f4e0d2',
  SUN:      '#f0a24a #ec7f3e #d3594a #d84f38 #d84f38 #d84f38 #f0a24a #f0a24a',
  GLOW:     '#f8dd9c #f8d6a0 #f7deb8 #e6b3a0 #c9b6b8 #a0b4c0 #b9c8c8 #f6dcc0',
  FAR:      '#90a9b4 #8f97b0 #7c76a0 #625f90 #3f5988 #2c476f #2b466c #93a8b8',
  NEAR:     '#6d8b95 #6d7897 #584f82 #474576 #2c4470 #1f3558 #1f3555 #7089a0',
  CLIFFL:   '#a58f58 #a07a56 #8f5f58 #5f4d68 #3e5475 #33496a #3f5a73 #93907f',
  CLIFFM:   '#6d6a4c #6a584f #574158 #40395a #293b5e #20314f #2a4059 #6a6e6c',
  CLIFFD:   '#3d4746 #3b3b48 #2f2a48 #252646 #182746 #131f39 #15223b #434f5a',
  ROCKL:    '#c79a64 #c98458 #9c6a66 #6d5570 #435c82 #38506f #5d7a90 #a89a8c',
  ROCKM:    '#7d6455 #774f4c #5e3f55 #453b5f #2c4168 #213557 #2c4560 #70696e',
  ROCKD:    '#40383f #3c2f3f #2e2644 #252343 #182545 #121d38 #141f38 #433f4e',
  MOSS:     '#75784a #6c6a48 #535147 #3f4650 #2a4354 #22384a #3a5558 #6d7a62',
  LINE:     '#5a4840 #533f42 #46324a #372f50 #22335a #1b2a4e #182748 #595058',
  SEAD:     '#24607a #2d567c #35467a #2c3a6e #1a3a68 #132c52 #12284b #50798f',
  SEAL:     '#8bb3ae #a1a9ac #a987a0 #7d7ba2 #5880a5 #3c6088 #3d638a #a3bcc0',
  PATH:     '#f9e4ac #f8d5a0 #fad0b2 #e9a487 #cbbcbd #c2ccc8 #ede6cf #f4dfc8',
  FOAM:     '#f3ebd8 #f3e6d3 #f1dccd #dfd0d2 #c6d2da #a4b7c6 #c0ccd0 #f1e8da',
  FOAMSH:   '#a9c5c4 #b7bcc2 #b296b0 #8a88ae #6c90b3 #4e7296 #5a7f9f #b9cacc',
  WET:      '#a49e98 #a39193 #92859c #857f9f #8295b0 #7a8ba6 #7b8da5 #b3aeac',
  DRY:      '#6b625a #64565a #443649 #36324d #293a5a #1f2f4c #213350 #6d6a6e',
  BIRD:     '#2f3d48 #2b3144 #241f3a #1f2040 #142040 #101a33 #0e1830 #34424f',
}

const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
export const PAPER_LINEAR = PAPER.map(lin)

const density = NAMES.map(n =>
  KEYS[n].split(' ').map(hex =>
    [1, 3, 5].map((o, c) => Math.max(0, -Math.log(lin(parseInt(hex.slice(o, o + 2), 16)) / PAPER_LINEAR[c])))),
)

export interface Light {
  palette: Float32Array
  dir: [number, number, number]
  sun: [number, number, number] // u, v, strength
  moon: [number, number, number]
  night: number
  warm: number
}

const DIRS = [[-0.82, 0.34, 0.5], [-0.78, 0.36, 0.5], [-0.86, 0.22, 0.42], [-0.6, 0.5, 0.45], [-0.25, 0.75, 0.5], [-0.3, 0.7, 0.55], [-0.76, 0.42, 0.48], [0.12, 0.78, 0.6]]
const ease = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
const mix = (a: number, b: number, f: number) => a + (b - a) * f

export function lightAt(time: number, out: Light): Light {
  const t = ((time % 1) + 1) % 1
  const x = t * 8, i = Math.floor(x) % 8, j = (i + 1) % 8, f = x - Math.floor(x), s = mix(f, f * f * (3 - 2 * f), 0.6)
  for (let n = 0; n < PALETTE_SIZE; n++)
    for (let c = 0; c < 3; c++) out.palette[n * 3 + c] = mix(density[n][i][c], density[n][j][c], s)
  for (let c = 0; c < 3; c++) out.dir[c] = mix(DIRS[i][c], DIRS[j][c], s)
  const l = Math.hypot(...out.dir)
  for (let c = 0; c < 3; c++) out.dir[c] /= l
  const st = t > 0.6 ? t - 1 : t
  out.sun = [0.455, 0.438 + (0.25 - st) * 0.72, ease(-0.075, -0.01, st) * (1 - ease(0.31, 0.33, st))]
  out.moon = [0.415 + (0.75 - t) * 0.22, 0.795 + (0.75 - t) * 0.75, ease(0.55, 0.63, t) * (1 - ease(0.84, 0.91, t))]
  out.night = ease(0.52, 0.68, t) * (1 - ease(0.8, 0.88, t))
  out.warm = Math.max(1 - ease(0.26, 0.4, t), ease(0.9, 1, t))
  return out
}

export const newLight = (): Light => ({ palette: new Float32Array(PALETTE_SIZE * 3), dir: [0, 0, 1], sun: [0, 0, 0], moon: [0, 0, 0], night: 0, warm: 0 })
