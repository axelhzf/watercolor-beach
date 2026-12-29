// Shared by the main painting and by the small pass that feeds reflections.
// Everything here returns optical DENSITY: 0 is bare paper, washes add up.
uniform sampler2D uRocks, uCliff, uRidges, uNoise, uArrive;
uniform vec3 uLight, uSun, uMoon;
uniform float uTime, uSeed, uIntro, uNight, uWarm, uDrift;
const float H=.42;
vec4 N(vec2 p){ return texture(uNoise,p+uSeed*.137); }
float st(float x,float e,float w){ return smoothstep(e-w,e+w,x); }

// Amount of pigment a wash has laid here: a wet front runs through, a dark rim follows it, then it dries back.
// A thin first flood runs ahead, the loaded brush comes after.
float laid(float arrive,float start,float dur,float fringe){
  if(uIntro>200.) return 1.;
  float t=uIntro-(start+arrive*dur)+(fringe-.5)*.55, a=t+.95+(fringe-.5)*1.3;
  float body=smoothstep(0.,.07,t)*(1.+.75*exp(-max(t,0.)*7.)+.42*exp(-max(t,0.)*1.1)+.12*exp(-max(t,0.)*.3));
  float flood=smoothstep(0.,.08,a)*(.20+.26*exp(-max(a,0.)*6.));
  return max(body,flood);
}

vec3 sky(vec2 uv){
  float q=(uv.y-H)/(1.-H);
  vec4 a=N(vec2(uv.x*.3,uv.y*.42)), b=N(vec2(uv.x*.16+.3,uv.y*2.3));
  float wipe=(b.a-.5)*.075, qq=q+(a.a-.5)*.12+wipe;
  vec3 d=mix(HORIZON,LOW,st(qq,.12,.12));
  d=mix(d,MID,st(qq,.42,.27));
  // upper bokashi: a second block, wiped by hand, so its lower edge wanders
  float top=st(q+(a.r-.5)*.17+wipe*1.6,.88,.33);
  d=mix(d,TOP,top*(.93+.14*(a.b-.5)));
  // the wipe leaves some paper breathing through the lower sky
  d*=1.-.20*st(b.r*.6+a.a*.4,.56,.10)*(1.-smoothstep(.35,.8,q));
  // light around the sun and the moon is pigment left out
  vec2 g=(uv-uSun.xy)*vec2(1.5,1.35); d=mix(d,GLOW,uSun.z*exp(-dot(g,g)*26.)*.8);
  g=(uv-uMoon.xy)*vec2(1.5,1.); float mr=length(g); d=mix(d,LOW,uMoon.z*(exp(-mr*mr*52.)*.62+exp(-mr*mr*900.)*.0));
  return d;
}

// A few clouds, each placed by hand: a heavy bank on the left, a loose streak, wisps on the right.
const vec4 BANKS[4]=vec4[4](vec4(.185,.735,.30,.052),vec4(.505,.838,.13,.013),vec4(.905,.655,.17,.017),vec4(.70,.497,.23,.011));
float cloud(vec2 uv,float t){
  float f=-1.;
  for(int i=0;i<4;i++){
    vec4 b=BANKS[i]; float x=mod(uv.x+t*(1.+.25*float(i))-b.x+.8,1.6)-.8;
    vec2 e=vec2(x,uv.y-b.y-.018*sin(x*7.+float(i)*2.))/b.zw;
    f=max(f,.34*(1.-dot(e,e)));
  }
  float n=N(vec2(uv.x*.22+t+.31,uv.y*1.5)).r-.5, n2=N(vec2(uv.x*.75+t,uv.y*4.5)).r-.5;
  return f+n*1.15+n2*.42-.10;
}

vec3 withClouds(vec2 uv,vec3 d){
  float t=(uTime-137.)*.0005+uDrift*.4, c=cloud(uv,t), low=uWarm*falls(.62,.45,uSun.y)*step(.01,uSun.z);
  float up=cloud(uv+vec2(0.,mix(.020,-.016,low)),t);       // a low sun lights them from beneath
  float m=smoothstep(-.03,.20,c);
  // the light catches an edge here and there, never all along
  float catch_=smoothstep(.38,.66,N(vec2(uv.x*.55+.6,uv.y*.9)).a);
  float shade=1.-(1.-smoothstep(-.06,.20,up))*catch_;
  vec3 cd=mix(CLOUDLIT*.9+d*.1,mix(CLOUD,d,.38),shade);
  return mix(d,cd,m*.80);
}

const vec3 STARS[11]=vec3[11](vec3(.093,.862,.0021),vec3(.187,.774,.0016),vec3(.262,.925,.0024),vec3(.338,.861,.0015),vec3(.517,.913,.0017),
  vec3(.566,.806,.0023),vec3(.603,.944,.0015),vec3(.742,.853,.0026),vec3(.811,.921,.0017),vec3(.868,.801,.0018),vec3(.946,.894,.0022));
