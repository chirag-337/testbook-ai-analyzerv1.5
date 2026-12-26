const studyEndpoint='https://ogkasburpwobohoowpso.supabase.co/rest/v1/rpc/'
const studyHeaders={apikey:"sb_publishable_aD9cXNX10NP-r7EeaMkvFA_OxbhkTi8","Content-Type":"application/json"}
async function studyRPC(token,op,changes=[],cursor_id=0){
 const res=await fetch(studyEndpoint+'study_sync',{
 method:"POST",headers:studyHeaders,
 body:JSON.stringify({token,op,changes,cursor_id}),signal:AbortSignal.timeout(25000)})
 const data=await res.json()
 if(!res.ok) throw Error(data.message||"Sync unavailable")
 return data
}

async function studyLabels(token,ids){
 const res=await fetch(studyEndpoint+'study_labels',{method:'POST',headers:studyHeaders,body:JSON.stringify({token,ids}),signal:AbortSignal.timeout(20000)})
 if(!res.ok)throw Error('Could not retrieve exam labels')
 return res.json()
}
