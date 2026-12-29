// The knife: crisp shapes in moving water, at full resolution. r ink, g bare paper, b light path, a mist
layout(location = 0) out vec4 o;
uniform float uBirds, uNight;

float wing(vec2 p, float span, float lift, float bank) {
  float c = cos(bank), s = sin(bank); p = mat2(c, -s, s, c) * p / span;
  float x = abs(p.x), side = sign(p.x);
  float y = p.y - lift * (sin(min(x, 1.) * 2.5) * .5 - x * x * .42) * (1. + .18 * side);
  float th = (1. - x) * .046 + .016;
  float w = band(th, th * .4, abs(y)) * step(x, 1.);
  float body = band(1., .7, length(p * vec2(5.2, 14.) + vec2(.12, .1)));
  return max(w, body);
}
void main() {
  vec2 uv = vUv;
  o = vec4(0.);
  float g = idAt(uv);
  if (uv.y < HORIZON && g == 0.) {
    Water w = water(uv, uTime);
    float a = arrival(w.sea > .5 ? SEA : SAND, uv), gate = smoothstep(a + .4, a + 1.6, uIntro);
    o.r = w.ink * (1. - w.path) * gate * .85;
    o.g = w.foam * (1. - w.shade * .85);
    if (w.sea < .5) { // what the tide left: pale lines, and a few pebbles
      o.g = max(o.g, w.mark * .20);
      for (int i = 0; i < 11; i++) {
        float f = float(i); vec2 h = fract(sin(vec2(f * 12.99 + 4., f * 78.23 + 1.)) * 4375.85), c = vec2(.02 + .62 * h.x, .035 + .23 * h.y * (1. - h.x * .8));
        float s = (.0016 + .0036 * fract(h.x * 7.7)) * (1.6 - c.y * 4.);
        vec2 d = (uv - c) * vec2(ASPECT, 1.6) / s; d.y -= .25 * sin(d.x * 1.7 + f);
        float e = length(d); o.r = max(o.r, band(1.15, .85, e) * band(-.75, .1, .4 - d.y * .6 + d.x * .5) * .9 * gate);
        o.g = max(o.g * step(1., e), band(1., .7, e) * band(.1, .5, d.y - d.x * .5) * .45);
      }
    }
    o.b = w.path * gate;
  }
  if (g == SKY && uv.y > .56) { // a few stars, left as bare paper
    vec2 cell = floor(uv * vec2(17., 11.)), h = fract(sin(vec2(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1))) + uSeed) * 43758.5);
    vec2 d = (fract(uv * vec2(17., 11.)) - .2 - .6 * h) / vec2(17., 11.) * vec2(ASPECT, 1.);
    float size = .0011 + .0013 * fract(h.x * 9.7);
    o.g = step(.66, h.y) * band(size, size * .4, length(d)) * uNight * band(.56, .72, uv.y) * step(.06, length((uv - uDisc.xy) * vec2(ASPECT, 1.))) * .9;
  }
  // shearwaters: long stiff wings, tilting from one side to the other just above the swell
  float seen = smoothstep(33., 36., uIntro) * uBirds;
  for (int i = 0; i < 4; i++) {
    float f = float(i), sp = .0075 + .0016 * f, ph = fract(uTime * sp + f * .173 + .52 + uSeed * .07);
    vec2 c = vec2(1.12 - ph * 1.24, .468 + .026 * f - .012 * f * f * .4 + .016 * sin(uTime * .31 + f * 2.1) + .012 * sin(ph * 9. + f));
    vec2 p = (uv - c) * vec2(ASPECT, 1.);
    if (abs(p.x) < .03 && abs(p.y) < .03) o.r = max(o.r, wing(p, .0180 + .0040 * sin(f * 3.), .42 + .16 * sin(uTime * .9 + f * 2.), .55 * sin(uTime * .37 + f * 1.7)) * seen * (g == HERO ? .0 : 1.));
  }
  // sea haze: bare paper drifting at the foot of the mountains and round the rock
  float y = uv.y - .408;
  float drift = fb(vec2(uv.x * .55 - uTime * .0016, uv.y * 1.6 + uTime * .0004)) + (fb(vec2(uv.x * 2.1 - uTime * .003, uv.y * 5.)) - .5) * .35;
  float veil = exp(-pow(y / (.030 + .035 * band(.45, .0, uv.x)), 2.)) * band(.42, .68, drift);
  o.a = veil * (g == HERO || g == COMPANION ? .62 : g == BOULDER ? 0. : g >= CLIFF ? .30 : .8) * smoothstep(14., 24., uIntro);
}
