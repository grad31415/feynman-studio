'use strict';
// Numerical check of the displayed tensor definitions. Strip the common i κ²,
// set the scalar mass to one and test Ward cancellations for two spin-2 legs.
// No symbolic or numerical integral is evaluated.
const assert=require('node:assert/strict');
for (const name of ['models','scalar','graph','engine']) require('../'+name);
const G=FDGraph;
const I=[0,1,2,3];
const vector=f=>I.map(f),matrix=f=>vector(i=>vector(j=>f(i,j)));
const sum=f=>I.reduce((total,i)=>total+f(i),0);
const add=(u,v,k=1)=>vector(i=>u[i]+k*v[i]),neg=u=>u.map(x=>-x);
const sym=(u,v)=>matrix((i,j)=>u[i]*v[j]+v[i]*u[j]);
const diff=(u,v)=>matrix((i,j)=>u[i]*u[j]-v[i]*v[j]);
const ei=i=>vector(j=>Number(i===j));
const contract=(u,v)=>sum(i=>sum(j=>u[i][j]*v[i][j]));
const total=values=>values.reduce((a,b)=>a+b,0);

function setup(s) {
  const g=[s,-s,-s,-s],metric=matrix((i,j)=>i===j?g[i]:0);
  const lower=p=>vector(i=>g[i]*p[i]);
  const raise=X=>matrix((i,j)=>g[i]*g[j]*X[i][j]);
  const dot=(p,q)=>sum(i=>g[i]*p[i]*q[i]);
  const trace=X=>contract(metric,X);
  const Z1=X=>matrix((i,j)=>trace(X)*metric[i][j]/2-g[i]*g[j]*X[i][j]);
  function V(p,q) {
    return matrix((i,j)=>s/2*(p[i]*q[j]+q[i]*p[j]-metric[i][j]*(dot(p,q)+s)));
  }
  function deDonder(V) {
    const both=raise(V),tr=trace(V);
    return matrix((i,j)=>both[i][j]-tr*metric[i][j]/2);
  }
  function V2(p,q,X,Y) {
    const x=raise(X),y=raise(Y),u=lower(p),v=lower(q);
    const J12=(trace(X)*trace(Y)-2*contract(x,Y))/4;
    const Z12=matrix((i,j)=>J12*metric[i][j]-trace(X)*y[i][j]/2-trace(Y)*x[i][j]/2+
      sum(k=>g[j]*(x[i][k]*Y[k][j]+y[i][k]*X[k][j])));
    return -s*sum(i=>sum(j=>u[i]*v[j]*Z12[i][j]))-J12;
  }
  function D(p,X,Y=metric) {
    const k=lower(p);
    return vector(a=>matrix((b,c)=>.5*sum(d=>Y[a][d]*(k[b]*X[d][c]+k[c]*X[d][b]-k[d]*X[b][c]))));
  }
  function gammaGamma(Z,P,Q) {
    return sum(b=>sum(c=>Z[b][c]*sum(a=>sum(d=>P[a][b][d]*Q[d][c][a]-P[a][b][c]*Q[d][a][d]))));
  }
  function V3(p,X) {
    const legs=[0,1,2],d=legs.map(i=>D(p[i],X[i]));
    let result=0;
    for(const i of legs) for (const j of legs) if (i!==j) {
      const rest=X[3-i-j],Y=raise(rest).map(row=>neg(row));
      result+=gammaGamma(Z1(rest),d[i],d[j])+gammaGamma(metric,D(p[i],X[i],Y),d[j])+
        gammaGamma(metric,d[i],D(p[j],X[j],Y));
    }
    return 2*s*result;
  }
  const results=['gr-s','gr-u','gr-t','gr-contact'].map(id=>{
    const doc=G.example(id,s),r=FDEngine.calculate(G.resolve(doc),doc.graph);
    assert.deepEqual(r.errors,[]);assert.equal(r.symmetry,1);assert.equal(r.sign,1);
    assert.deepEqual(r.states.map(x=>x.field.id),['phi','grav','phi','grav']);
    return r;
  });
  const [S,U,T,C]=results;
  assert(S.latex.includes(s===1?'^2-m_\\phi^2+i\\epsilon':'^2+m_\\phi^2-i\\epsilon'));
  assert(T.latex.includes(s===1?'s=+1':'s=-1'));
  assert(T.latex.includes('2i s\\kappa^{n-2}'));
  assert(C.latex.includes('-i\\kappa^2\\big[s\\,p_a q_b Z_{12}^{ab}+m^2 J_{12}'));
  const states=[null];
  function momentum(r) {
    const code=r.momenta.l1,parts=[...code.matchAll(/([+-]?)p_\{(\d+)\}/g)];
    assert.equal(parts.map(m=>m[0]).join(''),code);
    return parts.reduce((p,m)=>add(p,states[m[2]],m[1]==='-'?-1:1),[0,0,0,0]);
  }
  function amplitude(p,k,out,l,X,Y) {
    states.splice(1,4,p,k,out,l);
    const a=momentum(S),b=momentum(U),t=momentum(T),q=neg(out);
    assert(Math.abs(dot(out,out)-s)<1e-11);
    assert(add(add(t,k),l,-1).every(x=>Math.abs(x)<1e-10));
    // The effective graviton state at the Einstein vertex is de Donder times
    // the matter stress tensor, with both Lorentz indices lowered.
    const W=V(p,q),H=deDonder(W);
    for(const j of I) assert(Math.abs(sum(i=>lower(t)[i]*W[i][j]))<2e-10);
    return [
      -s*contract(V(p,neg(a)),X)*contract(V(q,a),Y)/(dot(a,a)-s),
      -s*contract(V(p,neg(b)),Y)*contract(V(q,b),X)/(dot(b,b)-s),
      -s*V3([k,neg(l),t],[X,Y,H])/dot(t,t),V2(p,q,X,Y)
    ];
  }
  // Four gravitons: the two remaining undifferentiated legs are distributed
  // over Z (density and inverse) and the two inverse metrics in the connections.
  function V4(p,X) {
    const legs=[0,1,2,3],d=legs.map(i=>D(p[i],X[i]));
    const Y1=X.map(x=>raise(x).map(neg)),z1=X.map(Z1);
    const d1=legs.map(i=>Y1.map(y=>D(p[i],X[i],y)));
    let result=0;
    for(const i of legs) for(const j of legs) if(i!==j) {
      const [r,t]=legs.filter(a=>a!==i&&a!==j),a=X[r],b=X[t];
      const J=(trace(a)*trace(b)-2*contract(raise(a),b))/4;
      const y2=matrix((x,y)=>sum(c=>g[c]*(Y1[r][x][c]*Y1[t][c][y]+Y1[t][x][c]*Y1[r][c][y])));
      const z2=matrix((x,y)=>J*metric[x][y]+trace(a)*Y1[t][x][y]/2+trace(b)*Y1[r][x][y]/2+y2[x][y]);
      result+=gammaGamma(z2,d[i],d[j])+gammaGamma(metric,D(p[i],X[i],y2),d[j])+
        gammaGamma(metric,d[i],D(p[j],X[j],y2));
      for(const [x,y] of [[r,t],[t,r]]) {
        result+=gammaGamma(z1[x],d1[i][y],d[j])+gammaGamma(z1[x],d[i],d1[j][y])+
          gammaGamma(metric,d1[i][x],d1[j][y]);
      }
    }
    return 2*s*result;
  }
  const contact4=G.example('gr-4',s);
  assert(FDEngine.calculate(G.resolve(contact4),contact4.graph).latex.includes('V_{h^4}'));
  const basis=[];
  for (const i of I) for(const j of I) if (i<=j) {
    const probe=matrix((a,b)=>((a===i&&b===j?1:0)+(a===j&&b===i?1:0))/2);
    basis.push({i,j,probe});
  }
  function fourGravity(p,X) {
    const values=[V4(p,X)];
    for(const r of [1,2,3]) {
      const q=add(p[0],p[r]),[a,b]=[1,2,3].filter(x=>x!==r);
      const P=matrix(()=>0);
      for(const {i,j,probe} of basis) P[i][j]=P[j][i]=V3([p[0],p[r],neg(q)],[X[0],X[r],probe]);
      const H=deDonder(P);
      values.push(-s*V3([p[a],p[b],q],[X[a],X[b],H])/dot(q,q));
    }
    return values;
  }
  return {amplitude,lower,s,fourGravity};
}

