import { head } from './glslCommon'

/** Washi, fixed to the screen. r: paper shade, g: how much ink takes here, b: baren tracks, a: speckle. */
export const paperFrag = head + /* glsl */ `
out vec4 o; uniform sampler2D tNoise, tFibre; uniform vec2 uRes; uniform vec4 uRect; uniform float uScale;
void main(){ vec2 px=gl_FragCoord.xy/uScale; vec2 u=px/1000.;
  vec4 fine=texture(tNoise,px/300.), fine2=texture(tNoise,px.yx/171.+.37), big=texture(tNoise,u*.33);
  float fib=texture(tFibre,gl_FragCoord.xy/uRes).r;
  float cloudy=(big.r-.5)*.5+(texture(tNoise,u*1.4).g-.5)*.5;
  float tooth=(fine.a-.5)*.9+(fine2.a-.5)*.6;
  float laid=sin(px.x*.42+big.g*3.)*.5;                                                   // faint chain of the mould
  float shade=.5+tooth*.20+cloudy*.20+laid*.025+(fib-.5)*.75;
  float take=.5+tooth*.55+cloudy*.30-(fib-.5)*.9;
  // baren: overlapping arcs from the rubbing pad
  vec2 c=vec2(.45,-.55)+(big.rg-.5)*.18; float r=length((u-c)*vec2(1.,1.12)); float arcs=texture(tNoise,vec2(r*11.,atan(u.x-c.x,u.y-c.y)*.55)).r;
  float swirl=texture(tNoise,vec2(length(u-vec2(1.3,1.2))*8.,.3+atan(u.y-1.2,u.x-1.3)*.4)).g;
  float bar=(arcs-.5)*.65+(swirl-.5)*.45;
  float sp=ss(.735,.80,texture(tNoise,px/118.+.11).a*.62+texture(tNoise,px.yx/83.+.61).a*.42+(big.g-.5)*.16);
  o=vec4(shade,take,.5+bar,sp); }`
