// When does the water front of each wash reach this spot? 0..1 of that wash's duration.
uniform vec2 uRes; uniform float uSeed;
out vec4 o; // r sky, g ridge and cliff, b rocks, a sea and sand
float front(vec2 p, vec3 c, float squash){ return length((p-c.xy)*vec2(1.,squash))+c.z; }
void main(){
  vec2 p=gl_FragCoord.xy/uRes; p.x*=1.5;
  float n=fbm(p*3.+uSeed,vec2(512),6), n2=fbm(p*14.+uSeed*2.,vec2(512),5);
  float w=n*.42+n2*.14;
  // the sky is laid in loaded passes of a wide brush, back and forth, each a little lower
  float sky=9., wav=fbm(vec2(p.x*1.7,p.y*2.)+uSeed,vec2(512),3);
  for(int k=0;k<5;k++){
    float f=float(k), y=1.-.058-f*.122+wav*.075, x=p.x/1.5; if(k%2==1) x=1.-x;
    float off=max(abs(p.y-y)-.062,0.);
    sky=min(sky,(f*.82+x*.95+off*9.+.35*pow(abs(p.y-y)/.062,2.)*.4)/4.35);
  }
  float dry=fbm(vec2(p.x*5.,p.y*34.)+uSeed,vec2(512),4);
  float land=min(front(p,vec3(.03,.66,.0),.8),min(front(p,vec3(.3,.54,.22),1.),front(p,vec3(.12,.37,.18),1.)));
  float rock=min(min(front(p,vec3(.89,.58,0.),.7),front(p,vec3(1.05,.67,.06),.7)),min(front(p,vec3(1.29,.47,.14),.8),min(front(p,vec3(.29,.13,.1),1.),front(p,vec3(.45,.4,.16),1.))));
  float sea=min(min(front(p,vec3(1.35,.38,0.),1.5),front(p,vec3(.6,.37,.12),1.7)),min(front(p,vec3(.35,.08,.3),1.),front(p,vec3(1.1,.12,.34),1.)));
  o=clamp(vec4(sky+dry*.11,land/.55,rock/.42,sea/.86)+w*vec4(.10,.7,.75,.6),0.,.985);
}