const tests=[setup(1),setup(-1)];
let checks=0,nontrivial=0,worst=0;
for (const energy of [.27,1.08,3.1]) for (const theta of [.34,.91,1.73,2.64]) {
  const x=.53,z=-.25,E=Math.sqrt(1+x*x+z*z),u=Math.sin(theta),v=Math.cos(theta);
  const w=energy*(E-z)/(E-x*u-z*v+energy*(1-v));
  const p=[E,x,0,z],k=[energy,0,0,energy],l=[w,w*u,0,w*v],q=add(add(p,k),l,-1);
  const incoming=[diff(ei(1),ei(2)),sym(ei(1),ei(2))],out=[0,v,0,-u];
  const outgoing=[diff(out,ei(2)),sym(out,ei(2))];
  for (const A of incoming) for (const B of outgoing) {
    const values=[];
    for(const {s,amplitude,lower} of tests) {
      const X=A.map(r=>r.map(x=>s*x)),Y=B.map(r=>r.map(x=>s*x));
      const ordinary=amplitude(p,k,q,l,X,Y);
      if(Math.abs(total(ordinary))>1e-6) nontrivial++;
      values.push(ordinary);
      for(const leg of [2,4]) for(const i of I) {
        const gauge=sym(lower(leg===2?k:l),ei(i));
        const terms=amplitude(p,k,q,l,leg===2?gauge:X,leg===4?gauge:Y);
        const error=Math.abs(total(terms))/Math.max(1,...terms.map(Math.abs));
        assert(error<3e-10,JSON.stringify({s,energy,theta,leg,i,terms,error}));
        worst=Math.max(error,worst);checks++;
      }
    }
    for(const i of I) assert(Math.abs(values[0][i]-values[1][i])<2e-10);
  }
}
assert(nontrivial>24);
console.log('PASS  Scalar gravitational Compton scattering. Ward checks',checks,'worst scaled residual',worst,'nonzero physical-polarization checks',nontrivial);

