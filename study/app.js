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
 rows[k]=r
 await persist([r])
 statusEl.textContent='Saved here · sync pending'
 if(!busy)setTimeout(sync,50)
}
async function sync(){
 if(!token||busy)return
 busy=true
 statusEl.textContent='Syncing…'
 try{
  let batch
  do{
   batch=await studyRPC(token,'sync',[],cursor)
   const items=[]
   for(const r of batch){
    const old=rows[r.k]
    if(old?.conflict!==undefined)r.conflict=old.conflict
    if(old?.pending&&old.rev!==r.rev){
     if(JSON.stringify(old.v)!==JSON.stringify(r.v))r.conflict=old.v
    }else if(old?.pending||old?.rev>=r.rev)continue
    rows[r.k]=r;items.push(r)
   }
   if(batch.length)await persist([...items,{k:'_cursor',v:batch.at(-1).rev}])
   cursor=batch.at(-1)?.rev||cursor
  }while(batch.length===40)
  const queued=Object.values(rows).filter(x=>x.pending)
  for(let i=0;i<queued.length;i+=10){
   const slice=queued.slice(i,i+10)
   const receipts=await studyRPC(token,'sync',slice.map(({k,v,rev})=>({k,v,base:rev})),-1)
   for(const {k,rev} of receipts){
    const current=rows[k]
    current.rev=rev
    if(slice.includes(current))delete current.pending
   }
   await persist(receipts.map(x=>rows[x.k]))
  }
  const left=Object.values(rows).some(x=>x.pending)
  statusEl.textContent=Object.values(rows).some(x=>x.conflict!==undefined)?'Conflict · Devices':left?'Pending':'Synced · '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})
  if(left)setTimeout(sync,500)
  if(!dirty&&!active&&page!=='Devices')render()
  if(page==='Devices')connectionPanel()
 }catch(e){statusEl.textContent='Retry · '+e.message}
 finally{busy=false}
}
function model(){
 const data=Object.values(rows),reports=data.filter(r=>r.k.startsWith('mock:')).map(r=>r.v)
 const review=Object.fromEntries(data.filter(r=>r.k.startsWith('review:')).map(r=>[r.k.slice(7),r.v]))
 const d=I.build(reports,review)
 reports.sort((a,b)=>Date.parse(a.attemptDate||a.extractedAt||a.savedAt)-Date.parse(b.attemptDate||b.extractedAt||b.savedAt))
 const list=exam==='CHSL'?d.entries:L.entries(reports.filter(r=>exam==='All'||r.category===exam),review)
 return {d,list,reports}
}
const pct=x=>x==null?'—':Math.round(x)+'%'
const topic=x=>x.classification.topic
const due=x=>x.state==='Due'
const priority=x=>(x.rev.cause==='Guess'?4:0)+(x.q.answeredCorrectlyPercent>=70?3:0)+(x.outcome==='incorrect'?2:1)
const filters=()=>'<select id="exam">'+['CHSL','CGL','Selection Post','Other','All'].map(x=>'<option '+(x===exam?'selected':'')+'>'+x+'</option>').join('')+'</select>'
let task
function drill(){
 const a=11+Math.floor(Math.random()*29), b=2+Math.floor(Math.random()*18)
 const pct=[5,10,12.5,20,25,50][Math.floor(Math.random()*6)]
 task=[{label:a+' × '+b,result:a*b},{label:a+'²',result:a*a},{label:pct+'% of '+a*8,result:pct*a*8/100}][Math.floor(Math.random()*3)]
 task.start=Date.now();dirty=true
 $('#drill').innerHTML='<h2>'+task.label+'</h2><input type="number" id="response" inputmode="decimal"> '+btn('Check','check')
 $('#response').focus()
}
function render(){
 if(!token){
 main.innerHTML='<section class="hero"><small>PRIVATE WORKSPACE</small><h1>Study across devices.</h1><p>Pair this browser once to open your questions and revision history.</p><input id="code" type="password" autocomplete="off" placeholder="One-time code"> '+btn('Pair browser','pair')+'</section><section><b>First device?</b><p>Open the <a target="_blank" rel="noopener" href="https://supabase.com/dashboard/project/ogkasburpwobohoowpso/sql/new">private SQL editor</a> as project owner. Run <code>select study.code();</code> and paste the result above within 10 minutes.</p>For another device, generate a code from Devices on a paired browser.</section>'
 return
 }
 $('#nav').innerHTML=pages.map(p=>btn(p,p,page===p?'active':'')).join('')
 const {d,list,reports}=model(),t=d.tot
 const line=(a,b)=>'<div class="line"><div>'+a+'</div><b>'+b+'</b></div>'
 const stat=(a,b)=>'<section><small>'+a+'</small><h2>'+b+'</h2></section>'
 const name=x=>esc(A.labels[A.subject(x.q)])+' · '+esc(topic(x))
 if(page==='Home'){
 const top=I.studyNext(d).filter(x=>x.due).slice(0,5)
 main.innerHTML='<section class="hero"><small>CHSL &nbsp; / &nbsp; NEXT STEP</small><h1>'+(top.length?esc(top[0].topic):t.n?'No reviews due':'Bring in your first mock')+'</h1><p>'+(top.length?top[0].due+' due in this topic · '+top[0].missTests+' mocks with misses':t.n?'Practise a mixed set or scan another test.':'Pair the Chrome extension from Devices, then scan a completed review.')+'</p>'+btn(top.length?'Start review →':t.n?'Mixed practice':'Connect extension',top.length?'topic:0':t.n?'mixed':'Devices')+'</section><div class="grid">'+stat('Latest verified',d.score.latest??'—')+stat('Accuracy',pct(t.accuracy))+stat('Due',t.due)+stat('Scheduled',t.scheduled)+'</div><section><h2>Study next</h2>'+top.map((x,i)=>line(esc(x.topic)+' · '+esc(x.subtopic),btn(x.due+' due','topic:'+i))).join('')+'<p><small>Ranked by marks missed on questions due. This is not a score forecast.</small></p></section>'
 }
 if(page==='Review'){
 if(active){showQuestion();return}
 const modes={due:list.filter(due),wrong:list.filter(x=>x.outcome==='incorrect'),skipped:list.filter(x=>x.outcome==='skipped'),slow:I.stats(list).slow?list.filter(x=>x.q.averageTimeSeconds>0&&x.q.timeSeconds>=1.5*x.q.averageTimeSeconds&&['correct','incorrect'].includes(x.outcome)):[],peers:list.filter(x=>x.q.answeredCorrectlyPercent>=70&&['incorrect','skipped'].includes(x.outcome)),mixed:list}
 main.innerHTML='<h1>Review & practice</h1>'+filters()+'<section>'+Object.entries(modes).map(([k,v],i)=>line(['Due now','Wrong','Skipped','Slow attempts','Missed with ≥70% peer success','All questions'][i],btn(v.length+' →','set:'+k))).join('')+'</section><input id="search" placeholder="Search questions or topics"><div id="matches"></div>'
 const drills=Object.values(rows).filter(x=>x.k.startsWith('skill:calc-'))
 main.innerHTML+='<section><h2>Calculation sprint</h2><p>'+drills.filter(x=>x.v.correct).length+' correct / '+drills.length+' tried</p><div id="drill">'+btn('Start calculation','drill')+'</div></section>'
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
 main.innerHTML='<h1>CHSL progress</h1><div class="grid">'+stat('Verified mocks',d.score.count)+stat('Best',d.score.best??'—')+stat('Mean',d.score.mean?.toFixed(1)??'—')+stat('Practice',pct(t.practiceAccuracy))+'</div><section>'+d.bySubject.map(s=>line(s.label,pct(s.accuracy)+' accuracy · '+s.w+' wrong · '+s.s+' skipped')).join('')+'</section><section><h2>Mock history</h2>'+reports.map(r=>line(esc(r.mockName||r.pageTitle||r.id),esc(r.category)+' · '+(A.summarize(r).score??'Unscored'))).join('')+'</section>'
 }
 if(page==='Progress'){
 const goal=Number(rows['setting:target']?.v||170)
 main.innerHTML+='<section><h2>Target · '+goal+'/200</h2><p>'+(d.score.latest==null?'Waiting for a complete CHSL mock':Math.max(0,goal-d.score.latest)+' marks to target')+'</p><input type="number" id="target" min="0" max="200" value="'+goal+'"> '+btn('Update target','goal')+'</section><section><h2>Review opportunities</h2><p>'+t.openWrong+' wrong × 2.5 + '+t.openSkipped+' skipped × 2 = '+t.openGap+' marks across all open CHSL misses. This total spans mocks.</p>'+d.topics.filter(x=>x.openGap).slice(0,8).map(x=>line(esc(x.topic),x.openGap+' marks · '+x.missTests+' mocks')).join('')+'</section>'
 }
 if(page==='Devices'){
 queueMicrotask(connectionPanel)
 main.innerHTML='<h1>Devices & data</h1><section id="extension"></section><section><h2>Pair another browser or extension</h2><p>Use one new code per device. Codes expire in ten minutes. Treat each code as private.</p>'+btn('Generate code','invite','primary')+' <code id="invite"></code><p>For manual pairing, use the extension’s Manual pairing & retry option. Use this website for synced revision.</p></section><section>'+btn('Sync now','sync')+' '+btn('Export backup','backup')+'<p>Restore a Study backup or import extension history. Existing keys are kept.</p><input type="file" id="restore" accept=".json"></section>'+Object.values(rows).filter(r=>r.conflict!==undefined).map(r=>'<section><b>'+esc(r.k)+'</b><p>Cloud · '+esc(JSON.stringify(r.v).slice(0,400))+'</p><p>Local · '+esc(JSON.stringify(r.conflict).slice(0,400))+'</p>'+btn('Keep local','local:'+r.k)+btn('Keep cloud','remote:'+r.k)+'</section>').join('')
 }
}
function start(items){
 pool=[...items].sort((a,b)=>priority(b)-priority(a)).slice(0,10)
 if(!pool.length)return alert('No matching questions.')
 idx=0;active=pool[0];page='Review';answer=null;render()
}
function showQuestion(){
 const {q,rev,outcome}=active,visual=q.questionMedia?.length||q.options?.some(o=>o.media?.length)
 const a=L.answer(q,outcome)
 main.innerHTML='<div class="row">'+btn('← Exit','Review')+' '+(idx+1)+' / '+pool.length+'</div><article><small>'+esc(A.labels[A.subject(q)])+' · '+esc(topic(active))+'</small><h3>'+esc(A.cleanQuestion(q))+'</h3>'+(visual?'Visual missing. Check the original review.':(q.options||[]).map((o,i)=>btn(o.text,'answer:'+(i+1),answer?(q.correctOption===i+1?'good':answer===i+1?'bad':''):'')).join(''))+(answer?'<p>'+esc(a.official)+'</p><p>'+esc(q.solution||'Explanation unavailable')+'</p>':btn('Reveal solution','reveal'))+'</article><section><select id="cause">'+['','Conceptual gap','Calculation error','Careless mistake','Time pressure','Guess','Forgot fact/formula'].map(x=>'<option value="'+x+'" '+(rev.cause===x?'selected':'')+'>'+(x||'Mistake cause')+'</option>').join('')+'</select> <input id="tag" placeholder="Correct topic" value="'+esc(rev.topicOverride)+'"><textarea id="note" placeholder="What did you learn?">'+esc(rev.note)+'</textarea><div class="row">'+btn('Save & next','next','primary')+btn('Copy for tutor','coach')+'</div><small>Correct retries return after 1, 3, 7 and 21 days. Wrong retries return immediately.</small></section>'
}
function fields(){return {note:$('#note').value,cause:$('#cause').value,topicOverride:$('#tag').value.trim()}}
async function act(id){
 if(pages.includes(id)){active=null;dirty=false;page=id;render();return}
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
 if(id==='goal'){
 const n=Number($('#target').value)
 if(!(n>0&&n<=200))throw Error('Choose a target within 1–200')
 await save('setting:target',n);dirty=false;render();return
 }
 if(id==='drill'){drill();return}
 if(id==='check'){
 const correct=Number($('#response').value)===task.result&&$('#response').value!==''
 const elapsed=Math.round((Date.now()-task.start)/100)/10
 await save('skill:calc-'+crypto.randomUUID(),{correct,elapsed,problem:task.label,at:Date.now()})
 $('#drill').innerHTML='<b>'+(correct?'Correct':'Try again')+' · '+esc(task.label)+' = '+task.result+' · '+elapsed+' s</b> '+btn('Next','drill')
 dirty=false;return
 }
 if(id==='count'){
 const n=Number($('#book').value)
 if(!Number.isInteger(n)||n<0||n>6741)throw Error('Use a number from 0 to 6741')
 await save('book:count',n);dirty=false;render();return
 }
 if(id==='backup'){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'study-1',items:Object.values(rows)})],{type:'application/json'}));a.download='ssc-study.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return
 }
 if(id.startsWith('remote:')||id.startsWith('local:')){
 const k=id.slice(id.indexOf(':')+1),r=rows[k]
 if(id.startsWith('local:')){const v=r.conflict;delete r.conflict;await save(k,v)}
 else {delete r.conflict;await persist([r])}
 render();return
 }
 const {list,d}=model()
 if(id==='mixed')return start(list.slice().sort(()=>Math.random()-.5).slice(0,10))
 if(id.startsWith('topic:'))return start(I.studyNext(d).filter(x=>x.due)[+id.slice(6)].items.filter(due))
 if(id==='set:mixed')return start(list.slice().sort(()=>Math.random()-.5).slice(0,10))
 if(id.startsWith('set:'))return start(window.modes[id.slice(4)])
 if(id.startsWith('group:'))return start(list.filter(x=>'group:'+A.subject(x.q)+':'+topic(x)===id))
 if(id.startsWith('single:'))return start(list.filter(x=>x.id===id.slice(7)))
 if(!active)return
 const x=active,q=x.q,k='review:'+x.id
 if(id==='coach'){await navigator.clipboard.writeText('Teach the concept, give a shortcut and three fresh SSC questions. Do not guess missing visuals. '+JSON.stringify({question:A.cleanQuestion(q),options:q.options?.map(o=>o.text),answer:q.correctOption,solution:q.solution,...fields()}));return}
 if(rows[k]?.conflict!==undefined||rows[k]&&rows[k].v!==x.rev)throw Error('Another device edited this item. Reopen it after checking Devices.')
 const changes=fields()
 if(id.startsWith('answer:')||id==='reveal'){
 if(answer)return
 if(id!=='reveal'&&!q.correctOption)throw Error('Answer unavailable. Use Reveal solution.')
 answer=id==='reveal'?-1:Number(id.slice(7))
 const ok=answer===q.correctOption,level=ok?Math.min((x.rev.level||0)+1,4):0
 Object.assign(changes,{level,flagged:true,mastered:false,due:new Date(Date.now()+[0,1,3,7,21][level]*86400000).toISOString(),action:answer<0?'Revealed':'Practice',practice:answer<0?null:ok?'Correct':'Incorrect'})
 }else if(id==='next'){
 changes.action='Notes'
 if(changes.cause==='Guess'&&!answer)Object.assign(changes,{flagged:true,mastered:false,due:new Date().toISOString()})
 }else return
 x.rev=L.update(x.rev,changes);await save(k,x.rev)
 if(id==='next'){active=pool[++idx];answer=null;dirty=false}
 render()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(!b)return
 b.disabled=true;act(b.dataset.do).catch(e=>alert(e.message)).finally(()=>b.disabled=false)
})
document.oninput=e=>{
 dirty=true
 if(e.target.id==='search'){
 const matches=L.filter(model().list,{search:e.target.value}).slice(0,40)
 $('#matches').innerHTML=matches.map(x=>'<p>'+btn(A.cleanQuestion(x.q).slice(0,120),'single:'+x.id)+'</p>').join('')
 }
}
document.onchange=async e=>{
 if(e.target.id==='exam'){exam=e.target.value;dirty=false;render()}
 if(e.target.id==='restore'&&e.target.files.length){
 try{
 const b=JSON.parse(await e.target.files[0].text())
 const items=b.format==='study-1'?b.items:b.format==='ssc-prep-backup-v1'?[...b.reports.map(v=>({k:'mock:'+v.id,v})),...Object.entries(b.review||{}).map(([i,v])=>({k:'review:'+i,v}))]:null
 if(!Array.isArray(items))throw Error('Unsupported backup')
 for(const {k,v} of items){
 if(!/^(review|mock|book|setting|skill):.{1,180}$/.test(k))throw Error('Invalid record')
 if(k.startsWith('mock:'))A.validate(v,v.category)
 }
 await sync()
 for(const {k,v} of items)if(!rows[k])await save(k,v)
 dirty=false;render();await sync()
 }catch(e){alert(e.message)}
 }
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
 const count=model().reports.length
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
