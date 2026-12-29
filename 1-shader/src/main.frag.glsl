uniform sampler2D uPaper, uUpper, uTide, uWater;
uniform vec4 uRect, uTitle; // print and seal rectangles, device pixels: x, y, w, h
uniform vec2 uView;
uniform float uPx, uMotion;
uniform vec3 uPaperTone, uLens, uLooks;
out vec4 o;

vec4 mirrorAt(vec2 uv,float smear,float ripple){
  // the mirrored world, dragged downward the way a wet beach drags it
  vec4 s=vec4(0); float w=0.;
  float j=(N(uv*vec2(5.,60.)).b-.5);
  for(int i=0;i<7;i++){
    float k=(float(i)+.5+j)/7.-.5;
    float y=.806-uv.y+k*smear;
    float x=uv.x+ripple*(.4+abs(k))*(N(vec2(uv.x*1.2,uv.y*9.+k*.35+uTime*.012)).r-.5);
    float g=1.-abs(k)*1.1; s+=texture(uUpper,vec2(x,clamp(y,.425,.995)))*g; w+=g;
  }
  return s/w;
}

// foam lace, kept at the same fineness whatever the pixel density
float lacework(vec2 p){ return texture(uNoise,p+uSeed*.137,max(0.,-log2(uPx))).g; }

float seg(vec2 p,vec2 a,vec2 b){ vec2 q=b-a; float t=clamp(dot(p-a,q)/dot(q,q),0.,1.); return length(p-a-q*t); }

// ---------------------------------------------------------------- water
vec3 seaWash(vec2 uv,vec4 td,float px,out float foam){
  float h=H-uv.y, s=clamp(h/(H-td.x),0.,1.2), pers=h+.016;
  vec2 c=vec2((uv.x-.5)*.15/pers+uTime*.0022,log(pers)*.66-uTime*.0042);
  vec4 n=N(c), n2=N(c*vec2(2.1,2.3)+vec2(.31,uTime*.004)), w=N(vec2(uv.x*.9,uv.y*1.6));
  vec4 mir=mirrorAt(uv,.05+.09*s,.02);
  vec3 base=mix(SEAD*.95,SEAL,smoothstep(.0,.62,s+(w.a-.5)*.35));
  base=mix(base,SEAL*.55+mir.rgb*.62,smoothstep(.42,.95,s+(w.r-.5)*.25)*.85);
  // strokes: horizontal, broken, longer and thinner toward the horizon
  float fine=n.r*.66+n2.r*.34;
  float dk=st(fine,.565,.018), dk2=st(n2.r*.6+n.a*.4,.56,.014), li=1.-st(fine,.405,.016);
  float calm=1.-.75*smoothstep(.6,1.,s);
  vec3 d=base;
  d+=SEAD*(.34*dk+.24*dk2)*calm;
  d=mix(d,mir.rgb*.7+SEAL*.12,li*.62*calm);
  // the rock's dark image, combed apart by the strokes
  d+=ROCKM*.42*mir.a*(.35+.65*dk+.3*dk2)*smoothstep(.02,.09,h);
  // light path of the sun or moon
  for(int k=0;k<2;k++){
    vec3 l=k==0?uSun:uMoon; if(l.z<=0.) continue;
    float low=k==0?mix(.86,1.,falls(.66,.46,l.y)):.95;
    float wd=(k==0?.020:.017)+h*(k==0?.21:.17);
    float x=abs(uv.x-l.x+(n.a-.5)*wd*.9)/wd;
    float brk=N(c*vec2(1.5,2.9)+vec2(.07,-uTime*.006)).r*.72+n.r*.28;
    float p=(1.-st(brk,.625-.235*x+.03*exp(-h*40.),.012))*(1.-smoothstep(1.,1.6,x))*(1.-smoothstep(.8,1.05,s)*.45);
    d=mix(d,PATH*.8,p*l.z*low);
  }
  d=mix(d,d+SEAD*.55,exp(-h*170.)*.8); // the horizon line, wiped
  // ---- breakers: reserved paper with a shadow under the lip
  foam=0.;
  float fs=0.;
  for(int i=0;i<5;i++){
    float ph=uTime/64.+float(i)/5.+.13, cyc=floor(ph), x=ph-cyc, id=float(i)*3.7+cyc*1.9;
    float sl=.09+.62*pow(x,1.25);                       // where it stands between horizon and tide
    float bend=(N(vec2(uv.x*.32+id*.17,id*.31)).a-.5)*.13+(N(vec2(uv.x*1.3+id*.3,id*.7)).r-.5)*.035;
    float dy=(s-sl-bend*(.25+sl))*(H-td.x);             // + below the crest
    float grow=smoothstep(.0,.30,x)*(1.-smoothstep(.86,1.,x));
    float run=N(vec2(uv.x*.55+id*.41+uTime*.0012,.37*id)).r;
    float open=st(run+.10*grow+.05*smoothstep(.45,1.,uv.x),.50,.045)*grow;
    float th=(.0035+.034*sl*sl+.011*sl)*open;
    float ragT=N(vec2(uv.x*2.3+id,id*.2+uTime*.010)).r-.5;
    // the lower edge spills in slow lobes of unequal size, with quiet lengths between
    float lob=N(vec2(uv.x*2.6-id+uTime*.003,id*.43)).a-.5, sm=N(vec2(uv.x*9.+id,id*.13-uTime*.006)).a-.5, busy=smoothstep(.40,.62,N(vec2(uv.x*1.1+id*.7,.71)).r);
    float top=dy+th*(.42+ragT*.8), bot=th*(.80+lob*1.5+sm*.75*busy)-dy;
    float m=smoothstep(-px,px*1.3,top)*smoothstep(-px,px*1.6,bot)*step(.02,open);
    // back of the wave: a dark swell line, thick then thin
    float sw=exp(-pow((dy+th*.75+.003*sl)/(.0016+.007*sl),2.))*grow*(.35+.65*open);
    d+=SEAD*.40*sw*st(run,.40,.12);
    float under=exp(-max(-bot,0.)*(140.-90.*sl))*step(bot,0.)*open;
    d+=SEAD*.30*under;
    // lumps of shade inside the foam
    float lump=st(N(vec2(uv.x*6.+id,uv.y*11.-uTime*.02)).r+.35*smoothstep(-.2*th,th,dy),.66,.05);
    vec3 fc=mix(FOAM,FOAMSH,lump*.75);
    d=mix(d,fc,m); foam=max(foam,m);
    // torn lace left behind the crest
    vec2 lq=vec2(uv.x*2.1/(.3+sl),uv.y*7./(.3+sl))+vec2(id,uTime*.002);
    float lace=(1.-smoothstep(.02,.09,lacework(lq)+(N(lq*1.7).r-.5)*.16));
    float zone=smoothstep(-.075*sl-.01,-.01*sl,dy)*(1.-smoothstep(-.004,.0,dy))*open;
    d=mix(d,FOAM,lace*zone*.6*(1.-m));
  }
  return d;
}

