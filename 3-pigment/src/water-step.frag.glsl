layout(location = 0) out vec4 o;
uniform vec4 uRates;   // wetting, evaporation, edge pull, viscosity
uniform sampler2D uNoise;
uniform vec4 uBloom[10]; // clear water creeping out: centre, reach (in heights), depth
uniform float uWide[10];   // flattened by this much, as on ground seen at a slant
uniform int uBlooms;
uniform float uAspect;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(uW, p, 0), m = texelFetch(uM, p, 0);
  float hp = texelFetch(uPaper, p, 0).r;
  vec2 v = c.xy, grad = vec2(0.), lap = vec2(0.), pull = vec2(0.);
  float h = c.z, inflow = 0., out_ = 0., spread = 0., damp = 0.;
  float rough = .10 - .085 * smoothstep(.65, 1., h); // deep water no longer feels the paper
  for (int i = 0; i < 4; i++) {
    ivec2 q = p + DIR[i]; vec2 d = vec2(DIR[i]);
    if (!inside(q)) { continue; }
    vec4 n = texelFetch(uW, q, 0); float id = texelFetch(uM, q, 0).x, hq = texelFetch(uPaper, q, 0).r;
    bool open = abs(id - m.x) < .012 || max(h, n.z) > FLOOD;
    if (open) {
      grad += d * (n.z - h + (hq - hp) * rough) * .5;
      lap += n.xy - v;
      inflow += max(dot(n.xy, -d), 0.) * n.z; out_ += max(dot(v, d), 0.) * h;
      spread += (n.z - h) * min(1., 4. * min(h, n.z) + .02);
      damp += n.w - c.w;
    }
  }
  // Curtis' FlowOutward: water is drawn to the rim of its wash and leaves its pigment there
  float R = 3.4;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .7854; vec2 d = vec2(cos(a), sin(a)); ivec2 q = clamp(p + ivec2(round(d * R * (i % 2 == 0 ? 1. : 1.9))), ivec2(0), lim());
    float id = texelFetch(uM, q, 0).x, hq = texelFetch(uW, q, 0).z;
    pull += d * (i % 2 == 0 ? 1. : .7) * max(step(.012, abs(id - m.x)) * (min(id, m.x) > .65 ? .3 : 1.), step(hq, .015)); // dry and wet sand meet softly
  }
  float wetHere = smoothstep(.01, .12, h);
  v = v * (1. - uRates.w) + lap * .20 - grad * .42 / (1. + .7 * h) + pull * .10 * uRates.z * wetHere;
  v += (m.zw * .5 - v) * .03 * step(.001, dot(m.zw, m.zw));
  float sp = abs(v.x) + abs(v.y); v *= min(1., .9 / max(sp, 1e-5)) * step(.004, h + inflow);
  h += inflow - out_ + spread * .16;
  h += max(m.y - h, 0.) * uRates.x;
  // paper drinks, then gives water back where a neighbour is damper: this is what makes backruns
  float drink = min(h, .012 * (1. - c.w)); h -= drink;
  float s = c.w + drink * .8 + damp * .05 - .0009;
  h += .004 * smoothstep(.25, .6, damp + .2 * c.w) * step(h, .25);
  h -= uRates.y * (.4 + h);
  // a backrun: the water runs furthest along the soft paths in the paper, so its front breaks into feathered fingers
  for (int i = 0; i < uBlooms; i++) {
    vec4 b = uBloom[i]; vec2 x = (vUv - b.xy) * vec2(uAspect / uWide[i], 1.); float r = length(x);
    if (r > b.z * 2.2) continue;
    float a = atan(x.y, x.x) / 6.2831853, seed = b.x * 7.3 + b.y * 3.1;
    float lobes = texture(uNoise, vec2(a, seed)).r - .5, fingers = texture(uNoise, vec2(a * 3., seed + .4 + r * .9)).g - .5;
    vec4 paper = texture(uNoise, vUv * vec2(4.2, 2.8) + seed), fine = texture(uNoise, vUv * vec2(13., 8.7));
    float reach = b.z * (.86 + .75 * lobes + .60 * fingers + .55 * (paper.g - .5) + .65 * (fine.r - .5) + .45 * (fine.b - .5));
    float in_ = smoothstep(1., .82, r / max(reach, b.z * .15));
    h = max(h, b.w * in_); s = max(s, in_ * min(b.w * 1.5, 1.));
  }
  o = vec4(v, clamp(h, 0., 1.7), clamp(s, 0., 1.));
}
