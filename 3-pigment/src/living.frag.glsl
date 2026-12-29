// Plates that never rest: sea, foam, wet sand. Reads the still plates to mirror them.
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 oM;
uniform sampler2D uS0, uS1;

Mix mirrored(vec2 uv) { return Mix(texture(uS0, uv), texture(uS1, uv)); }

void main() {
  vec2 uv = vUv;
  float g = idAt(uv);
  if (g > 0. || uv.y >= HORIZON) { o0 = o1 = vec4(0.); oM = vec4(g / 16., 0., 0., 0.); return; }
  Water w = water(uv, uTime);
  float q = HORIZON - uv.y, lz = log(CAM_H / max(q, 1e-4)), x = (uv.x - .5) * ASPECT * CAM_H / max(q, 1e-4);
  // mirror, shaken by ripples; far things hang from their own waterline a little below the horizon
  vec4 rn = N(vec2(x * .05, lz * 1.6 + uTime * .003)), rf = N(vec2(uv.x * 1.2, lz * 5. - uTime * .006));
  float shake = (rn.r - .5) * .05 + (rf.g - .5) * .035;
  float stir = w.sea * (.5 + w.k * .2) + (1. - w.sea) * .22;
  vec2 m = vec2(uv.x + shake * stir, .803 - uv.y + (rn.g - .5) * .05 * stir);
  m.y = clamp(m.y, .424, .995);
  Mix r = blend(mirrored(m), blend(mirrored(m + vec2(0., .022)), mirrored(m - vec2(0., min(.022, m.y - .424))), .5), .6);
  float mid = idAt(m);
  float rockM = mid == HERO || mid == COMPANION || mid == CLIFF ? 1. : 0.;

  Mix c;
  float id;
  if (w.sea > .5) {
    id = SEA;
    float s = N(vec2(x * .016 + uTime * .0012, lz * .9 - uTime * .0018)).r, s2 = N(vec2(x * .05, lz * 2.3 + uTime * .002)).g;
    float light = .30 + w.k * .42 + (s - .5) * 1.0 + (s2 - .5) * .5 - w.face * .55;
    light -= band(.05, .0, q) * .25;
    float t = floor(sat(light) * 3.) / 3. + smoothstep(.62, .98, fract(sat(light) * 3.)) / 3.;
    c = blend(paint(SEA_DEEP), paint(SEA_MID), band(0., .5, t));
    c = blend(c, paint(SEA_LIGHT), band(.5, 1., t) * .85);
    // sky colour lies on the shallows, thinnest near the edge
    float film = band(.62, 1.0, w.k / w.edge);
    c = blend(c, thin(r, .92), .16 + film * .62);
    c = blend(c, glaze(thin(paint(SEA_DEEP), .8), thin(paint(ROCK + 1), .35)), rockM * (.55 - film * .3) * band(.34, .52, rf.r + .1));
    // the water below the light warms
    float warm = exp(-pow((uv.x - uDisc.x) / (.05 + q * .8), 2.)) * uDisc.w;
    c = blend(c, paint(SEA_LIGHT), warm * .45);
    c = blend(c, paint(PATH), w.path * .9);
    c = blend(c, thin(paint(FOAM_SHADE), 1.1 * w.shade), w.foam);
  } else {
    id = w.wet > .5 ? SAND : 12.;
    vec4 b = N(vec2(uv.x * .9 + uv.y * .8, uv.y * 3.2) + .17);
    // dry sand is matte and paler; where water has just left, it is darkest
    float grey = sat((b.r - .5) * 1.8 + .5 + (rf.r - .5) * .4);
    Mix dry = thin(paint(SAND_DRY), mix(1.16, .82, floor(grey * 3.) / 3. + band(.6, 1., fract(grey * 3.)) / 3.));
    float damp = band(.105, .012, w.beach + (b.g - .5) * .05);
    dry = blend(dry, blend(paint(SAND_WET), paint(SAND_DRY), .25), floor(damp * 3.) / 3. + band(.55, 1., fract(damp * 3.)) / 3.);
    Mix wetc = glaze(thin(r, mix(.86, .84, rockM)), thin(paint(SAND_WET), .04 + .24 * band(1.15, 2.3, w.k)));
    float ripple = band(.50, .60, N(vec2(x * .22, CAM_H / q * 1.05 + x * .12)).r) * band(1.1, 1.5, w.k);
    wetc = glaze(wetc, thin(paint(SAND_WET), ripple * .15));
    c = blend(dry, wetc, sat(w.wet));
    // the hand-wiped foreground, answering the top of the sky
    float fore = band(.13, -.04, uv.y + (b.g - .5) * .05);
    c = glaze(c, thin(paint(SAND_WET), fore * .45));
    // the boulder's own shadow
    vec2 sh = (uv - vec2(.200, .079)) / vec2(.072, .013);
    c = glaze(c, thin(paint(ROCK), .55 * band(1.1, .55, length(sh) + (b.g - .5) * .3)));
  }
  float a = arrival(id, uv), gate = smoothstep(a, a + .4, uIntro);
  float pulse = smoothstep(a - .35, a, uIntro) * (1. - smoothstep(a + 1.8, a + 4.5, uIntro));
  o0 = c.a * gate; o1 = c.b * gate;
  // currents: along the shore on open water, up and down the beach near the edge
  float dt = tide(uTime + .5) - tide(uTime - .5);
  vec2 flow = id == SEA ? vec2(-.25 * (rn.r - .3), -.55 * band(.6, 1., w.k) * dt * 2.) : vec2(.10, -.25) * w.wet;
  oM = vec4(id / 16., max(pulse * .58, gate * (id == SEA ? .42 : .10 + w.wet * .28)), flow * gate);
}
