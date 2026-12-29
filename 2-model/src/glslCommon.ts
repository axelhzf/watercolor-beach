export const vert = /* glsl */ `precision highp float; in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }`

export const head = /* glsl */ `precision highp float; precision highp sampler2D;
#define ASPECT 1.5
#define HZ .42
#define EYE 1.6
float sat(float x){ return clamp(x, 0., 1.); }
float ss(float a, float b, float x){ return smoothstep(a, b, x); }
`

/** Tiling noise: r soft fbm, g second fbm, b cell edges (0 on the joint), a fine grain. All about 0..1. */
export const noiseFrag = head + /* glsl */ `
out vec4 o; uniform float uSeed; uniform float uSize;
vec3 h3(vec2 p){ uvec2 q = uvec2(ivec2(p) + 4096); uint n = q.x*1597334677u ^ q.y*3812015801u ^ uint(uSeed)*2654435761u;
  n = (n ^ (n>>15))*2246822519u; n ^= n>>13; uvec3 k = n*uvec3(1597334677u,3812015801u,2798796415u); return vec3(k>>8)/16777215.; }
float grad(vec2 p, float per, float s){ vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.); float r[4];
  for(int k=0;k<4;k++){ vec2 e=vec2(k&1,k>>1); vec2 g=normalize(h3(mod(i+e,per)+s*57.).xy-.5+1e-4); r[k]=dot(g,f-e); }
  return mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y); }
float fbm(vec2 p, float per, float s, int n){ float a=.5, v=0.; for(int i=0;i<n;i++){ v+=a*grad(p,per,s+float(i)); p*=2.; per*=2.; a*=.5; } return v; }
float cells(vec2 p, float per){ vec2 i=floor(p), f=fract(p); float a=9., b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 e=vec2(x,y);
  float d=length(e+h3(mod(i+e,per)+311.).xy-f); if(d<a){ b=a; a=d; } else b=min(b,d); } return b-a; }
void main(){ vec2 u=gl_FragCoord.xy/uSize;
  o=vec4(.5+fbm(u*8.,8.,1.,5)*1.15, .5+fbm(u*8.,8.,21.,5)*1.15, cells(u*24.,24.), .5+fbm(u*64.,64.,41.,3)*1.2); }`
