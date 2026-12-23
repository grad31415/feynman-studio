(()=>{
  'use strict';
  // Physical fields. A positive flow is an arrow leaving the vertex.
  // Every vertex is listed in slot order. @L, @C, @P are replaced by the
  // Lorentz index, colour index and *incoming* momentum of that slot.
  const T = String.raw;
  const f = (field,flow=0) => ({field,flow});
  const catalog = {};
  function field(id,name,label,tex,kind,mass,charge=0,antiLabel='',antiTex='',color=false) {
    catalog[id] = {id,name,label,tex,kind,mass,charge,antiLabel,antiTex,color};
  }
  field('A','光子','γ','\\gamma','photon','0');
  field('Z','Z ボソン','Z','Z','vector','m_Z');
  field('W','W ボソン','W⁺','W^+','vector','m_W',1,'W⁻','W^-');
  field('G','グルーオン','g','g','gluon','0',0,'','',true);
  field('h','ヒッグス粒子','h','h','scalar','m_h');
  field('S','一重項スカラー','S','S','scalar','m_S');
  field('phi','実スカラー','φ','\\phi','scalar','m_\\phi');
  field('psi','ディラック粒子','ψ','\\psi','fermion','m_\\psi',0,'ψ̅','\\bar\\psi');
  const leptons = ['e','m','tau'], upper = ['u','c','t'], lower = ['d','s','b'];
  const quarks = ['u','d','s','c','b','t'];
  for (const [i,l] of leptons.entries()) {
    const name=['電子','ミューオン','タウ'][i], code=['e','\\mu','\\tau'][i], lab=['e','μ','τ'][i];
    field(l,name,lab+'⁻',code+'^-','fermion','m_{'+code+'}',-1,lab+'⁺',code+'^+');
    field('n'+l,name+'ニュートリノ','ν'+lab,'\\nu_{'+code+'}','fermion','0',0,'ν̅'+lab,'\\bar\\nu_{'+code+'}');
  }
  for (const [i,q] of quarks.entries()) {
    field(q,['アップ','ダウン','ストレンジ','チャーム','ボトム','トップ'][i]+'クォーク',q,q,
      'fermion','m_'+q,upper.includes(q)?2/3:-1/3,q+'̅','\\bar '+q,true);
  }
  const all=[];
  function add(id,group,legs,term,rule) {
    const label=legs.map(l=>l.flow===-1?catalog[l.field].antiLabel||catalog[l.field].label:catalog[l.field].label).join(' ');
    all.push({id,group,legs,term,rule,label});
  }
  const em='電磁相互作用',nc='中性カレント',cc='荷電カレント',higgs='ヒッグス',strong='強い相互作用',
    weak='ゲージ自己相互作用',portal='ヒッグスポータル',scalar='スカラー相互作用',yukawa='湯川相互作用';
  const ff=(a,b,c,sign)=>[f(a,1),f(b,-1),f(c,sign)];
  const delta=T`\delta_{@C0 @C1}`;
  const symbol=id=>catalog[id].tex.replace('^-','');
  const current=(a,b,op)=>T`\bar{${symbol(a)}}${op}\,{${symbol(b)}}`;
  // Romão & Silva, arXiv:1209.6213, sections 4 and 5.
  // eta_e = -1, eta = eta_Z = eta_s = +1. e is positive.
  for (const id of [...leptons,...quarks,...leptons.map(l=>'n'+l)]) {
    const a=catalog[id], col=a.color?delta:'', high=upper.includes(id)||id.startsWith('n');
    const charge=a.charge===-1?'-':a.charge>0?T`\frac{2}{3}`:T`-\frac{1}{3}`;
    if (a.charge) {
      add(id+id+'A',em,ff(id,id,'A'),
        T`${charge}e\,${current(id,id,'\\gamma^\\mu')} A_\mu`,
        T`${charge}i e\gamma^{@L2}${col}`);
      add(id+id+'h',higgs,ff(id,id,'h'),
        T`-\frac{${a.mass}}{v}h\,${current(id,id,'')}`,T`-i\frac{${a.mass}}{v}${col}`);
    }
    const weakCharge=(high?'': '-')+T`\tfrac{1}{2}P_L`+(!a.charge?'':a.charge===-1?'+s_W^2':a.charge>0?T`-\tfrac{2}{3}s_W^2`:T`+\tfrac{1}{3}s_W^2`);
    const zOp=T`\gamma^{@L2}\left(${weakCharge}\right)`;
    add(id+id+'Z',nc,ff(id,id,'Z'),
      T`-\frac{g}{c_W}${current(id,id,zOp.replace('@L2','\\mu'))}Z_\mu`,
      T`-\frac{i g}{c_W}${zOp}${col}`);
    if (a.color) {
      add(id+id+'G',strong,ff(id,id,'G'),T`-g_s\,${current(id,id,'\\gamma^\\mu T^a')}G^a_\mu`,
        T`-i g_s\gamma^{@L2}(T^{@C2})_{@C0 @C1}`);
    }
  }
  function charged(a,b,quark) {
    for (const [x,y,sign] of [[a,b,-1],[b,a,1]]) {
      const ckm=quark?'V_{'+a+b+'}'+(sign>0?'^{*}':''):'';
      add(x+y+'W',cc,ff(x,y,'W',sign),
        T`-\frac{g}{\sqrt{2}}${ckm}\,${current(x,y,'\\gamma^\\mu P_L')}W^{${sign>0?'-':'+'}}_\mu`,
        T`-\frac{i g}{\sqrt{2}}${ckm}\gamma^{@L2}P_L${quark?delta:''}`);
    }
  }
  for (const l of leptons) charged('n'+l,l,false);
  for (const u of upper) for (const d of lower) charged(u,d,true);
  const Wm=f('W',1), Wp=f('W',-1);
  const metric=(i,j)=>`g^{@L${i} @L${j}}`;
  const trilinear='\\big['+[0,1,2].map(i=>{
    const j=(i+1)%3,k=(i+2)%3;
    return metric(i,j)+`(@P${i}-@P${j})^{@L${k}}`;
  }).join('+')+'\\big]';
  add('GGG',strong,[f('G'),f('G'),f('G')],
    T`g_s f^{abc}(\partial_\mu G_\nu^a)G^{b\mu}G^{c\nu}`,
    T`-g_s f^{@C0 @C1 @C2}${trilinear}`);
  const quartic=[[1,2,3],[2,3,1],[3,1,2]].map(([i,j,k])=>
    `f^{@D @C0 @C${i}} f^{@D @C${j} @C${k}}(${metric(0,j)}${metric(i,k)}-${metric(0,k)}${metric(i,j)})`).join('+');
  add('GGGG',strong,Array.from({length:4},()=>f('G')),
    T`-\frac{g_s^2}{4} f^{abc} f^{ade} G_\mu^b G_\nu^c G^{d\mu} G^{e\nu}`,T`-i g_s^2\big[${quartic}\big]`);
  for (const b of ['A','Z']) {
    const e=b==='A'?'-e':'g c_W';
    const term=T`i(${e})\big[(\partial_\mu W^-_\nu-\partial_\nu W^-_\mu) W^{+\mu}${b}^\nu
      -(\partial_\mu W^+_\nu-\partial_\nu W^+_\mu) W^{-\mu}${b}^\nu
      -(\partial_\mu ${b}_\nu-\partial_\nu ${b}_\mu)W^{+\mu}W^{-\nu}\big]`.replace(/\s+/g,' ');
    add('WW'+b,weak,[Wm,Wp,f(b)],term,(b==='A'?'i e':'-i g c_W')+trilinear);
  }
  const w4=T`\big[2${metric(0,1)}${metric(2,3)}-${metric(0,2)}${metric(1,3)}-${metric(0,3)}${metric(1,2)}\big]`;
  for (const [a,b,c,r] of [['A','A','-e^2','-i e^2'],['Z','Z','-g^2 c_W^2','-i g^2 c_W^2'],['A','Z','2 e g c_W','i e g c_W']]) {
    add('WW'+a+b,weak,[Wp,Wm,f(a),f(b)],a===b?
      T`${c}\big[(W^+\!\cdot W^-)${a}^2-(W^+\!\cdot ${a})(W^-\!\cdot ${a})\big]`:
      T`e g c_W\big[2(W^+\!\cdot W^-)(A\!\cdot Z)-(W^+\!\cdot A)(W^-\!\cdot Z)-(W^+\!\cdot Z)(W^-\!\cdot A)\big]`,r+w4);
  }
  add('WWWW',weak,[Wp,Wp,Wm,Wm],
    T`\frac{g^2}{2}\big[(W^+\!\cdot W^+)(W^-\!\cdot W^-)-(W^+\!\cdot W^-)^2\big]`,
    T`i g^2${w4}`);
  for (const v of ['W','Z']) {
    const pair=v==='W'?[Wp,Wm]:[f('Z'),f('Z')];
    const prod=v==='W'?T`W^+_\mu W^{-\mu}`:T`Z_\mu Z^\mu`;
    for (const n of [1,2]) {
      const h=n===1?'h':'h^2',d=n===1?'v':'v^2',factor=(n===1?2:1)/(v==='Z'?2:1);
      add('h'.repeat(n)+v+v,higgs,[...Array.from({length:n},()=>f('h')),...pair],
        T`\frac{${factor===2?'2':''}m_${v}^2}{${factor===0.5?'2':''}${d}}${h}\,${prod}`,
        T`\frac{2 i m_${v}^2}{${d}}${metric(n,n+1)}`);
    }
  }
  add('hhh',higgs,[f('h'),f('h'),f('h')],T`-\frac{m_h^2}{2v}h^3`,T`-\frac{3i m_h^2}{v}`);
  add('hhhh',higgs,Array.from({length:4},()=>f('h')),T`-\frac{m_h^2}{8v^2}h^4`,T`-\frac{3i m_h^2}{v^2}`);
  // L includes -lambda_HS S^2 H†H/2. The vev contribution is absorbed in m_S.
  add('hSS',portal,[f('h'),f('S'),f('S')],T`-\frac{\lambda_{HS}v}{2}hS^2`,T`-i\lambda_{HS}v`);
  add('hhSS',portal,[f('h'),f('h'),f('S'),f('S')],T`-\frac{\lambda_{HS}}{4}h^2S^2`,T`-i\lambda_{HS}`);
  add('SSSS',portal,Array.from({length:4},()=>f('S')),T`-\frac{\lambda_S}{4!}S^4`,T`-i\lambda_S`);
  add('psipsiphi',yukawa,ff('psi','psi','phi'),T`-y\phi\bar\psi\psi`,T`-i y`);
  for (const [n,p] of [[3,'g'],[4,'\\lambda'],[6,'\\kappa']]) {
    add('phi'+n,scalar,Array.from({length:n},()=>f('phi')),T`-\frac{${p}}{${n}!}\phi^${n}`,`-i${p==='g'?' g':p}`);
  }
  const preferred=['eeA','mmA','uuG','GGG','eeZ','neeW','hWW','hhh','tautauA','ddG','mmZ','hZZ','hhWW','hhhh','WWA','WWZ'];
  const models=[];
  function preset(id,name,description,groups,filter=()=>true,first=preferred) {
    const rank=v=>first.includes(v.id)?first.indexOf(v.id):first.length;
    const vertices=all.filter(v=>groups.includes(v.group)&&filter(v)).sort((a,b)=>rank(a)-rank(b)||groups.indexOf(a.group)-groups.indexOf(b.group));
    const fields=Object.fromEntries(vertices.flatMap(v=>v.legs.map(l=>[l.field,catalog[l.field]])));
    models.push({id,name,description,fields,vertices});
  }
  const sm=[em,cc,nc,strong,higgs,weak];
  preset('sm','標準模型 (SM)','3世代のクォーク・レプトン、ゲージ粒子、ヒッグス粒子の相互作用。ニュートリノは質量ゼロ。',sm);
  preset('scalar','実スカラー場','実スカラー場の3点・4点・6点相互作用。多項式は自由入力にも対応。',[scalar]);
  preset('yukawa','湯川理論','実スカラー場とディラック場の湯川相互作用とスカラー自己相互作用。',[yukawa,scalar]);
  preset('qed','量子電磁力学 (QED)','電子・ミューオン・タウと光子の相互作用。',[em],v=>leptons.includes(v.legs[0].field));
  preset('qcd','量子色力学 (QCD)','6種類のクォークとグルーオンの相互作用。',[strong]);
  preset('bsm','ヒッグスポータル (BSM)','標準模型に Z₂ 対称な実一重項 S を追加。真空期待値は ⟨S⟩ = 0。',[portal,...sm],()=>true,['hSS','hhSS','SSSS','hhh','hWW','hZZ','eeh','tth',...preferred]);
  function displayRule(v) {
    const lorentz=['\\mu','\\nu','\\rho','\\sigma'],adj=['a','b','c','d'],fund=['i','j'];
    const L=[],C=[];
    v.legs.forEach(({field},i)=>{
      const kind=catalog[field]?.kind;
      if (['vector','photon','gluon'].includes(kind)) L[i]=lorentz.shift();
      if (kind==='gluon') C[i]=adj.shift();
      if (catalog[field]?.color && kind==='fermion') C[i]=fund.shift();
    });
    return v.rule.replace(/@L(\d)/g,(_,i)=>L[i]).replace(/@C(\d)/g,(_,i)=>C[i])
      .replace(/@P(\d)/g,(_,i)=>`k_{${+i+1}}`).replace(/@D/g,'r');
  }
  globalThis.FDModels={models,displayRule,fieldCatalog:catalog};
  if (typeof module==='object'&&module.exports) require('./physics.js');
})();
