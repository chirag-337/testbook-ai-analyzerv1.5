importScripts('analytics.js','learning.js');
let pending=Promise.resolve();
chrome.runtime.onMessage.addListener((m,s,respond)=>{if(!['SAVE_MOCK','CHECK_ATTEMPT'].includes(m?.type))return;const task=async()=>{
 const A=SSCAnalytics,L=SSCLearning,stored=await chrome.storage.local.get(null),attempts=Object.entries(stored).filter(([k,v])=>k.startsWith('attempt:')&&Array.isArray(v?.questions));
 if(m.type==='CHECK_ATTEMPT'){const id=L.identity({url:m.url});const match=id&&attempts.find(([,v])=>L.identity(v)===id&&L.complete(v));return {ok:true,duplicate:!!match,data:match?match[1]:null};}
 const r=A.validate(m.data,m.category);r.id=A.fingerprint(r);
 const match=attempts.find(([k,v])=>L.sameAttempt(v,r)||k==='attempt:'+r.id);
 if(match){const [key,old]=match;const a=A.summarize(old),b=A.summarize({...r,category:old.category});
 const same=old.questions.every((q,i)=>r.questions[i]&&A.subject(q)===A.subject(r.questions[i])&&(q.globalQuestionNumber??q.questionNumber)===(r.questions[i].globalQuestionNumber??r.questions[i].questionNumber)&&A.cleanQuestion(q)===A.cleanQuestion(r.questions[i]));
 const noConflict=old.questions.every((q,i)=>!r.questions[i]||A.result(q,old.category)==='unknown'||A.result(r.questions[i],old.category)==='unknown'||A.result(q,old.category)===A.result(r.questions[i],old.category));
 if(same&&noConflict&&b.count>=a.count&&b.u<=a.u){let improved=b.count>a.count||b.u<a.u;const questions=r.questions.map((q,i)=>{const prev=old.questions[i];if(!prev)return q;const merged={...prev};for(const k of ['solution','selectedOption','selectedAnswer','correctOption','correctAnswer','reviewStatus','timeSeconds','averageTimeSeconds','marks','answeredCorrectlyPercent'])if((merged[k]==null||merged[k]==='')&&q[k]!=null&&q[k]!==''){merged[k]=q[k];improved=true;}if(A.result(prev,old.category)==='unknown'&&A.result(q,old.category)!=='unknown'){Object.assign(merged,{result:q.result,reviewStatus:q.reviewStatus,marks:q.marks,warnings:q.warnings,resultEvidence:q.resultEvidence});improved=true;}return merged;});
 if(improved||(!old.mockName&&r.mockName)||(!old.paperDate&&r.paperDate)){await chrome.storage.local.set({[key]:{...old,questions,count:questions.length,complete:r.complete??old.complete,mockName:old.mockName||r.mockName,paperDate:old.paperDate||r.paperDate,updatedAt:new Date().toISOString()}});return {ok:true,id:old.id,duplicate:false,updated:true};}}
 return {ok:true,id:old.id,duplicate:true,conflict:!noConflict};}
 await chrome.storage.local.set({['attempt:'+r.id]:r});return {ok:true,id:r.id,duplicate:false};};const job=pending.then(task);pending=job.catch(()=>{});job.then(respond,e=>respond({ok:false,error:e.message}));return true;});

