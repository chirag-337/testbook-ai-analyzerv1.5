const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test')
test('Checkpoint is private to a recognised attempt and selected exam, clearing preserves existing mocks',async()=>{
 const listeners=[],state={'attempt:old':{id:'old'}}
 const local={get:async k=>({[k]:state[k]}),set:async d=>Object.assign(state,d),remove:async k=>delete state[k]}
 const ctx=vm.createContext({URL,chrome:{storage:{local},runtime:{onMessage:{addListener:f=>listeners.push(f)}}}})
 ctx.importScripts=(...names)=>names.forEach(n=>vm.runInContext(fs.readFileSync(n,'utf8'),ctx))
 ctx.importScripts('background.js')
 const url='https://testbook.com/attempted/tests/aaa?attemptNo=1'
 const call=(action,category='CHSL',sender=url)=>new Promise(resolve=>listeners.forEach(f=>f({type:'SCAN_CHECKPOINT',action,category,url,questions:Array(25).fill({})},{url:sender},resolve)))
 await call('write')
 assert.equal((await call('read')).questions.length,25)
 assert(!(await call('read','CGL')).questions)
 assert(!(await call('read','CHSL',url+'2')).questions)
 await call('clear')
 assert(!(await call('read')).questions)
 assert.equal(state['attempt:old'].id,'old')
})
