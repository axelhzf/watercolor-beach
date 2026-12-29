precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUv;

#define HORIZON 0.42
#define CAM_H 2.0
#define ASPECT 1.5

// material ids, also used as "plates": pigment never crosses from one to another unless flooded
#define SKY 0.
#define RIDGE_FAR 1.
#define RIDGE_NEAR 2.
#define CLIFF 3.
#define STONES 4.
#define SHALLOWS 5.
#define COMPANION 6.
#define HERO 7.
#define BOULDER 8.
#define DISC 9.
#define SEA 10.
#define SAND 11.

uniform sampler2D uNoise;    // tileable: r soft fbm, g another, b cell borders, a fine grain
uniform sampler2D uG;        // underdrawing: normal.xy, log depth, id
uniform float uTime;         // seconds of sea time
uniform float uIntro;        // seconds into the opening
uniform float uSeed;
uniform vec4 uDisc;          // sun or moon: u, v, radius, strength of its light
uniform vec3 uLight;         // direction towards the light, x right, y up, z towards us
uniform vec2 uDrift;

vec4 N(vec2 p) { return texture(uNoise, p); }
float fb(vec2 p) { return texture(uNoise, p).r; }
float sat(float x) { return clamp(x, 0., 1.); }
float band(float a, float b, float x) { return smoothstep(a, b, x); }

float idAt(vec2 uv) { return floor(texture(uG, uv).a * 16. + .5); }
float zAt(vec2 uv) { return exp(texture(uG, uv).b * 7.); }

// ---- the shore, in picture space: one S-curve from the cliff's foot to the lower right ----
float shoreV(float u) {
  float w = clamp((u - .18) / .82, 0., 1.2);
  return .335 - .235 * mix(w, w * w * (3. - 2. * w), .82) + max(.18 - u, 0.) * .30;
}
float tide(float t) { return sin(t * .27) * .62 + sin(t * .113 + 1.) * .38; }
// where the water's edge stands, as k: 0 on the horizon, 1 on the mean shoreline
float edgeK(float u, float t) {
  float z = CAM_H / (HORIZON - shoreV(u)), x = (u - .5) * ASPECT * z;
  float lobes = (fb(vec2(x * .021 + t * .0012, .13 + t * .0009)) - .5) * .50 + (fb(vec2(x * .075 - t * .002, .71)) - .5) * .13;
  return 1. + tide(t) * .055 + lobes;
}
float shoreK(vec2 uv) { return (HORIZON - uv.y) / (HORIZON - shoreV(uv.x)); }

// ---- the opening: when each plate's wet front reaches a point ----
float arrival(float id, vec2 uv) {
  vec4 n = N(uv * vec2(1.1, .8) + uSeed * .137), m = N(uv * 4.3 + uSeed * .31);
  float r = (n.r - .5) * 1.5 + (m.r - .5) * .42 + (n.g - .5) * .5;
  float a = 0., d = 1., o = 0.;
  if (id == SKY || id == DISC) { a = 7.; d = 8.5; o = (1. - (uv.y - HORIZON) / .58) * .78 + .22 * uv.x; }
  else if (id == RIDGE_FAR) { a = 14.; d = 3.; o = uv.x * 2.; }
  else if (id == RIDGE_NEAR) { a = 15.; d = 3.; o = uv.x * 2.6; }
  else if (id == CLIFF) { a = 16.5; d = 4.; o = (.72 - uv.y) * 2.4; }
  else if (id == HERO) { a = 19.5; d = 5.; o = (.76 - uv.y) * 2.6; }
  else if (id == COMPANION) { a = 22.5; d = 2.5; o = (.51 - uv.y) * 8.; }
  else if (id == STONES || id == SHALLOWS) { a = 22.; d = 2.5; o = uv.x * 2.; }
  else if (id == BOULDER) { a = 23.; d = 2.5; o = (.16 - uv.y) * 10.; }
  else if (id == SEA) { a = 24.; d = 6.; o = (HORIZON - uv.y) * 2.6 + .25 * uv.x; }
  else { a = 27.5; d = 6.5; o = (HORIZON - uv.y) * 2. + .2 * (1. - uv.x); }
  if (id >= CLIFF && id < DISC) r = r * .45 + (N(uv * 9. + .3).r - .5) * 1.5 + (N(uv * 27.).g - .5) * .55; // small washes, small ragged fronts
  return a + d * clamp(o + r * .42, 0., 1.3);
}
