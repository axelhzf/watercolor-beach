layout(location = 0) out vec4 oG0;  // floating pigment
layout(location = 1) out vec4 oG1;
layout(location = 2) out vec4 oD0;  // settled pigment
layout(location = 3) out vec4 oD1;
uniform sampler2D uG0, uG1, uD0, uD1, uT0, uT1;
uniform sampler2D uMarks;   // what an old backrun left behind, as a share of the drawing
uniform float uKeep;        // how far the marks count
uniform vec4 uCalm[16];     // round a fresh backrun the painter waits: centre, reach (in heights), patience
uniform float uCalmWide[16], uAspect;
uniform int uCalms;
uniform float uStep;
// Half floats drop their last bits on every write, always downwards: 1000 steps would lose a twentieth of the paint.
// So round here instead, up or down by chance, which on average loses nothing.
vec4 keep(vec4 x, float r) {
  vec4 ulp = uintBitsToFloat(floatBitsToUint(max(x, 6.103515625e-5)) & 0x7F800000u) * .0009765625; // exact: the exponent bits alone
  return floor(max(x, 0.) / ulp + fract(r + vec4(.0, .25, .5, .75))) * ulp;
}
uniform vec4 uSteer;   // rate in, rate out, transfer speed, how far touch loosens the drawing
//                            indigo prussian salmon gold       grey  sumi  moss  violet
const vec4 DENS0 = vec4(.045, .030, .050, .060), DENS1 = vec4(.090, .070, .080, .040);   // how fast it sinks
const vec4 STAIN0 = vec4(2.2, 3.4, 2.4, 1.8), STAIN1 = vec4(1.0, 1.9, 1.2, 2.0);          // how firmly it holds
const vec4 GRAN0 = vec4(.48, .26, .14, .18), GRAN1 = vec4(1.0, .85, .75, .45);            // how it seeks the hollows

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(uW, p, 0); float id = texelFetch(uM, p, 0).x, rest = texelFetch(uM, p, 0).y, hp = texelFetch(uPaper, p, 0).r;
  vec4 g0 = texelFetch(uG0, p, 0), g1 = texelFetch(uG1, p, 0), d0 = texelFetch(uD0, p, 0), d1 = texelFetch(uD1, p, 0);
  float calm = 0.;
  for (int i = 0; i < uCalms; i++) { vec4 k = uCalm[i]; calm = max(calm, k.w * smoothstep(1.9, 1.3, length((vUv - k.xy) * vec2(uAspect / uCalmWide[i], 1.)) / k.z)); }
  if (id > .61 && id < .67) calm *= .9; // the sea closes sooner
  vec4 a0 = g0, a1 = g1;
  for (int i = 0; i < 4; i++) {
    ivec2 q = p + DIR[i]; if (!inside(q)) continue;
    vec4 n = texelFetch(uW, q, 0);
    if (abs(texelFetch(uM, q, 0).x - id) > .012 && max(c.z, n.z) <= FLOOD) continue;
    vec2 d = vec2(DIR[i]); float in_ = max(dot(n.xy, -d), 0.), out_ = max(dot(c.xy, d), 0.);
    // round a backrun only its own clear water moves paint; what it has pushed aside dries where it lies
    float free = mix(1., smoothstep(.24, .42, max(c.z, n.z) - rest), calm);
    float mixk = .075 * smoothstep(.02, .5, min(c.z, n.z));
    vec4 n0 = texelFetch(uG0, q, 0), n1 = texelFetch(uG1, q, 0);
    // upwind flux scaled so advection and diffusion together never take more than a cell holds
    a0 += (n0 * in_ - g0 * out_) * .75 * free + (n0 - g0) * mixk * free;
    a1 += (n1 * in_ - g1 * out_) * .75 * free + (n1 - g1) * mixk * free;
  }
  // settling and lifting; as the wash dries everything settles
  float wet = smoothstep(.0, .22, c.z), sp = uSteer.z * mix(1., .1 + .9 * smoothstep(.24, .42, c.z - rest), calm);
  float hollow = 1. - hp, strong = 1. + 7. * smoothstep(.6, 1.2, c.z);
  vec4 dn0 = mix(vec4(.35), clamp(DENS0 * (1. + GRAN0 * (hollow * 2.6 - 1.3)) * sp, 0., .5), wet);
  vec4 dn1 = mix(vec4(.35), clamp(DENS1 * (1. + GRAN1 * (hollow * 2.6 - 1.3)) * sp, 0., .5), wet);
  vec4 up0 = clamp(.075 / STAIN0 * (1. + GRAN0 * (hp * 2.6 - 1.3)) * sp * strong, 0., .5) * wet;
  vec4 up1 = clamp(.075 / STAIN1 * (1. + GRAN1 * (hp * 2.6 - 1.3)) * sp * strong, 0., .5) * wet;
  vec4 s0 = a0 * dn0 - d0 * up0, s1 = a1 * dn1 - d1 * up1;
  a0 -= s0; a1 -= s1; d0 += s0; d1 += s1;
  // the painter's hand: feed what the drawing still lacks, lift what it has too much of
  if (uSteer.x > 0.) {
    float mark = mix(1., texelFetch(uMarks, p, 0).r, uKeep);
    vec4 e0 = texelFetch(uT0, p, 0) * mark - a0 - d0, e1 = texelFetch(uT1, p, 0) * mark - a1 - d1;
    float open = mix(1., .012, calm);
    float loose = open / (1. + uSteer.w * smoothstep(.45, .8, c.z));
    float in_ = uSteer.x * loose, out_ = uSteer.y * loose;
    a0 += max(e0, 0.) * in_ * wet; a1 += max(e1, 0.) * in_ * wet;
    d0 += max(e0, 0.) * in_ * (1. - wet) * .35; d1 += max(e1, 0.) * in_ * (1. - wet) * .35;
    vec4 l0 = max(-e0, 0.) * out_, l1 = max(-e1, 0.) * out_, t0 = a0 + d0 + 1e-5, t1 = a1 + d1 + 1e-5;
    a0 -= l0 * a0 / t0; d0 -= l0 * d0 / t0; a1 -= l1 * a1 / t1; d1 -= l1 * d1 / t1;
  }
  float r = fract(52.9829189 * fract(dot(vec2(p) + mod(uStep, 64.) * 5.588238, vec2(.06711056, .00583715))));
  oG0 = keep(a0, r); oG1 = keep(a1, r * 7.31); oD0 = keep(d0, r * 3.17); oD1 = keep(d1, r * 11.93);
}
