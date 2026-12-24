import * as THREE from 'three';
import { SEEDS, CELLS } from '../fracture.js';
export const U = { time: { value: 0 } };
const seeds = SEEDS.map((s) => new THREE.Vector3(...s));

const COMMON = /* glsl */`
varying vec3 vObj; varying vec4 vCrack; varying vec4 vMisc; uniform float uTime; uniform vec3 uSeeds[${CELLS}];
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float crackLine(vec3 p, float dmg, vec3 hit){
  float rv = smoothstep(0., .4, dmg*2.7+.12 - distance(p, hit)); if(rv<=0.) return 0.;
  p += .035*sin(p.yzx*19.+1.3)+.018*sin(p.zxy*43.);
  float best=9.; vec3 a=vec3(0.); for(int i=0;i<${CELLS};i++){ vec3 d=p-uSeeds[i]; float q=dot(d,d); if(q<best){best=q;a=uSeeds[i];} }
  float e=9.; for(int i=0;i<${CELLS};i++){ vec3 b=uSeeds[i]; vec3 ab=a-b; float l=length(ab); if(l>.001) e=min(e, dot(p-.5*(a+b), ab/l)); }
  float w=.02+.075*dmg; return rv*(1.-smoothstep(0.,w,e));
}
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

/** 눈/얼음/박하/금박 재질 하나로 처리. aMisc = (재질, 번쩍임, 약점, 씨앗) */
export function snowMaterial({ chunk = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, vertexColors: chunk });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.time; s.uniforms.uSeeds = { value: seeds };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMisc; ${chunk ? 'attribute vec3 aObj;' : 'attribute vec4 aCrack;'} varying vec3 vObj; varying vec4 vCrack; varying vec4 vMisc;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvObj=${chunk ? 'aObj' : 'position'}; vMisc=aMisc; vCrack=${chunk ? 'vec4(0.)' : 'aCrack'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float mt=vMisc.x; float isIce=step(.5,mt)*step(mt,1.5); float isGold=step(1.5,mt)*step(mt,2.5); float isMint=step(2.5,mt); float ck=0.;
        vec3 snowC=vec3(.86,.90,.97); vec3 oo=vObj;
        float grain=vn3(oo*7.+vMisc.w*17.); snowC*=.95+.07*grain;
        float swirl=smoothstep(-.12,.12,sin(atan(oo.z,oo.x)*4.+oo.y*5.)); vec3 mint=mix(vec3(.86,.07,.11),snowC,swirl);
        float ig=sin(oo.x*7.+sin(oo.y*9.+vMisc.w*9.)*1.6)*sin(oo.z*8.+oo.y*5.); vec3 iceC=mix(vec3(.16,.47,.78),vec3(.55,.84,.97),.5+.5*ig);
        vec3 goldC=mix(snowC,vec3(1.,.74,.30),.42+.3*smoothstep(.2,.9,sin(oo.y*16.+vMisc.w*6.)));
        vec3 bc=mix(snowC,iceC,isIce); bc=mix(bc,goldC,isGold); bc=mix(bc,mint,isMint);
        if(vCrack.w>.02){ ck=crackLine(oo,vCrack.w,vCrack.xyz); bc=mix(bc,mix(vec3(.36,.49,.74),vec3(.9,.96,1.),isIce),ck*(.78+.1*isIce)); }
        diffuseColor.rgb*=bc;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.3+.4*ck,isIce);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nvec3 bmp=.045*sin(vObj.yzx*6.+vMisc.w*30.)+.018*sin(vObj.zxy*13.+2.); normal=normalize(normal+bmp*(1.-isIce*.35)-normal*dot(bmp,normal));`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        vec3 vd=normalize(vViewPosition); float fr=pow(1.-clamp(dot(normal,vd),0.,1.),3.);
        vec3 gp=vObj*42.; float gl=step(.982,h13(floor(gp)+floor(vd*9.)+vMisc.w))*smoothstep(.5,.1,length(fract(gp)-.5));
        totalEmissiveRadiance+=mix(vec3(.17,.22,.34),vec3(.32,.62,.85),isIce)*fr*1.1+vec3(.55,.65,.8)*gl*.55*(1.-isIce);
        totalEmissiveRadiance+=isIce*vec3(.35,.7,.95)*ck*.5;
        totalEmissiveRadiance+=vMisc.y*vec3(.75,.82,.95);
        float pulse=.55+.45*sin(uTime*7.); totalEmissiveRadiance+=vMisc.z*(vec3(1.,.36,.10)*(.20+.55*fr)*pulse);
        totalEmissiveRadiance+=isMint*vec3(.5,.04,.03)*(.25+.25*sin(uTime*9.+vMisc.w*20.));`);
  };
  m.customProgramCacheKey = () => (chunk ? 'chunk' : 'ball'); return m;
}

export function groundMaterial(opt = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: opt.rough ?? 0.95 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat nn=vn(vW.xz*1.3)*.6+vn(vW.xz*5.)*.4; float ice=${opt.lake ? 'smoothstep(1.02,.94,length((vW.xz-vec2(0.,-3.4))/vec2(13.5,9.6))+nn*.05)' : '0.'}; diffuseColor.rgb*=.92+.12*nn;
        ${opt.lake ? 'float cl=smoothstep(.022,.0,abs(vn(vW.xz*.55+7.)-.5))*.7+smoothstep(.016,.0,abs(vn(vW.xz*1.25+31.)-.5))*.35; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.11,.30,.50),vec3(.30,.55,.72),nn)+cl*.35,ice);' : ''}
        ${opt.wood ? 'float pl=step(.04,fract(vW.x*.9)); float sn=smoothstep(.45,.62,vn(vW.xz*.45+3.)); vec3 wd=vec3(.36,.21,.13)*(.8+.35*vn(vec2(floor(vW.x*.9)*7.,vW.z*1.6)))*mix(.45,1.,pl); diffuseColor.rgb=mix(wd,diffuseColor.rgb,sn*.8);' : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.34,ice);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nvec3 vd=normalize(vViewPosition); vec2 gc=vW.xz*34.; vec2 gf=fract(gc)-.5; float gs=step(.985,h12(floor(gc)+floor(vd.xy*12.)))*smoothstep(.42,.05,length(gf)); totalEmissiveRadiance+=vec3(.7,.8,1.)*gs*.9*(1.-ice);`);
  };
  m.customProgramCacheKey = () => 'ground' + JSON.stringify(opt); return m;
}
