// 1 below lo, 0 above hi (smoothstep with reversed edges is undefined in GLSL)
float falls(float hi,float lo,float x){ return 1.-smoothstep(lo,hi,x); }
float h11(float n){ return fract(sin(n*127.1+11.7)*43758.5453); }
vec2 h22(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
float h21(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
// gradient noise that tiles every `per` cells
float gn(vec2 p, vec2 per){
  vec2 i=floor(p), f=p-i, w=f*f*f*(f*(f*6.-15.)+10.);
  #define G(o) dot(h22(mod(i+o,per)+.37)*2.-1., f-o)
  return mix(mix(G(vec2(0,0)),G(vec2(1,0)),w.x),mix(G(vec2(0,1)),G(vec2(1,1)),w.x),w.y);
  #undef G
}
float fbm(vec2 p, vec2 per, int oct){
  float a=.5,s=0.; for(int i=0;i<oct;i++){ s+=a*gn(p,per); p*=2.; per*=2.; a*=.5; } return s;
}
// x: distance to cell border, y: nearest-site distance, zw: random of the cell
vec4 cells(vec2 p, vec2 per){
  vec2 n=floor(p), f=p-n, mg, mr; float md=8.; vec2 id=vec2(0);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g=vec2(i,j), o=h22(mod(n+g,per)+3.1)*.86+.07, r=g+o-f; float d=dot(r,r);
    if(d<md){ md=d; mr=r; mg=g; id=mod(n+g,per); } }
  float e=8.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
    vec2 g=mg+vec2(i,j), o=h22(mod(n+g,per)+3.1)*.86+.07, r=g+o-f;
    if(dot(mr-r,mr-r)>1e-5) e=min(e,dot(.5*(mr+r),normalize(r-mr))); }
  return vec4(e,sqrt(md),h22(id+7.7));
}