vec3 sandWash(vec2 uv,vec4 td,float px,float tooth){
  float below=td.x-uv.y;
  vec4 n=N(vec2(uv.x*1.5,uv.y)*.8), g=N(vec2(uv.x*1.5,uv.y)*4.);
  float rip=N(vec2(uv.x*.9+uv.y*1.4,uv.y*13.)).r;
  vec4 mir=mirrorAt(uv,.05+.16*(.42-uv.y),.035);
  vec3 wet=mir.rgb*(.93+.14*(rip-.5))+WET*.62;
  wet+=ROCKM*.10*mir.a;
  wet+=DRY*.12*st(rip,.60,.05)*smoothstep(.0,.05,below);
  // matte sand, warm and granular, lower left
  float dryLine=.315-.46*uv.x+(n.a-.5)*.15+(n.r-.5)*.03;
  float brush=N(vec2(uv.x*1.1+uv.y*.5,uv.y*9.-uv.x*1.2)).r-.5;
  float dl=dryLine-uv.y+brush*.075+(g.r-.5)*.008;
  float dry=.40*smoothstep(-.004,.006,dl+.035)+.60*smoothstep(-.005,.009,dl);
  float sheen=smoothstep(.0,.007+.012*uv.x,uv.y-td.y+(g.r-.5)*.006);
  dry*=1.-sheen*.92;
  // the stone keeps a pool on its seaward side
  vec2 pc=(uv-vec2(.226,.083))*vec2(1.5,3.1); float pool=1.-st(length(pc)+(n.r-.5)*.035,.048,.004);
  dry*=1.-pool;
  float sweep=N(vec2(uv.x*.55+uv.y*.5,uv.y*3.-uv.x*.8)).a;
  vec3 dc=DRY*(.96+.34*(sweep-.5)+.22*(n.r-.5)+.16*(g.b-.5));
  dc+=DRY*.16*st(sweep,.56,.05);
  vec3 d=mix(wet,dc+mir.rgb*.10,dry);
  // the sun's or moon's column, soft on wet ground
  for(int k=0;k<2;k++){ vec3 l=k==0?uSun:uMoon; float x=(uv.x-l.x+(rip-.5)*.02)/(.026+.10*(.42-uv.y));
    d=mix(d,mix(d*.45,PATH,.35),l.z*exp(-x*x)*(1.-dry)*smoothstep(.02,.24,uv.y)*(k==0?mix(.35,1.,falls(.70,.44,l.y))*.8:.6)*(.6+.8*st(rip,.5,.1))); }
  // tide marks: where the last sheet of water stopped
  float edge=abs(uv.y-td.y-.0012);
  d+=DRY*.20*exp(-edge/(.0012+.002*uv.x))*smoothstep(.004,.012,td.x-td.y)*dry;
  d+=DRY*.28*(1.-smoothstep(.0,.009+.012*uv.x,below));    // shadow of the water's lip
  // contact shadow of the stone
  vec2 sp=(uv-vec2(.186,.079))*vec2(1.5,3.4); d+=DRY*.45*exp(-dot(sp,sp)*190.);
  return d;
}

