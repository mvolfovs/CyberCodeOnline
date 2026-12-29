// Fragments GLSL et uniforms partagés par tous les shaders.
import * as THREE from 'three';
const v3 = () => new THREE.Vector3();
export const U = {
  uTime: { value: 0 }, uSunDir: { value: v3().set(.4, .5, .3).normalize() }, uSunCol: { value: v3() }, uAmb: { value: v3() },
  uSky: { value: null }, uNoise: { value: null }, uDetail: { value: null }, uN3: { value: null },
  uCam: { value: v3() }, uCover: { value: .5 }, uMap: { value: null }, uMapO: { value: new THREE.Vector3(0, 0, 1) },
};
export const CLOUD_B = 1500, CLOUD_T = 3100;
export const COMMON = /* glsl */`
uniform float uTime; uniform vec3 uSunDir, uSunCol, uAmb, uCam; uniform sampler2D uSky;
vec3 skyAt(vec3 d){ float e=asin(clamp(d.y,-1.,1.)); return texture2D(uSky, vec2(atan(d.z,d.x)/6.2831853+.5, .5+.5*sign(e)*sqrt(abs(e)/1.5707963))).rgb; }
`;
export const CLOUD_FN = /* glsl */`
uniform sampler2D uNoise; uniform highp sampler3D uN3; uniform float uCover;
const float CB=${CLOUD_B}.0, CT=${CLOUD_T}.0;
float cloudWeather(vec2 p){ vec2 q=p+vec2(uTime*9.,uTime*3.); float a=texture2D(uNoise,q/31000.).r, b=texture2D(uNoise,q/9500.+.3).g; return clamp((a*.8+b*.45-.72+uCover*.4-.08)*3.,0.,1.); }
float cloudD(vec3 p, bool fine){
  float h=(p.y-CB)/(CT-CB); if(h<0.||h>1.) return 0.;
  float w=cloudWeather(p.xz); if(w<.01) return 0.;
  vec3 q=p+vec3(uTime*12.,-uTime*2.,uTime*4.);
  float prof=smoothstep(0.,.1,h)*smoothstep(1.,.25,h/(.3+.7*w));
  float n=texture(uN3,q/4100.).r;
  float d=clamp((n*1.2-.98+w*prof*1.05)*3.,0.,1.)*prof;
  if(fine&&d>0.) d=clamp(d-(1.-texture(uN3,q/690.).g)*.42*(1.-d*.6),0.,1.);
  return d;
}
float cloudShadow(vec3 p){ vec3 q=p+uSunDir*((CB+420.-p.y)/max(uSunDir.y,.12)); if(p.y>CB) return 1.; return 1.-.8*smoothstep(0.,.55,cloudD(q,false)); }
`;
export const BLACKBODY = /* glsl */`
vec3 blackbody(float T){ vec3 c=vec3(5.61e7*pow(T,-1.5)+148., T>6500.?3.52e7*pow(T,-1.5)+184.:100.04*log(T)-623.6, 194.18*log(T)-1448.6); return pow(clamp(c,0.,255.)/255.,vec3(2.2))*min(1.,T/1000.); }
`;
