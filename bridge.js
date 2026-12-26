// This isolated script runs only on the production study origin.
// Never expose a saved credential or local question text to the page.
if(window.top===window){
 const origin='https://ssc-study-337.vercel.app'
 const send=(type,detail)=>window.postMessage({source:'ssc-extension',type,detail},origin)
 function announce(){send('available',chrome.runtime.getManifest().version)}
 window.addEventListener('message',async e=>{
  if(e.source!==window||e.origin!==origin||e.data?.source!=='ssc-study')return
  if(e.data.type==='detect'){announce();return}
  if(e.data.type!=='connect'||!/^[a-f0-9]{24}$/.test(e.data.code))return
  if(!confirm('Connect Testbook Analyzer to SSC Study and upload completed mocks from this Chrome profile?')){
   send('result','Connection cancelled');return
  }
  try{
   const r=await chrome.runtime.sendMessage({type:'STUDY_CONNECT',code:e.data.code})
   send('result',r.message)
  }catch{send('result','Reload this page after updating the extension.')}
 })
 announce()
}
