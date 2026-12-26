(() => {
  const A=window.TestbookAnalyzer, wait=ms=>new Promise(r=>setTimeout(r,ms));
  const state={running:false,cancel:false,data:null,message:'Ready.'};
  const currentUrl=()=>location.href;
  const controlSelector='button, a, [role="button"], input[type="button"], [ng-click], [role="tab"]';
  const controls=()=>[...document.querySelectorAll(controlSelector)].filter(A.visible).filter(e=>!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&!e.classList.contains('disabled'));
  const label=e=>A.clean(e.innerText||e.value||e.getAttribute('aria-label')||e.textContent);
  const button=pattern=>controls().find(e=>pattern.test(label(e))||pattern.test(A.clean(e.getAttribute('aria-label'))));
  function tabs(){
    const map=new Map();
    for(const e of [...document.querySelectorAll(controlSelector+', div, span, li')].filter(A.visible)){
      const id=A.sectionId(label(e)); if(!id||e.closest('li[ng-repeat*="option in getOptions"]'))continue;
      const clickable=e.closest(controlSelector)||e.closest('li, [role="tab"]')||e;
      if(!clickable.matches(controlSelector)&&!clickable.matches('li')&&!Array.from(clickable.parentElement?.children||[]).some(x=>x!==clickable&&A.sectionId(label(x))))continue;
      const score=(clickable.matches('[role="tab"]')?5:0)+(clickable.matches(controlSelector)?3:0)+(e===clickable?1:0);
      if(!map.has(id)||score>map.get(id).score)map.set(id,{el:clickable,score});
    }
    return [...map.entries()].sort((a,b)=>a[1].el.compareDocumentPosition(b[1].el)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
  }
  function section(){
    const heads=[...document.querySelectorAll('h1,h2,h3,h4,div,span,p,label')].filter(A.visible).map(e=>A.text(e)).filter(t=>/^SECTION\s*:/i.test(t)&&t.length<100).map(A.sectionId).filter(Boolean);
    const unique=[...new Set(heads)]; if(unique.length===1)return unique[0];
    const active=tabs().filter(([,v])=>v.el.getAttribute('aria-selected')==='true'||v.el.getAttribute('aria-current')==='true'||/\b(active|selected)\b/i.test(String(v.el.className)));
    return active.length===1?active[0][0]:null;
  }
  function view(){
    const sec=section(), list=A.extract().questions;
    if(!sec||list.length!==1)return null;
    const q=list[0];
    return {section:sec,number:q.questionNumber,question:q,signature:JSON.stringify([sec,q.questionNumber,q.question,q.options.map(o=>o.text)])};
  }
  function assertContext(){if(state.cancel)throw new Error('Scan cancelled by user.'); if(state.url!==currentUrl())throw new Error('Test page URL changed.');}
  async function stable(predicate, timeout=8500){
    let last='',count=0; const started=Date.now();
    while(Date.now()-started<timeout){
      assertContext(); const v=view();
      if(v&&predicate(v)){count=v.signature===last?count+1:1;last=v.signature;if(count>=3)return v;}else{last='';count=0;}
      await wait(120);
    }return null;
  }
  function click(e){if(!e)throw new Error('Required navigation control not found.');e.click();}
  function palette(n){
    // Numeric buttons must be inside a group containing at least 10 distinct numbers.
    const candidates=controls().filter(e=>label(e)===String(n));
    return candidates.find(e=>{let p=e.parentElement;for(let i=0;p&&i<5;i++,p=p.parentElement){const numbers=new Set([...p.querySelectorAll(controlSelector)].filter(A.visible).map(label).filter(t=>/^\d{1,3}$/.test(t)));if(numbers.size>=10)return true;}return false;});
  }
  async function start(id,globalFirst){
    assertContext();
    if(section()!==id){const tab=tabs().find(([k])=>k===id)?.[1].el;click(tab);}
    let v=await stable(x=>x.section===id);
    if(!v)throw new Error(`Could not verify section ${A.name(id)}. Open the Solutions/Review page.`);
    const first=x=>x.section===id&&(x.number===1||x.number===globalFirst);
    if(first(v))return v;
    // Determine numbering convention from current number when possible; otherwise try Previous.
    const target=v.number>25?globalFirst:1;
    const p=palette(target);
    if(p){click(p);const landed=await stable(first,5000);if(landed)return landed;v=await stable(x=>x.section===id);if(!v)throw new Error('Question palette navigation could not be verified.');}
    for(let j=0;j<25&&!first(v);j++){
      const old=v;click(button(/^(previous|prev)( question)?$/i));
      v=await stable(x=>x.section===id&&x.number===old.number-1);
      if(!v)throw new Error(`Could not return to the first question in ${A.name(id)}.`);
    }
    if(!first(v))throw new Error(`First question of ${A.name(id)} not verified.`);
    return v;
  }
  async function next(old,n){
    assertContext();const nav=button(/^next( question)?$/i)||palette(n);click(nav);
    let v=await stable(x=>x.section===old.section&&x.number===n);
    if(!v)throw new Error(`Navigation failed at ${A.name(old.section)} Q${n}. Clear any filters and check the page.`);
    return v;
  }
  async function capture(old){
    const expected=x=>x.section===old.section&&x.number===old.number;
    let v=await stable(expected);if(!v)return null;
    if(v.question.correctOption==null||!v.question.solution){
      const solution=button(/^view\s+solution$/i);
      if(solution){click(solution);const solved=await stable(x=>expected(x)&&x.question.correctOption!=null&&!!x.question.solution,4500);if(solved)v=solved;else v=await stable(expected,2500);}
    }
    if(!v?.question)return null;
    const q=v.question, e=SSCAnalytics.evidence(q,state.category);
    return {...q,result:e.status==='unknown'?null:e.status,resultEvidence:e.signals};
  }
  function paperMeta(){const candidates=[...document.querySelectorAll('h1,h2,h3,h4,span,div,p,a')].filter(A.visible).map(A.text).filter(t=>t.length<200&&/^SSC\s+CHSL\b/i.test(t)&&/Tier[- ]?\s*(?:1|I)\b/i.test(t));const mockName=candidates.sort((a,b)=>Number(/held on/i.test(b))-Number(/held on/i.test(a))||a.length-b.length)[0]||null;const paperDate=mockName?.match(/Held On:\s*(\d{1,2}\s+[A-Za-z]+,?\s+\d{4})/i)?.[1]||null;return {mockName,paperDate};}
  const meta=()=>({extractedAt:new Date().toISOString(),pageTitle:document.title,url:state.url||currentUrl(),...paperMeta()});
  const adapter={sections:()=>tabs().map(([id])=>id),name:A.name,start,next,capture};
  function snapshot(){
    const d=state.data
    return {running:state.running,message:state.message,data:state.running&&d?{count:d.count,category:state.category}:d}
  }
  async function checkpoint(action,questions){
    try{
      const r=await chrome.runtime.sendMessage({type:'SCAN_CHECKPOINT',action,url:state.url,category:state.category,questions})
      return r?.questions||[]
    }catch{return []}
  }
  async function run(){
    try{
      if(!state.enrich){const checked=await chrome.runtime.sendMessage({type:'CHECK_ATTEMPT',url:state.url});if(checked?.ok&&checked.duplicate){state.data=checked.data;state.message='Duplicate rejected: this completed attempt already exists. Use Enrich existing scan only to recover missing solutions.';return;}}
      const resume=state.resume?await checkpoint('read'):[]
      if(state.resume&&!resume.length)throw Error('No matching checkpoint. Check the selected exam or start a fresh scan.')
      const metadata=meta()
      const report=await CHSLScanner.scan(adapter,{resume,cancelled:()=>state.cancel,onProgress:async questions=>{
        if(!state.enrich&&questions.length%25===0&&questions.length<100)await checkpoint('write',questions)
        state.data={...metadata,category:state.category,count:questions.length,expectedCount:100,complete:false,questions};
        const q=questions.at(-1);state.message=`Scanning ${questions.length}/100\n${q.section} · Q${q.sectionQuestionNumber}`;
      }});
      state.data={...meta(),...report,category:state.category};
      state.message=report.complete?`Captured 100/100 questions (${state.category}).\nUnverified answers: ${report.unknownCorrectAnswers}; unverified results: ${report.unknownResults}.`:`Partial scan: ${report.count}/100.\n${report.error||'Scan incomplete.'}`;
          if(report.complete){try{const saved=await chrome.runtime.sendMessage({type:'SAVE_MOCK',category:state.category,data:state.data});if(saved?.ok)await checkpoint('clear');state.message+=saved?.ok?(saved.duplicate?'\nDuplicate rejected; existing history kept.':saved.updated?'\nExisting attempt enriched; no duplicate created.':'\nSaved to local '+state.category+' history.'):'\nHistory save failed; export JSON and import manually.';}catch(e){state.message+='\nHistory save failed; export JSON and import manually.';}}
    }catch(e){state.message=`Scan stopped. ${e.message}`;}finally{state.running=false;}
  }
  chrome.runtime.onMessage.addListener((m,_sender,respond)=>{
    try{
      if(m?.type==='GET_SCAN_STATUS'){respond({ok:true,...snapshot()});return;}
      if(m?.type==='STOP_SCAN'){state.cancel=true;respond({ok:true,...snapshot()});return;}
      if(['AUTO_EXTRACT_TEST','ENRICH_TEST','RESUME_SCAN'].includes(m?.type)){
        if(!['CHSL','CGL','Selection Post','Other'].includes(m.category))throw Error('Choose the exam first.')
        if(!state.running){state.resume=m.type==='RESUME_SCAN';state.running=true;state.cancel=false;state.enrich=m.type==='ENRICH_TEST';state.url=currentUrl();state.category=['CHSL','CGL','Selection Post','Other'].includes(m.category)?m.category:'Other';state.data=null;state.message='Locating four sections…';void run();}
        respond({ok:true,...snapshot()});return;
      }
      if(m?.type==='EXTRACT_TEST'){
        if(state.running)throw new Error('Stop the automatic scan first.');
        const data=A.extract(), sec=section();data.questions.forEach(q=>{q.section=A.name(sec);});
        // Preserve the previous full/partial scan until a new automatic scan is requested.
        respond({ok:true,data});return;
      }
    }catch(e){respond({ok:false,error:e.message});}
  });
})();