vec3 shore(vec2 uv,float px,float tooth){
  vec4 td=texture(uTide,vec2(uv.x,.5));
  float foam,edge=(N(vec2(uv.x*6.,uv.y*6.)).r-.5)*.006*(.4+uv.x);
  float e=uv.y-td.x+edge;                                // + on the water side
  vec3 sea=seaWash(uv,td,px,foam), sand=sandWash(uv,td,px,tooth);
  float film=falls(.085*(.3+uv.x),.0,e);            // the thin last sheet shows the sand through
  sea=mix(sea,sand*.72+SEAL*.16,film*.42);
  float in_=smoothstep(-px*.6,px*.6,e);
  vec3 d=mix(sand,sea,in_);
  // foam at the lip: one brush line of bare paper, swelling and starving
  float sw=.0016+.0085*uv.x*(.35+.9*N(vec2(uv.x*1.7,.3)).r)*(.45+.55*td.z);
  float rag=(N(vec2(uv.x*7.,uv.y*8.)).r-.5);
  float lip=smoothstep(-px,px,e)*(1.-smoothstep(sw*.75,sw*1.15+px,e+rag*sw*1.6));
  lip*=1.-.8*st(N(vec2(uv.x*4.+3.,.8)).r,.63,.04)*(1.-td.z*.6);
  d=mix(d,FOAM*.8+FOAMSH*.12*st(rag,.08,.05),lip);
  // lace stretched over the film
  vec2 q=vec2(uv.x*3.1,uv.y*10.+uv.x*2.2)+vec2(uTime*.0012,td.x*6.);
  float web=1.-smoothstep(.018,.08,lacework(q)+(N(q*1.9).r-.5)*.26);
  float where=falls(.10*uv.x+.012,.004,e)*step(0.,e)*st(N(vec2(uv.x*1.1,uv.y*3.)).r+.12*td.z,.53,.08);
  d=mix(d,FOAM,web*where*.62);
  return d;
}

// ---------------------------------------------------------------- key block
// weight: 0 where the light eats the line, 1 in ordinary shade, more where the brush leans
float keyline(float sd,float w,float weight,vec2 uv,float seed,float px,float tooth){
  vec4 a=N(uv*vec2(1.5,1.1)+seed), b=N(uv*vec2(6.,4.)+seed);
  float press=clamp(weight+1.9*(a.r-.5)+.45*(b.r-.5),0.,1.9), wd=w*press;
  float l=(1.-smoothstep(wd-px*.6,wd+px*.7,abs(sd-wd*.45)))*smoothstep(.10,.38,press);
  float dry=st(a.a*.5+b.r*.5+(tooth-.5)*.6,.42,.07);
  return l*mix(.10,1.,dry)*(.62+.38*min(press,1.));
}

