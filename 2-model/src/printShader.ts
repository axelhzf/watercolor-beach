import { head } from './glslCommon'
import { paletteDefines } from './palette'

/** The print: every block is laid as ink (absorbance) on washi, back to front, then the key block. */
export const printFrag = head + paletteDefines + /* glsl */ `
out vec4 o;
uniform sampler2D tNoise, tPaper, tSky, tTone, tLine, tMirror, tTitle, tWater, tSeal;
uniform vec2 uRes; uniform vec4 uRect; uniform vec3 uPaper;
uniform float uTime, uDrift, uOver, uLightMix, uPx;    // uPx: one design pixel in v units
uniform vec4 uTide;                                    // offset now, trail reach, seconds since crest 0..1, amplitude
uniform vec4 uWave[5];                                 // s, strength, index, age 0..1
uniform vec4 uPath[2];                                 // u, strength, width, spread of the sun and moon paths
uniform vec4 uBird[5];                                 // u, v, size, flap
uniform float uBank[5];
uniform float uIntro; uniform vec4 uSealRect, uTitleRect;
uniform float uMistAmt; uniform vec3 uLens, uLooks;

float N(vec2 p){ return texture(tNoise,p).r; } float N2(vec2 p){ return texture(tNoise,p).g; }
float N3(vec2 p){ return texture(tNoise,p).a; } float Cell(vec2 p){ return texture(tNoise,p).b; }

// ------------------------------------------------------------------ opening
// Every layer has an arrival map; colour creeps along it with a wet, crinkled edge.
float gEdge, gDamp;
float arrive(float t0,float t1,float f,vec2 p){
  float a=(uIntro-t0)/(t1-t0); if(a>=1.35) return 1.; if(a<=0.) return 0.;
  float fr=f*.86+.34*(N(p*.55+t0)-.30)+.16*(N2(p*1.9)-.5)+.06*(N3(p*2.2)-.5);
  float d=a*1.28-fr; float on=ss(0.,.014,d); gDamp=max(gDamp,ss(-.17,-.005,d+.03*(N3(p*4.)-.5))*(1.-on));
  gEdge+=on*exp(-d*26.)*.55*ss(1.35,1.,a);                       // pigment carried to the rim
  return on*mix(.55,1.,ss(0.,.28,d)); }

// ------------------------------------------------------------------ shoreline
float tideV(float u){ return .352-.110*ss(.07,.37,u)-.142*pow(max(u-.28,0.)/.72,1.25); }
float frontG(float u,float off){                                  // how far below the horizon the swash reaches
  float g=HZ-tideV(u);
  float sc=.030*(N(vec2(u*.42+uTime*.0011,.13))-.5)+.016*(N2(vec2(u*1.35,.4+uTime*.0009))-.5)+.005*(N(vec2(u*4.6,.77))-.5);
  return g*(1.+off*uTide.w)+sc*(.35+g*2.6); }
float warpInv(vec2 q){ if(q.y<.27&&q.x<.34) return .20; return mix(.036,.0205,ss(.20,.30,q.x)); }

vec3 skyAt(vec2 q){ return texture(tSky,vec2(q.x,(clamp(q.y,HZ+.001,.999)-HZ)/(1.-HZ))).rgb; }
// Row of round heads parted by sharp valleys: how foam is cut in wood. About 0..1.
float heads(float x,float s){ float i=floor(x),m=0.; for(float k=-1.;k<=1.;k++){ vec4 r=texelFetch(tNoise,ivec2(mod((i+k)*17.+s*31.,512.),mod((i+k)*7.+s*13.,512.)),0);
  float a=fract(r.a*57.3),b=fract(r.r*91.7); float R=.34+.30*a; float d=x-(i+k+.25+.5*b); m=max(m,R*R-d*d); } return sqrt(m)/.62; }
float ln(float x){ return log(max(x,1e-4)); }

float dashes(vec2 q,float g,float fx,float fy,float seed){       // horizontal cut marks that shrink with distance
  float l=ln(g+.012); return N(vec2((q.x-.5)*fx/(.35+g*1.5)+seed+uTime*.004, l*fy+seed*.7-uTime*.006)); }

vec3 rockInk(float tone,float id,vec2 q,vec2 pp,out float lvl){
  float br=(N(pp*2.1)-.5)*.05+(N3(pp*2.6)-.5)*.07;               // hand-cut block edges
  float x=tone+br-.085*uLightMix;
  vec3 L=mix(P_rockLit,P_cliffLit,id),M=mix(P_rockMid,P_cliffMid,id),D=mix(P_rockDark,P_cliffDark,id);
  float a=ss(.305,.320,x), b=ss(.560,.578,x), c=ss(.150,.168,x);
  vec3 ink=D*1.10; ink=mix(ink,mix(D,M,.42),c); ink=mix(ink,M,a); ink=mix(ink,L,b);
  // pigment gathers just inside the shadow blocks
  ink*=1.+.16*ss(.045,.0,abs(x-.292))+.10*ss(.03,.0,abs(x-.55));
  lvl=a+b; return ink; }

// ------------------------------------------------------------------ sea and sand
vec4 gReflect;                                                    // wet-sand mirror
vec3 mirrorRock(vec2 q,float g,vec3 under,float strength,float brk){
  vec2 m=vec2((q.x+uOver)/(1.+2.*uOver),q.y); float c=0.,t=0.;
  float jx=(1.-.4*uLightMix)*(N(vec2(q.x*.8+3.,ln(g)*3.4-uTime*.004))-.5)*.052*(.25+g*2.2)+(N2(vec2(q.x*1.2+1.,ln(g)*11.+uTime*.007))-.5)*.036*(.4+g*2.);
  for(int i=0;i<6;i++){ float k=(float(i)-2.)/6.; vec2 s=m+vec2(jx*(1.+k*.5),k*.030*(.3+g*2.)); vec4 r=texture(tMirror,s); c+=r.a; t+=mix(r.r,r.g,uLightMix)*r.a; }
  t/=max(c,.001); c/=6.;
  float cut=ss(brk-.05,brk+.05,N(vec2(q.x*1.1+7.,ln(g)*7.+uTime*.005))+ (N3(vec2(q.x*.6,q.y*9.))-.5)*.25);
  c=ss(.12,.80,c)*cut*strength;
  vec3 ink=mix(P_rockDark*.92,P_rockMid*.95,ss(.22,.36,t));
  return mix(under,ink,c); }

vec3 water(vec2 q,vec2 pp,out float lineOut){
  lineOut=0.;
  float g=max(HZ-q.y,.0004), off=uTide.x;
  float F=frontG(q.x,off); float s=g/F;                           // 0 horizon, 1 edge of the swash
  float reach=max(frontG(q.x,uTide.y),F);
  float l=ln(g+.012);
  float grain=(N3(pp*1.7)-.5);

  // ---- wet sand below the swash
  vec3 col; float foam=0.; float foamShade=0.;
  float dryLine=q.y-(.285-.44*q.x-.13*q.x*q.x)+(N(vec2(q.x*.9,q.y*1.2+.3))-.5)*.10+(N2(q*vec2(5.,2.))-.5)*.018;
  float wet=ss(-.045,.060,dryLine+uTide.y*.012);
  float rip=(N(vec2(q.x*2.2+l*.3,l*8.))-.5)*.030*ss(.12,.42,g)+(N2(vec2(q.x*5.,l*21.))-.5)*.010;
  vec3 mir=skyAt(vec2(q.x+rip*.6,2.*HZ-q.y+rip*1.6));
  mir=mix(mir,skyAt(vec2(q.x,2.*HZ-q.y+.05)),.4);
  vec3 sand=mir*.80+P_sandWet*.52;
  sand*=mix(1.,.80,ss(reach*1.01,reach*.965,g));                  // just uncovered: a brighter film that dries away
  sand*=1.+.12*ss(.02,.0,abs(g-reach)*.9)*1.;
  // ripple marks, darker furrows cut horizontally
  float fur=N(vec2(q.x*1.9+q.y*1.2,l*17.)); sand*=1.+.20*ss(.57,.63,fur)*ss(.16,.40,g)-.13*ss(.40,.34,fur)*ss(.16,.36,g);
  sand*=1.-.24*uLightMix; sand=mirrorRock(q,g,sand,mix(.80,.96,uLightMix),mix(.36,.25,uLightMix));
  vec3 dry=P_sandDry*(1.+.20*ss(.25,.0,q.y)+.16*(N(vec2(q.x*.7,q.y*2.6))-.5)*2.);
  dry*=1.+.14*ss(.60,.64,N(vec2(q.x*1.1,q.y*8.+q.x*1.3)))-.09*ss(.40,.34,N2(vec2(q.x*.9,q.y*7.+q.x)));
  float stip=N3(pp*4.3); dry*=1.-.30*ss(.70,.76,stip)+.25*ss(.27,.21,stip);
  { vec2 gp=vec2((q.x-.5)*ASPECT/g,1.6/g)*5.2; vec2 gi=floor(gp); vec4 r=texelFetch(tNoise,ivec2(mod(gi*vec2(29.,53.)+vec2(7.,3.),512.)),0); float k=fract(r.a*173.3+r.g*61.);
    vec2 pd=(gp-gi-.3-.4*fract(r.rb*83.))*vec2(1.,.8); float pr=.05+.13*fract(k*47.); float pe=k>.80?1.:0.; float dd=length(pd)+(r.r-.5)*.02;
    dry=mix(dry,P_rockDark*.9,pe*ss(pr,pr*.7,dd)*.8); dry*=1.+.35*pe*ss(pr*1.7,pr*.8,length(pd+vec2(-.07,.05)))*(1.-ss(pr,pr*.7,dd)); }
  sand=mix(dry,sand,wet);
  // pool around the foreground boulder
  vec2 pc=(q-vec2(.232+uDrift*.2,.0905))*vec2(1.5,3.6)/.125; float pr=length(pc)+(N(q*vec2(2.4,6.))-.5)*.55;
  float pool=ss(1.,.93,pr)*(1.-wet);
  vec3 pk=mix(skyAt(vec2(q.x,.74)),P_sandDry,.22)*.9; pk=mirrorRock(q,g,pk,.95,.05);
  sand=mix(sand,pk,pool); sand*=1.+.22*ss(.10,.0,abs(pr-1.))*(1.-wet);
  col=sand;

  // ---- sea
  if(s<1.02){
    vec3 far=mix(P_seaDeep,P_seaMid,.18), sea=mix(far,P_seaMid,ss(.0,.42,s)); 
    sea=mix(sea,P_seaPale*.75+P_seaMid*.25,ss(.30,.95,s)*.72);
    sea*=1.+.16*ss(.012,.0,g);                                    // the horizon is one firm pull of the brush
    // carved wave marks, two blocks
    float d1=dashes(q,g,.62,1.9,.0), d2=dashes(q,g,1.5,3.6,.37);
    float md=ss(.0,.03,g)*ss(1.,.62,s);
    sea=mix(sea,P_seaDeep,(.55*ss(.535,.555,d1)+.40*ss(.585,.605,d2))*mix(.55,1.,md)*ss(1.,.72,s));
    sea=mix(sea,P_seaPale*.7,.62*ss(.405,.385,d1)*ss(.004,.03,g)+.35*ss(.37,.35,d2));
    // swash film mirrors the sky like the sand does
    float film=ss(.70,.90,s+(d1-.5)*.25); vec3 fm=mir*.72+P_seaPale*.22+P_sandWet*.16; fm=mix(fm,P_seaMid*.8,.35*ss(.54,.56,d1));
    sea=mix(sea,fm,film*.92);
    sea=mirrorRock(q,g,sea,mix(.74,.60,film)+.22*uLightMix,mix(.44,.42,film)-.07*uLightMix);
    // light path: bare paper dashes
    for(int i=0;i<2;i++){ vec4 L=uPath[i]; if(L.y<=0.) continue; float w=L.z+L.w*g; float x=(q.x-L.x)/w;
      float lg=ln(g+.0022); float n=N(vec2((q.x-L.x)*.9/(.30+g*1.5)+.61+float(i)*.2+uTime*.003,lg*3.1-uTime*.006))+(N2(vec2((q.x-L.x)*2.1/(.30+g)+.13,lg*8.7+uTime*.009))-.5)*.6; float k=.63-.20*exp(-x*x*1.3)*ss(1.6,.5,abs(x)); if(i==1){ k+=.17*ss(.045,.0,g); n+=(N(vec2(q.x*7.+.3,lg*13.))-.5)*.35*ss(.06,.0,g); }
      sea=mix(sea,P_glitter*(.5+.6*ss(.03,.0,g)),L.y*ss(k-.012,k+.012,1.-n)*ss(2.1,1.3,abs(x))); }

    // foam lace left behind the breakers
    float lace=0., la=0.;
    vec2 lp=vec2((q.x-.5)*.9/(.16+g)+uTime*.0025, 1.15/(.13+g)*.42); 
    float ce=Cell(lp*.52+ (vec2(N(lp*.21),N2(lp*.21))-.5)*.32); float web=ss(.20,.05,ce);
    float ph=N(lp*.13+.2);
    // breakers, far to near
    for(int i=0;i<5;i++){ vec4 W=uWave[i]; float k=W.z; float env0=N(vec2(q.x*.23+k*.317,k*.171+uTime*.0006));
      float wob=(N(vec2(q.x*.36+k*.41,k*.77+uTime*.0004))-.5)*.20+(N2(vec2(q.x*1.5+k*.3,.3+k*.17))-.5)*.045;
      float sk=W.x*(1.+wob)+(.55-q.x)*.05*W.x; float dv=(s-sk)*F;  // + nearer the viewer than the toe
      float H=(.0060+.066*W.x*F/.23)*W.y*(.55+.9*ss(.35,.70,N2(vec2(q.x*.55+k*.23,.7)))); if(H<.0004) continue;
      float env=ss(.36,.56,env0+(.5-W.w)*.05+.10*W.y);
      float sx=q.x/(.20+W.x*.85), tt=uTime*.006;
      float roll=N(vec2(sx*.8+k*.7,.2+tt*.5)); float jig=(N(vec2(sx*3.,tt*3.+k*.1))-.5)*.5;
      float puff=heads(sx*10.+k*3.+jig,k), puff2=heads(sx*29.+k*5.-jig+tt*4.,k+3.), puff3=heads(sx*71.+k*2.+jig*2.,k+7.);
      float crest=.08+.46*roll+.56*puff*(.25+roll)+.27*puff2*(.5+.5*puff)+.10*puff3;
      float Hc=H*crest*env; dv+=(N2(vec2(sx*4.1+k,.15+tt))-.5)*H*.30*env; float y=-dv/max(Hc,1e-4);
      // smooth swell face before and between the broken parts
      float fa=(dv+H*.30)/(H*.42); float face=exp(-fa*fa); sea=mix(sea,P_seaDeep*1.02,face*.66*W.y*(1.-env*.6)*ss(.95,.7,W.x));
      float cl=ss(uPx*1.6,0.,abs(dv+H*.78+(d2-.5)*H*.3)); sea=mix(sea,P_foamShade*.35,cl*.8*(1.-env)*ss(.35,.5,N(vec2(q.x*1.1,k))));
      // trough shadow in front of the toe
      sea=mix(sea,P_seaDeep,.50*env*W.y*step(0.,dv)*exp(-max(dv,0.)/(H*.36+1e-4))*ss(.98,.75,W.x));
      // clear what the body covers, then print foam
      float body=ss(0.,uPx*1.1,dv*-1.)*ss(0.,uPx*1.3,Hc+dv); 
      if(env<.02) body=0.;
      foam*=1.-body; foam=max(foam,body*ss(.0,.10,env));
      float spr=ss(.735,.775,N3(vec2(sx*1.6+k,q.y*2.4-tt)))*ss(2.1,1.,y)*step(1.,y)*env*W.y; foam=max(foam,spr*.9);
      float cx=q.x/(.12+W.x*.62); float lump=N(vec2(cx*1.05+k,y*.10+uTime*.002))*.65+N2(vec2(cx*2.6+k,y*.22))*.35;
      float sh=ss(.03,-.03,y-.50+(lump-.5)*2.6-.30*puff2-.15*puff); 
      foamShade=mix(foamShade,sh*(.55+.45*ss(.55,.0,y)),body);
      lineOut=max(lineOut,env*ss(uPx*1.5,uPx*.2,abs(dv-uPx*.6))*ss(.42,.56,N(vec2(q.x*2.7+k,.6)))*.75*ss(.05,.3,W.x));
      // lace trails behind (farther than) the crest
      float beh=-dv-Hc*.8; la=max(la, W.y*env*ss(0.,H*.2,beh)*exp(-max(beh,0.)/(.030+.10*W.x*F))); }
    lace=web*ss(1.02,.55,ph+ (1.-la)*.78)*ss(.012,.05,g); 
    // the thin sheet keeps its own scattered foam
    float sheet=ss(.74,.99,s); float sl=ss(.17,.05,ce)*ss(.50,.62,ph+sheet*.16)*ss(.70,.82,s);
    foam=max(foam,max(lace*.85*ss(.12,.4,la),sl*.80));
    // foam around the feet of the rocks
    vec2 fu=vec2((q.x+uDrift*.0205+uOver)/(1.+2.*uOver),q.y); float near=texture(tLine,fu+vec2(0.,.004)).b;
    float surge=.5+.5*sin(uTime*.55+q.x*9.); float rk=ss(.62-.10*surge,.72,near*1.5*ss(.415,.392,q.y)+(N(vec2(q.x*3.3,q.y*5.+uTime*.004))-.5)*1.5+(N2(vec2(q.x*8.1,q.y*13.-uTime*.006))-.5)*1.3)*step(.24,q.x)*ss(.012,.02,g)*ss(.33,.355,q.y);
    foamShade*=1.-rk; foam=max(foam,rk);
    // edge of the swash
    float dE=(1.-s)*F; float th=(.0022+.0070*pow(N(vec2(q.x*1.2,.9+uTime*.0015)),2.)*2.)*(.35+g*2.4);
    float bub=(N3(vec2(q.x*3.2,q.y*3.2*.66))-.5)*th*1.5;
    float lip=ss(-uPx,uPx,dE+bub*.4)*ss(uPx,-uPx,dE-th+bub); foamShade*=1.-lip; foam=max(foam,lip);
    float sh2=ss(th*2.8,th*.9,dE)*(1.-lip)*step(0.,dE); foam=max(foam,sh2*ss(.10,.03,ce)*.7);
    float inSea=ss(-uPx*.8,uPx*.8,dE+bub*.4);
    col=mix(col,sea,inSea);
    lineOut=max(lineOut*inSea,0.);
    foam*=inSea;
  }
  // shadow the swash edge throws on the sand, and the ghost of the last high mark
  float dS=g-F; col*=1.+.55*step(0.,dS)*exp(-max(dS,0.)/(uPx*2.6));
  float gh=ss(uPx*1.4,0.,abs(g-reach+(N2(vec2(q.x*2.7,.2))-.5)*.004))*ss(.50,.60,N(vec2(q.x*3.1,.35)))*step(F+.004,g)*wet; col*=1.-.55*gh*(1.-uTide.z);
  // sun path carried on by the wet sand, smeared
  for(int i=0;i<2;i++){ vec4 L=uPath[i]; float x=(q.x-L.x)/(L.z*1.8+L.w*g*.9); float k=L.y*exp(-x*x*1.4)*wet*step(F,g);
    float n=N(vec2(q.x*1.3+4.,l*8.5-uTime*.004)); col=mix(col,P_glitter*1.25,k*(.30+.40*ss(.52,.58,n))*ss(.44,.20,g)); }
  vec3 fk=P_foamShade*foamShade*.62+vec3(.0,.004,.012); fk+=P_foamShade*.10;
  col=mix(col,fk,foam);
  return col; }

// ------------------------------------------------------------------ shearwaters: long stiff wings, tilting
float bird(vec2 p,float flap,float bank,float lo){
  float c=cos(bank),s=sin(bank); p=mat2(c,-s,s,c)*p; float x=abs(p.x); 
  float y=p.y-(.20*x-.34*x*x)*flap-.02; float th=.050*pow(max(0.,1.-x),.75)+.006; 
  float w=ss(1.,.97,x)*ss(th+lo,th-lo*.2,abs(y+ .05*x)); 
  float b=length(p*vec2(3.4,9.)-vec2(.10,-.1)); w=max(w,ss(1.05,.85,b)); return w; }

vec3 picture(vec2 q,vec4 pap,vec2 px,out float ink){
  ink=1.;
  vec2 pp=vec2(q.x*ASPECT,q.y);
  vec2 wob=(vec2(N(pp*1.1),N2(pp*1.1))-.5)*.0032+(vec2(N(pp*4.),N2(pp*4.))-.5)*.0011;   // the knife is never quite straight
  vec2 qk=q+wob; float U=uPx;
  // reveal per layer
  gEdge=0.; gDamp=0.;
  float rGround=arrive(26.,39.8,ss(.42,.0,q.y)*.75+.18*abs(q.x-.6),pp);
  float eG=gEdge, dG=gDamp; gEdge=0.; gDamp=0.;
  float rRock=arrive(19.,32.,mix(ss(.80,.38,q.y),abs(q.x-.635)*2.,.35),pp+2.);
  float rCliff=arrive(15.,27.,sat(q.x/.27)*.8,pp+4.);
  float eR=gEdge, dR=gDamp; gEdge=0.; gDamp=0.; float rSky=arrive(7.5,21.,ss(1.,.42,q.y)*.8,pp+6.); float eS=gEdge, dS=gDamp; gEdge=0.;

  // ---- ground and sky blocks
  vec3 A; float key=0.;
  vec2 qg=q+wob*vec2(.6,.35); qg.x+=uDrift*max(HZ-q.y,0.)/EYE;
  float hz=HZ+wob.y*.25;
  vec4 S=texture(tSky,vec2(q.x,(max(qg.y+wob.y,HZ+.0012)-HZ)/(1.-HZ)));
  float wood=N(vec2(q.x*.16+.4,q.y*13.+N2(q*.4)*.7)); float woodS=1.+.075*(wood-.5);   // grain of the sky block
  S.rgb*=woodS*mix(rSky*(1.+eS*.6),rCliff*(1.+eR*.4),S.a);
  if(q.y>hz+U){ A=S.rgb; }
  else { float ln0; vec3 gcol=water(qg,pp,ln0); vec3 gr=gcol*rGround*(1.+eG*.7); key=max(key,ln0*rGround);
    A=mix(gr,S.rgb,ss(hz-U*.6,hz+U,q.y)); }

  // ---- sea mist breathing at the feet of the cliffs
  float mx=N(vec2(q.x*.42-uTime*.0014,q.y*.9+.2))*.6+N2(vec2(q.x*.9-uTime*.0022,q.y*2.2))*.4;
  float mist=ss(.60,.10,abs(q.y-.424)/.052)*ss(.38,.62,mx)*ss(.60,.18,q.x)*uMistAmt;

  // ---- near rocks: paper is reserved for them, then each block lands a hair off
  float inv=warpInv(q); vec2 base=vec2((qk.x+uDrift*inv+uOver)/(1.+2.*uOver),qk.y);
  float hint=ss(.60,.72,N(pp*1.7+.7)); float mr=.25+.55*hint; float cov0=texture(tTone,base+vec2(-1.0,.6)*U*mr).a;                                  // what was carved out of the sky block
  vec4 T1=texture(tTone,base+vec2(.6,-.4)*U*mr);                                      // colour block
  vec4 L0=texture(tLine,base);
  float carved=ss(.15,.85,cov0), cv=ss(.15,.85,T1.a); carved=mix(min(carved,cv),carved,hint*.7);
  float rN=q.x<.285&&q.y>.25?rCliff:rRock;
  A*=1.-carved;
  float id=ss(.30,.27,q.x)*mix(.6,1.,step(.25,q.y));
  if(cv>.001){
    float tone=mix(T1.r,T1.g,uLightMix); tone=mix(tone,T1.b*.9,.18);
    float bld=step(q.y,.25);                                                         // the foreground boulder is paler, moss on its crown
    tone=tone*mix(1.,1.12,bld)+bld*.03+id*(.075+.36*tone)*(1.-bld*.8)+id*(1.-bld)*(.13+.07*uLightMix)*ss(.58,.40,q.y);
    float lv; vec3 R=rockInk(tone,id,q,pp,lv);
    // bokashi on the rock itself: heavy at the summit and at the wet foot, thinner between
    float hh=ss(.385,.75,q.y); 
    R*=mix(1.,.90+.22*abs(hh-.42)*1.6,1.-bld);
    float foot=ss(.408,.389,q.y+(N(vec2(q.x*2.2,.5))-.5)*.034)*(1.-bld); R=mix(R,mix(R,P_rockDark*1.05,.78),foot*ss(.24,.30,q.x));
    // moss: a thin overprint where light lies on the cliff and the near boulder
    float moss=ss(.50,.60,N(pp*1.25+.4)+.18*(T1.b-.4))*(id*(1.-bld)+bld*.30)*.55; R+=moss*vec3(.10,.0,.26)*(lv*.5+.25);
    R*=1.+.13*ss(.75,.45,T1.a);
    A+=R*cv*rN*(1.+eR*.5);
  }
  A=mix(A,A*.24+P_cloudLit*.14,mist*.92*step(cv*step(.26,q.x),.5)*rCliff);

  // ---- birds
  for(int i=0;i<5;i++){ vec4 B=uBird[i]; vec2 d=(q-B.xy)*vec2(ASPECT,1.)/B.z; if(abs(d.x)<1.2&&abs(d.y)<.7){ float lo=U*.9/B.z; float b=bird(d,B.w,uBank[i],lo)*ss(32.,35.,uIntro); A=mix(A,P_bird,b*.94); } }

  // ---- key block: dark, coloured, dry in places
  float dry=ss(.36,.50,N(pp*2.7+.6)+.22*(pap.g-.5)); float dry2=ss(.44,.58,N2(pp*3.6+.1)+.25*(pap.g-.5));
  float rL=arrive(2.,9.5,.75*q.x+.2*(1.-q.y),pp+7.);
  float outl=L0.r*mix(.25,1.,dry); float cre=ss(.30,.62,L0.g)*dry2*.80;
  float kl=max(outl,cre)*mix(1.,.78,id);
  // during the opening the water lines are drawn too
  float early=0.; if(uIntro<37.){ float F=frontG(q.x,uTide.x); float g=HZ-q.y; early=max(ss(U*1.3,U*.3,abs(g-F))*step(0.,g),ss(U*1.1,U*.2,abs(q.y-hz))*step(.27,q.x))*dry*(1.-rGround*.98);
    float rl=texture(tSky,vec2(q.x,(q.y+U*1.5-HZ)/(1.-HZ))).a, r0=S.a; if(q.y>HZ+.004) early=max(early,abs(rl-r0)*.7*dry*(1.-rCliff));
    early*=1.-carved; }
  key=max(key,max(kl,early));
  A=mix(A,max(A,P_line),key*.92*rL);

  // ---- damp paper ahead of the colour
  float hC=ss(.3,.7,carved); ink=mix(q.y>hz?dS*(1.-S.a):dG,dR,max(hC,S.a*step(hz,q.y))); return A; }

float segEdge(vec2 q){ float n=(N(vec2(q.x*2.1,q.y*2.1))-.5)*.0034+(N3(q*2.7)-.5)*.0022; vec2 d=min(q,1.-q)*vec2(ASPECT,1.)+n; return min(d.x,d.y); }

void main(){
  vec2 px=uLens.xy+gl_FragCoord.xy*uLens.z; vec4 pap=texture(tPaper,px/uRes);
  vec2 q=(px-uRect.xy)/uRect.zw;
  // clear water: pushes pigment outwards and crinkles it
  vec2 wu=px/uRes, we=vec2(3.)/uRes; vec4 wt=texture(tWater,wu);
  vec2 wg=vec2(texture(tWater,wu+vec2(we.x,0)).x-texture(tWater,wu-vec2(we.x,0)).x, texture(tWater,wu+vec2(0,we.y)).x-texture(tWater,wu-vec2(0,we.y)).x);
  float wetN=N(px/uRect.w*1.9); vec2 qd=q+wg*vec2(1./ASPECT,1.)*.030*(.4+1.6*wetN);
  float e=segEdge(q); float in0=ss(0.,uPx*1.3,e);
  vec3 A=vec3(0); float ink=0.;
  if(in0>0.){
    A=picture(clamp(qd,vec2(.0005),vec2(.9995)),pap,px,ink);
    // the other way of looking: the sculpted light, in grey, before any colour is chosen
    float run=q.x*.62+(1.-q.y)*.2+(N(q*vec2(.9,.6))-.5)*.55;
    if((uLooks.z*1.5-.3>run?uLooks.y:uLooks.x)>.5){
      vec2 bs=vec2((q.x+uOver)/(1.+2.*uOver),q.y); vec4 T=texture(tTone,bs), S2=texture(tSky,vec2(q.x,(max(q.y,HZ+.0012)-HZ)/(1.-HZ)));
      float far=q.y>HZ?S2.a*.42:0.; A=vec3(1.02,1.,.94)*(q.y<HZ?.24:.06);
      A=mix(A,vec3(1.05,1.,.92)*(.10+far*(.6+.5*length(S2.rgb))),step(.01,far));
      A=mix(A,vec3(1.05,1.,.90)*(.14+1.75*pow(1.-sat(T.r),1.6)),ss(.15,.85,T.a));
    }
    float dens=length(A);
    // bloom left by the water
    // it dries to a pale pool with a crinkled dark rim
    vec2 bp=vec2(q.x*ASPECT,q.y); float crk=(N(bp*2.3)-.5)*.55+(N2(bp*6.7)-.5)*.40+(N3(bp*3.1)-.5)*.14; float lv=wt.z+crk*ss(.0,.10,wt.z)*.55; float life=ss(.0,.7,wt.w);
    float inn=ss(.150,.168,lv), rim=inn*(ss(.30,.165,lv)*.55+ss(.205,.160,lv)*.55); float back=inn*ss(.25,.7,lv);
    A*=1.+life*(rim*.75-back*(.42+.25*(N(bp*3.7)-.5))-inn*.06);
    // the paper decides how much it takes; granulation is strongest in mid tones
    float mid=ss(.0,.35,dens)*ss(4.2,1.2,dens);
    A*=1.+(pap.g-.5)*(.16+.42*mid)+(pap.b-.5)*(.10+.24*mid);
    A*=1.-.34*pap.a*ss(.10,.5,dens)*ss(4.,1.6,dens);                              // goma speckle
    A+=vec3(.012,.012,.016)*ss(.2,.8,dens)*(pap.b-.5);
    A*=in0; A*=1.+.22*ss(uPx*4.,uPx*.8,e);                                         // squeeze at the edge of the block
  }
  // seal and title, printed last
  vec2 sq=(px-uSealRect.xy)/uSealRect.zw; if(sq.x>.03&&sq.x<.97&&sq.y>.01&&sq.y<.99){ vec4 k=texture(tSeal,sq); float se=ss(37.,38.6,uIntro+(N(sq*.7)-.5)*1.5);
    float wear=ss(.20,.42,pap.g+(N3(sq*1.4)-.5)*.5);
    A+=(k.r*vec3(.10,1.75,1.95)*wear + k.g*P_line*.80*mix(.6,1.,wear))*se; }
  vec2 tq=(px-uTitleRect.xy)/uTitleRect.zw; if(tq.x>0.&&tq.x<1.&&tq.y>0.&&tq.y<1.){ A+=texture(tTitle,tq).r*P_line*.30*mix(.35,1.,ss(.25,.55,pap.g))*ss(38.,39.6,uIntro+tq.x*-1.+.5); }
  vec3 paper=uPaper*(1.+(pap.r-.5)*.115);
  float dampK=uIntro<40.?max(ss(0.,2.5,uIntro)*ss(12.,5.,uIntro)*(.55+.45*ss(.35,.6,N(q*.8+uIntro*.01))),0.)*in0:0.;
  dampK=max(dampK,uIntro<40.?ink*in0:0.); dampK=max(dampK,ss(.02,.6,wt.x)*.55);
  paper*=1.-dampK*vec3(.085,.075,.060);
  vec2 vg=(px/uRes-.5); paper*=1.-.10*dot(vg,vg);
  vec3 c=paper*exp(-A);
  c=mix(12.92*c,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  o=vec4(c+(fract(sin(dot(px,vec2(12.9898,78.233)))*43758.5453)-.5)/255.,1.);
}`

