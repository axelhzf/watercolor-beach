import { head } from './glslCommon'

/** Scene pass. Not a beauty render: only three light studies, a coverage, and geometry data for the inks. */
export const sceneVert = /* glsl */ `precision highp float;
in vec3 position; in vec3 normal; in vec4 color;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uMirror;
out vec3 vN; out vec3 vC; out vec3 vW; out float vD;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; vC = color.rgb;
  w.y *= uMirror; vec4 e = viewMatrix * w; vD = -e.z; gl_Position = projectionMatrix * e;
}`

export const sceneFrag = /* glsl */ `precision highp float;
layout(location=0) out vec4 oTone; layout(location=1) out vec4 oGeo;
in vec3 vN; in vec3 vC; in vec3 vW; in float vD; uniform float uId;
// same directions as blender/export.py, in Y-up space
const vec3 SUN = normalize(vec3(-.90,.42,.16)), MOON = normalize(vec3(-.74,.58,.34));
void main(){
  if (vW.y < .0 && uId > .5) discard;
  vec3 n = normalize(vN);
  float ao = vC.r;
  float sun = max(0., dot(n, SUN)) * vC.g, moon = max(0., dot(n, MOON)) * vC.b;
  float amb = ao * (.62 + .38 * n.y);
  float s = .30*amb + .95*sun, m = .24*amb + .80*moon, a = .55*amb + .35*ao*max(0., dot(n, normalize(vec3(-.5,.5,.7))));
  if (uId < 0.) { s = .35 + .75*dot(n, normalize(vec3(-.8,.45,.35)))*vC.g; m = .35 + .7*dot(n, normalize(vec3(-.6,.7,.3))); a = m*.8+.1; }
  oTone = vec4(s, m, a, 1.);
  oGeo = vec4(n.xy, uId, vD);
}`

/** Smoothed structure tensor of the light study, biased so that strokes prefer to run down the rock. */
export const tensorFrag = head + /* glsl */ `
out vec4 o; uniform sampler2D tTone; uniform vec2 uDir; uniform float uFirst;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy);
  if(uFirst>.5){ vec3 gx=vec3(0), gy=vec3(0);
    #define T(x,y) texelFetch(tTone,p+ivec2(x,y),0).rgb
    gx = T(1,-1)+2.*T(1,0)+T(1,1)-T(-1,-1)-2.*T(-1,0)-T(-1,1);
    gy = T(-1,1)+2.*T(0,1)+T(1,1)-T(-1,-1)-2.*T(0,-1)-T(1,-1);
    o=vec4(dot(gx,gx)+.02,dot(gy,gy)*.8,dot(gx,gy),1.); return; }
  vec4 s=vec4(0); float w=0.; for(int i=-7;i<=7;i++){ float k=exp(-float(i*i)/18.); s+=k*texelFetch(tTone,p+ivec2(uDir)*i,0); w+=k; } o=s/w; }`

/** Anisotropic Kuwahara (8 soft sectors) with coverage-weighted samples so shapes never bleed into the sky. */
export const kuwaharaFrag = head + /* glsl */ `
out vec4 o; uniform sampler2D tTone, tTensor; uniform float uR;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(tTone,p,0); if(c.a<.01){ o=vec4(0); return; }
  vec3 t=texelFetch(tTensor,p,0).xyz; float d=sqrt(max(0.,(t.x-t.y)*(t.x-t.y)+4.*t.z*t.z));
  float l1=.5*(t.x+t.y+d), l2=.5*(t.x+t.y-d); vec2 dir=abs(t.z)>1e-6?normalize(vec2(l1-t.x,-t.z)):vec2(0,1);
  float an=(l1+l2)>0.?(l1-l2)/(l1+l2):0.; float a=uR*(1.+an*1.1), b=uR/(1.+an*.9);
  vec4 m[8]; vec3 s[8]; for(int k=0;k<8;k++){ m[k]=vec4(0); s[k]=vec3(0); }
  int R=int(ceil(a));
  for(int y=-R;y<=R;y++) for(int x=-R;x<=R;x++){ vec2 v=vec2(dot(vec2(x,y),dir)/a, dot(vec2(x,y),vec2(-dir.y,dir.x))/b);
    float r=dot(v,v); if(r>1.) continue; vec4 g=texelFetch(tTone,p+ivec2(x,y),0); if(g.a<.01) continue;
    float e=exp(-3.*r), ang=atan(v.y,v.x)*1.2732395; 
    for(int k=0;k<8;k++){ float q=abs(mod(ang-float(k)+4.,8.)-4.); float w=e*max(0.,1.-q*.85); if(r<.02) w=e*.125; if(w>0.){ m[k]+=vec4(g.rgb,1.)*w; s[k]+=g.rgb*g.rgb*w; } } }
  vec3 acc=vec3(0); float W=0.; for(int k=0;k<8;k++){ if(m[k].a<.05) continue; vec3 u=m[k].rgb/m[k].a; vec3 va=abs(s[k]/m[k].a-u*u);
    float w=1./(1.+pow(1600.*(va.r+va.g*.6+va.b*.6),4.)); acc+=u*w; W+=w; }
  o=vec4(W>0.?acc/W:c.rgb, 1.); }`

