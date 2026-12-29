// Watercolour after Curtis et al. 1997, on one grid: every cell pushes out only what it holds, so pigment is conserved.
precision highp float;
precision highp sampler2D;
in vec2 vUv;
uniform sampler2D uW;      // velocity.xy, water, dampness of the paper
uniform sampler2D uM;      // plate id / 16, water wanted, flow
uniform sampler2D uPaper;  // height of the paper in r
uniform vec2 uTexel;
const ivec2 DIR[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
const float FLOOD = .85;   // only clear water dropped by hand gets this deep: then plates run together
ivec2 lim() { return textureSize(uW, 0) - 1; }
bool inside(ivec2 p) { return all(greaterThanEqual(p, ivec2(0))) && all(lessThanEqual(p, lim())); }
