uniform vec4 uPal[48]; // 24 recipes, two texels each: (indigo, prussian, salmon, gold), (grey, sumi, moss, violet)
struct Mix { vec4 a; vec4 b; };
Mix paint(int i) { return Mix(uPal[i * 2], uPal[i * 2 + 1]); }
Mix blend(Mix x, Mix y, float t) { return Mix(mix(x.a, y.a, t), mix(x.b, y.b, t)); }
Mix thin(Mix x, float t) { return Mix(x.a * t, x.b * t); }
Mix glaze(Mix x, Mix y) { return Mix(x.a + y.a, x.b + y.b); }
#define SKY_TOP 0
#define SKY_UPPER 1
#define SKY_MID 2
#define SKY_LOW 3
#define SKY_HORIZON 4
#define CLOUD 5
#define CLOUD_LIT 6
#define P_RIDGE_FAR 7
#define P_RIDGE_NEAR 8
#define ROCK 9
#define CLIFFS 12
#define SEA_DEEP 15
#define SEA_MID 16
#define SEA_LIGHT 17
#define PATH 18
#define SAND_WET 19
#define SAND_DRY 20
#define MOSS 21
#define FOAM_SHADE 22
#define P_DISC 23
