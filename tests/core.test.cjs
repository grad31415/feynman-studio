'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const katex=require('../vendor/katex/katex.min');
for (const f of ['models','scalar','graph','engine','export','art']) require('../'+f);
const G=FDGraph,E=FDEngine,M=FDModels,X=FDExport,A=FDArt;
const calculate=d=>E.calculate(G.resolve(d),d.graph);
const ref=(n,i)=>({node:n.id,port:i});
const connect=(d,n,i,m,j)=>G.connect(G.resolve(d),d.graph,ref(n,i),ref(m,j));
const put=(d,type)=>G.insert(G.resolve(d),d.graph,type,140*d.graph.nodes.length,0);
const checkMath=s=>{
  assert(s&&!/@(?:L|R|P|S|C|D)|NaN|undefined/.test(s),s);
  katex.renderToString(s,{throwOnError:true,strict:'error'});
};
test('All built-in interactions conserve charge, pair fermions and generate well-formed KaTeX/TeX',()=>{
  for (const model of M.models) {
    assert.equal(new Set(model.vertices.map(v=>v.id)).size,model.vertices.length);
    for (const v of model.vertices) {
      const q=v.legs.reduce((s,l)=>s+model.fields[l.field].charge*l.flow,0);
      assert(Math.abs(q)<1e-9,model.id+' '+v.id);
      const flows=v.legs.filter(l=>model.fields[l.field].kind==='fermion').map(l=>l.flow);
      if (flows.length) assert.deepEqual(flows,[1,-1]);
      const graph=G.empty();
      G.insert(model,graph,v.id,0,0);
      const result=E.calculate(model,graph);
      assert.deepEqual(result.errors,[],v.id);
      assert.equal(result.states.length,v.legs.length);
      [v.term,M.displayRule(v),result.latex,result.process,...result.factors.map(f=>f.latex)].forEach(checkMath);
      assert(!/NaN|undefined/.test(X.tikz(model,graph)));
    }
  }
});
test('Examples restore exactly. Translation, rotation, and line curvature do not affect amplitudes',()=>{
  for (const ex of G.examples) {
    const doc=G.example(ex.id);
    assert.deepEqual(G.read(JSON.stringify(doc)),doc);
    const before=calculate(doc);
    assert.deepEqual(before.errors,[]);
    checkMath(before.latex);
    const symmetry={bubble:2,tadpole:2,'phi-self':2,sunset:6,'double-bubble':4,'gg-loop':2,'gr-scalar-loop':2,'gr-loop':2,'gr-bubble':2};
    assert.equal(before.loops,ex.loops,ex.id);
    assert.equal(before.symmetry,symmetry[ex.id]||1,ex.id);
    doc.graph.nodes.forEach(n=>{G.translate(n,n.x+60,n.y-28);G.rotate(n,.48);});
    doc.graph.edges.forEach(e=>e.bend-=68);
    assert.equal(calculate(doc).latex,before.latex);
    assert(!/undefined|NaN/.test(A.svg(G.resolve(doc),doc.graph,{})));
  }
});
test('Annihilation and t-channel currents, polarizations, propagators and momenta',()=>{
  const s=calculate(G.example('ann')),t=calculate(G.example('qed')),c=calculate(G.example('compton'));
  assert.deepEqual(s.states.map(k=>k.tex),['e^-','e^+','\\mu^-','\\mu^+']);
  assert.equal(s.momenta.l1,'p_{1}+p_{2}');
  assert.equal(s.conservation,'p_{1}+p_{2}=p_{3}+p_{4}');
  assert.equal(s.latex.replace(/\s/g,''),String.raw`i\mathcal{M}=\big[\barv(p_{2})(-ie\gamma^{\mu})u(p_{1})\big]\,\frac{-ig_{\mu\nu}}{(p_{1}+p_{2})^2+i\epsilon}\,\big[\baru(p_{3})(-ie\gamma^{\nu})v(p_{4})\big]`);
  assert.equal(t.momenta.l1,'p_{1}-p_{3}');
  assert.equal(t.states[2].tex,'e^-');
  assert(c.latex.includes('\\varepsilon_{\\mu}(p_{2})'));
  assert(c.latex.includes('\\varepsilon_{\\nu}^{*}(p_{4})'));
  assert(c.latex.includes('\\not\\!p_{1}+\\not\\!p_{2}+m_{e}'));
  const reverse=G.example('compton'),edge=reverse.graph.edges[0];
  [edge.a,edge.b]=[edge.b,edge.a];
  assert.equal(calculate(reverse).latex,c.latex);
  const z=calculate(G.example('z'));
  assert(z.latex.includes('m_Z^2'));
  assert(z.latex.includes('P_L'));
  const q=calculate(G.example('qcd'));
  assert(q.latex.includes('T^{a_{1}}'));
  assert(q.latex.includes('\\delta^{a_{1} a_{2}}'));
});
test('Flavour and charge of weak and portal examples',()=>{
  const w=calculate(G.example('decay'));
  assert.deepEqual(w.states.map(s=>s.tex),['\\mu^-','\\nu_{\\mu}','e^-','\\bar\\nu_{e}']);
  assert(w.latex.includes('m_W^2'));
  const p=calculate(G.example('portal'));
  assert(p.latex.includes('-i\\lambda_{HS}v'));
  assert(p.latex.includes('2 i m_Z^2'));
  assert.equal(p.momenta.l1,'p_{1}+p_{2}');
  const sm=M.models.find(m=>m.id==='sm');
  const up=sm.vertices.find(v=>v.id==='usW'),dn=sm.vertices.find(v=>v.id==='suW');
  assert(up.rule.includes('V_{us}'));assert(dn.rule.includes('V_{us}^{*}'));
});
test('Fermion exchange, arrow compatibility and closed chains',()=>{
  const d=G.example('qed');
  d.graph.nodes[1].type='eeA';
  assert.equal(calculate(d).sign,1);
  const [a,b]=d.graph.nodes;
  [a.ends[0].number,b.ends[0].number]=[4,3];
  assert.equal(calculate(d).sign,-1);
  const loop=G.blank('qed'),m=put(loop,'eeA'),n=put(loop,'eeA');
  assert.throws(()=>connect(loop,m,1,n,1),/矢印/);
  assert.throws(()=>connect(loop,m,1,n,2),/粒子/);
  connect(loop,m,0,n,1);connect(loop,n,0,m,1);
  const r=calculate(loop);
  assert.equal(r.fermionLoops,1);assert.equal(r.loops,1);assert.equal(r.sign,-1);assert.equal(r.symmetry,1);
  assert(r.latex.includes('\\operatorname{tr}_{D}'));checkMath(r.latex);
});
test('Scalar parser uses exact combinatorics, supports mixed monomials, rejects unsafe or ambiguous expressions',()=>{
  const rule=s=>M.parseScalar(s).vertices[0].rule.replace(/\s/g,'');
  assert.equal(rule('-g/3! phi^3'),'-ig');
  assert.equal(rule('-λ φ⁴ / 4!'),'-i\\lambda');
  assert.equal(rule('-kappa/4 phi^2 chi^2'),'-i\\kappa');
  assert.equal(rule('-kappa/(2! 2!) phi^2 chi^2'),'-i\\kappa');
  assert.equal(rule('\\[\\mathcal{L}_{\\mathrm{int}}=-\\frac{\\kappa}{2!2!}\\phi^2\\chi^2\\]'),'-i\\kappa');
  assert.equal(rule('-lambda phi^4'),'-24i\\lambda');
  assert.equal(rule('fields: S, X\n+g/3! S^3 X'),'ig');
  assert.equal(rule(String.raw`-\frac{\lambda}{4!}\phi^4`),'-i\\lambda');
  assert.equal(rule('-1/8 phi^4'),'-3i');
  assert.equal(rule('-1/12 phi^3'),'-\\frac{i}{2}');
  assert.equal(rule('fields: phi, X_1\n-eta_1 phi^2 X_1 / 2'),'-i\\eta_{1}');
  assert.equal(M.parseScalar(M.defaultText).vertices.length,3);
  for (const invalid of ['-g/0 phi^4','- g/2 phi^2','phi^9','-lambda phi^4 -g phi^4',
    'fields: a, a\n-a^3','-y phi^3 +','<script>phi^4','\\input{x} phi^3','-g/phi^3','x+y','-g phi^0 chi^4',
    'fields: toString, xy\n-'+String.fromCharCode(0)+' phi^3']) assert.throws(()=>M.parseScalar(invalid));
});
test('Symmetry factors including loops and automorphisms',()=>{
  const d=G.blank('scalar'),v=put(d,'phi4');
  connect(d,v,0,v,1);
  assert.equal(calculate(d).symmetry,2);
  connect(d,v,2,v,3);
  assert.equal(calculate(d).symmetry,8);
  const a=G.blank('scalar'),x=put(a,'phi3'),y=put(a,'phi3');
  for(let i=0;i<3;i++) connect(a,x,i,y,i);
  assert.equal(calculate(a).symmetry,12);
  const s=G.blank('scalar'),m=put(s,'phi4'),n=put(s,'phi4');
  for(let i=0;i<3;i++) connect(s,m,i,n,i);
  assert.equal(calculate(s).symmetry,6);
  assert.equal(calculate(s).loops,2);
});
test('An edited coupling or reordered fields preserve existing compatible lines and labels',()=>{
  const a=G.example('phi');
  const b=G.changeModel(a,'custom',[],'fields: phi\n-kappa/3! phi^3');
  assert.equal(b.removed,0);
  assert.deepEqual(b.doc.graph.edges,a.graph.edges);
  assert(calculate(b.doc).latex.includes('-i \\kappa'));
  assert.equal(calculate(G.changeModel(b.doc,'scalar').doc).latex,calculate(a).latex);
  const c=G.blank('custom','fields: phi, chi\n-g/2 phi^2 chi');
  const type=G.resolve(c).vertices[0].id;
  const x=put(c,type),y=put(c,type);
  connect(c,x,2,y,2);
  const changed=G.changeModel(c,'custom',[],'fields: chi, phi\n-g/2 phi^2 chi');
  assert.equal(changed.removed,0);
  assert.equal(changed.doc.graph.edges[0].a.port,0);
  assert.equal(calculate(changed.doc).latex,calculate(c).latex);
});
test('Snapping a new vertex onto a photon end yields the example, retaining the correct spinor order',()=>{
  const d=G.blank('sm'),v=put(d,'eeA');
  G.attach(G.resolve(d),d.graph,'mmA',ref(v,2));
  assert.equal(calculate(d).latex,calculate(G.example('ann')).latex);
  assert.throws(()=>G.attach(G.resolve(d),d.graph,'GGG',ref(v,0)));
});
test('Disconnects clear amplitudes. Invalid graph files never become labels or TeX commands',()=>{
  const d=G.example('ann'),g=d.graph;
  G.disconnect(g,'l1');assert.equal(calculate(d).latex,'');
  assert(calculate(d).errors[0].includes('未接続'));
  assert.equal(G.available(g).length,6);
  for (const bad of [
    d=>d.graph.nodes[0].ends[1].number=2,
    d=>d.graph.nodes[0].type='no-such-rule',
    d=>d.graph.edges[0].a.port=7,
    d=>d.graph.edges[0].bend='\\input{bad}',
    d=>d.graph.nodes[0].id='<svg onload>',
    d=>d.graph.nodes[0].ends[0].x=1e25,
    d=>d.graph.edges.push(d.graph.edges[0]),
    d=>d.disabled=['mmA']
  ]) {
    const doc=G.example('ann');bad(doc);assert.throws(()=>G.read(JSON.stringify(doc)));
  }
});
test('Momentum is conserved at every vertex, also with parallel edges and chords',()=>{
  const ds=G.examples.map(e=>G.example(e.id));
  const h=G.blank('scalar'),nodes=Array.from({length:6},()=>put(h,'phi4'));
  for (const [i,n] of nodes.entries()) connect(h,n,2,nodes[(i+1)%nodes.length],0);
  connect(h,nodes[0],3,nodes[3],1);
  connect(h,nodes[2],3,nodes[4],1);ds.push(h);
  for (const d of ds) {
    const r=calculate(d),{momenta}=E.route(d.graph,r.states);
    const external=new Map(r.states.map(s=>[s.number,s.incoming?1:-1]));
    const coeff=(map,i)=>map.get(i)||0;
    for (const n of d.graph.nodes) {
      const b=new Map();
      for (const s of r.states.filter(a=>a.node===n.id)) b.set(s.number,s.incoming?1:-1);
      for (const e of d.graph.edges) for (const [k,v] of momenta.get(e.id)) {
        const a=Number(e.b.node===n.id)-Number(e.a.node===n.id);
        b.set(k,coeff(b,k)+a*v);
      }
      for(let i=1;i<=r.loops;i++) assert.equal(coeff(b,-i),0);
      for (const [i,v] of external) assert.equal(coeff(b,i)*external.get(1)||0,v*coeff(b,1)||0);
    }
  }
});
