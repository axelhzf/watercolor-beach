// The key block: contours from depth, normals and ids. r ink, g when the line is drawn in the opening, b bare paper between blocks
layout(location = 0) out vec4 o;
uniform sampler2D uCreases;
uniform vec2 uPx; // one print pixel at the reference size (1/1240 of the width)

void main() {
  vec4 wob = N(vUv * vec2(3., 2.) + .21);
  vec2 uv = vUv + (wob.rg - .5) * uPx * 2.2;                // the carver's hand
  vec4 press = N(vUv * vec2(7., 5.) + .5);
  float mid0 = idAt(uv);
  float w = mix(.95, 2.5, band(.32, .68, press.r));
  vec4 c = texture(uG, uv); float id = mid0, z = zAt(uv);
  float outline = 0.;
  if (id == RIDGE_FAR) w *= .45; else if (id == RIDGE_NEAR) w *= .55; else if (id == HERO || id == BOULDER) w *= 1.15;
  for (int i = 0; i < 24; i++) {
    float a = float(i) * .2618; vec2 dir = vec2(cos(a), sin(a)); float r = (i % 3 == 0 ? 1. : i % 3 == 1 ? .7 : .35) * w;
    vec2 p = uv + dir * r * uPx;
    vec4 s = texture(uG, p); float sid = floor(s.a * 16. + .5), sz = exp(s.b * 7.);
    if (sid == 0. && p.y < HORIZON && (id >= COMPANION && id != BOULDER || id < STONES)) continue; // cliffs meet water without a line
    if (sid != id) { if (sid == 0. || sz > z || id == 0.) outline += id == 0. ? 0. : 1.; }
  }
  // inner lines are pulled out into strokes: marks count only where they run on, mostly upright, so specks vanish and ends taper
  float best = 0.;
  if (id >= CLIFF) for (int i = 0; i < 9; i++) {
    float a = 1.5708 + (float(i) - 4.) * (id == HERO || id == COMPANION ? .13 : .35); vec2 dir = vec2(cos(a), sin(a)) * uPx * 1.5;
    float sum = 0., all = 0.;
    for (int j = -13; j <= 13; j++) {
      float f = float(j), g = exp(-f * f / 70.); vec2 q = uv + dir * f + vec2(dir.y, -dir.x) * sin(f * .35 + press.r * 9.) * .5;
      sum += g * texture(uCreases, q).r * (idAt(q) == id ? 1. : 0.); all += g;
    }
    best = max(best, sum / all);
  }
  float k = band(.03, .40, outline / 24.) + band(.34, .62, best + (press.b - .3) * .10);
  // dry breaks: the line skips where paper is high
  float dry = band(.30, .44, press.g) * band(.22, .40, N(vUv * vec2(31., 23.)).a * .6 + press.r * .4);
  k *= mix(.25, 1., dry);
  if (id == RIDGE_FAR) k *= .35; else if (id == RIDGE_NEAR) k *= .5; else if (id == CLIFF) k *= .85;
  // the horizon: one ruled stroke, lifted here and there
  float hz = band(.9, .2, abs(vUv.y - HORIZON) / uPx.y) * step(.40, vUv.x) * band(.36, .5, press.g) * .5;
  if (id == 0.) k = max(k, hz);
  float order = id == HERO ? .05 : id == COMPANION ? .35 : id == BOULDER ? .45 : id == CLIFF ? .5 : id >= STONES ? .62 : .78;
  // the far block was cut a little short of the near one, along stretches of its edge
  float gap = 0.;
  vec2 to = vec2(-1.3, -.7) * uPx * 1.5 * (.6 + 1.2 * press.r);
  float far = idAt(vUv);
  for (int i = 1; i < 4; i++) { vec2 q = vUv + to * float(i) * .5; float nid = idAt(q); if (nid >= CLIFF && nid != far && (far <= RIDGE_NEAR && vUv.y > HORIZON - .002)) gap += .4; }
  gap = sat(gap) * band(.43, .54, N(vUv * vec2(9., 11.) + .8).r) * .9;
  o = vec4(sat(k), order * .7 + .3 * sat((id == HERO ? (.76 - vUv.y) * 2.6 : vUv.x * 1.6) + (wob.r - .5) * .5), gap, 1.);
}
