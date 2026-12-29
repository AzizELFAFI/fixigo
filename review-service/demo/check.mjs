// Explicit integration check for the disposable local demo only.
import assert from 'node:assert/strict'
const root = 'http://127.0.0.1:15174'
async function login(username) {
  const response = await fetch(root+'/session', {method:'POST',body:new URLSearchParams({
    grant_type:'password', client_id:'review-local',username,password:username+'-demo'
  })})
  assert.equal(response.status,200)
  return (await response.json()).access_token
}
const client=await login('client'), admin=await login('admin')
async function call(path,status,method='GET',data,token=client){
  const response=await fetch(root+path,{method,headers:{'Content-Type':'application/json',
    Authorization:'Bearer '+token},body:JSON.stringify(data)})
  const result=await response.json().catch(()=>null)
  assert.equal(response.status,status,method+' '+path+' : '+response.status+' '+(result?.message||''))
  console.log(method,path,status)
  return result
}
const jobs=await call('/interventions',200)
const reviews=await call('/api/reviews',200)
const job=jobs.findLast(j=>!reviews.some(r=>r.bookingId===j.id))
assert.ok(job,'Aucune intervention libre pour le test')
const bookingId=job.id
const input={bookingId,rating:5,comment:'[Démo] Intervention rapide et soignée.'}
await call('/api/reviews',400,'POST',{...input,rating:6})
await call('/api/reviews',403,'POST',input,admin)
const review=await call('/api/reviews',201,'POST',input)
await call('/api/reviews',409,'POST',input)
assert.equal((await call('/api/reviews/'+review.id,200)).comment,input.comment)
const complaint=await call('/api/complaints',201,'POST',{bookingId,subject:'[Démo] Horaire',description:'Préciser le créneau de passage.'})
const path='/api/complaints/'+complaint.id
const update={status:'RESOLVED',resolutionNote:'[Démo] Horaire confirmé.'}
await call(path+'/status',403,'PATCH',update)
await call(path+'/status',200,'PATCH',update,admin)
assert.equal((await call(path,200)).status,'RESOLVED')