vec3 keyBlock(vec2 uv,float px,float tooth,float near,float splash){
  float when=uv.x*3.2+(N(uv*1.2).r-.5)*7.;
  float on=smoothstep(0.,.5,uIntro-3.2-when);
    vec4 c=texture(uCliff,uv+vec2(uDrift*.7,0)), r=texture(uRocks,uv+vec2(uDrift,0));
  float first=1.-smoothstep(15.,26.,uIntro);            // before colour arrives the drawing stands alone
  float inRock=smoothstep(-.0016,.0,r.x);
  float foot=smoothstep(.392,.41,uv.y);
  float k=keyline(c.x,.0014,mix(.85,.12,smoothstep(-.1,.7,dot(c.yz,uLight.xy)))*mix(1.,.6,first),uv,.0,px,tooth)*(1.-inRock)*smoothstep(.36,.43,uv.y);
  k=max(k,c.w*smoothstep(.0,.004,c.x)*(1.-inRock)*st(N(uv*2.1).r,.53,.1)*.24*smoothstep(.38,.46,uv.y));
  float fore=step(uv.y,.17), mid=step(.38,uv.y)*step(.48,uv.x);
  float w=mix(.0009,.0014,max(mid,fore)), base=mid*falls(.47,.40,uv.y)+fore*falls(.115,.08,uv.y);
  float weight=mix(.92,.08,smoothstep(-.15,.7,dot(r.yz,uLight.xy)))+.45*base; weight=mix(weight,.8,first*.8);
  k=max(k,keyline(r.x,w,weight,uv,.3,px,tooth));
  k=max(k,r.w*smoothstep(.0015,.006,r.x)*st(N(uv*2.7+.3).r,.47,.12)*mix(.18,.40,max(mid,fore)));
  k*=max(foot,max(fore,1.-step(.48,uv.x)))*(1.-splash);
  vec4 g=texture(uRidges,uv+vec2(uDrift*.3,0));
  float far=keyline(g.y,.0008,.8,uv,.6,px,tooth)*.6*(1.-near)*smoothstep(.43,.48,uv.y);
  float ghost=keyline(g.x,.0009,.8,uv,.8,px,tooth)*.5*first*(1.-smoothstep(-.001,.0,g.y))*(1.-near);
  float hz=(1.-smoothstep(px*.3,px*1.3,abs(uv.y-H)))*first*.45*(1.-near)*step(.0,uv.x)*step(g.x,0.);
  vec4 td=texture(uTide,vec2(uv.x,.5));
  float tl=(1.-smoothstep(px*.4,px*1.4,abs(uv.y-td.x)))*first*.45*st(N(vec2(uv.x*3.,.2)).r,.42,.05)*(1.-near);
  return LINE*mix(.70,1.,first)*max(max(k,far*first),max(ghost,max(hz,tl)))*on;
}

// ---------------------------------------------------------------- birds
float bird(vec2 p,float s,float bank,float flap){
  p/=s; float c=cos(bank),n=sin(bank); p=mat2(c,n,-n,c)*p;
  float x=abs(p.x), y=p.y-(flap*x-.42*x*x*(1.+flap)+.04*sin(x*3.1));
  float wing=.055*(1.-x)*(1.+1.2*exp(-x*7.));
  float a=1.-smoothstep(0.,.03+uPx*.0008/s,abs(y)-wing); a*=step(x,1.);
  return max(a,1.-smoothstep(.9,1.15,length((p-vec2(.02,-.015))/vec2(.2,.075))));
}
float birds(vec2 uv){
  float m=0.; vec2 p=vec2(uv.x*1.5,uv.y);
  for(int i=0;i<5;i++){
    float k=float(i), sp=.017+.003*h11(k), t=(uTime-137.)*sp+k*.145+.07*h11(k+4.)+.62+.42*step(3.,k);
    float x=mod(t,1.95)-.2, lane=.475+.022*k+.012*h11(k+9.);
    float y=lane+.014*sin(uTime*.21+k*1.9)+.007*sin(uTime*.47+k*4.);
    vec2 q=p-vec2(x,y); if(abs(q.x)>.04||abs(q.y)>.03) continue;
    float beat=smoothstep(.75,.95,sin(uTime*.33+k*2.4))*sin(uTime*7.+k)*.5;
    m=max(m,bird(q,.0125+.0045*h11(k+2.),.28*sin(uTime*.21+k*1.9+.8)+.1,.24+beat));
  }
  return m;
}

