const {test}=require('node:test');const assert=require('node:assert/strict');const {scan}=require('../scanner.js');
const ids=['english','reasoning','maths','gk'];
function mock(global=false,fail=null){let calls=0,starts=[];return {starts,sections:()=>ids,name:id=>id,start:async(id,first)=>{starts.push(id);return {section:id,number:global?first:1};},next:async(v,n)=>{calls++;if(fail===calls)return {...v,number:n+1};return {...v,number:n};},capture:async(v)=>({questionNumber:v.number,options:[{},{},{},{}],correctOption:1,result:'correct'})};}
for(const global of [false,true])test('100 questions '+(global?'global':'local')+' numbering',async()=>{const a=mock(global);const r=await scan(a);assert.equal(r.complete,true);assert.equal(r.count,100);assert.deepEqual(a.starts,ids);assert.equal(r.questions[25].displayedQuestionNumber,global?26:1);assert.equal(r.questions[99].globalQuestionNumber,100);assert.deepEqual(Object.values(r.sectionCounts),[25,25,25,25]);});
test('preserves partial records on skipped number',async()=>{const r=await scan(mock(false,24));assert.equal(r.complete,false);assert.equal(r.count,24);assert.match(r.error,/Expected/);});
test('rejects wrong card instead of assigning new number',async()=>{const a=mock();a.capture=async()=>({questionNumber:99,options:[{},{},{},{}]});const r=await scan(a);assert.equal(r.count,0);assert.equal(r.complete,false);});
test('cancel retains progress',async()=>{let cancel=false;const r=await scan(mock(),{cancelled:()=>cancel,onProgress:q=>{if(q.length===30)cancel=true;}});assert.equal(r.count,30);assert.match(r.error,/cancelled/);});
test('unknown answers are counted, not invented',async()=>{const a=mock();a.capture=async v=>({questionNumber:v.number,options:[{},{},{},{}],correctOption:null,result:null});const r=await scan(a);assert.equal(r.complete,true);assert.equal(r.unknownCorrectAnswers,100);assert.equal(r.unknownResults,100);});
test('rejects missing section',async()=>{const a=mock();a.sections=()=>ids.slice(0,3);const r=await scan(a);assert.equal(r.count,0);assert.match(r.error,/four distinct/);});
test('Resume after two verified sections without renumbering',async()=>{
 const r=await scan(mock(true)),a=mock(true)
 const x=await scan(a,{resume:r.questions.slice(0,50)})
 assert.deepEqual(a.starts,ids.slice(2));assert.deepEqual(x.questions,r.questions)
})
test('Changed section order and incomplete checkpoints fail closed',async()=>{
 const r=await scan(mock(false))
 const a=mock(false);a.sections=()=>ids.slice().reverse()
 for(const n of [24,25])assert.equal((await scan(a,{resume:r.questions.slice(0,n)})).complete,false)
})
