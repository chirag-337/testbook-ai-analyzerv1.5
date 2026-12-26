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