// ---------------------------------------------------------------- seal: ベニホ, original lettering
vec2 seal(vec2 p,float tooth){
  // p: 0..1 across, 0..3.2 upward
  vec2 w=(N(p*.21).ra-.5)*.10; vec2 b=abs(p+w-vec2(.5,1.6))-vec2(.5,1.6)+.10;
  float box=length(max(b,0.))+min(max(b.x,b.y),0.)-.10;
  float m=1.-smoothstep(-.012,.028,box);
  vec2 q=(p-vec2(.14,2.23))/.72; float d;
  d=min(seg(q,vec2(.03,.42),vec2(.34,.74)),seg(q,vec2(.34,.74),vec2(.98,.24)));
  d=min(d,min(seg(q,vec2(.62,.95),vec2(.71,.80)),seg(q,vec2(.82,.90),vec2(.91,.74))));
  q=(p-vec2(.14,1.27))/.72;
  d=min(d,min(seg(q,vec2(.20,.72),vec2(.80,.75)),seg(q,vec2(.05,.20),vec2(.95,.23))));
  q=(p-vec2(.14,.24))/.72;
  d=min(d,min(seg(q,vec2(.05,.68),vec2(.95,.71)),seg(q,vec2(.5,.98),vec2(.5,.04))));
  d=min(d,min(seg(q,vec2(.5,.04),vec2(.38,.13)),min(seg(q,vec2(.29,.47),vec2(.08,.16)),seg(q,vec2(.71,.48),vec2(.93,.18)))));
  float g=1.-smoothstep(.058,.082,d+(N(p*.9).r-.5)*.05);
  return vec2(m*(.86+.28*st(tooth,.42,.2)),g);
}