let pureChecks=0,pureWorst=0,nonzero=0;
for(const theta of [.58,1.09,2.21]) {
  const u=Math.sin(theta),v=Math.cos(theta);
  const p=[[1,0,0,1],[1,0,0,-1],[-1,-u,0,-v],[-1,u,0,v]];
  const out=[0,v,0,-u];
  for (const which of [0,1]) {
    const inTT=diff(ei(1),ei(2)),outTT=diff(out,ei(2));
    const physical=[inTT,which?sym(ei(1),ei(2)):inTT,which?sym(out,ei(2)):outTT,outTT];
    const both=[];
    for(const {s,lower,fourGravity} of tests) {
      const X=physical.map(T=>T.map(r=>r.map(x=>s*x)));
      const values=fourGravity(p,X);
      if(Math.abs(total(values))>1e-7) nonzero++;
      both.push(values);
      for(const leg of I) for (const i of I) {
        const gauge=X.slice();gauge[leg]=sym(lower(p[leg]),ei(i));
        const terms=fourGravity(p,gauge);
        const error=Math.abs(total(terms))/Math.max(1,...terms.map(Math.abs));
        assert(error<1e-9,JSON.stringify({s,leg,i,theta,which,terms,error}));
        pureWorst=Math.max(pureWorst,error);pureChecks++;
      }
    }
    for(const i of I) assert(Math.abs(both[0][i]-both[1][i])<1e-9);
  }
}
assert(nonzero>=6);
console.log('PASS  Four-graviton Ward checks',pureChecks,'worst scaled residual',pureWorst,'nonzero physical-polarization checks',nonzero);
