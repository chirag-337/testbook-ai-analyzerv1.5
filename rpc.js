async function studyRPC(token,op,changes=[],cursor_id=0){
 const res=await fetch("https://ogkasburpwobohoowpso.supabase.co/rest/v1/rpc/study_sync",{
 method:"POST",headers:{apikey:"sb_publishable_aD9cXNX10NP-r7EeaMkvFA_OxbhkTi8","Content-Type":"application/json"},
 body:JSON.stringify({token,op,changes,cursor_id}),signal:AbortSignal.timeout(25000)})
 const data=await res.json()
 if(!res.ok) throw Error(data.message||"Sync unavailable")
 return data
}
