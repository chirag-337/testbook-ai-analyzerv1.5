(() => {
  const clean = v => String(v ?? '').replace(/\s+/g, ' ').trim();
  const text = el => clean(el?.innerText ?? el?.textContent);
  const visible = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[aria-hidden="true"], [hidden]');
  const OPTION = 'li[ng-repeat*="option in getOptions"]';
  const NUM = /Question\s*(?:No\.?|Number)\s*[:.]?\s*(\d+)/i;
  const sections = [
    {id:'english', name:'English Language', re:/^(?:english(?: language)?(?: and comprehension)?|english comprehension|english language \(basic knowledge\))$/i},
    {id:'reasoning', name:'General Intelligence', re:/^(?:general intelligence(?:\s*(?:&|and)\s*reasoning)?|reasoning(?: ability)?|general intelligence & reasoning ability)$/i},
    {id:'maths', name:'Quantitative Aptitude', re:/^(?:quantitative aptitude(?: \(basic arithmetic skill\))?|math(?:s|ematics)?|numerical ability)$/i},
    {id:'gk', name:'General Awareness', re:/^(?:general awareness|general knowledge(?:\s*(?:&|and)\s*general awareness)?|gk|general knowledge and current affairs)$/i}
  ];
  function sectionId(s) { const t=clean(s).replace(/^SECTION\s*:\s*/i,'').replace(/\s*\(\d+\)$/, ''); return sections.find(x=>x.re.test(t))?.id ?? null; }
  function name(id) { return sections.find(s=>s.id===id)?.name ?? null; }
  function media(el) { return [...el.querySelectorAll('img, svg, canvas, math')].filter(visible).map(e=>({type:e.tagName.toLowerCase(),alt:e.getAttribute('alt') || e.getAttribute('aria-label') || null})); }
  function optionList(root) { return [...root.querySelectorAll(OPTION)].filter(visible); }
  function findCards() {
    const out=new Set();
    for(const li of optionList(document)) {
      for(let node=li.parentElement; node && node!==document.body; node=node.parentElement) {
        const opts=optionList(node);
        if(opts.length>4) break;
        if(opts.length===4 && NUM.test(text(node))) { out.add(node); break; }
      }
    }
    return [...out];
  }
  function prefix(root, first) {
    const range=document.createRange(); range.setStart(root,0); range.setEndBefore(first);
    const holder=document.createElement('div'); holder.append(range.cloneContents());
    holder.querySelectorAll('button, [role="button"], script, style, [hidden], [aria-hidden="true"], .ng-hide').forEach(n=>n.remove());
    return [...holder.childNodes].map(function read(n){if(n.nodeType===Node.TEXT_NODE)return n.nodeValue;const inner=[...n.childNodes].map(read).join('');return /^(DIV|P|H[1-6]|LI|BR|SECTION|HEADER|ARTICLE)$/.test(n.nodeName)?' '+inner+' ':inner;}).join('');
  }
  function solutionText(card, last) {
    // Only capture text following an explicit visible solution heading, after the answers.
    for(let root=card,depth=0;root&&root!==document.body&&depth<3;root=root.parentElement,depth++){
      if(optionList(root).length!==4)break;
      const h=[...root.querySelectorAll('h1,h2,h3,h4,h5,div,span,p,li,a,button')].find(e=>visible(e)&&text(e)==='Solution'&&!e.closest(OPTION)&&(last.compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING));
      if(!h)continue;
      const range=document.createRange();range.setStartAfter(h);range.setEnd(root,root.childNodes.length);const holder=document.createElement('div');holder.append(range.cloneContents());
      holder.querySelectorAll('button, [role="button"], script, style, [hidden], [aria-hidden="true"], .ng-hide, nav').forEach(e=>e.remove());
      const value=[...holder.childNodes].map(function read(n){if(n.nodeType===Node.TEXT_NODE)return n.nodeValue;const inner=[...n.childNodes].map(read).join('');return /^(DIV|P|H[1-6]|LI|BR|SECTION|HEADER|ARTICLE|TR)$/.test(n.nodeName)?'\n'+inner+'\n':inner;}).join('').replace(/\n[ \t]*\n+/g,'\n').trim().split(/\n\s*(?:Previous|Next|Question Paper|Summary|Re-attempt Questions|SECTION\s*:|SPEED INDICATORS)\b/i)[0].trim();
      if(value&&value.length>8)return value.slice(0,8000);
    }return null;
  }
  function parseCard(card) {
    const raw=text(card), m=raw.match(NUM), els=optionList(card);
    if(!m || els.length!==4) return null;
    const warnings=[];
    const options=els.map(li=>{
      const body=li.querySelector('.ans-view-box, [ng-bind-html*="parseDesc"]') || li;
      const cls=li.classList;
      return {text:text(body).replace(/Your first attempt/gi,'').replace(/\d+% answered correctly/gi,'').trim(), selected:cls.contains('first-attempt-option')||/\bYour first attempt\b/i.test(text(li)), correct:cls.contains('correct-option')&&!cls.contains('incorrect-option'), media:media(body)};
    });
    if(options.some(o=>!o.text&&!o.media.length)) return null;
    const chosen=options.map((o,i)=>o.selected?i+1:null).filter(Boolean);
    const official=options.map((o,i)=>o.correct?i+1:null).filter(Boolean);
    const explicit=raw.match(/correct answer is\s*["'“]?Option\s*(\d+)/i);
    const stated=explicit && Number(explicit[1])>=1 && Number(explicit[1])<=4 ? Number(explicit[1]):null;
    const selectedOption=chosen.length===1?chosen[0]:null;
    const correctOption=official.length>1 || (official.length===1 && stated && official[0]!==stated) ? null : official[0]??stated;
    if(chosen.length>1) warnings.push('Conflicting selected options');
    if(!correctOption) warnings.push('Correct option unavailable or conflicting');
    // Status labels must be standalone UI elements, never words in question/solution text.
    const badges=[...card.querySelectorAll('span, div, label, strong, p')].filter(e=>visible(e)&&e.childElementCount===0&&/^(correct|incorrect|skipped|unattempted|not attempted)$/i.test(text(e))&&!e.closest(OPTION));
    // Only labels preceding the first answer option and before the question content where identifiable.
    const before=badges.filter(e=>e.compareDocumentPosition(els[0]) & Node.DOCUMENT_POSITION_FOLLOWING);
    const statuses=[...new Set(before.map(e=>/^(skipped|unattempted|not attempted)$/i.test(text(e))?'skipped':text(e).toLowerCase()))];
    const label=statuses.length===1?statuses[0]:null;
    let result=selectedOption && correctOption ? (selectedOption===correctOption?'correct':'incorrect') : null;
    if(chosen.length===0 && label==='skipped') result='skipped';
    if(result && label && label!==result) { warnings.push('Status label disagrees with answer evidence'); result=null; }
    if(!result && label && !warnings.some(w=>/disagree|conflicting selected/i.test(w))) result=label;
    if(!result) warnings.push('Attempt status unverified');
    const time=raw.match(/You(?:r)?\s*:\s*(\d{1,3}):(\d{2})/i), avg=raw.match(/Avg\s*:\s*(\d{1,3}):(\d{2})/i);
    const marks=raw.match(/Marks\s*:?\s*([+−–-]?\s*\d+(?:\.\d+)?)/i), pct=raw.match(/(\d+(?:\.\d+)?)%\s*answered correctly/i);
    let question=clean(prefix(card,els[0]));
    question=question.replace(NUM,'').replace(/You(?:r)?\s*:\s*\d{1,3}:\d{2}/i,'').replace(/Avg\s*:\s*\d{1,3}:\d{2}/i,'').replace(/Marks\s*:?\s*[+−–-]?\s*\d+(?:\.\d+)?/i,'').replace(/Re-attempt mode:\s*(?:ON|OFF)/gi,'').replace(/Now You can re-attempt the question/gi,'').trim();
    // Keep visual-only options and flag visual question content; no guesses or image downloads.
    const questionMedia=[...card.querySelectorAll('img, svg, canvas, math')].filter(e=>visible(e)&&!e.closest(OPTION)&&(e.compareDocumentPosition(els[0]) & Node.DOCUMENT_POSITION_FOLLOWING)).map(e=>({type:e.tagName.toLowerCase(),alt:e.getAttribute('alt')||e.getAttribute('aria-label')||null}));
    if(questionMedia.length||options.some(o=>o.media.length)) warnings.push('Visual content present; verify against original page');
    if(!question) warnings.push('Question text unavailable');
    const reviewStatus=label||SSCAnalytics.evidence({question}).signals.find(x=>x.source==='review label')?.status||null;
    return {solution:solutionText(card,els[3]),questionNumber:Number(m[1]),section:null,question:SSCAnalytics.cleanQuestion({question}),reviewStatus,questionMedia,options:options.map((o,i)=>({...o,correct:correctOption===i+1})),selectedOption,selectedAnswer:selectedOption?options[selectedOption-1].text||null:null,correctOption,correctAnswer:correctOption?options[correctOption-1].text||null:null,result,timeSeconds:time?+time[1]*60 + +time[2]:null,averageTimeSeconds:avg?+avg[1]*60 + +avg[2]:null,marks:marks?Number(marks[1].replace(/[−–]/g,'-').replace(/\s/g,'')):null,answeredCorrectlyPercent:pct?+pct[1]:null,warnings,source:location.href};
  }
  function extract() {
    const questions=findCards().map(parseCard).filter(Boolean);
    return {extractedAt:new Date().toISOString(),pageTitle:document.title,url:location.href,count:questions.length,questions};
  }
  window.TestbookAnalyzer={extract,clean,text,visible,sectionId,name,sections};
})();
