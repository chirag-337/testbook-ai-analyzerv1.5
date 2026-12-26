'use strict'
const A=SSCAnalytics,L=SSCLearning,I=SSCInsights,$=s=>document.querySelector(s)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const btn=(name,id,cls='')=>'<button class="'+cls+'" data-do="'+esc(id)+'">'+esc(name)+'</button>'
const main=$('main'),statusEl=$('#status'),pages=['Home','Review','Topics','Progress','Devices']
let db,token=localStorage.device,page='Home',rows={},cursor=0,active=null,answer=null,filter='',busy=false,dirty=false,exam='CHSL',pool=[],idx=0
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})
async function persist(items){
 const tx=db.transaction('records','readwrite')
 for(const r of items)tx.objectStore('records').put(r,r.k)
 await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error)})
}
async function save(k,v){
 if(rows[k]?.conflict!==undefined)throw Error('Resolve the conflict in Devices first')
 const r={k,v,rev:rows[k]?.rev||0,pending:true}
 await persist([r])
 rows[k]=r;cached=null
 statusEl.textContent='Saved here · sync pending'
 if(!busy)setTimeout(sync,50)
}
function stableData(v){
 return JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x)
}
async function sync(){
 if(!token||busy)return
 busy=true
 statusEl.textContent='Syncing…'
 try{
  let batch,received=false
  do{
   batch=await studyRPC(token,'sync',[],cursor)
   const items=[]
   for(const r of batch){
    const old=rows[r.k]
    if(old?.conflict!==undefined)r.conflict=old.conflict
    if(old?.pending&&old.rev!==r.rev){
     if(stableData(old.v)!==stableData(r.v))r.conflict=old.v
    }else if(old?.pending||old?.rev>=r.rev)continue
    rows[r.k]=r;items.push(r)
   }
   if(items.length){received=true;cached=null}
   if(batch.length)await persist([...items,{k:'_cursor',v:batch.at(-1).rev}])
   cursor=batch.at(-1)?.rev||cursor
  }while(batch.length===40)
  const queued=Object.values(rows).filter(x=>x.pending)
  for(let i=0;i<queued.length;i+=10){
   const slice=queued.slice(i,i+10)
   const receipts=await studyRPC(token,'sync',slice.map(({k,v,rev})=>({k,v,base:rev})),-1)
   if(receipts.length!==slice.length||slice.some(r=>!receipts.some(y=>y.k===r.k&&Number.isSafeInteger(y.rev))))throw Error('Missing cloud receipt')
   for(const {k,rev} of receipts){
    const current=rows[k]
    current.rev=rev
    if(slice.includes(current))delete current.pending
   }
   await persist(receipts.map(x=>rows[x.k]))
  }
  $('#outage').hidden=true
  const left=Object.values(rows).some(x=>x.pending)
  statusEl.textContent=Object.values(rows).some(x=>x.conflict!==undefined)?'Conflict · Devices':left?'Pending':'Synced · '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})
  if(left)setTimeout(sync,500)
  if(!dirty&&!active&&page!=='Devices'&&(!main.innerHTML||received||page==='Home'&&!sourceId&&Date.now()>cacheUntil))render()
  if(page==='Devices')connectionPanel()
 }catch(e){
  statusEl.textContent='Retry sync'
  $('#outage').hidden=false
  $('#waiting').textContent=Object.values(rows).filter(x=>x.pending).length+' pending · '+e.message
 }
 finally{busy=false}
}
const categories=['CHSL','Selection Post','CGL','Other']
function mockRow(r,i){
 const score=grade(r)
 const title=r.mockName||('Mock '+(i+1))
 const date=r.attemptDate||String(r.extractedAt||r.savedAt||'').slice(0,10)+' (scan)'
 return '<div class="line"><div><b>'+esc(title)+'</b> · '+esc(date)+'<br>'+esc(r.category)+' · '+(score==null?r.questions.length+' questions':score+' marks')+'</div><div><select aria-label="Exam for mock '+(i+1)+'" id="exam'+i+'">'+categories.map(x=>'<option '+(r.category===x?'selected':'')+'>'+x+'</option>').join('')+'</select> '+btn('Save exam','category:'+r.id+':'+i)+'</div></div>'
}
let cached=null,cacheUntil=0,session=null,sessionSummary=null,sourceId='',size=Number(localStorage.setSize)||10
// Raw reports are immutable. Reuse their results when only a review changes.
const summaries=new WeakMap(),classified=new WeakMap()
function summaryOf(r){
 if(!summaries.has(r))summaries.set(r,A.summarize(r))
 return summaries.get(r)
}
function entriesFor(r,review,now){
 if(!classified.has(r))classified.set(r,L.entries([r],{}))
 return classified.get(r).map(x=>{
  const rev=review[x.id]
  if(!rev)return {...x}
  const state=rev.mastered?'Mastered':rev.due&&Date.parse(rev.due)>now?'Scheduled':x.state==='Due'||rev.flagged?'Due':'Not queued'
  return {...x,rev,state,classification:rev.topicOverride?L.classify(x.q,rev):x.classification}
 })
}
const grade=r=>{
 const z=summaryOf(r)
 if(r.category==='CHSL')return z.score
 if(!L.complete(r)||z.u||!r.questions.every(q=>Number.isFinite(q.marks)))return null
 return Math.round(r.questions.reduce((s,q)=>s+q.marks,0)*100)/100
}
function model(){
 if(cached&&cached.exam===exam&&Date.now()<cacheUntil)return cached
 const data=Object.values(rows),reports=[],seen=new Set()
 for(const r of data.filter(r=>r.k.startsWith('mock:')).map(r=>r.v).sort((a,b)=>Number(L.complete(b))-Number(L.complete(a)))){
  const id=L.identity(r)||r.id
  if(seen.has(id))continue
  seen.add(id);reports.push(r)
 }
 const when=r=>Date.parse(r.attemptDate||r.extractedAt||r.savedAt)||0
 reports.sort((a,b)=>when(a)-when(b))
 const review=Object.fromEntries(data.filter(r=>r.k.startsWith('review:')).map(r=>[r.k.slice(7),r.v]))
 const selected=reports.filter(r=>exam==='All'||r.category===exam)
 const now=Date.now(),list=[],groups=new Map()
 const series=selected.map(r=>{
  const items=entriesFor(r,review,now)
  for(const x of items){
   const subject=A.subject(x.q)
   if(!groups.has(subject))groups.set(subject,[])
   groups.get(subject).push(x);list.push(x)
  }
  return {r,summary:{...summaryOf(r),score:grade(r)},items}
 })
 const verified=exam==='All'?[]:series.filter(x=>x.summary.score!=null)
 const scores=verified.map(x=>x.summary.score)
 const bySubject=Object.keys(A.labels).map(key=>({key,label:A.labels[key],...I.stats(groups.get(key)||[])})).filter(s=>s.n)
 const d={selected,series,verified,entries:list,tot:I.stats(list),bySubject,score:{count:scores.length,latest:scores.at(-1),best:scores.length?Math.max(...scores):null,mean:scores.length?scores.reduce((a,b)=>a+b)/scores.length:null}}
 cached={exam,d,list,reports};cacheUntil=Object.values(review).reduce((next,x)=>{const date=Date.parse(x.due);return date>now?Math.min(next,date):next},Infinity)
 return cached
}
const pct=x=>x==null?'—':Math.round(x)+'%'
const topic=x=>x.classification.topic
const due=x=>x.state==='Due'
const priority=x=>(x.rev.cause==='Guess'?4:0)+(x.q.answeredCorrectlyPercent>=70?3:0)+(x.outcome==='incorrect'?2:1)
const filters=()=>'<select id="exam">'+['CHSL','CGL','Selection Post','Other','All'].map(x=>'<option '+(x===exam?'selected':'')+'>'+x+'</option>').join('')+'</select>'
let task
function freshProblem(kind){
 const rand=(a,b)=>a+Math.floor(Math.random()*(b-a+1))
 const a=rand(11,39),b=rand(2,19),k=rand(3,25),p=[5,10,12.5,20,25,50][rand(0,5)]
 const jobs=[6,12,18,24,30],days=jobs[rand(0,4)],rate=[5,10,20,25][rand(0,3)]
 const cases={
  'Multiplication':{label:a+' × '+b,result:a*b,hint:'Split '+a+' into tens and units, multiply each by '+b+' and add.'},
  'Squares':{label:a+'²',result:a*a,hint:'Take the nearest ten as x. Use (x + d)² = x² + 2xd + d².'},
  'Percentage':{label:p+'% of '+a*8,result:p*a*8/100,hint:'Multiply by '+p+' and divide by 100.'},
  'Ratio':{label:'Red and blue pens are in the ratio '+b+' to '+a+'. There are '+(a+b)*k+' pens. How many are red?',result:b*k,hint:'One part is '+((a+b)*k)+' ÷ '+(a+b)+' = '+k+'. Multiply by '+b+'.'},
  'Time and work':{label:'A can finish a job in '+days+' days. B takes '+2*days+' days. How many days together at constant rates?',result:2*days/3,hint:'Use '+2*days+' units of work. A does 2 per day and B does 1. Divide total units by 3.'},
  'Simple interest':{label:'At '+rate+'% simple interest per year, how many years does it take for an investment to double?',result:100/rate,hint:'Interest must equal the principal. Divide 100 by the annual rate.'}
 }
 return {...cases[kind]||Object.values(cases)[rand(0,5)],kind}
}
function drill(){
 task=freshProblem($('#skill').value)
 task.start=Date.now();dirty=true
 $('#drill').innerHTML='<h3>'+esc(task.label)+'</h3><input aria-label="Your numeric answer" type="number" id="response" inputmode="decimal"> '+btn('Check','check')
 $('#response').focus()
}
function needsVisual(x){
 return Boolean(x.q.questionMedia?.length||x.q.options?.some(o=>o.media?.length))
}
function reviewLink(r){
 try{
 const u=new URL(r.url)
 if(u.protocol==='https:'&&u.hostname==='testbook.com')return '<a target="_blank" rel="noopener noreferrer" href="'+esc(u.href)+'">Open Testbook review ↗</a>'
 }catch{}
 return 'Open the original review in Testbook'
}
function eligible(x){
 return !needsVisual(x)&&!!A.cleanQuestion(x.q)&&x.q.correctOption>=1&&x.q.correctOption<=x.q.options?.length&&x.q.options.every(o=>o.text?.trim())
}
function shuffled(items){
 const a=items.slice()
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a
}
function nextSet(d){
 const ready=d.entries.filter(x=>due(x)&&eligible(x))
 const misses=new Map(),now=Date.now()
 const key=x=>A.subject(x.q)+'|'+topic(x)
 for(const x of ready){
  if(!misses.has(key(x)))misses.set(key(x),new Set())
  misses.get(key(x)).add(x.r.id)
 }
 const rank=x=>{
  const last=Date.parse(x.rev.updatedAt)||0
  const peer=Number(x.q.answeredCorrectlyPercent??45)
  const overdue=Math.max(0,(now-Date.parse(x.rev.due||''))/86400000)||0
  return peer+(x.rev.level?35:0)+Math.min(15,overdue*2)+(A.subject(x.q)==='maths'&&x.outcome==='skipped'?10:0)+Math.min(12,misses.get(key(x)).size*3)+(x.rev.cause==='Guess'?10:0)-(now-last<600000?120:0)
 }
 const sorted=ready.map(x=>[x,rank(x)]).sort((a,b)=>b[1]-a[1]).map(a=>a[0])
 const primary=[],later=[],seen=new Set(),topics=new Map()
 for(const x of sorted){
  const text=A.cleanQuestion(x.q),k=key(x)
  if(seen.has(text)||(topics.get(k)||0)>=3)later.push(x)
  else{primary.push(x);seen.add(text);topics.set(k,(topics.get(k)||0)+1)}
 }
 return primary.concat(later)
}
function render(){
 if(!token){
 main.innerHTML='<section class="hero"><small>PRIVATE WORKSPACE</small><h1>Study across devices.</h1><p>Pair this browser once to open your questions and revision history.</p><input id="code" type="password" autocomplete="off" placeholder="One-time code"> '+btn('Pair browser','pair')+'</section><section><b>First device?</b><p>Open the <a target="_blank" rel="noopener" href="https://supabase.com/dashboard/project/ogkasburpwobohoowpso/sql/new">private SQL editor</a> as project owner. Run <code>select study.code();</code> and paste the result above within 10 minutes.</p>For another device, generate a code from Devices on a paired browser.</section>'
 return
 }
 $('#nav').innerHTML=pages.map(p=>btn(p,p,page===p?'active':'')).join('')
 if(page==='Review'&&active){showQuestion();return}
 const {d,list,reports}=model(),t=d.tot
 const line=(a,b)=>'<div class="line"><div>'+a+'</div><b>'+b+'</b></div>'
 const stat=(a,b)=>'<section><small>'+a+'</small><h2>'+b+'</h2></section>'
 const name=x=>esc(A.labels[A.subject(x.q)])+' · '+esc(topic(x))
 if(page==='Home'){
 const ready=nextSet(d),n=Math.min(size,ready.length),visuals=list.filter(x=>due(x)&&!eligible(x))
 const selection='<div class="row tools">'+filters()+'<select id="size" aria-label="Set size">'+[5,10,20,25].map(x=>'<option value="'+x+'" '+(size===x?'selected':'')+'>'+x+' questions</option>').join('')+'</select></div>'
 const stats='<div class="grid">'+stat('Mocks',d.series.length)+stat(exam==='All'?'Questions':'Latest score',exam==='All'?t.n:d.score.latest??'—')+stat('Accuracy',pct(t.accuracy))+stat('Due',t.due)+'</div>'
 const text=n?'Start with '+n+' questions':t.n?'No text drills due':reports.length?'Switch the exam above':'Bring in your first mock'
 const counts={}
 for(const x of ready.slice(0,n)){const k=A.labels[A.subject(x.q)];counts[k]=(counts[k]||0)+1}
 const detail=n?Object.entries(counts).map(([k,v])=>v+' '+k).join(' · '):t.n?'Try an unseen calculation or revisit a mock.':reports.length?'Your saved mocks are in another category.':'Connect the extension from Devices.'
 const summary=sessionSummary?'<section class="recap"><b>Last set</b> · '+sessionSummary.right+' right · '+sessionSummary.wrong+' wrong · '+sessionSummary.revealed+' revealed · '+sessionSummary.passed+' passed<br><small>Practice results stay separate from your original score.</small></section>':''
 main.innerHTML=selection+summary+'<section class="hero"><small>'+esc(exam.toUpperCase())+' &nbsp; / &nbsp; NEXT STEP</small><h1>'+text+'</h1><p>'+detail+'</p>'+btn(n?'Start review →':t.n?'Mixed practice':reports.length?'All exams':'Connect extension',n?'smart':t.n?'mixed':reports.length?'allExams':'Devices')+'</section>'+stats
 if(t.n)main.innerHTML+='<section><h2>Choose a subject</h2>'+d.bySubject.map(s=>{
 const g=ready.filter(x=>A.subject(x.q)===s.key)
 return line('<strong>'+esc(s.label)+'</strong><br><small>'+s.c+' right · '+s.w+' wrong · '+s.s+' skipped</small>',g.length?btn(g.length+' ready','ready:'+s.key):'No text drills due')
 }).join('')+'</section><section><h2>Mock library</h2><small>* Scan date used. Non-CHSL scores sum captured marks.</small>'+d.series.map(({r,summary:z},i)=>line('M'+(i+1)+' · '+esc(r.category)+' · '+esc(r.attemptDate||String(r.extractedAt||'').slice(0,10)+'*')+'<br><b>'+(z.score??'Incomplete')+'</b> · '+z.c+' right · '+z.w+' wrong · '+z.s+' skipped',btn('Browse '+z.count,'browse:'+i))).reverse().join('')+'</section>'
 if(visuals.length)main.innerHTML+='<section><details><summary>'+visuals.length+' due questions need the original review</summary>'+visuals.map(x=>line('M'+(d.selected.indexOf(x.r)+1)+' · '+esc(A.labels[A.subject(x.q)])+' Q'+Number(x.q.sectionQuestionNumber),reviewLink(x.r))).join('')+'</details></section>'
 const chosen=d.series.find(x=>x.r.id===sourceId)
 if(chosen){
 const {r,items,summary:z}=chosen
 const visible=items.filter(x=>!outcomeFilter||x.outcome===outcomeFilter)
 main.innerHTML='<div class="row">'+btn('← Home','Home')+' '+reviewLink(r)+'</div><h1>'+esc(r.mockName||r.category+' · M'+(d.selected.indexOf(r)+1))+'</h1><div class="grid">'+stat('Score',z.score??'—')+stat('Wrong',z.w)+stat('Skipped',z.s)+stat('Unknown',z.u)+'</div><section><div class="row"><select id="outcome" aria-label="Question result">'+['','incorrect','skipped','correct','unknown'].map(a=>'<option value="'+a+'" '+(a===outcomeFilter?'selected':'')+'>'+(a||'All results')+'</option>').join('')+'</select>'+btn('Retry misses','redo:'+r.id)+'</div>'+visible.map(x=>line(esc(A.labels[A.subject(x.q)])+' Q'+Number(x.q.sectionQuestionNumber)+' · '+esc(x.outcome),btn(A.cleanQuestion(x.q).slice(0,82)||'Open question','single:'+x.id))).join('')+'</section>'
 }
 }
 if(page==='Review'){
 const modes={due:nextSet(d),pinned:list.filter(x=>x.rev.pinned),archived:list.filter(x=>x.rev.mastered),wrong:list.filter(x=>x.outcome==='incorrect'),skipped:list.filter(x=>x.outcome==='skipped'),slow:I.stats(list).slow?list.filter(x=>x.q.averageTimeSeconds>0&&x.q.timeSeconds>=1.5*x.q.averageTimeSeconds&&['correct','incorrect'].includes(x.outcome)):[],peers:list.filter(x=>x.q.answeredCorrectlyPercent>=70&&['incorrect','skipped'].includes(x.outcome)),mixed:list}
 main.innerHTML='<h1>Review & practice</h1>'+filters()+'<section>'+Object.entries(modes).map(([k,v],i)=>line(['Due now','Pinned','Archived','Wrong','Skipped','Slow attempts','Missed with ≥70% peer success','All questions'][i],btn(v.filter(eligible).length+' →','set:'+k))).join('')+'</section><input id="search" type="search" aria-label="Search questions, topics or notes" placeholder="Search questions, topics or notes"><div id="matches"></div>'
 const drills=Object.values(rows).filter(x=>x.k.startsWith('skill:calc-'))
 main.innerHTML+='<section><h2>Fresh maths drills</h2><select id="skill" aria-label="Maths skill"><option>Mixed</option><option>Multiplication</option><option>Squares</option><option>Percentage</option><option>Ratio</option><option>Time and work</option><option>Simple interest</option></select><p>'+drills.filter(x=>x.v.correct).length+' correct / '+drills.length+' tried</p><div id="drill">'+btn('Start calculation','drill')+'</div></section>'
 window.modes=modes
 }
 if(page==='Topics'){
 const subjects={maths:'Percentage|Ratio and proportion|Profit and loss|Interest|Average|Time and work|Speed, time and distance|Number system|Algebra|Geometry|Mensuration|Trigonometry|Data interpretation|Statistics|Probability',english:'Vocabulary|Grammar|One-word substitution|Reading comprehension|Cloze test|Error spotting|Idioms and phrases|Spelling|Voice|Narration|Sentence arrangement|Fill in the blanks',reasoning:'Series|Analogy|Classification|Coding-decoding|Blood relations|Syllogism|Direction sense|Ranking|Calendar and clock|Mathematical operations|Non-verbal reasoning|Statement and conclusion',gk:'History|Polity|Geography|Economics|Biology|Physics|Chemistry|Art and culture|Sports|Current affairs|Environment'}
 main.innerHTML='<h1>Topic coverage</h1>'+filters()+'<p>Suggested tags · No evidence means no captured question here. Correct repeats alone cannot establish mastery.</p>'+Object.entries(subjects).map(([s,names])=>{
 const group=list.filter(x=>A.subject(x.q)===s)
 return '<section><details><summary>'+A.labels[s]+' · '+group.length+' questions</summary>'+[...new Set([...names.split('|'),...group.map(topic)])].map(n=>{
 const g=group.filter(x=>topic(x)===n),z=I.stats(g)
 const recent=g.filter(x=>x.outcome!=='unknown').slice(-10)
 const strong=recent.length===10&&new Set(recent.map(x=>x.r.id)).size>=3&&new Set(recent.map(x=>A.cleanQuestion(x.q))).size===10&&recent.filter(x=>x.outcome==='correct'&&x.rev.cause!=='Guess').length>=9
 return line(esc(n)+(strong?" · Strong across mocks":""),g.length?btn(pct(z.accuracy)+' · '+z.attempted+'/'+z.n+' tried','group:'+s+':'+n):'No evidence')
 }).join('')+'</details></section>'}).join('')+'<section><h2>Maths book</h2><p>Questions completed out of 6,741</p><progress max="6741" value="'+Number(rows['book:count']?.v||0)+'"></progress><input type="number" min="0" max="6741" id="book" value="'+Number(rows['book:count']?.v||0)+'"> '+btn('Save progress','count')+'</section>'
 }
 if(page==='Progress'){
 const goal=Number(rows['setting:target']?.v||170)
 const recent=d.verified.slice(-10)
 const history=recent.map(({r,summary:z})=>line(esc(r.attemptDate||String(r.extractedAt||'').slice(0,10)+'*')+' · '+z.c+' right / '+z.s+' skipped','<progress aria-label="Score" max="200" value="'+Math.max(z.score,0)+'"></progress> '+z.score)).join('')
 const causes=new Map()
 for(const x of list)if(x.rev.cause)causes.set(x.rev.cause,1+(causes.get(x.rev.cause)||0))
 const insights=d.bySubject.map(s=>{
 const advice=s.attempted<5?'Collect more attempts':s.accuracy>=85&&s.coverage<75?'Try skipped questions on a second pass':s.w>s.s?'Review errors before increasing attempts':s.slow>=3?'Compare methods on slow attempts':'Revisit misses'
 return line('<b>'+esc(s.label)+'</b> · '+pct(s.accuracy)+' accuracy · '+pct(s.coverage)+' attempted<br><small>'+advice+'<br>'+s.slow+' slow · '+s.easyMiss+' misses with ≥70% peer success · '+(s.avgTime==null?'—':Math.round(s.avgTime)+'s')+' per attempt</small>',btn('Practise','subject:'+s.key))
 }).join('')
 main.innerHTML=filters()+'<h1>'+esc(exam)+' progress</h1><div class="grid">'+stat('Mocks',d.series.length)+stat('Best',d.score.best??'—')+stat('Mean',d.score.mean?.toFixed(1)??'—')+stat('Retry accuracy',pct(t.practiceAccuracy))+'</div><section><h2>Subject breakdown</h2>'+insights+'<small>Slow means at least 1.5× the recorded peer time. Accuracy excludes skips.</small></section>'
 if(exam==='CHSL')main.innerHTML+='<section><h2>Target · '+goal+'/200</h2><p>'+(d.score.latest==null?'Waiting for a complete CHSL mock':Math.max(0,goal-d.score.latest)+' marks to target')+'</p><input type="number" id="target" aria-label="Target score" min="1" max="200" value="'+goal+'"> '+btn('Update target','goal')+'</section>'
 if(history)main.innerHTML+='<section><h2>Last '+recent.length+' scored mocks</h2><small>* Scan date used. Non-CHSL scores use recorded marks.</small>'+history+'</section>'
 if(causes.size)main.innerHTML+='<section><h2>Tagged causes</h2>'+[...causes].sort((a,b)=>b[1]-a[1]).map(([k,v])=>line(esc(k),btn(v+' questions','cause:'+k))).join('')+'</section>'
 main.innerHTML+='<section><h2>Manage all mocks</h2>'+reports.map(mockRow).reverse().join('')+'</section>'
 }
 if(page==='Devices'){
 queueMicrotask(connectionPanel)
 main.innerHTML='<h1>Devices & data</h1><section id="extension"></section><section><h2>Pair another browser or extension</h2><p>Use one new code per device. Codes expire in ten minutes. Treat each code as private.</p>'+btn('Generate code','invite','primary')+' <code id="invite"></code><p>For manual pairing, use the extension’s Manual pairing & retry option. Use this website for synced revision.</p></section><section>'+btn('Sync now','sync')+' '+btn('Export backup','backup')+'<p>Restore an SSC Study backup or extension history. Existing records are preserved. Last export request on this device · '+(localStorage.lastExport?new Date(Number(localStorage.lastExport)).toLocaleDateString('en-IN'):'none')+'</p><input type="file" id="restore" accept=".json"></section>'+Object.values(rows).filter(r=>r.conflict!==undefined).map(r=>'<section><b>'+esc(r.k)+'</b><p>Cloud · '+esc(JSON.stringify(r.v).slice(0,400))+'</p><p>Local · '+esc(JSON.stringify(r.conflict).slice(0,400))+'</p>'+btn('Keep local','local:'+r.k)+btn('Keep cloud','remote:'+r.k)+'</section>').join('')
 }
}
let outcomeFilter=''
function start(items,ordered=false){
 pool=(ordered?items:[...items].sort((a,b)=>Number(needsVisual(a))-Number(needsVisual(b))||Number(!due(a))-Number(!due(b))||priority(b)-priority(a))).slice(0,size)
 if(!pool.length)return alert('No matching questions with usable text and answers.')
 sessionSummary=null;session={right:0,wrong:0,revealed:0,passed:0}
 idx=0;active=pool[0];page='Review';answer=null;render()
}
function showQuestion(){
 const {q,rev,outcome}=active,visual=q.questionMedia?.length||q.options?.some(o=>o.media?.length)
 const a=L.answer(q,outcome)
 const phase=rev.mastered?'Retained after four spaced retries':rev.level&&rev.due?'Next review · '+new Date(rev.due).toLocaleDateString('en-IN'):''

 main.innerHTML='<div class="row">'+btn('← Exit',!sourceId?'Review':'backMock')+' '+(idx+1)+' / '+pool.length+' · '+esc(active.r.category)+'</div><progress aria-label="Set progress" max="'+pool.length+'" value="'+(idx+Number(!!answer))+'"></progress><article><small>'+esc(A.labels[A.subject(q)])+' Q'+Number(q.sectionQuestionNumber||q.questionNumber)+' · '+esc(topic(active))+' · '+esc(outcome)+'</small><h3>'+esc(A.cleanQuestion(q))+'</h3>'+(visual?reviewLink(active.r):(q.options||[]).map((o,i)=>btn((i+1)+'. '+o.text,'answer:'+(i+1),answer?(q.correctOption===i+1?'good':answer===i+1?'bad':''):'')).join(''))+(answer?'<p>'+esc(phase)+'</p><h3>'+(answer===-1?'Solution':answer===q.correctOption?'Correct':'Try this again later')+'</h3><b>'+esc(a.official)+'</b><p class="solution">'+esc(q.solution||'Explanation unavailable')+'</p><small>Original choice · '+esc(a.selected)+'<br>Original time · '+esc(q.timeSeconds??'—')+'s · Peer average '+esc(q.averageTimeSeconds??'—')+'s</small>':btn('Reveal solution','reveal'))+'</article><section><select id="cause">'+['','Conceptual gap','Calculation error','Careless mistake','Time pressure','Guess','Forgot fact/formula'].map(x=>'<option value="'+x+'" '+(rev.cause===x?'selected':'')+'>'+(x||'Mistake cause')+'</option>').join('')+'</select> <input id="tag" placeholder="Correct topic" value="'+esc(rev.topicOverride)+'"><textarea id="note" placeholder="What did you learn?">'+esc(rev.note)+'</textarea><div class="row">'+btn(answer?'Save & next':'Pass for now','next','primary')+btn(rev.pinned?'Unpin':'Pin question','pin')+btn('Copy for tutor','coach')+'</div><small>Retry after 1, 3 and 7 days. Four spaced successes retire this question. A miss reopens it.</small></section>'
}
function fields(){return {note:$('#note').value,cause:$('#cause').value,topicOverride:$('#tag').value.trim()}}
async function act(id){
 if(id.startsWith('browse:')){sourceId=model().d.series[Number(id.split(':')[1])].r.id;outcomeFilter='';render();return}
 if(id==='allExams'){exam='All';render();return}
 if(id==='backMock'){page='Home';active=null;dirty=false;render();return}
 if(pages.includes(id)){sourceId='';active=null;sessionSummary=null;dirty=false;page=id;render();return}
 if(id==='pair'){
 const code=$('#code').value.trim()
 if(!/^[a-f0-9]{24}$/.test(code))throw Error('Enter a fresh 24-character code')
 token=await studyRPC(code,'pair');localStorage.device=token;render();await sync();return
 }
 if(id==='linkExtension'){
 const code=await studyRPC(token,'invite')
 bridgeNotice='Confirm in Chrome to upload your completed mocks.'
 connectionPanel()
 window.postMessage({source:'ssc-study',type:'connect',code},location.origin)
 return
 }
 if(id==='invite'){$('#invite').textContent=await studyRPC(token,'invite');return}
 if(id==='sync')return sync()
 if(id.startsWith('category:')){
  const [,key,i]=id.split(':')
  const k='mock:'+key,r=rows[k],category=$('#exam'+i).value
  if(!r||!categories.includes(category))throw Error('Refresh the mock list')
  if(category===r.v.category)return
  if(!confirm('Change '+r.v.category+' to '+category+'? Questions and reviews will stay intact.'))return
  await save(k,{...r.v,category});dirty=false;render();return
 }
 if(id==='goal'){
 const n=Number($('#target').value)
 if(!(n>0&&n<=200))throw Error('Choose a target within 1–200')
 await save('setting:target',n);dirty=false;render();return
 }
 if(id==='drill'){drill();return}
 if(id==='check'){
 if(!$('#response').value.trim())throw Error('Enter a number first')
 const correct=Number($('#response').value)===task.result
 const elapsed=Math.round((Date.now()-task.start)/100)/10
 await save('skill:calc-'+crypto.randomUUID(),{correct,elapsed,problem:task.label,kind:task.kind,at:Date.now()})
 $('#drill').innerHTML='<b>'+(correct?'Correct':'Try again')+' · '+esc(task.label)+' = '+task.result+' · '+elapsed+' s</b><p>'+esc(task.hint)+'</p>'+btn('Next','drill')
 dirty=false;return
 }
 if(id==='count'){
 if(!$('#book').value.trim())throw Error('Enter the completed count')
 const n=Number($('#book').value)
 if(!Number.isInteger(n)||n<0||n>6741)throw Error('Use a number from 0 to 6741')
 await save('book:count',n);dirty=false;render();return
 }
 if(id==='backup'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'study-1',items:Object.values(rows)})],{type:'application/json'}));a.download='ssc-study-'+new Date().toISOString().slice(0,10)+'.json';a.click();localStorage.lastExport=Date.now();setTimeout(()=>URL.revokeObjectURL(a.href),30000);return
 }
 if(id.startsWith('remote:')||id.startsWith('local:')){
 const k=id.slice(id.indexOf(':')+1),r=rows[k]
 if(id.startsWith('local:')){const v=r.conflict;delete r.conflict;await save(k,v)}
 else {delete r.conflict;await persist([r])}
 render();return
 }
 const {list,d}=active&& !id.startsWith('single:')?{}:model()
 if(id==='smart')return start(nextSet(d),true)
 if(id.startsWith('ready:'))return start(nextSet(d).filter(x=>A.subject(x.q)===id.slice(6)),true)
 if(id==='mixed'||id==='set:mixed')return start(shuffled(list.filter(eligible)),true)
 if(id.startsWith('redo:'))return start(list.filter(x=>x.r.id===id.slice(5)&&['incorrect','skipped'].includes(x.outcome)&&eligible(x)))
 if(id.startsWith('subject:'))return start(list.filter(x=>A.subject(x.q)===id.slice(8)&&eligible(x)))
 if(id.startsWith('cause:'))return start(list.filter(x=>x.rev.cause===id.slice(6)))
 if(id.startsWith('set:')){
  const items=window.modes[id.slice(4)].filter(eligible)
  return start(id==='set:due'?items:shuffled(items).sort((a,b)=>Number(!due(a))-Number(!due(b))),true)
 }
 if(id.startsWith('group:'))return start(list.filter(x=>'group:'+A.subject(x.q)+':'+topic(x)===id))
 if(id.startsWith('single:'))return start((!sourceId?list:d.entries).filter(x=>x.id===id.slice(7)))
 if(!active)return
 const x=active,q=x.q,k='review:'+x.id
 if(id==='coach'){await navigator.clipboard.writeText('Teach the concept, give a shortcut and three fresh SSC questions. Do not guess missing visuals. '+JSON.stringify({question:A.cleanQuestion(q),options:q.options?.map(o=>o.text),answer:q.correctOption,solution:q.solution,...fields()}));return}
 if(rows[k]?.conflict!==undefined||rows[k]&&rows[k].v!==x.rev)throw Error('Another device edited this item. Reopen it after checking Devices.')
 const changes=fields()
 if(id==='pin'){
  changes.pinned=!x.rev.pinned
  changes.action=changes.pinned?'Pinned':'Unpinned'
 }else if(id.startsWith('answer:')||id==='reveal'){
 if(answer)return
 if(id!=='reveal'&&!q.correctOption)throw Error('Answer unavailable. Use Reveal solution.')
 answer=id==='reveal'?-1:Number(id.slice(7))
 const ok=answer===q.correctOption,early=x.state==='Scheduled',level=ok?Math.min((x.rev.level||0)+(early?0:1),4):0
 const retained=ok&&(x.rev.mastered||(!early&&x.rev.level>=3&&!!x.rev.due&&Date.parse(x.rev.due)<=Date.now()))
 Object.assign(changes,{level,flagged:!retained,mastered:retained,due:retained?null:ok&&early?x.rev.due:new Date(Date.now()+[0,1,3,7,21][level]*86400000).toISOString(),action:answer<0?'Revealed':'Practice',practice:answer<0?null:ok?'Correct':'Incorrect'})
 }else if(id==='next'){
 changes.action='Notes'
 if(changes.cause==='Guess'&&!answer)Object.assign(changes,{flagged:true,mastered:false,due:new Date().toISOString()})
 }else return
 const updated=L.update(x.rev,changes)
 try{await save(k,updated);x.rev=updated}catch(e){if(id.startsWith('answer:')||id==='reveal')answer=null;throw e}
 if(id==='next'){
  session[answer===null?'passed':answer<0?'revealed':answer===q.correctOption?'right':'wrong']++
  active=pool[++idx];answer=null;dirty=false
  if(!active){page='Home';sessionSummary=session}
 }
 render()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(!b)return
 if(document.body?.getAttribute('aria-busy')==='true')return
 document.body?.setAttribute('aria-busy','true')
 b.disabled=true
 act(b.dataset.do).then(()=>{
  if(active||pages.includes(b.dataset.do)||b.dataset.do.startsWith('browse:'))window.scrollTo?.(0,0)
 }).catch(e=>alert(e.message)).finally(()=>{b.disabled=false;document.body?.removeAttribute('aria-busy')})
})
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
 if(e.target.id==='response'&&e.key==='Enter')return document.querySelector('[data-do="check"]')?.click()
 if(!active||/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName))return
 const key= /^[1-4]$/.test(e.key)&&!answer?'answer:'+e.key:e.key==='Enter'&&answer?'next':''
 if(key){e.preventDefault();document.querySelector('[data-do="'+key+'"]')?.click()}
})
document.oninput=e=>{
 dirty=true
 if(e.target.id==='search'){
 const matches=L.filter(model().list,{search:e.target.value}).slice(0,40)
 $('#matches').innerHTML=matches.map(x=>'<p>'+btn(A.cleanQuestion(x.q).slice(0,120),'single:'+x.id)+'</p>').join('')
 }
}
document.onchange=async e=>{
 if(e.target.id==='exam'){exam=e.target.value;sourceId='';dirty=false;render()}
 if(e.target.id==='size'){size=Number(e.target.value);localStorage.setSize=size;dirty=false;render()}
 if(e.target.id==='outcome'){outcomeFilter=e.target.value;dirty=false;render()}
 if(e.target.id==='restore'&&e.target.files.length){
 try{
 const b=JSON.parse(await e.target.files[0].text())
 const items=b.format==='study-1'?b.items:b.format==='ssc-prep-backup-v1'?[...b.reports.map(v=>({k:'mock:'+v.id,v})),...Object.entries(b.review||{}).map(([i,v])=>({k:'review:'+i,v}))]:null
 if(!Array.isArray(items))throw Error('Unsupported backup')
 for(const {k,v} of items){
 if(!/^(review|mock|book|setting|skill):.{1,180}$/.test(k))throw Error('Invalid record')
 if(k.startsWith('mock:'))A.validate(v,v.category)
 }
 if(busy)throw Error('Sync running. Retry the import after it finishes.')
 const additions=prepareImport(items)
 if(!additions.length){alert('Everything in this backup is already saved.');return}
 if(!confirm('Import '+additions.length+' new records? Existing data will be kept.'))return
 busy=true
 try{
  await persist(additions)
  for(const r of additions)rows[r.k]=r
  cached=null
 }finally{busy=false}
 dirty=false;render();await sync()
 }catch(e){alert(e.message)}
 }
}
function prepareImport(items){
 const existing=new Map(),remap=new Map(),fresh=new Map()
 for(const {k,v} of Object.values(rows))if(k.startsWith('mock:')&&L.identity(v))existing.set(L.identity(v),v)
 for(const {k,v} of items){
  if(!k.startsWith('mock:'))continue
  if(!v.id||k!=='mock:'+v.id||!Array.isArray(v.questions)||v.questions.some(q=>!q||!Array.isArray(q.options)||q.options.some(o=>!o||typeof o!=='object')))throw Error('Incomplete mock structure')
  const identity=L.identity(v),old=rows[k]?.v||existing.get(identity)||fresh.get(k)?.v
  if(old){
   if(old.questions.length!==v.questions.length||old.questions.some((q,i)=>A.cleanQuestion(q)!==A.cleanQuestion(v.questions[i])))throw Error('Conflicting mock versions. Keep both backups and compare them before importing.')
   remap.set(v.id,old.id);continue
  }
  if(identity)existing.set(identity,v)
  fresh.set(k,{k,v,rev:0,pending:true})
 }
 for(let {k,v} of items){
  if(k.startsWith('mock:'))continue
  if(k.startsWith('review:')){
   const match=k.match(/^review:(.+):(\d+)$/)
   if(!match||!v||typeof v!=='object'||(v.history&&!Array.isArray(v.history)))throw Error('Invalid review data')
   const id=remap.get(match[1])||match[1],mock=rows['mock:'+id]||fresh.get('mock:'+id)
   if(!mock?.v.questions[Number(match[2])])throw Error('Review has no matching question')
   k='review:'+id+':'+match[2]
  }
  if(!rows[k]&&!fresh.has(k))fresh.set(k,{k,v,rev:0,pending:true})
 }
 return [...fresh.values()]
}
statusEl.onclick=sync
async function init(){
 const open=indexedDB.open('ssc-study',1)
 open.onupgradeneeded=()=>open.result.createObjectStore('records')
 db=await req(open)
 for(const r of await req(db.transaction('records').objectStore('records').getAll())){if(r.k==='_cursor')cursor=r.v;else rows[r.k]=r}
 render();await sync()
 window.addEventListener('online',sync)
 window.addEventListener('focus',sync)
 setInterval(()=>{if(!document.hidden)sync()},60000)
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js')
}
init().catch(e=>statusEl.textContent=e.message)

let extensionVersion='',bridgeNotice=''
function connectionPanel(){
 const box=$('#extension')
 if(!box)return
 const count=Object.keys(rows).filter(k=>k.startsWith('mock:')).length
 box.innerHTML='<h2>Testbook extension</h2><p>'+count+' mocks in this dashboard · '+(extensionVersion?'Extension '+esc(extensionVersion)+' detected':'Extension not detected here')+'</p>'+
 (extensionVersion?btn('Connect extension & upload mocks','linkExtension','primary'):'<p>On your laptop, install or reload the latest extension and refresh this page in the same Chrome profile. Tablets only need the website.</p><a href="https://github.com/chirag-337/testbook-ai-analyzerv1.5/archive/refs/heads/main.zip">Download extension ZIP</a>')+
 '<p>'+esc(bridgeNotice)+'</p>'
}
window.addEventListener('message',async e=>{
 if(e.source!==window||e.origin!==location.origin||e.data?.source!=='ssc-extension')return
 if(e.data.type==='available')extensionVersion=e.data.detail
 if(e.data.type==='result'){
  bridgeNotice=e.data.detail
  await sync()
 }
 connectionPanel()
})
window.postMessage({source:'ssc-study',type:'detect'},location.origin)
