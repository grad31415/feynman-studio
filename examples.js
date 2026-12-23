(()=>{
  'use strict';
  const G=globalThis.FDGraph, M=globalThis.FDModels;
  // Each digit is an external momentum label. Each letter pairs two ports of
  // the same field. The slot order is checked against the actual Lagrangian.
  const four=[[-288,-120],[-288,120],[288,-120],[288,120]],two=[[-270,0],[270,0]];
  const layouts={
    s:[[[-112,0],[112,0]],four],
    t:[[[0,-99],[0,99]],four],
    u:[[[-36,-93],[-36,93]],[[-290,-132],[-290,132],[290,-170],[290,170]]],
    x:[[[0,0]],four],
    one:[[[0,0]],[[-215,0],[202,-130],[202,130]]],
    decay:[[[-110,0],[110,0]],[[-298,70],[-175,-136],four[2],four[3]]],
    six:[[[0,0]],[[-260,-110],[-260,110],[135,-185],[275,-64],[275,64],[135,185]]],
    three:[[[-92,0],[86,0]],[four[0],four[1],[238,-145],[295,0],[238,145]]],
    rad:[[[-136,0],[0,0],[136,0]],[four[0],four[1],four[2],four[3],[0,-160]]],
    isr:[[[-180,-90],[-50,0],[125,0]],[[-325,-90],[-245,130],[305,-120],[305,120],[-102,-213]]],
    fsr:[[[-132,0],[42,0],[182,-93]],[[-312,-120],[-312,120],[327,-93],[244,130],[108,-223]]],
    trip:[[[0,-146],[0,0],[0,146]],[[-239,-151],[-239,151],[239,-180],[239,0],[239,180]]],
    fusion:[[[-69,-117],[-69,117],[90,0]],[four[0],four[1],[84,-218],[84,218],[300,0]]],
    cascade:[[[-130,0],[66,-111],[66,111]],[[-315,0],[279,-187],[279,-55],[279,55],[279,187]]],
    self:[[[-112,0],[112,0]],two],
    tad:[[[0,42]],[[-228,42],[228,42]]],
    square:[[[-112,-88],[112,-88],[112,88],[-112,88]],[[-288,-144],[-288,144],[288,-144],[288,144]]],
    triangle:[[[-116,0],[95,-113],[95,113]],[[-298,0],[268,-137],[268,137]]],
    inverse:[[[116,0],[-95,-113],[-95,113]],[[-268,-137],[-268,137],[298,0]]],
    correction:[[[-135,0],[65,-106],[65,106]],[[-297,0],[267,-138],[267,138]]],
    insertion:[[[-175,0],[-74,0],[74,0],[175,0]],[[-328,-121],[-328,121],[328,-121],[328,121]]],
    rung:[[[-159,0],[0,0],[159,0]],[[-319,-135],[-319,135],[319,-135],[319,135]]],
    triangle4:[[[0,-96],[-113,92],[113,92]],[[-276,-126],[-276,130],[276,-126],[276,130]]]
  };
  const examples=[],recipes=new Map();
  const groups={scalar:'スカラー',custom:'スカラー',yukawa:'湯川',qed:'QED',qcd:'QCD',sm:'電弱',bsm:'BSM',gravity:'重力'};
  function add(id,modelId,title,note,reaction,layout,recipe,tip='',options={}) {
    const [initial,final]=reaction.split(' > ').map(s=>s.split(' '));
    const particles=[...initial,...final],slots=recipe.split(' ').map(t=>t.split(':'));
    const loops=(slots.reduce((a,[_,p])=>a+p.length,0)-particles.length)/2-slots.length+1;
    const fields=options.text?M.parseScalar(options.text).fields:M.fieldCatalog;
    const tex=side=>side.map(p=>p.startsWith('~')?fields[p.slice(1)].antiTex:fields[p].tex).join('\\,');
    const channel=options.group||groups[modelId];
    const number=examples.length+1;
    const meta={id,modelId,title,note,tip,number,group:channel,tex:tex(initial)+'\\to '+tex(final),loops,reaction,
      names:particles.map(p=>fields[p.replace('~','')].name).join(' ')};
    examples.push(meta);
    recipes.set(id,{meta,slots,layout,particles,inputs:initial.length,text:options.text});
  }
  function example(id='phi',metric=1) {
    const recipe=recipes.get(id);
    if (!recipe) throw Error('この作例は登録されていません。');
    const {meta,slots,layout,particles,inputs,text}=recipe;
    const d={...G.blank(meta.modelId,text),metric,title:meta.title,exampleId:id};
    const model=G.resolve(d),g=d.graph,[centers,ends]=layouts[layout];
    const pairs=new Map(),states=new Map();
    if (centers.length!==slots.length||particles.length!==ends.length) throw Error(id+' 配置数が不正です');
    for (const [i,[name,chars]] of slots.entries()) {
      const type=name.startsWith('#')?model.vertices[Number(name.slice(1))].id:name;
      const n=G.insert(model,g,type,...centers[i]);
      if (n.ends.length!==chars.length) throw Error(id+' '+name+' 脚数が不正です');
      [...chars].forEach((c,port)=>{
        const ref={node:n.id,port};
        if (/\d/.test(c)) states.set(+c,ref);
        else if (pairs.has(c)) {
          const other=pairs.get(c);
          G.connect(model,g,other,ref);pairs.delete(c);
          for (const [a,b] of [[ref,other],[other,ref]]) {
            const p=G.nodeAt(g,a.node),q=G.nodeAt(g,b.node);
            if (p!==q) Object.assign(G.end(g,a),{x:p.x+.32*(q.x-p.x),y:p.y+.32*(q.y-p.y),incoming:p.x>q.x});
          }
        } else pairs.set(c,ref);
      });
    }
    if (pairs.size||states.size!==particles.length) throw Error(id+' 外線か内部線が不正です');
    particles.forEach((p,i)=>{
      const r=states.get(i+1),leg=G.leg(model,g,r),point=G.end(g,r),[x,y]=ends[i];
      Object.assign(point,{x,y,number:i+1,incoming:i<inputs});
      const name=(G.particle(model.fields[leg.field],leg,point).anti?'~':'')+leg.field;
      if (p!==name) throw Error(`${id} p${i+1} ${p} と ${name} が不一致です`);
    });
    G.check(model,g);
    return d;
  }
  const phis='phi phi > phi phi',leptons='e ~e > m ~m',gg='G G > G G',ee='e ~e > e ~e';
  const qed={group:'QED'},higgs={group:'ヒッグス'};
  // Keep the original thirteen diagrams and their identifiers.
  add('ann','sm','電子・陽電子の対消滅','光子交換 · s',leptons,'s','eeA:21a mmA:34a','同じ外線で Z 交換図と比較できます。',qed);
  add('z','sm','Z ボソン交換','中性カレント · s',leptons,'s','eeZ:21a mmZ:34a','左手成分に作用する射影子と Z の縦成分を確認できます。');
  add('qed','qed','電子・ミューオン散乱','光子交換 · t','e m > e m','t','eeA:31a mmA:42a','内部光子の運動量は p₁ − p₃ です。');
  add('compton','qed','コンプトン散乱','電子交換 · s','e A > e A','s','eeA:a12 eeA:3a4','入射光子を先に吸収します。u チャネルとの和で Ward 恒等式を確認できます。');
  add('phi','scalar','スカラー散乱','3点頂点 × 2 · s',phis,'s','phi3:12a phi3:34a','同種粒子の s、t、u の3チャネルを比較できます。');
  add('contact','scalar','4点接触相互作用','φ⁴ 頂点',phis,'x','phi4:1234','相互作用項の 4! は同じ場を微分する際の順列数と打ち消し合います。');
  add('yukawa','yukawa','湯川相互作用','スカラー交換 · s','psi ~psi > psi ~psi','s','psipsiphi:21a psipsiphi:34a','スカラー交換ではベクトル交換と違い、頂点に γ 行列が入りません。');
  add('qcd','qcd','クォーク対の消滅','グルーオン交換 · s','u ~u > d ~d','s','uuG:21a ddG:34a','2つの色カレントを随伴表現の添字で縮約します。');
  add('gluon','qcd','グルーオン散乱','4グルーオン頂点',gg,'x','GGGG:1234','接触頂点の色因子には3通りの構造定数の積が含まれます。');
  add('decay','sm','ミューオン崩壊','仮想 W⁻ の交換','m > nm e ~ne','decay','nmmW:21a eneW:34a','W の質量に比べて十分小さい運動量では4フェルミ相互作用に近づきます。');
  add('higgs','sm','ヒッグスとベクトル粒子','ヒッグス交換 · s','W ~W > Z Z','s','hWW:a12 hZZ:a34','W と Z の質量に比例する結合を見比べられます。',higgs);
  add('portal','bsm','ヒッグスポータル','一重項スカラー · s','S S > Z Z','s','hSS:a12 hZZ:a34','Z₂ 偶の SS 対からヒッグスを介して Z 対を作ります。');
  add('bubble','scalar','スカラーの1ループ','φ⁴ バブル · s',phis,'s','phi4:12ab phi4:34ab','2本の同じ内部線を交換できるため、対称因子は 1/2 です。');

  // 14–24. Self-couplings, user-defined fields and Yukawa interactions.
  add('phi-t','scalar','スカラー散乱','3点頂点 × 2 · t',phis,'t','phi3:13a phi3:24a','内部運動量の二乗は t = (p₁ − p₃)² です。');
  add('phi-u','scalar','スカラー散乱','3点頂点 × 2 · u',phis,'u','phi3:14a phi3:23a','線の交差には相互作用がありません。黒い点だけが頂点です。');
  add('phi6','scalar','6点接触相互作用','φ⁶ による 2 → 4','phi phi > phi phi phi phi','six','phi6:123456','このモデルでの κ は6点結合で、重力モデルの κ とは独立です。');
  add('phi5','scalar','スカラーの多粒子生成','φ³ と φ⁴','phi phi > phi phi phi','three','phi3:12a phi4:a345','内部線1本で3点頂点と4点頂点をつないだ例です。');
  add('chain','scalar','スカラーの連鎖生成','3点頂点 × 3','phi phi > phi phi phi','rad','phi3:12a phi3:a5b phi3:b34','中心の頂点から p₅ を放出し、異なる2本の仮想線を作ります。');
  add('mixed','custom','2種類の実スカラー','自由入力 · φ²χ²','phi chi > phi chi','x','#0:1324','ラグランジアンの式で係数を変え、その場で頂点因子を比較できます。',{text:'fields: phi, chi\n- lambda/4 phi^2 chi^2'});
  add('cascade','custom','スカラーの逐次崩壊','自由入力 · X → χχ → 4φ','X > phi phi phi phi','cascade','#0:1ab #1:a23 #1:b45','中間粒子も実粒子として生成するには m_X > 2m_χ、m_χ > 2m_φ が必要です。',{text:'fields: X, chi, phi\n- g/2 X chi^2 - y/2 chi phi^2'});
  add('y-decay','yukawa','スカラーの対崩壊','湯川の3点頂点','phi > psi ~psi','one','psipsiphi:231','崩壊には m_φ > 2m_ψ が必要です。');
  add('y-t','yukawa','フェルミオン対の散乱','スカラー交換 · t','psi ~psi > psi ~psi','t','psipsiphi:31a psipsiphi:24a','s チャネルと比較するとフェルミオン線の結び方が変わります。');
  add('y-comp','yukawa','スカラーのコンプトン散乱','ψ 交換 · s','psi phi > psi phi','s','psipsiphi:a12 psipsiphi:3a4','内部フェルミオンにはスラッシュ付きの運動量が入ります。');
  add('y-comp-u','yukawa','スカラーのコンプトン散乱','ψ 交換 · u','psi phi > psi phi','u','psipsiphi:a14 psipsiphi:3a2','スカラーを先に放出する順序です。');
  // 25–35. QED channel comparisons and radiation.
  add('compton-u','qed','コンプトン散乱','電子交換 · u','e A > e A','u','eeA:a14 eeA:3a2','出射光子を先に放出します。s チャネルと外線の番号は共通です。');
  add('moller-t','qed','Møller 散乱','直接項 · t','e e > e e','t','eeA:31a eeA:42a','交換項と合わせると同種フェルミオンの反対称性が現れます。');
  add('moller-u','qed','Møller 散乱','交換項 · u','e e > e e','u','eeA:41a eeA:32a','終状態の電子を入れ替えるため、直接項に対して負の符号を持ちます。');
  add('bhabha-s','qed','Bhabha 散乱','対消滅 · s',ee,'s','eeA:21a eeA:34a','陽電子と電子が一度仮想光子になります。');
  add('bhabha-t','qed','Bhabha 散乱','散乱 · t',ee,'t','eeA:31a eeA:24a','s チャネルとフェルミオンの外線順序を比較してください。');
  add('two-a','qed','2光子への対消滅','電子交換 · t','e ~e > A A','t','eeA:a13 eeA:2a4','同じ2つの光子を交換した u チャネルもあります。');
  add('two-a-u','qed','2光子への対消滅','電子交換 · u','e ~e > A A','u','eeA:a14 eeA:2a3','光子を入れ替えてもフェルミオン交換の負符号は生じません。');
  add('pair','qed','光子衝突による対生成','Breit–Wheeler · t','A A > e ~e','t','eeA:3a1 eeA:a42','逆反応の対消滅図と外線の波動関数を比較できます。');
  add('isr','qed','初期状態からの光子放射','入射電子からの放射','e ~e > m ~m A','isr','eeA:a15 eeA:2ab mmA:34b','放射後の仮想電子と、対消滅で生じる仮想光子の両方が現れます。');
  add('fsr','qed','終状態からの光子放射','出射 μ⁻ からの放射','e ~e > m ~m A','fsr','eeA:21a mmA:b4a mmA:3b5','初期状態放射の図と、内部線の極の位置を比較できます。');
  add('three-a','qed','3光子への対消滅','放射順序 3 → 4 → 5','e ~e > A A A','trip','eeA:a13 eeA:ba4 eeA:2b5','3つの光子を並べ替えた6通りのうちの1つです。');
  // 36–46. Strong interactions.
  add('ud','qcd','異種クォーク散乱','グルーオン交換 · t','u d > u d','t','uuG:31a ddG:42a','フレーバーが異なる2本のクォーク線を結びます。');
  add('uu-t','qcd','同種クォーク散乱','直接項 · t','u u > u u','t','uuG:31a uuG:42a','交換項ではスピノルと同時に色添字の対応も変わります。');
  add('uu-u','qcd','同種クォーク散乱','交換項 · u','u u > u u','u','uuG:41a uuG:32a','同一フレーバーのため、交換項にはフェルミオンの相対負符号が付きます。');
  for (const [c,r] of [['s','uuG:21a GGG:a34'],['t','uuG:a13 uuG:2a4'],['u','uuG:a14 uuG:2a3']])
    add('qq-gg-'+c,'qcd','グルーオン対生成',(c==='s'?'グルーオン':'クォーク')+'交換 · '+c,'u ~u > G G',c,r,
      c==='s'?'非可換なゲージ群の3グルーオン結合が入ります。':'交換するグルーオンの順序に応じて色行列の積の順序が変わります。');
  for (const [c,r] of [['s','12a a34'],['t','13a 24a'],['u','14a 23a']])
    add('gg-'+c,'qcd','グルーオン散乱','3点頂点 × 2 · '+c,gg,c,r.split(' ').map(p=>'GGG:'+p).join(' '),'3つの交換図と4点接触図を合わせるのがツリーの散乱振幅です。');
  add('qg','qcd','クォーク・グルーオン散乱','非可換ゲージ結合 · t','u G > u G','t','uuG:31a GGG:24a','QED のコンプトン散乱にない3ゲージ粒子頂点を使います。');
  add('tt','qcd','トップ対生成','グルーオン融合 · t','G G > t ~t','t','ttG:3a1 ttG:a42','内部フェルミオンの質量 m_t を保持しています。');

  // 47–63. Charged and neutral currents, gauge self-couplings, Higgs physics.
  add('w-decay','sm','W ボソンの崩壊','電子と反ニュートリノ','~W > e ~ne','one','eneW:231','カレントには左手射影子 P_L が現れます。');
  add('z-decay','sm','Z ボソンの崩壊','ボトムクォーク対','Z > b ~b','one','bbZ:231','同じボトム対へのヒッグス崩壊とスピン構造を比較できます。');
  add('top-decay','sm','トップクォーク崩壊','b と W⁺','t > b W','one','btW:213','この矢印の向きでは CKM 行列の複素共役が現れます。');
  add('bottom','sm','セミレプトニック崩壊','b → c と仮想 W⁻','b > c e ~ne','decay','cbW:21a eneW:34a','クォークレベルの図です。ハドロンの形状因子は含みません。');
  add('nu-cc','sm','ニュートリノ散乱','荷電カレント · t','nm d > m u','t','mnmW:31a udW:42a','W を交換してレプトンとクォークの電荷が変わります。');
  add('nu-nc','sm','ニュートリノ散乱','中性カレント · t','nm e > nm e','t','nmnmZ:31a eeZ:42a','ニュートリノには電荷がなく、Z の左手カレントのみが残ります。');
  add('ww-a','sm','W 対生成','光子交換 · s','e ~e > ~W W','s','eeA:21a WWA:43a','光子・Z・ニュートリノ交換の3図でゲージ結合の関係を調べられます。');
  add('ww-z','sm','W 対生成','Z 交換 · s','e ~e > ~W W','s','eeZ:21a WWZ:43a','光子交換と3点ゲージ頂点の結合定数が異なります。');
  add('ww-nu','sm','W 対生成','電子ニュートリノ交換 · t','e ~e > ~W W','t','neeW:a13 eneW:2a4','2つの荷電カレントが質量ゼロの内部ニュートリノを介してつながります。');
  add('aa-ww','sm','光子衝突による W 対生成','WWγγ 接触項','A A > ~W W','x','WWAA:3412','4点接触項は W 交換図と組み合わさります。');
  add('ww-zz','sm','ベクトルボソン散乱','WWZZ 接触項','W ~W > Z Z','x','WWZZ:1234','ヒッグス交換と同一の外線を持つゲージ頂点です。');
  add('h-b','sm','ヒッグスの崩壊','ボトムクォーク対','h > b ~b','one','bbh:231','湯川結合の大きさはボトムクォーク質量に比例します。',higgs);
  add('zh','sm','ヒッグス随伴生成','Higgsstrahlung','e ~e > Z h','s','eeZ:21a hZZ:4a3','仮想 Z から Z とヒッグスを作ります。',higgs);
  add('fusion','sm','W 融合によるヒッグス生成','2本の仮想 W','e ~e > ne ~ne h','fusion','neeW:31a eneW:24b hWW:5ba','入射電子と陽電子がそれぞれ W を放出し、中央でヒッグスを生成します。',higgs);
  add('four-l','sm','ヒッグスから4レプトン','Z と仮想 Z を介した崩壊','h > e ~e m ~m','cascade','hZZ:1ab eeZ:23a mmZ:45b','125 GeV 付近のヒッグスでは、2本の Z の少なくとも一方は仮想粒子です。',higgs);
  add('ww-hh','sm','ヒッグス対生成','hhWW 接触項','W ~W > h h','x','hhWW:3412','4点頂点にはヒッグス場を2回微分する組合せ因子が含まれます。',higgs);
  add('hh','sm','ヒッグス同士の散乱','自己結合 · s','h h > h h','s','hhh:12a hhh:34a','3点自己結合を2個用いた交換図です。',higgs);
  // 64–69. Z₂-symmetric Higgs portal.
  add('ss-hh','bsm','ポータルでのヒッグス対生成','hhSS 接触項','S S > h h','x','hhSS:3412','ヒッグスを2本含むポータル結合です。');
  add('ss-hhs','bsm','ポータルでのヒッグス対生成','ヒッグス交換 · s','S S > h h','s','hSS:a12 hhh:a34','ポータル結合とヒッグスの3点自己結合を使います。');
  add('ss-hht','bsm','ポータルでのヒッグス対生成','一重項交換 · t','S S > h h','t','hSS:31a hSS:42a','内部線も Z₂ 奇の粒子 S です。');
  add('ss-b','bsm','一重項の対消滅','ヒッグスを介した b 対','S S > b ~b','s','hSS:a12 bbh:34a','終状態への結合はボトムクォーク質量に比例します。');
  add('invisible','bsm','ヒッグスの不可視崩壊','安定な一重項対','h > S S','one','hSS:123','2m_S < m_h のときに運動学的に可能な崩壊です。');
  add('ssss','bsm','一重項の自己散乱','S⁴ 頂点','S S > S S','x','SSSS:1234','ヒッグスを介さず、一重項の自己結合だけを含む図です。');

  // 70–84. Ultraviolet power counting and symmetry examples.
  add('tadpole','scalar','スカラーのタドポール','φ⁴ の自己収縮','phi > phi','tad','phi4:12aa','外線にはループ運動量が流れません。自己収縮の対称因子は 1/2 です。');
  add('phi-self','scalar','スカラーの自己エネルギー','φ³ バブル','phi > phi','self','phi3:1ab phi3:2ab','4次元で2本の内部スカラー線がループ積分の4次をちょうど相殺します。');
  add('sunset','scalar','サンセット図','φ⁴ · 重なり合う部分発散','phi > phi','self','phi4:1abc phi4:2abc','3本から2本を選ぶ3通りの1ループ部分図を「発散次数」で確認できます。');
  add('double-bubble','scalar','二重バブル','φ⁴ · 連続した2ループ',phis,'rung','phi4:12ab phi4:abcd phi4:34cd','2つの1ループ部分図は中央の頂点を共有します。');
  add('phi-box','scalar','スカラーのボックス図','φ³ 頂点 × 4',phis,'square','phi3:1ad phi3:3ab phi3:4bc phi3:2cd','4本の内部線にループ運動量が流れます。');
  add('e-self','qed','電子の自己エネルギー','電子と光子のループ','e > e','self','eeA:a1b eeA:2ab','表面的には1次ですが、最高次の奇関数を積分すると対数次数まで下がります。');
  add('vp','qed','光子の真空偏極','電子ループ · Ward 恒等式','A > A','self','eeA:ab1 eeA:ba2','発散次数は外部波動関数を除いた2点関数について判定します。');
  add('vp-insert','qed','真空偏極の挿入','仮想光子上の電子ループ',leptons,'insertion','eeA:21a eeA:bca eeA:cbd mmA:34d','入射側と出射側の光子伝播関数は固定運動量を運び、UV 次数には入りません。');
  add('vertex-qed','qed','電子の頂点補正','QED の三角形','A > e ~e','correction','eeA:ab1 eeA:2ac eeA:b3c','非零の運動量移行を想定した頂点関数です。入射光子は仮想です。');
  add('light','qed','光子・光子散乱','電子ボックス · 1順序','A A > A A','square','eeA:ad1 eeA:ba3 eeA:cb4 eeA:dc2','各図の対数次数と、全挿入順序を足して得られる Ward 恒等式の制約を分けて表示します。');
  add('furry','qed','3光子の頂点関数','電荷共役 · Furry の定理','A > A A','triangle','eeA:ac1 eeA:ba2 eeA:cb3','外線は一般の仮想運動量を想定しています。逆向きのループを加えると相殺します。');
  add('gg-quark','qcd','グルーオンの自己エネルギー','クォークループ','G > G','self','uuG:ab1 uuG:ba2','ベクトル電流の保存が単一のクォークループに適用できます。');
  add('gg-loop','qcd','グルーオンの自己エネルギー','グルーオンループ','G > G','self','GGG:1ab GGG:2ab','ゴーストを含む完全な和に対する横波条件はこの図だけでは使えません。');
  add('h-aa','sm','ヒッグスの2光子崩壊','トップループ · 1順序','h > A A','triangle','tth:ac1 ttA:ba2 ttA:cb3','トップの三角形の一方の向きです。W ループなどはこの単一図に含みません。',higgs);
  add('gg-h','sm','グルーオン融合','トップループ · 1順序','G G > h','inverse','tth:ac3 ttG:ba1 ttG:cb2','トップの湯川結合と2個の色行列が同じトレースに沿って現れます。',higgs);
  // 85–100. h denotes a graviton only in the gravity preset.
  const scalars='phi chi > phi chi',compton='phi grav > phi grav',hh='grav grav > grav grav';
  add('gr-newton','gravity','重力による2体散乱','1重力子交換 · t',scalars,'t','phiphiH:13a chichiH:24a','異なる質量のスカラーを重力子で結びます。非相対論的な極限で長距離力を調べる出発点です。');
  add('gr-pair','gravity','重力を介した対消滅','スカラー対の変換 · s','phi phi > chi chi','s','phiphiH:12a chichiH:34a','両側のエネルギー運動量テンソルを de Donder ゲージの射影テンソルで縮約します。');
  add('gr-em','gravity','フェルミオンの重力散乱','電子とミューオン · t','e m > e m','t','eeH:31a mmH:42a','電磁的な電子・ミューオン散乱と比較して、スピノル間の運動量依存性を確認できます。');
  add('gr-lens','gravity','光の重力散乱','光子とスカラー · t','A phi > A phi','t','AAH:13a phiphiH:24a','光子の場の強さから作るテンソルの定義を「計算過程」に示します。');
  add('gr-mixed','gravity','重力子への光子変換','混合接触項 eeγh','e A > e grav','x','eeAH:3124','共変微分を含む物質項から生じる混合頂点の寄与です。');
  add('gr-s','gravity','重力コンプトン散乱','スカラー交換 · s',compton,'s','phiphiH:1a2 phiphiH:3a4','入射重力子を先に吸収するスカラー交換図です。');
  add('gr-u','gravity','重力コンプトン散乱','スカラー交換 · u',compton,'u','phiphiH:1a4 phiphiH:3a2','出射重力子を先に放出します。');
  add('gr-t','gravity','重力コンプトン散乱','重力子交換 · t',compton,'t','phiphiH:13a HHH:24a','Einstein 重力の3重力子頂点を含む交換図です。');
  add('gr-contact','gravity','重力コンプトン散乱','2重力子の接触項',compton,'x','phiphiHH:1324','交換図と同じ κ² の次数を持つ接触相互作用です。');
  add('gr-4','gravity','重力子散乱','4重力子接触項',hh,'x','HHHH:1234','計算過程と LaTeX に、4階の展開に必要なテンソルの有限和を付けています。');
  add('gr-3','gravity','重力子散乱','3重力子頂点 × 2 · s',hh,'s','HHH:12a HHH:34a','内線の4つの添字を2つずつ対にして縮約します。');
  add('gr-scalar-loop','gravity','重力子の自己エネルギー','実スカラーループ','grav > grav','self','phiphiH:ab1 phiphiH:ab2','両頂点で2個ずつの微分が内部線に作用します。');
  add('gr-loop','gravity','重力子の自己エネルギー','純重力ループ','grav > grav','self','HHH:1ab HHH:2ab','純重力であってもオフシェルの単一図にオンシェルの有限性は適用できません。');
  add('gr-box','gravity','重力による2体散乱','2重力子交換 · 箱型',scalars,'square','phiphiH:1ad phiphiH:3ab chichiH:4cb chichiH:2cd','外部の物質線にかかる微分はループ運動量を与えません。');
  add('gr-triangle','gravity','重力による2体散乱','2重力子交換 · 三角形',scalars,'triangle4','phiphiHH:13ab chichiH:2ca chichiH:4cb','物質の接触頂点と2つの3点頂点を用いた例です。');
  add('gr-bubble','gravity','重力による2体散乱','2重力子交換 · バブル',scalars,'t','phiphiHH:13ab chichiHH:24ab','両頂点で微分が外線場に作用するため、ループに関する分子の最高次数は0です。');
  Object.assign(G,{example,examples});
})();
