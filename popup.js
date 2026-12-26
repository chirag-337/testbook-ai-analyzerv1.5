let activeURL='',latest=null, tabId=null, manual=false, polling=false;
const $=id=>document.getElementById(id);
function status(s){$('status').textContent=s;}
function show(r){
  if(r.running&&r.data?.category)$('exam').value=r.data.category
  if(!r.running&&$('exam').disabled)$('exam').value=''
  if(!manual||r.running){latest=r.data;manual=false;status(r.message||'Ready.');}
  $('exam').disabled=!!r.running;$('auto').disabled=$('scan').disabled=$('enrich').disabled=!!r.running||!$('exam').value;$('stop').disabled=!r.running;
  $('export').disabled=$('copy').disabled=r.running||!latest?.count
  $('stop').hidden=!r.running
  $('auto').hidden=r.running
  $('meter').value=latest?.count||0
  $('receipt').textContent=''
  if(!r.running&&latest?.questions?.length){
    const qs=latest.questions,s=SSCAnalytics.summarize(latest)
    const visual=qs.filter(q=>q.questionMedia?.length||q.options?.some(o=>o.media?.length)).length
    $('receipt').textContent=[s.score!=null?'Verified CHSL · '+s.score+'/200':latest.category||'Preview',
    s.c+' correct · '+s.w+' wrong · '+s.s+' skipped · '+s.u+' unknown',
    qs.filter(q=>q.solution).length+' solutions · '+visual+' visual · '+qs.filter(q=>q.selectedOption).length+' choices captured'].join('\n')
  }
  if(typeof checkpointInfo==='function')checkpointInfo(r.running)

}
async function send(type){
 if(['AUTO_EXTRACT_TEST','RESUME_SCAN','ENRICH_TEST','EXTRACT_TEST'].includes(type)&&!$('exam').value){
  $('exam').focus()
  throw Error('Select the exam before scanning.')
 }
  if(tabId==null){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id||!/^https:\/\/(?:[^/]+\.)?testbook\.com\//i.test(tab.url||''))throw new Error('Open a completed Testbook review page first.');tabId=tab.id;}
  const r=await chrome.tabs.sendMessage(tabId,{type,category:$("exam").value});if(!r?.ok)throw new Error(r?.error||'No response. Reload the Testbook page after installing the extension.');return r;
}
async function poll(){if(polling)return;polling=true;try{show(await send('GET_SCAN_STATUS'));}catch(e){status(e.message);}finally{polling=false;}}
$('auto').onclick=async()=>{try{manual=false;show(await send('AUTO_EXTRACT_TEST'));}catch(e){status(e.message);}};
$('stop').onclick=async()=>{try{show(await send('STOP_SCAN'));}catch(e){status(e.message);}};
$('scan').onclick=async()=>{try{const r=await send('EXTRACT_TEST');manual=true;latest=r.data;status(`Captured ${latest.count} visible question(s).`);$('export').disabled=!latest.count;$('copy').disabled=!latest.count;}catch(e){status(e.message);}};
$('export').onclick=async()=>{if(!latest?.count)return;const url=URL.createObjectURL(new Blob([JSON.stringify(latest,null,2)],{type:'application/json'}));try{await chrome.downloads.download({url,filename:`testbook-${latest.complete?'complete':'partial'}-${Date.now()}.json`,saveAs:true});}catch(e){status(e.message);}finally{setTimeout(()=>URL.revokeObjectURL(url),30000);}};
$('copy').onclick=async()=>{if(!latest?.count)return;try{await navigator.clipboard.writeText(['Analyze this completed mock. Respect the selected exam category and separate correct, incorrect, skipped and unknown results. Report coverage and missing records; do not infer missing results. Identify weak topics and likely error causes (label them hypotheses), and prioritize revision. Flag visual questions that need manual inspection.','',JSON.stringify(latest,null,2)].join('\n'));status('Copied AI analysis prompt. Paste it into ChatGPT.');}catch(e){status(e.message);}};
$('exam').onchange=poll
chrome.tabs.query({active:true,currentWindow:true}).then(([tab])=>{
 if(!/^https:\/\/(?:[^/]+\.)?testbook\.com\//i.test(tab?.url||'')){$('scanner').hidden=$('tools').hidden=true;return}
 activeURL=tab.url;void poll();setInterval(()=>{if(!latest?.complete)poll()},1500)
})

$("dashboard").onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL("dashboard.html")});

$('enrich').onclick=async()=>{try{manual=false;show(await send('ENRICH_TEST'));}catch(e){status(e.message);}};

$('web').onclick=()=>chrome.tabs.create({url:'https://ssc-study-337.vercel.app/'})
async function upload(pair){
 if(pair&&!$('pin').value.trim())return $('cloud').textContent='Enter a code first'
 $('cloud').textContent='Connecting…'
 try{
 const r=await chrome.runtime.sendMessage({type:'STUDY_UPLOAD',code:pair?$('pin').value.trim():null})
 $('cloud').textContent=r.message
 $('pin').value=''
 }catch(e){$('cloud').textContent=e.message}
}
$('connect').onclick=()=>upload(true)
$('retry').onclick=()=>upload(false)
$('resume').onclick=async()=>{try{manual=false;show(await send('RESUME_SCAN'))}catch(e){status(e.message)}}
async function checkpointInfo(running){
 const id=SSCLearning.identity({url:activeURL}),category=$('exam').value
 $('resume').hidden=true
 if(running||!id||!category)return
 const key='checkpoint:'+id+':'+category
 const cp=(await chrome.storage.local.get(key))[key]
 if(cp&&Date.now()-cp.at<7*86400000&&category===$('exam').value&&!$('exam').disabled){
  $('resume').hidden=false
  $('resume').textContent='Resume from '+cp.questions.length+' / 100'
 }
}
async function showCloud(){
 const d=await chrome.storage.local.get(['cloudStatus','sent','studyToken'])
 const receipts=Object.values(d.sent||{})
 const pending=receipts.filter(x=>x.conflict).length
 $('cloud').textContent=!d.studyToken?(d.cloudStatus||'Local only · pair from Devices'):d.cloudStatus||'Connected'
 if(pending)$('cloud').textContent+=' · Check saved versions before editing'
}
showCloud()
chrome.storage.onChanged.addListener((c,area)=>{if(area==='local'&&(c.cloudStatus||c.sent||c.studyToken))showCloud()})
