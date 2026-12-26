const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const origin='https://ssc-study-337.vercel.app',code='a'.repeat(24)
let receive,consent=false,uploads=0
const listeners=[],storage={},sent=[]
const ctx=vm.createContext({URL,console,confirm:()=>consent,chrome:{
 storage:{local:{get:async()=>({...storage}),set:async d=>Object.assign(storage,d)}},
 runtime:{getManifest:()=>({version:'0.7.1'}),onMessage:{addListener:f=>listeners.push(f)},
 sendMessage:m=>new Promise(resolve=>listeners.forEach(f=>f(m,{origin,frameId:0},resolve)))}}})
ctx.importScripts=(...names)=>names.forEach(f=>vm.runInContext(fs.readFileSync(f,'utf8'),ctx))
ctx.importScripts('background.js')
ctx.studyRPC=async(t,op,c)=>{
 if(op==='pair'){assert.equal(t,code);return 'device-secret'}
 assert.equal(t,'device-secret');uploads++
 return [{k:c[0].k,rev:1}]
}
const w={addEventListener:(_,f)=>receive=f,postMessage:m=>sent.push(m)}
w.top=w;ctx.window=w
ctx.importScripts('bridge.js')
const request=o=>receive({source:w,origin:o,data:{source:'ssc-study',type:'connect',code}})
;(async()=>{
 storage['attempt:old']={id:'old',questions:Array.from({length:100},(_,i)=>({questionNumber:i+1}))}
 await request(origin);assert.equal(uploads,0)
 consent=true;await request('https://example.org');assert.equal(uploads,0)
 await request(origin);assert.equal(uploads,1)
 assert.equal(sent.at(-1).type,'result')
 assert(!JSON.stringify(sent).includes('device-secret'))
 console.log('Bridge origin, consent, legacy scan and credential isolation passed')
})().catch(e=>{console.error(e);process.exitCode=1})