importScripts('rpc.js')
// Keep device credentials out of Testbook content scripts.
chrome.storage.local.setAccessLevel?.({accessLevel:'TRUSTED_CONTEXTS'})
let uploading=Promise.resolve()
function publish(code,refresh=false,keys=null){
 const job=async()=>{
  const local=chrome.storage.local,d=await local.get(keys?['studyToken','sent',...keys]:null)
  let token=d.studyToken
  if(code){
   if(!/^[a-f0-9]{24}$/.test(code))return 'Invalid code · generate a fresh code in Devices'
   token=await studyRPC(code,'pair')
   await local.set({studyToken:token,cloudStatus:'Paired · syncing'})
  }
  if(!token)return 'Pair with SSC Study first'
  if(!keys)await local.set({fullRetry:true})
  const sent=d.sent||{}
  if(refresh){
   const keys=Object.keys(d).filter(k=>k.startsWith('attempt:')&&d[k].id)
   if(keys.length){
    const labels=await studyLabels(token,keys.map(k=>'mock:'+d[k].id))
    const patch={}
    for(const k of keys){
     const v=d[k],remote=labels['mock:'+v.id]
     if(!remote||!remote.url||remote.url!==v.url||remote.stamp!==(v.updatedAt||v.savedAt||v.extractedAt||'original'))continue
     if(!['CHSL','Selection Post','CGL','Other'].includes(remote.category))continue
     if(v.category!==remote.category)patch[k]=d[k]={...v,category:remote.category}
     sent[v.id]={stamp:remote.stamp,rev:remote.rev}
    }
    await local.set({...patch,sent})
   }
  }
  for(const [name,v] of Object.entries(d)){
   if(!name.startsWith('attempt:')||!v.id||!(v.complete===true||SSCLearning.complete(v)))continue
   const stamp=v.updatedAt||v.savedAt||v.extractedAt||'original'
   if(sent[v.id]?.stamp===stamp)continue
   const k='mock:'+v.id
   try{
    const rows=await studyRPC(token,'sync',[{k,v,base:sent[v.id]?.rev||0}],-1)
    const row=rows.find(x=>x.k===k)
    if(!row)throw Error('Missing upload receipt')
    sent[v.id]={stamp,rev:row.rev}
   }catch(e){
    if(!/Version conflict/.test(e.message))throw e
    sent[v.id]={stamp,conflict:true}
   }
   await local.set({sent})
  }
  const count=Object.values(sent).filter(x=>x.conflict).length
  const msg='Connected · '+(Object.keys(sent).length-count)+' upload receipts'+(count?' · '+count+' existing cloud versions preserved':'')
  await local.set({cloudStatus:msg,...(!keys?{fullRetry:false}:{})})
  if(keys)await local.remove(keys.map(k=>"retry:"+k))
  return msg
 }
 uploading=uploading.then(job).catch(async e=>{
  const message='Upload pending · '+e.message
  await chrome.storage.local.set({cloudStatus:message})
  return message
 })
 return uploading
}
chrome.runtime.onMessage.addListener((m,s,respond)=>{
 const popup=m?.type==='STUDY_UPLOAD'&&s.url===chrome.runtime.getURL('popup.html')
 const site=m?.type==='STUDY_CONNECT'&&s.origin==='https://ssc-study-337.vercel.app'&&s.frameId===0&&/^[a-f0-9]{24}$/.test(m.code)
 if(!popup&&!site)return
 publish(m.code,popup).then(message=>respond({message}));return true
})
// A durable retry key costs a few bytes. Successful idle periods never read all mocks.
chrome.storage.onChanged?.addListener(async(changes,area)=>{
 if(area!=='local')return
 const keys=Object.keys(changes).filter(k=>k.startsWith('attempt:')&&changes[k].newValue)
 if(!keys.length)return
 await chrome.storage.local.set(Object.fromEntries(keys.map(k=>['retry:'+k,true])))
 await publish(null,false,keys)
})
chrome.alarms?.create('retry',{periodInMinutes:15})
chrome.alarms?.onAlarm.addListener(async()=>{
 const local=chrome.storage.local,{studyToken,fullRetry}=await local.get(['studyToken','fullRetry'])
 if(!studyToken)return
 const names=local.getKeys?await local.getKeys():Object.keys(await local.get(null))
 const keys=names.filter(k=>k.startsWith('retry:attempt:')).map(k=>k.slice(6))
 if(fullRetry)await publish()
 else if(keys.length)await publish(null,false,keys)
 for(const k of names.filter(k=>k.startsWith('checkpoint:'))){
  if(Date.now()-(await local.get(k))[k]?.at>=7*86400000)await local.remove(k)
 }
})
chrome.runtime.onInstalled?.addListener(()=>publish(null,true))

// Retain only verified, complete sections, never a partial score.
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(m?.type!=='SCAN_CHECKPOINT')return
 const id=SSCLearning.identity({url:m.url})
 if(!id||id!==SSCLearning.identity({url:s.url})||!['CHSL','CGL','Selection Post','Other'].includes(m.category)){reply({});return}
 const key='checkpoint:'+id+':'+m.category
 const local=chrome.storage.local
 async function handle(){
  if(m.action==='clear'){await local.remove(key);return {}}
  const prev=(await local.get(key))[key]
  if(m.action==='read')return prev&&Date.now()-prev.at<7*86400000?prev:{}
  if(m.action==='write'&&[25,50,75].includes(m.questions?.length)){
   await local.set({[key]:{at:Date.now(),questions:m.questions}})
  }
  return {}
 }
 handle().then(reply,()=>reply({}));return true
})