/** x water, z the furthest the water ever stood here, w how fresh that stain still is */
export const waterFrag = head + /* glsl */ `
out vec4 o; uniform sampler2D tPrev,tNoise; uniform vec2 uRes; uniform vec4 uBrush; uniform vec2 uFrom; uniform float uDt,uAspect;
void main(){ vec2 u=gl_FragCoord.xy/uRes, e=1./uRes; vec4 c=texture(tPrev,u); vec2 p=u*vec2(uAspect,1.);
  vec4 l=texture(tPrev,u-vec2(e.x,0)),r=texture(tPrev,u+vec2(e.x,0)),d=texture(tPrev,u-vec2(0,e.y)),t=texture(tPrev,u+vec2(0,e.y));
  float perm=mix(.05,1.,smoothstep(.36,.62,texture(tNoise,p*1.6).r*.6+texture(tNoise,p*6.).a*.4));
  float lap=l.x+r.x+d.x+t.x-4.*c.x; float w=c.x+lap*.22*perm*min(uDt*60.,1.5);
  if(uBrush.w>0.){ vec2 a=uFrom*vec2(uAspect,1.),b=uBrush.xy*vec2(uAspect,1.),ab=b-a; float k=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-6),0.,1.);
    float di=length(p-a-ab*k)/uBrush.z*(1.+(texture(tNoise,p*2.3).g-.5)*1.3); w+=uBrush.w*uDt*exp(-di*di*2.5); }
  w=min(w,1.3); w-=uDt*(.030+w*.16); w=max(w,0.);
  float fresh=smoothstep(.02,.10,w); float life=max(c.w-uDt/16.,fresh);          // the stain outlives the water, then the picture settles
  float ext=max(c.z,w)*step(.001,life); 
  o=vec4(w,0.,ext,life); }`
