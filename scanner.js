/* Independent scanner: adapter owns the DOM, engine owns sequence and validation. */
(function(root){
  async function scan(adapter,{resume=[],onProgress=()=>{},cancelled=()=>false}={}) {
    const records=[], visited=new Set(); let expectedSections=[], error=null;
    function check(){if(cancelled())throw new Error('Scan cancelled by user.');}
    try {
      check(); expectedSections=await adapter.sections();
      if(expectedSections.length!==4 || new Set(expectedSections).size!==4) throw new Error('Expected four distinct SSC sections. Open the completed test Solutions/Review page and clear filters.');
      if(resume.length){
        if(resume.length>75||resume.length%25!==0)throw Error('Invalid checkpoint. Start a new scan.')
        for(const [i,q] of resume.entries()){
          const id=expectedSections[Math.floor(i/25)]
          if(q.section!==adapter.name(id)||q.globalQuestionNumber!==i+1||q.sectionQuestionNumber!==i%25+1||q.options?.length!==4)
            throw Error('Section order changed. Start a new scan.')
        }
        records.push(...resume)
      }
      for(let s=records.length/25;s<4;s++) {
        const id=expectedSections[s]; check();
        let current=await adapter.start(id,s*25+1); check();
        if(current.section!==id || ![1,s*25+1].includes(current.number)) throw new Error(`Could not verify first question of ${id}.`);
        const base=current.number;
        for(let i=0;i<25;i++) {
          check(); const n=base+i;
          if(current.section!==id || current.number!==n) throw new Error(`Expected ${id} Q${n}, found ${current.section} Q${current.number}.`);
          const key=`${id}:${n}`;
          if(visited.has(key)) throw new Error(`Duplicate question: ${key}`);
          const q=await adapter.capture(current); check();
          if(!q || q.questionNumber!==n || q.options?.length!==4) throw new Error(`Could not extract verified ${id} Q${n}.`);
          visited.add(key);
          records.push({...q, section:adapter.name(id),sectionIndex:s+1,sectionQuestionNumber:i+1,displayedQuestionNumber:n,globalQuestionNumber:s*25+i+1,questionNumber:s*25+i+1});
          await onProgress(records.slice());
          if(i<24) { current=await adapter.next(current,n+1); check(); }
        }
        // Never click Next after the 25th question: directly select the next known section.
      }
    } catch(e){error=e.message||String(e);}
    const counts=Object.fromEntries(expectedSections.map(id=>[adapter.name(id),records.filter(q=>q.section===adapter.name(id)).length]));
    return {count:records.length,expectedCount:100,complete:!error&&records.length===100&&Object.values(counts).every(n=>n===25),sectionCounts:counts,unknownCorrectAnswers:records.filter(q=>q.correctOption==null).length,unknownResults:records.filter(q=>q.result==null).length,error,questions:records};
  }
  root.CHSLScanner={scan};
  if(typeof module!=='undefined')module.exports={scan};
})(typeof globalThis!=='undefined'?globalThis:this);
