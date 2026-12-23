(()=>{
  'use strict';
  if (typeof module==='object'&&module.exports) require('./en.js');
  const {strings,examples}=globalThis.FDEnglish;
  const key='FeynmanStudio.v1.language';
  let language='ja';
  const choose=(ja,en)=>language==='en'?en:ja;
  function english(text) {
    if (typeof text!=='string') return text;
    if (Object.hasOwn(strings,text)) return strings[text];
    // The parser and worker emit Japanese diagnostics in both locales.
    // Only match their defined formats. User input always stays literal.
    let m=/^第(\d+)項　(.*)$/s.exec(text);
    if (m) return 'Term '+m[1]+' — '+english(m[2]);
    m=/^解釈できない記号「(.*)」があります。$/s.exec(text);
    if (m) return 'Unrecognized symbol “'+m[1]+'”.';
    if (text.startsWith('実スカラー ')) return 'Real scalar '+text.slice('実スカラー '.length);
    m=/^ユニタリーゲージの W・Z (\d+) 本/.exec(text);
    if (m) return 'Longitudinal W and Z propagators approach a constant at high momentum in unitary gauge. Each contributes +2 to the degree ('+m[1]+' in this diagram). Cancellations in the full electroweak amplitude have not been assessed.';
    return text;
  }
  const tr=text=>language==='en'?english(text):text;
  // Compact names for selectors. The theory menu and dialogs use the full names.
  const compact={qed:'QED',qcd:'QCD',sm:'Standard Model',bsm:'Higgs portal',custom:'Custom scalars'};
  const modelLabel=model=>choose(model.name,compact[model.id]||tr(model.name));
  function example(ex) {
    return language==='en'?examples[ex.id]||ex:ex;
  }
  function title(doc) {
    const ex=globalThis.FDGraph.examples.find(e=>e.id===doc.exampleId);
    if (ex&&doc.title===ex.title) return example(ex).title;
    return doc.title==='無題のダイアグラム'?tr(doc.title):doc.title;
  }
  // Capture only the original static interface, before the first diagram
  // is drawn. Dynamic views translate on render, never by editing their DOM.
  function bind(root) {
    const labels=[];
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    for (let node; (node=walker.nextNode());) {
      const source=node.data.trim();
      if (Object.hasOwn(strings,source)) labels.push(()=>{node.data=tr(source);});
    }
    for (const attr of ['aria-label','title','placeholder']) {
      for (const el of root.querySelectorAll('['+attr+']')) {
        const source=el.getAttribute(attr);
        if (Object.hasOwn(strings,source)) labels.push(()=>el.setAttribute(attr,tr(source)));
      }
    }
    const button=root.querySelector('#language'),target=button.querySelector('span');
    function render() {
      document.documentElement.lang=language;
      for (const apply of labels) apply();
      target.lang=choose('en','ja');
      target.textContent=choose('English','日本語');
      button.title=choose('英語に切り替え','Switch to Japanese');
      button.setAttribute('aria-label',choose('Switch to English','日本語に切り替え'));
    }
    const url=new URL(location.href),param=url.searchParams.get('lang');
    if (param==='en'||param==='ja') language=param;
    else {
      try {if (localStorage.getItem(key)==='en') language='en';} catch {}
    }
    render();
    return function toggle() {
      language=choose('en','ja');
      render();
      try {localStorage.setItem(key,language);} catch {}
      if (url.searchParams.has('lang')) {
        const next=new URL(location.href);
        next.searchParams.set('lang',language);
        try {history.replaceState(history.state,'',next);} catch {}
      }
    };
  }
  globalThis.FDLocale={bind,choose,tr,english,example,title,modelLabel};
})();
