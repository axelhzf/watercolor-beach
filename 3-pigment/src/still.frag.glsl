// Plates that stay put: sky, sun, ridge, cliff, rocks. Writes how much of each pigment belongs where.
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 oM; // plate id / 16, wetness wanted, flow
uniform float uGlaze;

// soft steps: n flat tones with narrow blended joins
float steps(float x, float n, float soft) { float q = x * n, f = floor(q); return (f + smoothstep(.5 - soft, .5 + soft, q - f)) / n; }

const vec4 CLOUDS[6] = vec4[6]( // centre u, height above the horizon, half length, thickness
  vec4(.86, .37, .30, .085), vec4(.20, .30, .34, .055), vec4(.66, .205, .26, .040), vec4(.05, .52, .24, .060), vec4(1.02, .125, .17, .034), vec4(.42, .60, .20, .030));

Mix sky(vec2 uv) {
  float s = (uv.y - HORIZON) / .58;
  float w = (fb(vec2(uv.x * .35 + uSeed * .11, uv.y * .5)) - .5);
  float q = s + w * .10;
  Mix c = paint(SKY_HORIZON);
  c = blend(c, paint(SKY_LOW), band(.0, .17, q));
  c = blend(c, paint(SKY_MID), band(.13, .40, q));
  c = blend(c, paint(SKY_UPPER), band(.34, .70, q));
  // the wiped dark band at the top of the block
  float top = band(.70, 1.02, s + (fb(vec2(uv.x * .6, .3 + uSeed * .17)) - .5) * .10);
  c = blend(c, paint(SKY_TOP), top);
  c = thin(c, 1. + band(.9, 1., s) * .35);
  // light around the disc
  vec2 d = (uv - uDisc.xy) * vec2(ASPECT, 1.);
  float glow = exp(-dot(d, d) * vec2(26., 0.).x) * uDisc.w;
  c = blend(c, paint(SKY_HORIZON), glow * .55);
  // cloud banks: long and flat, cut clean along the top, wiped away below
  for (int i = 0; i < 6; i++) {
    vec4 k = CLOUDS[i]; float f = float(i), gone = (uTime - 41.5) * (.00050 + .00009 * f); // they drift, slower than you can see
    float home = k.x; k.x = fract((k.x + .4 + gone) / 1.9) * 1.9 - .4;
    float cx = uv.x - k.x + home;
    float du = (uv.x - k.x + .02 * sin(uSeed * 1.7 + f)) / k.z;
    float n = fb(vec2(cx * .8 + f * .37 + uSeed * .23, f * .19 + .1)), m = N(vec2(cx * 2.7 + f * .21, s * 1.6 + f * .31)).g;
    float prof = max(1. - du * du, 0.) * (.45 + 1.1 * n);         // swelling in the middle, tapering to points
    float topE = k.y + k.w * (prof - .35) + (m - .5) * .034 * sat(prof * 2.), y = topE - s;
    float body = band(-.003, .003, y) * band(k.w * (1.1 + prof) + .012, k.w * .15, y + (m - .5) * .03) * band(.02, .30, prof);
    float under = band(-.003, .003, y - k.w * .55 - (m - .5) * .05) * body; // a second, darker pull of the block
    c = blend(c, paint(CLOUD), body * .62);
    c = blend(c, paint(CLOUD), under * .55);
    c = blend(c, paint(CLOUD_LIT), body * band(k.w * .55, .0, y) * band(.36, .62, n + (m - .5) * .5) * .62);
  }
  return c;
}

