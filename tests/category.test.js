const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test')
test('No silent CHSL selection and no reuse after a scan',()=>{
 const ui={}
 const ctx=vm.createContext({document:{getElementById:k=>ui[k]??={value:''}}})
 vm.runInContext(fs.readFileSync('popup.js','utf8').split('async function send')[0],ctx)
 ctx.show({running:false})
 assert.equal(ui.auto.disabled,true)
 ui.exam.value='Selection Post'
 ctx.show({running:false})
 assert.equal(ui.auto.disabled,false)
 ctx.show({running:true})
 ctx.show({running:false})
 assert.equal(ui.exam.value,'')
 assert.equal(ui.auto.disabled,true)
})
test('Expanded storage and equivalent Testbook review links',()=>{
 assert(require('../manifest.json').permissions.includes('unlimitedStorage'))
 const L=require('../learning.js')
 const key=part=>L.identity({url:'https://testbook.com/'+part+'/tests/abcdef?attemptNo=1'})
 assert.equal(key('TS-ssc-chsl'),key('attempted'))
})
