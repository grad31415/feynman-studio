(()=>{
  'use strict';
  // A deliberately small grammar; no eval and no user-provided TeX in exports.
  const greek={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',zeta:'ζ',eta:'η',theta:'θ',
    iota:'ι',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',rho:'ρ',sigma:'σ',tau:'τ',
    upsilon:'υ',phi:'φ',varphi:'ϕ',chi:'χ',psi:'ψ',omega:'ω',Phi:'Φ',Delta:'Δ',Lambda:'Λ',Sigma:'Σ'};
  function tex(token) {
    const [name,sub]=token.split('_');
    const core=Object.hasOwn(greek,name)?'\\'+name:name.length>1?'\\mathrm{'+name+'}':name;
    return core+(sub?'_{'+sub+'}':'');
  }
  function normalize(s) {
    s=s.normalize('NFC').trim().replace(/^\$\$?|\$\$?$/g,'').replace(/^\\\[|\\\]$/g,'')
      .replace(/[−–－]/g,'-').replace(/[✕×·⋅]/g,'*').replace(/[＋]/g,'+')
      .replace(/\\(?:cdot|times)\b/g,'*').replace(/\\[,!; ]/g,' ').replace(/\\(?:left|right)\b/g,'')
      .replace(/\\([A-Za-z]+)/g,(all,name)=>Object.hasOwn(greek,name)?' '+name+' ':all);
    for (const [id,letter] of Object.entries(greek)) s=s.replaceAll(letter,' '+id+' ');
    s=s.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g,(_,p)=>'^'+[...p].map(a=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(a)).join(''))
      .replace(/\s*([_^])\s*\{([A-Za-z0-9]+)\}/g,'$1$2').replace(/\s*([_^])\s*/g,'$1').replace(/\s*!/g,'!')
      .replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g,' $1 /($2) ')
      .replace(/\/\s*\(([^()]*)\)/g,(_,den)=>' /'+den.trim().replace(/!(?=\d)/g,'! ').split(/[\s*]+/).join(' /')+' ');
    return s.trim();
  }
  const fact=n=>n<2?1n:BigInt(n)*fact(n-1);
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  function coefficient(sign,num,den,letter,rule) {
    const g=gcd(num,den);
    num/=g; den/=g;
    const top=(num===1n&&(letter||rule)?'':String(num))+(rule?'i':'')+(letter?' '+tex(letter):'');
    return (sign<0?'-':'')+(den===1n?top:`\\frac{${top}}{${den}}`);
  }
  const validName=/^[A-Za-z][A-Za-z0-9]{0,11}(?:_[a-zA-Z0-9]{1,8})?$/;
  function parseScalar(text) {
    if (typeof text!=='string'||text.length>3000) throw Error('入力は3,000文字以内にしてください。');
    let s=normalize(text);
    let names=['phi','chi','varphi','sigma','a','h','S','H','X'];
    const header=/^fields\s*:\s*([^\n;]+)(?:\n|;|$)/i.exec(s);
    if (header) {
      names=header[1].split(',').map(n=>n.trim());
      if (!names.every(n=>validName.test(n))||names.length>12||new Set(names).size!==names.length)
        throw Error('fields には異なる場の名前をカンマ区切りで最大12種類指定します。');
      s=s.slice(header[0].length).trim();
    }
    // Accept a conventional L_int = prefix when pasting the displayed equation.
    if (s.includes('=')) {
      const lhs=s.slice(0,s.indexOf('=')).replace(/\\(?:mathcal|mathscr|mathrm|text)|[{}\s]/g,'');
      if (!/^(L|ℒ)(_?int)?$/.test(lhs)) throw Error('左辺は L または L_int にしてください。');
      s=s.slice(s.indexOf('=')+1).trim();
    }
    if (!s) throw Error('相互作用を1項以上入力してください。');
    if (/[+-]\s*[+-]|[+-]\s*$/.test(s)) throw Error('項の前の符号を確認してください。');
    const terms=s.match(/[+-]?[^+-]+/g);
    if (!terms||terms.length>24) throw Error('1〜24項の多項式を指定してください。');
    const vertices=[],fields={};
    for (const [index,term] of terms.entries()) {
      const fail=m=>{throw Error(`第${index+1}項　${m}`);};
      let num=1n,den=1n,letter='',division=false,last='start';
      const sign=term[0]==='-'?-1:1;
      const powers=new Map();
      let rest=term.replace(/^[+-]/,'').trim();
      while (rest) {
        const token=/^(?:\d+!?|[a-zA-Z][a-zA-Z0-9]*(?:_[a-zA-Z0-9]+)?(?:\^\d+)?|[*/])/.exec(rest)?.[0];
        if (!token) fail('解釈できない記号「'+rest.slice(0,10)+'」があります。');
        rest=rest.slice(token.length).trimStart();
        if (token==='*'||token==='/') {
          if (last!=='operand') fail('掛け算と割り算の位置を確認してください。');
          division=token==='/';last='operator';continue;
        }
        if (/^\d/.test(token)) {
          const n=parseInt(token,10);
          if (!n||n>1000000||(token.endsWith('!')&&n>12)) fail('整数は1〜1000000、階乗は1!〜12!を使えます。');
          const value=token.endsWith('!')?fact(n):BigInt(n);
          if (division) den*=value; else num*=value;
          if (num>10n**24n||den>10n**24n) fail('係数が大きすぎます。');
        } else {
          const [id,exp]=token.split('^');
          if (division) fail('分母は正の整数か階乗にしてください。');
          if (!validName.test(id)) fail('変数の名前が長すぎます。');
          if (names.includes(id)) {
            const degree=Number(exp??1);
            if (degree<1||degree>8) fail('指数は1〜8にしてください。');
            powers.set(id,(powers.get(id)||0)+degree);
          } else if (!letter&&!exp) {
            letter=id;
          } else fail('場の名前を fields: phi, chi のように先頭行で宣言してください。結合定数は1項につき1個使えます。');
        }
        division=false;last='operand';
      }
      if (last!=='operand') fail('係数や場を入力してください。');
      const degree=Array.from(powers.values()).reduce((a,b)=>a+b,0);
      if (degree<3||degree>8) fail('相互作用には合計3〜8本の脚が必要です。');
      const legs=[],monomial=[],label=[];
      let multiplicity=1n;
      for (const id of names) {
        const p=powers.get(id);
        if (!p) continue;
        const value=tex(id),symbol=Object.hasOwn(greek,id)?greek[id]:id;
        if (!Object.hasOwn(fields,id)) fields[id]={id,label:symbol,name:'実スカラー '+symbol,tex:value,kind:'scalar',mass:`m_{${value}}`,charge:0};
        for (let j=0;j<p;j++) legs.push({field:id,flow:0});
        multiplicity*=fact(p);
        monomial.push(value+(p===1?'':'^{'+p+'}'));
        label.push(symbol+(p===1?'':'⁰¹²³⁴⁵⁶⁷⁸'[p]));
      }
      const id='user-'+legs.map(l=>l.field).join('-');
      if (vertices.some(v=>v.id===id)) fail('同じ種類の頂点があります。同類項をまとめてください。');
      vertices.push({id,legs,group:'スカラー相互作用',label:label.join(' '),
        term:coefficient(sign,num,den,letter,false)+'\\,'+monomial.join('\\,'),
        rule:coefficient(sign,num*multiplicity,den,letter,true)});
    }
    return {id:'custom',name:'カスタム実スカラー場',description:'実スカラー場の非微分相互作用。各場の運動項は正準規格化を仮定。',fields,vertices};
  }
  Object.assign(globalThis.FDModels,{parseScalar,defaultText:'fields: phi, chi\n-g/3! phi^3 - lambda/4! phi^4\n- kappa/4 phi^2 chi^2'});
})();