void main() {
  vec2 uv = vUv;
  float tone = 0.; // washes within one rock are separate plates too
  vec4 g = texture(uG, uv);
  float id = floor(g.a * 16. + .5);
  Mix c = Mix(vec4(0.), vec4(0.));
  if (id == SKY) {
    if (uv.y < HORIZON) { o0 = o1 = vec4(0.); oM = vec4(SEA / 16., 0., 0., 0.); return; }
    vec2 d = (uv - uDisc.xy) * vec2(ASPECT, 1.);
    c = sky(uv);
    if (length(d) < uDisc.z) { id = DISC; c = blend(c, thin(paint(P_DISC), mix(1., mix(.62, 1.08, band(-.8, .7, d.y / uDisc.z)), band(.52, .46, uDisc.y))), sat(uDisc.w * 1.6)); }
  } else {
    // broad light: the relief seen through half-closed eyes
    vec2 px = vec2(1. / 1536., 1. / 1024.);
    vec2 n = vec2(0.); float k = 0.;
    for (int i = 0; i < 35; i++) { vec2 g = vec2(i % 5 - 2, i / 5 - 3), q = g * px * vec2(1.1, 1.6); float w = exp(-dot(g, g) * .16); vec4 h = texture(uG, uv + q); if (floor(h.a * 16. + .5) == id) { n += (h.xy * 2. - 1.) * w; k += w; } }
    n /= k;
    vec3 nn = normalize(vec3(n, sqrt(max(1. - dot(n, n), .02))));
    // each mass is lit from its own side: the cliff faces the sun that the rock has behind it
    float own = id == CLIFF ? .06 : id == HERO ? .635 : id == COMPANION ? .865 : id == BOULDER ? .19 : uv.x;
    vec3 L = vec3(mix(-.80, clamp((uDisc.x - own) * 5.2, -1.1, 1.1), sat(uDisc.w)), uLight.y, max(uLight.z, .25));
    float lit = dot(nn, normalize(L));
    vec4 r = N(uv * vec2(5., 2.6) + .3), r2 = N(uv * vec2(17., 7.) + .6);
    float grain = (r.r - .5) * .55 + (r2.g - .5) * .35;
    if (id == RIDGE_FAR || id == RIDGE_NEAR) {
      lit = dot(nn, normalize(vec3(-.62, .38, .35)));
      float t = steps(sat(.30 + lit * .75 + grain * .3), 3., .24);
      Mix base = paint(id == RIDGE_FAR ? P_RIDGE_FAR : P_RIDGE_NEAR);
      c = thin(base, mix(1.34, .80, t));
      float haze = band(id == RIDGE_FAR ? .50 : .485, .415, uv.y + (r.r - .5) * .03);
      c = blend(c, blend(paint(SKY_HORIZON), base, .25), haze * .8);
    } else {
      float rock = id == CLIFF || id == STONES ? 0. : 1.;
      int p = rock > .5 ? ROCK : CLIFFS;
      float base = id == HERO ? band(.40, .50, uv.y) : id == COMPANION ? band(.395, .44, uv.y) : id == CLIFF ? band(.36, .52, uv.y) : id == BOULDER ? band(.08, .13, uv.y) : .6;
      // cut like a set of blocks: four flat washes, each with its own edge. Noise runs with the fissures, so planes stand upright
      vec4 plane = N(uv * vec2(7., 1.7) + .37);
      float t = (rock > .5 ? .30 : .17) + lit * .74 + (plane.r - .5) * .62 + (r.g - .5) * .30 - (1. - base) * .26;
      tone = clamp(floor(sat(t) * 4.), 0., 3.);
      Mix shadow = blend(paint(p), Mix(vec4(1.45, .25, .0, .0), vec4(.10, .30, .0, .30)), .60);
      if (tone < .5) c = shadow;
      else if (tone < 1.5) c = blend(paint(p), paint(p + 1), .62);
      else if (tone < 2.5) c = blend(paint(p + 1), paint(p + 2), .42);
      else c = thin(paint(p + 2), .92);
      // moss sits on ledges, one flat touch over the rest
      float ledge = band(.30, .36, n.y + (r2.g - .5) * .3) * band(.50, .53, r.g + (r2.r - .5) * .25) * step(.5, tone);
      c = blend(c, paint(MOSS), ledge * (id == BOULDER ? .8 : id == CLIFF ? .6 : id == HERO ? .32 : .35));
      c = thin(c, .94 + .16 * r.b);                          // a hand-mixed wash is never quite even
    }
  }
  // the opening: pigment waits for the wet front
  float a = arrival(id, uv), gate = smoothstep(a, a + (id >= CLIFF && id < DISC ? .16 : .45), uIntro);
  float wet = smoothstep(a - .35, a, uIntro) * (1. - smoothstep(a + 1.8, a + 4.5, uIntro));
  o0 = c.a * gate; o1 = c.b * gate;
  oM = vec4((id + tone * .24) / 16., max(wet * .58, uGlaze * gate), 0., 0.);
}