void main(){
  vec2 f=uLens.xy+gl_FragCoord.xy*uLens.z; vec4 pp=texture(uPaper,f/uView);
  float tooth=pp.r, px=1./uRect.w;
  vec2 uv=(f-uRect.xy)*px*vec2(uRect.w/uRect.z,1.);
  // the visitor's water carries the drawing with it
  vec2 wob=(N(uv*2.2).ra-.5)*.035;
  vec4 wt=texture(uWater,uv+wob*smoothstep(0.,.02,texture(uWater,uv).g));
  vec2 iu=uv+vec2(wt.b/1.5,wt.a);
  iu+=(N(uv*5.).ra-.5)*.010*smoothstep(.05,.7,wt.g);

  vec3 d=vec3(0); float m=0.;
  float bx=min(min(uv.x,1.-uv.x)*1.5,min(uv.y,1.-uv.y));
  float edge=bx+(N(uv*3.).r-.5)*.0024+(tooth-.5)*.0012;
  float inside=smoothstep(-px*.5,px*1.2,edge);
  if(inside>0.){
    vec4 arr=texture(uArrive,iu); float fringe=N(iu*vec2(4.5,3.)).r, brushed=N(vec2(iu.x*1.3,iu.y*9.)).r;
    if(iu.y>H-.002){
      d=discs(iu,withClouds(iu,sky(iu)));
      d*=1.+(pp.a-.5)*.13;
      d*=laid(arr.r,8.,8.,mix(brushed,fringe,.2));
    }
    if(iu.y<H){
      vec3 s=shore(iu,px,tooth)*laid(arr.a,27.,8.5,fringe);
      d=mix(s,d,smoothstep(H-px*.8,H+px*.1,iu.y));
    }
    d=land(iu,d,m);
    // white water and mist around the feet of the rocks
    float rk=texture(uRocks,iu).x;
    float go=smoothstep(27.,35.,uIntro);
    float n=N(vec2(iu.x*2.6+uTime*.004,iu.y*5.)).r, n1=N(vec2(iu.x*8.,iu.y*9.-uTime*.012)).r;
    float hero=st(iu.x,.475,.01);
    float line=mix(.3905,.3965,st(n,.5,.1))+(n1-.5)*.011+.0016*sin(uTime*.5+iu.x*40.);
    float splash=hero*falls(line+px,line-px*1.5,iu.y)*smoothstep(.360,.371,iu.y+(n-.5)*.02)*smoothstep(-.035,-.004,rk+(n1-.5)*.02);
    d=mix(d,mix(FOAM,FOAMSH,st(n1,.55,.05)*.5),splash*go);
    float haze=exp(-pow((iu.y-.408)/.017,2.))*st(N(vec2(iu.x*.8-uTime*.003,iu.y*2.)).r,.50,.16);
    d=mix(d,d*.45+HORIZON*.22,haze*.42*go*(.35+.65*smoothstep(-.05,.02,rk)));
    d+=keyBlock(iu+vec2(.0006,-.0007),px,tooth,m,splash*go);
    d=mix(d,d*.25+BIRD,birds(iu)*(1.-m)*smoothstep(37.,40.,uIntro)*.93);
    // the other way of looking: nothing but the distance to every outline, drawn as a chart
    float front=uLooks.z*1.5-.3, run=iu.x*.62+(1.-iu.y)*.2+(N(iu*vec2(.9,.6)).r-.5)*.55;
    if((front>run?uLooks.y:uLooks.x)>.5){
      vec4 rg=texture(uRidges,iu); float cl=texture(uCliff,iu).x, sd=max(max(rk,cl),max(rg.x,rg.y));
      if(iu.y<H-.004) sd=max(rk,cl);
      float w=px*1.1, e=abs(fract(sd*52.+.5)-.5)/52., big=abs(fract(sd*10.4+.5)-.5)/10.4;
      float fine=1.-smoothstep(w*.4,w*1.3,e), bold=1.-smoothstep(w*.8,w*2.,big), rimd=1.-smoothstep(w*1.6,w*3.,abs(sd));
      float dryb=.75+.5*(tooth-.5);
      d=vec3(.05,.03,.02)+(sd>0.?vec3(.30,.20,.10):vec3(0));
      d+=vec3(1.25,.85,.38)*max(fine*.55,bold*.95)*exp(-abs(sd)*(sd>0.?0.:2.2))*dryb*smoothstep(-.235,-.2,sd);
      d=mix(d,vec3(.20,1.5,1.6),rimd*dryb);
      d=mix(d,vec3(1.3,.9,.4),(1.-smoothstep(w,w*2.2,abs(iu.y-H)))*(sd>0.?0.:.8));
    }
    // edges of the block print a touch heavier
    d*=1.+.22*exp(-max(edge,0.)*210.);
    // printing: pigment settles into the tooth, the baren polishes, specks stay bare
    float tot=dot(d,vec3(.333));
    float gran=(tooth-.5)*(.36*exp(-tot*.35)+.10);
    d*=1.+gran+(pp.b-.5)*.045+(N(uv*.9).a-.5)*.12;
    float goma=smoothstep(.70,.80,N(f*uPx/270.).b);
    d*=1.-goma*.13*exp(-tot*.25);
    d*=1.-pp.g*.045;
    // clear water: pigment thins in the middle and gathers at the rim
    vec2 cr=uv*vec2(3.3,2.2); float ruffle=(N(cr).r-.5)*.8+(N(cr*3.7).r-.5)*.45;
    float g=wt.g+ruffle*.55*smoothstep(.0,.10,wt.g)*(1.-smoothstep(.55,1.,wt.g));
    float L=.38*smoothstep(.10,.15,g)+.30*smoothstep(.27,.36,g)+.32*smoothstep(.40,.95,g);
    float rim=smoothstep(.05,.10,g)*(1.-smoothstep(.10,.135,g))+.45*smoothstep(.22,.27,g)*(1.-smoothstep(.27,.31,g));
    d*=1.-.74*L+.42*rim*smoothstep(.03,.2,wt.g)+.10*wt.r;
    d*=inside;
  }
  // seal
  vec2 q=(f-uTitle.xy)/uTitle.z; float ink=smoothstep(0.,.5,uIntro-36.6-q.y*.5-(tooth-.5)*2.);
  if(q.x>-.1&&q.x<1.1&&q.y>-.1&&q.y<3.4&&ink>0.){
    vec2 s=seal(q,tooth); vec3 red=vec3(.28,1.95,2.25)*(1.+.25*uNight);
    d=mix(d,mix(red,vec3(.03),s.y)+d*.10,min(1.,s.x)*ink);
  }
  // the sheet
  vec2 v=f/uView; float broad=N(f*uPx/1500.).a-.5;
  vec3 sheet=uPaperTone*(1.+(tooth-.5)*.055+pp.g*.03+broad*.05);
  sheet*=1.-.05*smoothstep(.35,.75,length(v-.5));
  // damp paper, before the first line dries
  float damp=(1.-smoothstep(4.,13.,uIntro+(N(uv*.8).r-.5)*9.))*smoothstep(-.06,.03,bx+(N(uv*1.1).r-.5)*.08);
  sheet*=1.-damp*vec3(.085,.075,.055);
  sheet*=1.-.05*wt.r;
  // the block's bite: a faint embossed edge
  sheet*=1.-.05*exp(-abs(bx+.0025)*420.);
  vec3 c=sheet*exp(-d);
  c=mix(12.92*c,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));
  o=vec4(c+(h21(f)-.5)/255.,1.);
}
