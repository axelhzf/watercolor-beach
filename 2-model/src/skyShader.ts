import { head } from './glslCommon'
import { paletteDefines } from './palette'

/** Sky and far ridge as absorbance, printed straight onto the paper. Alpha: 1 where the ridge is. v from HZ to 1. */
export const skyFrag = head + paletteDefines + /* glsl */ `
out vec4 o; uniform sampler2D tNoise, tFarTone, tFarLine; uniform vec2 uRes; uniform float uTime, uOver;
uniform vec4 uSun;   // u, v, radius, ink
uniform vec4 uMoon;  // u, v, radius, amount
uniform float uStars, uLightMix, uMistAmt; uniform vec3 uReveal; // sky, ridge, (line)
float N(vec2 p){ return texture(tNoise,p).r; } float N2(vec2 p){ return texture(tNoise,p).g; }

// One woodblock cloud: flat ragged keel, lobed crown. Returns coverage and height inside it.
vec2 cloud(vec2 q, vec2 c, float len, float h, float s, float soft){
  float x=(q.x-c.x)/len; if(abs(x)>1.25) return vec2(0);
  float e=pow(max(0.,1.-x*x*.8),1.1);
  float lobes=.42+.95*pow(abs(N(vec2(x*.16+s*.37,s*.71))),1.3)+.30*(N2(vec2(x*.52+s,s*.3))-.5)+.10*(N(vec2(x*1.9+s,.4))-.5);
  float top=h*e*lobes - h*.10*ss(.8,1.2,abs(x)), bot=-h*.20*e*(.5+1.1*N(vec2(x*.35+s*1.7,.9)));
  float y=q.y-c.y; float tatter=(N2(vec2(q.x*1.3+s,q.y*9.))-.5)*h*.16*(1.+2.*x*x);
  float a=ss(0.,soft,top-y+tatter)*ss(0.,soft*1.4,y-bot+tatter)*ss(1.2,.72,abs(x)+ (N(vec2(q.y*7.,s))-.5)*.35);
  return vec2(a, sat((y-bot)/max(1e-4,top-bot))); }

void main(){
  vec2 q=vec2(gl_FragCoord.x/uRes.x, HZ+gl_FragCoord.y/uRes.y*(1.-HZ));
  vec2 p=vec2(q.x*ASPECT,q.y);
  // bokashi: each band wiped by hand, so its edge wanders and carries faint horizontal baren tracks
  float w=(N(vec2(p.x*.10+.2,.31))-.5)*.10 + (N2(vec2(p.x*.05,q.y*3.2))-.5)*.030;
  float v=q.y+w*ss(.42,.7,q.y);
  vec3 A=P_sky4; 
  A=mix(A,P_sky3,ss(.425,.56,v)); A=mix(A,P_sky2,ss(.54,.72,v)); A=mix(A,P_sky1,ss(.70,.88,v));
  A=mix(A,P_sky0,ss(.865,.985,v+(N(vec2(p.x*.16+.7,.6))-.5)*.05));
  // glow around the light, wiped, not airbrushed
  float ds=length((p-vec2(uSun.x*ASPECT,uSun.y))*vec2(.62,1.)); A*=1.-.42*uSun.w*exp(-ds*ds*22.);
  float dm=length(p-vec2(uMoon.x*ASPECT,uMoon.y)); A*=1.-uMoon.w*(.40*exp(-dm*dm*60.)+.12*exp(-dm*dm*9.));
  // stars are pin-pricks of bare paper
  if(uStars>0.){ vec2 g=p*13.; vec2 i=floor(g); vec4 r=texelFetch(tNoise,ivec2(mod(i*vec2(37.,61.)+vec2(11.,83.),512.)),0);
    float k=fract(r.a*91.7+r.r*37.); if(k>.83&&q.y>.60){ vec2 c=i+.2+.6*fract(r.rg*57.); float rr=.028+.05*fract(k*77.); 
      A*=1.-uStars*ss(rr,rr*.45,length(g-c))*ss(.60,.75,q.y)*.9; } }

  float T=.075*sin(uTime*.0056); float soft=.0022;
  // high soft bank, then long flat streaks near the horizon
  vec2 c; 
  c=cloud(q,vec2(.250+T*.6,.792),.235,.078,11.3,.0045); A=mix(A,mix(P_cloudLit,mix(P_cloudShade,A,.35),ss(.90,.12,c.y+(N(p*.9)-.5)*.5)),c.x*.72);
  c=cloud(q,vec2(.375+T*.7,.768),.130,.030,14.6,.0040); A=mix(A,mix(P_cloudLit,mix(P_cloudShade,A,.30),ss(.85,.25,c.y)),c.x*.60);
  c=cloud(q,vec2(.865+T*.5,.872),.170,.060,7.7,soft); A=mix(A,mix(P_cloudLit,mix(P_cloudShade,A,.4),ss(.95,.2,c.y+(N(p*.9+.4)-.5)*.5)),c.x*.72);
  c=cloud(q,vec2(.055+T*.7,.715),.170,.044,5.4,soft); A=mix(A,mix(P_cloudLit,P_cloudShade,ss(.10,.60,c.y)),c.x*.75);
  c=cloud(q,vec2(.400+T,.640),.140,.020,1.9,soft); A=mix(A,mix(P_cloudLit,P_cloudShade,ss(.05,.7,c.y)),c.x*.70);
  c=cloud(q,vec2(.850+T,.668),.190,.026,2.6,soft); A=mix(A,mix(P_cloudLit,P_cloudShade,ss(.05,.7,c.y)),c.x*.66);
  c=cloud(q,vec2(.930+T,.590),.160,.016,9.3,soft); A=mix(A,mix(P_cloudLit,P_cloudShade,ss(.05,.8,c.y)),c.x*.60);

  // sun disc, a block of its own
  float sd=length(p-vec2(uSun.x*ASPECT,uSun.y))+ (N(p*3.)-.5)*.0016;
  A=mix(A,P_sun*mix(.72,1.08,ss(uSun.y+uSun.z,uSun.y-uSun.z,q.y)),uSun.w*ss(uSun.z+.0011,uSun.z-.0011,sd));
  float md=dm+(N(p*3.)-.5)*.0014; A=mix(A,vec3(.02,.035,.075)+.05*ss(.55,.40,N(p*3.+.2)),uMoon.w*ss(uMoon.z+.0011,uMoon.z-.0011,md));
  c=cloud(q,vec2(.545+T,.520),.120,.0125,4.2,soft); A=mix(A,mix(P_cloudLit,P_cloudShade,ss(.0,.7,c.y)),c.x*.78);
  c=cloud(q,vec2(.430+T,.487),.090,.0085,6.1,soft); A=mix(A,mix(P_cloudLit,P_cloudShade,ss(.0,.7,c.y)),c.x*.78);
  A*=uReveal.x;

  // far ridges: two flat blocks, a lighter plane cut into each, fading into sea mist
  vec2 fu=vec2((q.x+uOver)/(1.+2.*uOver),q.y);
  vec4 f=texture(tFarTone,fu); vec4 fl=texture(tFarLine,fu);
  float lit=mix(f.r,f.g,uLightMix);
  float e=(N(p*2.6)-.5)*.10;
  float a1=ss(.36,.41,lit+e), a2=ss(.60,.66,lit+e);
  vec3 R=P_ridgeShade*1.06; R=mix(R,mix(P_ridgeShade,P_ridgeLit,.62),a1); R=mix(R,P_ridgeLit*.94,a2);
  R*=.86+.20*ss(.44,.56,q.y);                                   // pigment pools towards the crest
  float mist=ss(.500+(N(vec2(p.x*.45-uTime*.0012,.2))-.5)*.085,.424,q.y);
  R=mix(R,P_sky4*.75+P_cloudLit*.15,mist*.72*uMistAmt);
  A=mix(A,R*uReveal.y,f.a*max(uReveal.y,step(.999,uReveal.x)));
  o=vec4(A,f.a);
}`
