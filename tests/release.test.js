const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const elements={}, el=k=>elements[k]??={value:''}
const ctx=vm.createContext({URL,document:{querySelector:el,addEventListener(){}},queueMicrotask,location:{origin:'https://ssc-study-337.vercel.app'},window:{addEventListener(){},postMessage(){}},navigator:{},localStorage:{device:'test'},setTimeout(){},alert:msg=>{throw Error(msg)}})
for(const f of ['analytics.js','learning.js','insights.js','study/app.js'])vm.runInContext(fs.readFileSync(f,'utf8').replace(/^init\(\).catch.*$/m,''),ctx)
const run=s=>vm.runInContext(s,ctx)
const test=require('node:test')
const report={category:'Selection Post',id:'one',url:'https://testbook.com/attempted/tests/aaa?attemptNo=1',questions:Array.from({length:100},(_,i)=>({
 questionNumber:i+1,question:'How much is '+i+' + 1?',section:['English','Maths','General Awareness','General Intelligence'][Math.floor(i/25)],reviewStatus:i<73?'correct':i<89?'incorrect':'skipped',marks:i<73?2:i<89?-.5:0,correctOption:1,options:[{text:String(i+1)},{text:String(i)}]
}))}
ctx.mock=report
run("persist=async()=>{};rows={'mock:one':{k:'mock:one',v:mock,rev:1}}")
test('Only selected category is scored, mixed view has no pooled score',()=>{
 assert.equal(run('model().d.score.count'),0)
 assert.equal(run("exam='Selection Post';model().d.score.latest"),138)
 assert.equal(run("exam='All';model().d.score.latest"),undefined)
 assert.equal(run("grade({...mock,complete:false})"),null)
})
test('Duplicate imports remap reviews, preserve existing data and reject mismatched order',()=>{
 ctx.items=[{k:'mock:second',v:{...report,id:'second'}},{k:'review:second:3',v:{note:'abc'}}]
 assert.equal(run('prepareImport(items)[0].k'),'review:one:3')
 assert.equal(run('prepareImport(items).length'),1)
 ctx.items[0].v={...report,id:'second',questions:[...report.questions].reverse()}
 assert.throws(()=>run('prepareImport(items)'),/Conflicting/)
})
test('Early repetitions do not accelerate retirement, four delayed successes retire, mistakes reopen',async()=>{
 run("exam='Selection Post';cached=null")
 for(const i of [1,1,2,3,4]){
  ctx.i=i
  run("if(i>1){rows['review:one:75'].v.due='2001-01-01';cached=null}")
  await run("act('single:one:75')")
  await run("act('answer:1')")
  assert.equal(run('active.rev.level'),i)
  assert.equal(run('active.rev.mastered'),i===4)
  await run("act('next')")
 }
 await run("act('single:one:75')")
 await run("act('answer:2')")
 assert.equal(run('active.rev.mastered'),false)
 assert.equal(run('model().d.score.latest'),138)
})
test('Checkpoint-independent visual exclusion and key-order invariant conflict comparison',()=>{
 assert.equal(run("eligible({...active,q:{...active.q,questionMedia:['chart']}})"),false)
 assert(run("stableData({a:1,b:2})===stableData({b:2,a:1})"))
})
test('Generated drills always have numeric answers and instructional feedback',()=>{
 for(const kind of ['Time and work','Ratio','Simple interest','Multiplication','Squares','Percentage','Mixed']){
  ctx.kind=kind
  for(let i=0;i<50;i++){
   const x=run('freshProblem(kind)')
   assert(Number.isFinite(x.result)&&x.hint.length>10)
  }
 }
})
