const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
let uploads=0
const storage={'attempt:fixture':{id:'fixture',complete:true,savedAt:'1'},'attempt:partial':{id:'partial',complete:false}}
const ctx=vm.createContext({URL,console,chrome:{storage:{local:{get:async()=>({...storage}),set:async d=>Object.assign(storage,d)}},runtime:{onMessage:{addListener(){}}}}})
ctx.importScripts=(...files)=>files.forEach(f=>vm.runInContext(fs.readFileSync(f,'utf8'),ctx))
vm.runInContext(fs.readFileSync('background.js','utf8'),ctx)
ctx.studyRPC=async(t,op,c,cursor)=>{
 if(op==='pair')return 'dummy'
 assert.equal(t,'dummy');assert.equal(cursor,-1)
 assert.equal(c[0].k,'mock:fixture');assert.equal(c[0].base,uploads)
 return [{k:'mock:fixture',rev:++uploads}]
}
;(async()=>{
 await ctx.publish();assert.equal(uploads,0)
 await ctx.publish('a'.repeat(24));await ctx.publish();assert.equal(uploads,1)
 storage['attempt:fixture'].updatedAt='2';await ctx.publish();assert.equal(uploads,2)
 storage['attempt:fixture'].url='https://testbook.com/attempted/tests/abc?attemptNo=1'
 ctx.studyLabels=async()=>({'mock:fixture':{category:'Selection Post',rev:3,stamp:'2',url:storage['attempt:fixture'].url}})
 await ctx.publish(null,true)
 assert.equal(storage['attempt:fixture'].category,'Selection Post')
 assert.equal(storage.sent.fixture.rev,3)
 assert.equal(uploads,2)
 console.log('Pair, complete mock upload, deduplication and enrichment passed')
})().catch(e=>{console.error(e);process.exitCode=1})