/** r outline, g inner creases, b wide blurred coverage (contact, pooling), a coverage */
export const lineFrag = head + /* glsl */ `
out vec4 o; uniform sampler2D tTone, tGeo, tNoise; uniform vec2 uRes; uniform float uPx, uInner;
vec4 G(ivec2 p){ return texelFetch(tGeo, p, 0); }
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 u=gl_FragCoord.xy/uRes.y;
  float n=texture(tNoise,u*1.3).r, n2=texture(tNoise,u*4.1+.3).g;
  vec4 c=G(p); float cov=texelFetch(tTone,p,0).a;
  float R=uPx*mix(.7,2.7,ss(.30,.72,n)); float out1=0., cr=0.;
  // contour: depth or coverage jumps, drawn on the nearer shape
  for(int k=0;k<16;k++){ float a=float(k)*.3926991; vec2 d=vec2(cos(a),sin(a));
    float lee = mix(1.25,.55,sat(dot(d,normalize(vec2(-.8,.6)))*.5+.5));   // heavier on the side away from the light
    ivec2 q=p+ivec2(round(d*R*lee)); vec4 g=G(q); float gc=texelFetch(tTone,q,0).a;
    if(cov>.5){ if(gc<.5) out1=1.; else if(g.w>c.w*1.035+.25) out1=max(out1,.85); } }
  // creases: where the surface folds inwards or turns away quickly
  if(cov>.5 && uInner>0.){ float r=uPx*mix(1.,2.1,n2);
    for(int k=0;k<4;k++){ float a=float(k)*.7853982+.2; vec2 d=vec2(cos(a),sin(a))*r; vec4 g1=G(p+ivec2(round(d))), g2=G(p-ivec2(round(d)));
      if(g1.z!=c.z||g2.z!=c.z) continue; float fold=dot(g1.xy-g2.xy,d/r); cr=max(cr, max(0.,-fold) + .35*max(0.,abs(fold)-.9)); }
  }
  float b=0.,w=0.; for(int y=-6;y<=6;y++) for(int x=-6;x<=6;x++){ vec2 d=vec2(x,y); float k=exp(-dot(d,d)/16.); b+=k*texelFetch(tTone,p+ivec2(d*uPx*3.),0).a; w+=k; }
  o=vec4(out1, cr*uInner, b/w, cov); }`


/** Coverage-weighted wide blur: the "squint" version of the light, so big planes win over small ones. */
export const wideFrag = head + /* glsl */ `out vec4 o; uniform sampler2D tTone; uniform vec2 uDir,uRes; uniform float uR;
void main(){ vec2 u=gl_FragCoord.xy/uRes; vec4 s=vec4(0); float w=0.; for(int i=-14;i<=14;i++){ float x=float(i)/14.; float k=exp(-x*x*3.); vec4 c=texture(tTone,u+uDir*x*uR/uRes); s+=vec4(c.rgb*c.a,c.a)*k; w+=k; }
  o=vec4(s.rgb/max(s.a,1e-3),s.a/w); }`
/** Mixes the painted detail with the squint. */
export const massFrag = head + /* glsl */ `out vec4 o; uniform sampler2D tTone,tWide; uniform vec2 uRes; uniform float uMass;
void main(){ vec2 u=gl_FragCoord.xy/uRes; vec4 c=texture(tTone,u); vec3 m=texture(tWide,u).rgb; vec3 a=vec3(.36,.36,.45);
  vec3 big=a+(m-a)*vec3(1.6,1.5,1.3); o=vec4(mix(c.rgb,big+(c.rgb-m)*.74,uMass),c.a); }`
