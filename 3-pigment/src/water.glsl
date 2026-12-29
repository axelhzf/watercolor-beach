// The moving water, drawn once for the washes (low resolution) and once for the knife (full resolution).
struct Water {
  float sea;     // 1 on water, 0 on sand
  float k;       // 0 horizon .. 1 mean shoreline
  float edge;    // k of the water's edge now
  float foam;    // paper left bare
  float shade;   // blue tint inside foam
  float ink;     // drawn lines
  float face;    // darkness of a rising wave
  float wet;     // how wet the sand is
  float path;    // broken light of sun or moon
  float beach;   // distance above the wet mirror, in picture heights
  float mark;    // lines left by older tides
};
Water water(vec2 uv, float t) {
  Water w;
  float q = max(HORIZON - uv.y, 1e-4), z = CAM_H / q, x = (uv.x - .5) * ASPECT * z, lz = log(z);
  float sv = shoreV(uv.x), qs = HORIZON - sv;
  w.k = q / qs; w.edge = edgeK(uv.x, t);
  w.foam = w.shade = w.ink = w.face = w.path = 0.;
  float d = w.edge - w.k; // > 0 on the water
  w.sea = step(0., d);
  float zs = CAM_H / qs, xs = (uv.x - .5) * ASPECT * zs; // position along the shore
  vec4 lace = N(vec2(x * .085, z * .085 * 2.2) + vec2(t * .0015, 0.)), lace2 = N(vec2(x * .22, z * .5) + .4);
  float veins = 1. - band(.02, .20, lace.b + (lace2.r - .5) * .22);

  // --- the tide line: a bright rim, lace behind it ---
  float rimW = max(.0022 / qs, .008) + .030 * band(.35, .75, fb(vec2(xs * .06 + t * .003, .37)));
  float rim = band(0., .004, d) * band(rimW, rimW * .45, d);
  float trail = band(.0, .01, d) * band(.24, .02, d) * veins * band(.40, .62, fb(vec2(xs * .035, w.k * .7 + t * .004)));
  w.foam = max(rim, trail * .9);
  w.ink = band(-.009, -.003, d) * band(.003, -.001, d) * band(.50, .62, lace2.g) * .45;

  // --- breakers ---
  for (int i = 0; i < 4; i++) {
    float fi = float(i), ph = t * .0105 + fi * .25 + .06 * sin(fi * 5.), p = fract(ph), gen = floor(ph) * 3. + fi * 13.;
    float kb = .09 + .78 * pow(p, 1.25);
    float bend = (fb(vec2(uv.x * .50 + gen * .31, gen * .17)) - .5) * .34 + (fb(vec2(uv.x * 1.9 + gen * .13, .5 + t * .002)) - .5) * .10;
    float kc = kb * (1. + bend);
    float env = band(.0, .08, p) * band(1., .84, p);
    float run = fb(vec2(uv.x * .80 - gen * .27, gen * .39 + t * .0012)) + (fb(vec2(uv.x * 3.1 + gen, .2)) - .5) * .30;
    float live = band(.38, .54, run) * env;            // the line breaks in stretches
    float tall = .45 + .9 * fb(vec2(uv.x * 1.4 + gen * .7, .63 + t * .003)); // and is never one thickness
    float W = kb * .165 * (.25 + .75 * live) * tall;
    float e = (w.k - kc) / W;                           // -1..0 across the foam, > 0 in front of it
    float px = .00082 / (W * qs);                       // one printed pixel, in e
    vec2 fp = vec2(uv.x * 4.2 / (.32 + kb), e * .16 + gen * .1);
    float lumps = N(fp + vec2(t * .004, -t * .006)).b;
    float scallop = (N(vec2(uv.x * 6.5 / (.3 + kb), gen * .1 + t * .006)).r - .5) * 1.0 + lumps * .28 - .10;
    float f = e - scallop * live;
    float crown = N(fp * vec2(1.7, 1.3) + .3 + t * .003).r;
    float body = band(px, -px, f) * band(-.62 - px, -.62 + px, e + (crown - .5) * 1.5 + lumps * .30) * band(.10, .16, live);
    // spent foam drags behind as torn lace
    float drag = band(-2.6, -.5, e) * step(e, -.3) * band(.20, .06, lace.b + (lace2.g - .5) * .3) * band(.2, .8, live) * band(.42, .60, lace.r + p * .12);
    w.foam = max(w.foam, max(body, drag * .85));
    // hollows inside the foam, drawn in thin blue
    float hollow = band(.44, .52, crown) * band(-.75, -.45, e) * band(.0, -.12, f) + band(.16, .06, lumps) * .5;
    w.shade = max(w.shade, body * sat(hollow));
    float lip = band(-1.2 * px, .0, f) * band(2.6 * px, 1.2 * px, f);
    w.ink = max(w.ink, lip * band(.10, .5, live) * band(.40, .52, fb(vec2(uv.x * 2.7 + gen * .4, .15)) + p * .06));
    // the wave's own dark face, in front of the falling water
    w.face = max(w.face, env * band(1.5, .1, e) * band(-1.1, .2, e) * band(.30, .5, run));
    // a crest still travelling: one stroke
    w.ink = max(w.ink, band(1.7 * px, .4 * px, abs(e + (lace2.r - .5) * .25)) * band(.3, .05, live) * env * band(.44, .56, fb(vec2(uv.x * 2.9 + gen * .7, .8))) * .7);
  }
  // surge round the feet of the two rocks
  for (int i = 0; i < 2; i++) {
    float du = (uv.x - (i == 0 ? .635 : .865)) / (i == 0 ? .150 : .068), y = uv.y - .3985 + .004 * sin(uv.x * 60. + t * .5);
    vec4 s1 = N(vec2(uv.x * 3.1 + t * .003, uv.y * 7. - t * .004));
    float surge = band(-.011 * (.35 + s1.r) - .001, -.006 * s1.r, y + (s1.g - .5) * .012) * band(.004, .001, y) * band(1.05, .8, abs(du) + (s1.r - .5) * .5) * band(.42, .54, s1.g + .06 * sin(t * .4 + uv.x * 14.));
    w.foam = max(w.foam, surge); w.shade = max(w.shade, surge * band(.5, .58, s1.r) * .8);
  }
  // foam left lying on the shallows
  float lying = band(.17, .05, lace.b + (lace2.r - .5) * .25) * band(.50, .62, fb(vec2(xs * .03 + t * .002, w.k * 1.1 - t * .003))) * band(.45, .75, w.k);
  w.foam = max(w.foam, lying * .8);
  w.foam *= w.sea; w.face *= w.sea;

  // --- open water: single brush strokes in rows, long, swelling in the middle and tapering out ---
  float row0 = floor(log(q + .014) * 8.5 - t * .006), strokes = 0.;
  for (int j = -1; j < 2; j++) {
    float row = row0 + float(j), qc = exp((row + .5 + t * .006) / 8.5) - .014;
    float per = .085 + .62 * qc, X = uv.x / per + fract(sin(row * 12.9) * 43.7) * 7. + t * .0022;
    float cell = floor(X); vec2 h = fract(sin(vec2(dot(vec2(cell, row), vec2(12.99, 78.23)), dot(vec2(cell, row), vec2(39.35, 11.14)))) * 4375.85);
    float half_ = .20 + .28 * h.y, l = (X - cell - .5) / half_;
    float y = q - qc - (h.y - .5) * qc * .10 - (fb(vec2(uv.x * 2.6, row * .13)) - .5) * (.004 + .05 * qc) + l * l * qc * .02;
    float th = (.0007 + .0052 * qc) * (.6 + .8 * h.x) * (1. - l * l);
    strokes = max(strokes, sat((th - abs(y)) / .0013 + .35) * step(abs(l), 1.) * band(1., .75, abs(l)) * step(.50, h.x));
  }
  w.ink = max(w.ink, strokes * band(.012, .03, q) * band(.02, .16, d - .06) * .62 * (1. - w.foam));

  // --- light broken on the sea, under the sun or moon ---
  float spread = .010 + q * .33;
  float px = abs(uv.x - uDisc.x) / spread;
  float dash = N(vec2(uv.x * 1.5 + t * .004, lz * 2.6 - t * .0035)).r * .62 + N(vec2(uv.x * 4.2 - t * .006, lz * 6.1 + t * .005)).g * .38;
  w.path = band(.405 + px * .13, .445 + px * .13, dash) * band(1.35, .5, px) * uDisc.w * w.sea * (1. - w.face * .7);

  // --- sand remembers the water: wet where the edge has been in the last seconds ---
  float wet = 0.;
  for (int i = 1; i < 7; i++) { float back = float(i) * 2.6; wet = max(wet, band(-.03, .03, edgeK(uv.x, t - back) - w.k) * exp(-back * .035)); }
  // the beach is flat: a mirror of water lingers to the right, its border drawn by the last big wave
  float along = uv.x * 1.2 - uv.y * .9;
  w.beach = .300 - .50 * uv.x - .22 * uv.x * uv.x - uv.y + (fb(vec2(along * .9, .27)) - .5) * .10 + (fb(vec2(along * 3.1, .61)) - .5) * .022 - tide(t - 5.) * .010;
  w.wet = max(wet * .9, band(.006, -.010, w.beach));
  w.mark = 0.;
  for (int i = 0; i < 2; i++) {
    float o = w.beach - .040 - .062 * float(i) + (fb(vec2(along * 1.7 + float(i) * .4, .45)) - .5) * .05;
    w.mark = max(w.mark, band(.0022, .0007, abs(o)) * band(.44, .58, fb(vec2(along * 2.3, .1 + float(i) * .3))));
  }
  vec2 pool = (uv - vec2(.222, .078)) / vec2(.088, .019);
  w.wet = max(w.wet, band(1.05, .92, length(pool) + (lace2.r - .5) * .5));
  return w;
}
