'use strict';
// Independent on-shell cross-check of two Compton diagrams. This test reads the
// engine's ordered spinor chain and the actual propagator numerator/denominator.
// It is not a general-purpose numerical back end for the editor.
const assert=require('node:assert/strict');
for (const name of ['models','scalar','graph','engine']) require('../'+name);
const G=FDGraph;
const add=(p,q,k=1)=>p.map((x,i)=>x+k*q[i]);
const dot=(p,q)=>p.reduce((s,a,i)=>s+a*q[i]*(i===0?1:-1),0);
// Momenta lie in the x-z plane, so the Dirac basis can be taken entirely real.
// Coordinates below are (E,px,pz), spinors have four components.
function slash([e,x,z],[a,b,c,d]) {
  return [e*a-z*c-x*d,e*b-x*c+z*d,-e*c+z*a+x*b,-e*d+x*a-z*b];
}
function spinor([e,x,z],index) {
  const a=index===0?1:0,b=1-a;
  return [a,b,(z*a+x*b)/(e+1),(x*a-z*b)/(e+1)].map(c=>c*Math.sqrt(e+1));
}
const barProduct=([a,b,c,d],[w,x,y,z])=>a*w+b*x-c*y-d*z;
function internal(str,states) {
  const matches=[...str.matchAll(/([+-]?)p_\{(\d+)\}/g)];
  assert.equal(matches.map(m=>m[0]).join(''),str);
  return matches.reduce((s,m)=>add(s,states[m[2]],m[1]==='-'?-1:1),[0,0,0]);
}
const amplitudes=s=>['compton','compton-u'].map(id=>{const doc=G.example(id,s);return FDEngine.calculate(G.resolve(doc),doc.graph);});
function value(result,mom,polar,si,sf,sign) {
  assert.deepEqual(result.errors,[]);
  assert.equal(result.symmetry,1);
  const items=result.blocks[0].filter(x=>typeof x==='object');
  assert.deepEqual(items.map(f=>f.kind),['wave','vertex','propagator','vertex','wave']);
  assert.equal(items[0].latex,'\\bar u(p_{3})');
  assert.equal(items.at(-1).latex,'u(p_{1})');
  const applyVertex=(item,spin)=>{
    const photon=result.states.find(s=>s.L&&item.latex===(sign===1?'-':'')+'i e\\gamma^{'+s.L+'}');
    assert(photon);
    // The s from lowering the polarization index cancels that of the vertex.
    return slash(polar[photon.number],spin);
  };
  // Strip only the common phase (-ie)^2 i and the infinitesimal i epsilon.
  const propagator=items[2].latex;
  const matches=sign===-1?/^\\frac\{-i\\big\((.+)\+m_\{e\}\\big\)\}\{\((.+)\)\^2\+m_\{e\}\^2-i\\epsilon\}$/.exec(propagator):
    /^\\frac\{i\\big\((.+)\+m_\{e\}\\big\)\}\{\((.+)\)\^2-m_\{e\}\^2\+i\\epsilon\}$/.exec(propagator);
  assert(matches,propagator);
  const q=internal(matches[1].replaceAll('\\not\\!',''),mom),k=internal(matches[2],mom);
  assert(Math.abs(dot(q,q)-dot(k,k))<1e-11);
  const spin=applyVertex(items[3],spinor(mom[1],si));
  const num=add(spin,slash(q,spin));
  const final=applyVertex(items[1],num);
  return result.sign*sign*barProduct(spinor(mom[3],sf),final)/(sign*dot(k,k)-sign);
}
let worst=0,checks=0,nonzero=0;
const cases=[1,-1].map(s=>[s,amplitudes(s)]);
for (const energy of [.14,.9,2.7,5]) for (const theta of [.19,.82,1.56,2.92]) {
  const c=Math.cos(theta),s=Math.sin(theta),out=energy/(1+energy*(1-c));
  const p={1:[1,0,0],2:[energy,0,energy],4:[out,out*s,out*c]};
  p[3]=add(add(p[1],p[2]),p[4],-1);
  assert(Math.abs(dot(p[3],p[3])-1)<1e-12);
  const transverse={2:[0,1,0],4:[0,c,-s]};
  for (const i of [0,1]) for (const j of [0,1]) for(const [sign,diagrams] of cases) {
    const evaluate=pol=>diagrams.map(r=>value(r,p,pol,i,j,sign));
    const [a,b]=evaluate(transverse);
    if (Math.abs(a+b)>1e-7) nonzero++;
    for(const leg of [2,4]) {
      const [x,y]=evaluate({...transverse,[leg]:p[leg]});
      const error=Math.abs(x+y)/Math.max(1,Math.abs(x),Math.abs(y));
      assert(error<1e-10);
      worst=Math.max(error,worst);checks++;
    }
  }
}
assert(nonzero>32,'transverse amplitude unexpectedly zero');
console.log('PASS  Compton Ward cancellations:',checks,'checks. Maximum scaled residual:',worst,'Nonzero transverse cases:',nonzero);
