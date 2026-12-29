import React, {useState, useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import './style.css'

const labels = {OPEN:'Ouverte', IN_REVIEW:'En cours', RESOLVED:'Résolue', REJECTED:'Rejetée'}
const date = value => new Date(value).toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'})

// Only the two public, disposable identities of the local demo realm are used.
async function session(role) {
  const result = await fetch('/session', {method:'POST', body:new URLSearchParams({
    grant_type:'password',client_id:'review-local',username:role,password:role+'-demo'
  })})
  if (!result.ok) throw Error('Connexion à Keycloak indisponible. Actualisez dans quelques secondes.')
  return (await result.json()).access_token
}

async function request(path, token, method='GET', data) {
  const res = await fetch(path, {method, headers:{Authorization:'Bearer '+token,
    'Content-Type':'application/json'}, body: JSON.stringify(data)})
  const result = await res.json().catch(()=>null)
  if (!res.ok) throw Error(result?.message || 'Requête refusée ('+res.status+')')
  return result
}

function App(){
  const [role,setRole]=useState('client')
  const [tab,setTab]=useState('Avis')
  const [data,setData]=useState({jobs:[],reviews:[],complaints:[]})
  const [busy,setBusy]=useState(true)
  const [message,notify]=useState('')
  const [error,fail]=useState('')
  const [rating,rate]=useState(5)
  const [filter,filterBy]=useState('')
  const [search,find]=useState('')
  const {jobs,reviews,complaints}=data
  const isReview=tab==='Avis'
  const available=isReview?jobs.filter(j=>!reviews.some(r=>r.bookingId===j.id)):jobs
  const average=reviews.length?(reviews.reduce((a,r)=>a+r.rating,0)/reviews.length).toFixed(1):'—'
  const job=id=>jobs.find(j=>j.id===id)
  const items=(isReview?reviews:complaints).filter(x=>
    (!filter || (isReview?String(x.rating):x.status)===filter) &&
    [job(x.bookingId)?.title,job(x.bookingId)?.artisan,x.comment,x.subject,x.description]
      .join(' ').toLowerCase().includes(search.trim().toLowerCase())
  ).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))

  async function sync(identity,action){
    setBusy(true);fail('');notify('')
    try{
      const token=await session(identity)
      if(action) await action(token)
      const [jobs,reviews,complaints]=await Promise.all(['/interventions','/api/reviews','/api/complaints']
        .map(path=>request(path,token)))
      setData({jobs,reviews,complaints})
    }catch(e){fail(e.message)}finally{setBusy(false)}
  }
  useEffect(()=>{sync('client')},[])
  function submit(e){
    e.preventDefault()
    const form=e.currentTarget
    const body=Object.fromEntries(new FormData(form))
    if(isReview) body.rating=rating
    sync(role,async token=>{
      await request(isReview?'/api/reviews':'/api/complaints',token,'POST',body)
      form.reset();rate(5);filterBy('');find('')
      notify(isReview?'Avis publié.':'Réclamation enregistrée.')
    })
  }
  function update(e,id){
    e.preventDefault()
    const body=Object.fromEntries(new FormData(e.currentTarget))
    sync(role,async token=>{
      await request('/api/complaints/'+id+'/status',token,'PATCH',body)
      notify('Statut mis à jour.');filterBy('')
    })
  }
  function change(t){setTab(t);filterBy('');find('');notify('');fail('')}
  return <>
    <header><div className="wrap row"><strong>Fixi<span>Go</span></strong>
      <small>Démo locale</small><a href="http://127.0.0.1:18082/" target="_blank" rel="noreferrer">MongoDB ↗</a>
      <select aria-label="Espace" disabled={busy} value={role} onChange={e=>{
        const next=e.target.value;setRole(next);change(next==='admin'?'Réclamations':'Avis');sync(next)
      }}><option value="client">Espace client</option><option value="admin">Administration</option></select>
    </div></header>
    <main className="wrap">
      <div className="row"><h1>Avis et réclamations</h1>
        <button className="light" disabled={busy} onClick={()=>sync(role)}>↻ Actualiser</button></div>
      <section className="stats">
        <div>Note moyenne<b>{average} <span>★</span></b></div>
        <div>Avis publiés<b>{reviews.length}</b></div>
        <div>À traiter<b>{complaints.filter(x=>['OPEN','IN_REVIEW'].includes(x.status)).length}</b></div>
      </section>
      <nav>{['Avis','Réclamations'].map(t=><button key={t} disabled={busy} aria-pressed={tab===t}
        onClick={()=>change(t)}>{t} ({t==='Avis'?reviews.length:complaints.length})</button>)}</nav>
      {error&&<p role="alert">{error}</p>}
      {(message||busy)&&<p role="status">{busy?'Chargement…':message}</p>}
      <div className={'grid '+role}>
      {role==='client'&&<aside><h2>{isReview?'Donner mon avis':'Déposer une réclamation'}</h2>
        {available.length?<form key={tab} onSubmit={submit}>
          <label>Intervention terminée<select name="bookingId" required>
            {available.map(j=><option key={j.id} value={j.id}>{j.title} · {j.artisan}</option>)}
          </select></label>
          {isReview?<div>Votre note<div className="stars">{[1,2,3,4,5].map(n=>
            <button type="button" key={n} aria-label={n+' sur 5'} aria-pressed={n===rating}
              onClick={()=>rate(n)} className={rating>=n?'on':''}>★</button>)}</div></div>:
            <label>Objet<input name="subject" required pattern={".*\\S.*"} maxLength={120}/></label>}
          <label>{isReview?'Votre commentaire':'Description'}
            <textarea name={isReview?'comment':'description'} rows={4} required maxLength={1500}
              placeholder={isReview?'Comment s’est passée votre intervention ?':'Décrivez le problème rencontré…'}/>
          </label>
          <button disabled={busy}>{isReview?'Publier mon avis':'Envoyer la réclamation'}</button>
        </form>:<p>{busy?'Chargement…':jobs.length?'Toutes vos interventions ont reçu un avis.':'Aucune intervention disponible.'}</p>}
      </aside>}
      <section>
        <div className="row filters"><input type="search" aria-label="Rechercher" placeholder="Rechercher un artisan, un service…" value={search} onChange={e=>find(e.target.value)}/>
          <select aria-label="Filtrer" value={filter} onChange={e=>filterBy(e.target.value)}>
            <option value="">{isReview?'Toutes les notes':'Tous les statuts'}</option>
            {Object.entries(isReview?{1:'1 ★',2:'2 ★',3:'3 ★',4:'4 ★',5:'5 ★'}:labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select></div>
        {!busy&&!items.length&&<article className="empty"><h2>{search||filter?'Aucun résultat':isReview?'Aucun avis publié':'Aucune réclamation'}</h2>
          {search||filter?'Modifiez vos filtres.':'Les nouveaux messages apparaîtront ici.'}</article>}
        {items.map(x=><article key={x.id}>
          <div className="row"><b>{job(x.bookingId)?.title||x.bookingId}</b>
            {isReview?<span className="on">{'★'.repeat(x.rating)}</span>:<small>{labels[x.status]}</small>}</div>
          <p>{job(x.bookingId)?.artisan} · {date(x.createdAt)}</p>
          <b>{x.subject}</b><div className="body">{x.comment||x.description}</div>
          {x.resolutionNote&&<blockquote>{x.resolutionNote}</blockquote>}
          {!isReview&&role==='admin'&&<form onSubmit={e=>update(e,x.id)}>
            <label>Statut<select name="status" defaultValue={x.status}>{Object.entries(labels).map(([k,v])=>
              <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Réponse<input name="resolutionNote" defaultValue={x.resolutionNote||''}/></label>
            <button disabled={busy}>Enregistrer</button>
          </form>}
        </article>)}
      </section></div>
    </main>
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
