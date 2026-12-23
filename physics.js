(() => {
  'use strict';
  const M=globalThis.FDModels,T=String.raw;
  const fields=M.fieldCatalog;
  fields.grav={id:'grav',kind:'graviton',label:'h',tex:'h',name:'重力子',charge:0,mass:'0'};
  fields.chi={id:'chi',kind:'scalar',label:'χ',tex:'\\chi',name:'実スカラー χ',charge:0,mass:'m_\\chi'};
  const G='重力と物質',P='重力子の自己相互作用',A='光子と重力',F='フェルミオンと重力';
  const leg=(field,flow=0)=>({field,flow}),h=()=>leg('grav'),a=()=>leg('A');
  const gravFields=Object.fromEntries(['grav','phi','chi','A','e','m'].map(id=>[id,fields[id]]));
  function gravityVertices(s) {
    // s=+1 for (+---) and s=-1 for (-+++). g is the selected background.
    // The covariant metric is G=g+kappa h. All momenta at each vertex enter it.
    const vertices=[];
    function add(id,group,legs,term,rule,derivative,compact='') {
      const label=legs.map(l=>l.flow===-1?fields[l.field].antiLabel:fields[l.field].label).join(' ');
      vertices.push({id,group,legs,term,rule,derivative,compact,label,gravity:true});
    }
    const pm=s===1?'+':'-',sgn=s===1?'':'-',neg=s===1?'-':'';
    const tensor=i=>`@L${i} @R${i}`;
    const pair=(i,j)=>`${tensor(i)},${tensor(j)}`;
    for (const id of ['phi','chi']) {
      const {tex:p,mass:m}=fields[id],b=()=>leg(id);
      const lag=T`\sqrt{-\det G}\bigl[${sgn}\tfrac12G^{ab}\partial_a${p}\,\partial_b${p}-\tfrac12 ${m}^2 ${p}^2\bigr]`;
      add(id+id+'H',G,[b(),b(),h()],T`\left.${lag}\right|_{h}`,
        T`${sgn}\frac{i\kappa}{2}\big[@P0^{@L2}@P1^{@R2}+@P1^{@L2}@P0^{@R2}-g^{@L2 @R2}(@P0\cdot @P1${pm}${m}^2)\big]`,'scalar');
      add(id+id+'HH',G,[b(),b(),h(),h()],T`\left.${lag}\right|_{h^2}`,
        T`\mathcal V_{${m}}^{${pair(2,3)}}(@P0,@P1)`,'scalar','scalar2');
    }
    for (const n of [1,2]) {
      add('AA'+'H'.repeat(n),A,[a(),a(),...Array.from({length:n},h)],
        T`\left.-\tfrac14\sqrt{-\det G}\,G^{ac}G^{bd}F_{ab}F_{cd}\right|_{h^{${n}}}`,
        T`\mathcal V_{AAh^{${n}}}^{@L0 @L1;\,${n===1?tensor(2):pair(2,3)}}(@P0,@P1)`,'photon','maxwell');
    }
    for (const id of ['e','m']) {
      const {tex,mass}=fields[id],p=tex.replace('^-',''),fermions=[leg(id,1),leg(id,-1)];
      add(id+id+'H',F,[...fermions,h()],T`-\tfrac{\kappa}{2}h_{ab}T^{ab}_{${p}}`,
        T`${neg}\frac{i\kappa}{8}\big[\gamma^{@L2}(@P1-@P0)^{@R2}+\gamma^{@R2}(@P1-@P0)^{@L2}${s===1?'-':'+'}2g^{@L2 @R2}(@S1-@S0-2${mass})\big]`,'fermion');
      add(id+id+'AH',F,[...fermions,a(),h()],
        T`${sgn}\tfrac{\kappa e}{2}h_{ab}\,\bar{${p}}(\gamma^a A^b-g^{ab}\gamma^c A_c)${p}`,
        T`${sgn}\frac{i\kappa e}{4}\big[\gamma^{@L3}g^{@R3 @L2}+\gamma^{@R3}g^{@L3 @L2}-2g^{@L3 @R3}\gamma^{@L2}\big]`,0);
    }
    for (const n of [3,4]) {
      const indices=Array.from({length:n},(_,i)=>tensor(i)).join(',');
      const momenta=Array.from({length:n},(_,i)=>'@P'+i).join(',');
      add('H'.repeat(n),P,Array.from({length:n},h),
        T`\left.${neg}\frac{2}{\kappa^2}\sqrt{-\det G}\,R[G]\right|_{h^${n}}`,
        T`\mathcal V_{h^${n}}^{${indices}}(${momenta})`,2,'einstein');
    }
    const order=['phiphiH','chichiH','AAH','eeH','HHH','HHHH','phiphiHH','chichiHH','AAHH','mmH','eeAH','mmAH'];
    return vertices.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
  }
  const electric=M.models.find(m=>m.id==='qed').vertices.filter(v=>v.id==='eeA'||v.id==='mmA');
  const gravity={id:'gravity',name:'重力相互作用 (GR)',fields:gravFields,
    description:'平坦時空での Einstein 重力。重力子 h、実スカラー φ・χ、光子、電子、ミューオンの最小結合。ヒッグスの h とは別のモデルです。',
    vertices:[...gravityVertices(1),...electric]};
  M.models.push(gravity);
  const plusGravity=new Map(gravityVertices(-1).map(v=>[v.id,v]));

  // Fields with one lower vector index change sign while gamma^mu and the
  // contravariant momentum components stay fixed. A triple gauge vertex has an
  // additional metric in its rule, and a derivative in its Lagrangian term.
  const flip=t=>t.startsWith('-')?t.slice(1):'-'+t;
  function convert(v) {
    if (v.gravity) return plusGravity.get(v.id);
    const kinds=v.legs.map(l=>fields[l.field]?.kind);
    const vectors=kinds.filter(k=>['photon','gluon','vector'].includes(k)).length;
    if (vectors===1&&kinds.includes('fermion')||vectors===2&&kinds.includes('scalar'))
      return {...v,term:flip(v.term),rule:flip(v.rule)};
    if (vectors===3) return {...v,term:flip(v.term)};
    return v;
  }
  const converted=new WeakMap();
  function forMetric(model,metric=1) {
    if (metric===1) return model;
    if (model.id==='custom') return {...model,metric:-1};
    if (!converted.has(model)) converted.set(model,{...model,metric:-1,vertices:model.vertices.map(convert)});
    return converted.get(model);
  }
  const baseDisplay=M.displayRule;
  function displayRule(v) {
    if (!v.gravity) return baseDisplay(v);
    const letters=['\\mu','\\nu','\\rho','\\sigma','\\alpha','\\beta','\\lambda','\\tau'],left=[],right=[];
    v.legs.forEach((l,i)=>{
      if (['photon','graviton'].includes(fields[l.field].kind)) left[i]=letters.shift();
      if (l.field==='grav') right[i]=letters.shift();
    });
    return v.rule.replace(/@L(\d)/g,(_,n)=>left[n]).replace(/@R(\d)/g,(_,n)=>right[n])
      .replace(/@P(\d)/g,(_,n)=>`k_{${+n+1}}`).replace(/@S(\d)/g,(_,n)=>`\\not\\!k_{${+n+1}}`);
  }

  // Finite tensor definitions keep four-graviton expressions readable, without
  // treating a multi-graviton vertex as an unspecified black box. D has no i or
  // kappa in it. Each distinguished derivative supplies -i*s and a factor kappa.
  function definitions(vertices,s) {
    const need=new Set(vertices.map(v=>v.compact).filter(Boolean));
    if (!need.size) return [];
    const rows=[
      T`s=${s===1?'+1':'-1'},\qquad G_{ab}=g_{ab}+\kappa h_{ab},\qquad\kappa^2=32\pi G_{\!N}`,
      T`X_{i,ab}=\tfrac12(\delta_a^{\mu_i}\delta_b^{\nu_i}+\delta_b^{\mu_i}\delta_a^{\nu_i}),\quad t_i=g^{ab}X_{i,ab}`,
      T`Y_{\emptyset}^{ab}=g^{ab},\quad Y_i^{ab}=-X_i^{ab},\quad Y_{ij}^{ab}=X_i^{ac}X_{j,c}{}^b+X_j^{ac}X_{i,c}{}^b`,
      T`J_{\emptyset}=1,\quad J_i=t_i/2,\quad J_{ij}=(t_i t_j-2X_i^{ab}X_{j,ab})/4`,
      T`Z_I^{ab}=\sum_{A\sqcup B=I}J_A Y_B^{ab},\qquad H_n=\{1,\dots,n\}`
    ];
    // i, j are local numbers of the graviton legs, in displayed vertex order.
    if (need.has('scalar2')) rows.push(
      T`\mathcal V_m^{\mu_1\nu_1,\mu_2\nu_2}(p,q)=-i\kappa^2\big[s\,p_a q_b Z_{12}^{ab}+m^2 J_{12}\big]`
    );
    if (need.has('maxwell')) rows.push(
      T`B_{ab}^{r}(p)=p_a\delta_b^r-p_b\delta_a^r`,
      T`\mathcal V_{AAh^n}^{rt;\,\mu_1\nu_1,\dots,\mu_n\nu_n}(p,q)=\frac{i\kappa^n}{2} B_{ab}^{r}(p) B_{cd}^{t}(q)\!\sum_{A\sqcup B=H_n}\! Z_A^{ac}Y_B^{bd},\quad n=1,2`
    );
    if (need.has('einstein')) rows.push(
      T`D_{i|A}{}^a{}_{bc}=\tfrac12 Y_A^{ad}(k_{i,b}X_{i,dc}+k_{i,c}X_{i,db}-k_{i,d}X_{i,bc})`,
      T`\mathcal V_{h^n}^{\mu_1\nu_1,\dots,\mu_n\nu_n}(k_1,\dots,k_n)=2i s\kappa^{n-2}\!\!\sum_{\substack{i,j\in H_n\\i\ne j}}\!\!\sum_{A\sqcup B\sqcup C=H_n\setminus\{i,j\}}\!\! Z_A^{bc}`,
      T`\qquad{}\times\left(D_{i|B}{}^a{}_{bd}D_{j|C}{}^d{}_{ca}-D_{i|B}{}^a{}_{bc}D_{j|C}{}^d{}_{ad}\right),\quad n=3,4`
    );
    return rows;
  }
  Object.assign(M,{forMetric,displayRule,definitions});
})();