vec3 discs(vec2 uv,vec3 d){
  vec2 w=(N(uv*2.3).ra-.5)*.0035;
  vec2 p=(uv-uSun.xy)*vec2(1.5,1.)+w; float r=length(p), R=.0345;
  float m=1.-smoothstep(R-.0012,R+.0012,r);
  vec3 s=SUN*(1.+.35*smoothstep(R*.82,R,r))*(.72+.28*falls(.03,-.04,p.y));
  d=mix(d,s,m*uSun.z);
  p=(uv-uMoon.xy)*vec2(1.5,1.)+w; r=length(p); R=.027;
  m=1.-smoothstep(R-.0012,R+.0012,r);
  d=mix(d,vec3(.02,.03,.05)+.10*st(N(uv*3.1+.4).r,.55,.05)*vec3(.6,.4,.25),m*uMoon.z);
  if(uNight>0.) for(int i=0;i<11;i++){
    vec2 e=(uv-STARS[i].xy)*vec2(1.5,1.);
    d*=1.-uNight*.9*clamp(1.35-length(e)/STARS[i].z,0.,1.);
  }
  return d;
}

// Three tones from a carved face, their edges broken like a half-dry brush.
vec3 faces(vec2 uv,vec4 g,vec3 lit,vec3 mid,vec3 dark,float bias,float brush){
  vec3 n=normalize(vec3(g.yz,1.));
  float l=dot(n,uLight)+bias+brush;
  vec3 d=mix(dark,mid,st(l,.30,.045));
  d=mix(d,lit,st(l,.60,.05)*.85);
  // the deepest recesses take the block twice
  return d+dark*.26*(1.-st(l,.02,.05));
}
float pool(float sd){ return .30*exp(-abs(sd)*260.); }

// Rock and land above the water. m returns coverage of near things.
vec3 land(vec2 uv,vec3 d,out float m){
  vec4 a=texture(uArrive,uv);
  vec4 nz=N(vec2(uv.x*1.5,uv.y)*1.3), streak=N(vec2(uv.x*4.6,uv.y*.8));
  float mistN=N(vec2(uv.x*.5-uTime*.0016,uv.y*1.1)).r;
  // ---- far ridge, two blocks, no key line, feet lost in haze
  vec2 off=vec2(uDrift*.3,0);
  vec4 r=texture(uRidges,uv+off+vec2(.0007,.0009));
  float go=laid(a.g,14.5,4.5,nz.r);
  float haze=smoothstep(.415,.535,uv.y+(mistN-.5)*.09);
  float sea=smoothstep(H-.0008,H+.0008,uv.y);
  float mk=smoothstep(-.0003,.0014,r.x)*sea;
  float f=st(r.z*uLight.x*-.55+nz.r*.7,.42,.12);
  vec3 c=mix(FAR*1.08,FAR*.72,f)*(1.+pool(r.x))*(.9+.25*(nz.a-.5));
  d=mix(d,mix(d*.45+c*.22,c,.18+.82*haze),mk*min(go,1.))+c*max(go-1.,0.)*mk*.5;
  d*=mix(1.,.82,mk*(1.-min(go,1.)));
  mk=smoothstep(-.0003,.0014,r.y)*sea;
  f=st(r.w*uLight.x*-.5+nz.r*.7,.42,.1); haze=smoothstep(.41,.5,uv.y+(mistN-.5)*.08);
  c=mix(NEAR*1.1,NEAR*.74,f)*(1.+pool(r.y));
  d=mix(d,mix(d*.4+c*.3,c,.22+.78*haze),mk*min(go,1.))+c*max(go-1.,0.)*mk*.5;
  // ---- the cliff
  off=vec2(uDrift*.7,0);
  vec4 g=texture(uCliff,uv+off+vec2(-.0006,.0007));
  mk=smoothstep(-.0005,.0010,g.x); go=laid(a.g,17.,5.5,nz.r);
  float br=(streak.r-.5)*.30;
  c=faces(uv,g,CLIFFL,CLIFFM,CLIFFD,-.12-.10*uNight,br);
  float green=smoothstep(.42,.62,uv.y+(nz.a-.5)*.25)*.42; c=mix(c,MOSS*.95,green*(.4+.6*uWarm));
  c+=CLIFFD*.2*g.w; c*=1.+pool(g.x);
  haze=smoothstep(.355,.47,uv.y+(mistN-.5)*.1); c*=.66+.34*haze;
  d=mix(d*(1.-mk),c,mk*min(go,1.)*1.)+c*max(go-1.,0.)*mk;
  m=mk;
  // ---- rocks
  off=vec2(uDrift,0);
  g=texture(uRocks,uv+off+vec2(.0006,.0005));
  mk=smoothstep(-.0004,.0010,g.x);
  if(uv.x>.475&&uv.y>.3) mk*=smoothstep(.374,.380,uv.y); // the hero's feet stay under water
  go=laid(a.b,19.5,8.5,nz.r);
  br=(streak.r-.5)*.30+(nz.a-.5)*.13;
  float hero=st(uv.x,.49,.02);
  c=faces(uv,g,ROCKL,ROCKM,ROCKD,-.05-.09*uNight-.13*falls(.55,.44,uSun.y)*step(.01,uSun.z)-.12*falls(.47,.39,uv.y)*hero,br);
  float mossy=(1.-hero)*smoothstep(-.1,.7,g.z+(nz.a-.5)*.8); c=mix(c,MOSS,mossy*.32);
  c+=ROCKD*.34*g.w;
  c*=(1.+pool(g.x))*(.93+.2*(nz.a-.5));
  d=mix(d*(1.-mk),c,mk*min(go,1.))+c*max(go-1.,0.)*mk;
  m=max(m,mk);
  return d;
}
