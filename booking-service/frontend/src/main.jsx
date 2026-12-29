import React, {useState, useEffect, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import './style.css'

const labels = {PENDING: 'En attente', ACCEPTED: 'Acceptée', COMPLETED: 'Terminée', CANCELLED: 'Annulée'}
const steps = ['PENDING', 'ACCEPTED', 'COMPLETED']
const spaces = {client: 'Espace client', artisan: 'Espace artisan', admin: 'Administration'}
const when = v => new Date(v).toLocaleString('fr-FR', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})

// Comptes jetables du realm de demonstration local uniquement.
async function session(role) {
  const res = await fetch('/session', {method: 'POST', body: new URLSearchParams({
    grant_type: 'password', client_id: 'booking-local', username: role, password: role + '-demo'})})
  if (!res.ok) throw Error('Keycloak indisponible, réessayez dans quelques secondes.')
  return (await res.json()).access_token
}

async function request(path, token, method = 'GET', data) {
  const res = await fetch(path, {method, body: JSON.stringify(data),
    headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'}})
  const result = await res.json().catch(() => null)
  if (!res.ok) throw Error(result?.message || 'Requête refusée (' + res.status + ')')
  return result
}

function App() {
  const [role, setRole] = useState('client')
  const [bookings, setBookings] = useState([])
  const [offers, setOffers] = useState([])
  const [offer, setOffer] = useState(null)
  const [slots, setSlots] = useState([])
  const [slot, setSlot] = useState('')
  const [filter, setFilter] = useState('')
  const [histories, setHistories] = useState({})
  const [toast, setToast] = useState(null)
  const [busy, setBusy] = useState(false)
  const current = useRef(role)
  current.current = role

  const say = (text, error) => setToast({text, error})
  async function load(identity = current.current) {
    const token = await session(identity)
    const [list, catalogue] = await Promise.all([request('/api/bookings', token), request('/catalogue/offers', token)])
    if (identity !== current.current) return
    setBookings([...list].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)))
    setOffers(catalogue)
  }
  async function run(action) {
    setBusy(true)
    try { await action(await session(current.current)) } catch (e) { say(e.message, true) }
    finally { await load().catch(e => say(e.message, true)); setBusy(false) }
  }
  // Actualisation automatique toutes les 5 secondes.
  useEffect(() => {
    setBookings([]); setHistories({}); setOffer(null); setFilter('')
    load(role).catch(e => say(e.message, true))
    const timer = setInterval(() => load().catch(() => {}), 5000)
    return () => clearInterval(timer)
  }, [role])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t) } }, [toast])

  const loadSlots = async o => setSlots(await (await fetch('/catalogue/slots?professionalId=' + o.professionalId)).json())
  function choose(o) { setOffer(o); setSlot(''); setSlots([]); loadSlots(o).catch(e => say(e.message, true)) }
  function book(e) {
    e.preventDefault()
    const body = {...Object.fromEntries(new FormData(e.currentTarget)), clientId: 'client', offerId: offer.id, slotId: slot}
    run(async token => {
      await request('/api/bookings', token, 'POST', body)
      say('Réservation envoyée à ' + offer.professionalName + '.'); setOffer(null)
    })
  }
  const act = (b, action, message) => run(async token => {
    await request('/api/bookings/' + b.id + '/' + action, token, 'PATCH', {changedBy: role})
    setHistories(h => ({...h, [b.id]: undefined})); say(message)
  })
  const history = id => histories[id]
    ? setHistories(h => ({...h, [id]: undefined}))
    : run(async token => {
        const list = await request('/api/bookings/' + id + '/history', token)
        setHistories(h => ({...h, [id]: list}))
      })

  const count = s => bookings.filter(b => b.status === s).length
  const shown = bookings.filter(b => !filter || b.status === filter)
  const total = bookings.filter(b => b.status !== 'CANCELLED').reduce((sum, b) => sum + Number(b.amount), 0)

  return <>
    <header><div className="wrap">
      <nav><strong>Fixi<span>Go</span></strong>
        <div className="tabs">{Object.entries(spaces).map(([k, v]) =>
          <button key={k} aria-pressed={role === k} onClick={() => setRole(k)}>{v}</button>)}</div></nav>
      <h1>Vos interventions, du créneau à la dernière vis.</h1>
      <p>Réservez, suivez et traitez chaque demande en direct.</p>
    </div></header>
    <main className="wrap">
      <section className="stats">
        {Object.entries(labels).map(([k, v]) =>
          <button key={k} className={k} aria-pressed={filter === k} onClick={() => setFilter(filter === k ? '' : k)}>
            <b>{count(k)}</b>{v}</button>)}
        <div><b>{total} DT</b>Montant engagé</div>
      </section>
      {role === 'client' && <>
        <h2>Choisir un service</h2>
        <section className="offers">{offers.map(o =>
          <button key={o.id} aria-pressed={offer?.id === o.id} onClick={() => choose(o)}>
            <b>{o.title}</b><small>{o.professionalName} · {o.durationMinutes} min</small><em>{o.price} DT</em></button>)}
        </section>
        {offer && <form className="card" onSubmit={book}>
          <h2>{offer.title} : choisir un créneau</h2>
          <div className="slots">{slots.map(s =>
            <button type="button" key={s.id} disabled={!s.available} aria-pressed={slot === s.id} onClick={() => setSlot(s.id)}>
              {when(s.date + 'T' + s.startTime)}</button>)}</div>
          <input name="address" required placeholder="Adresse de l’intervention" pattern=".*\S.*"/>
          <input name="notes" placeholder="Précisions (facultatif)"/>
          <button className="primary" disabled={busy || !slot}>Confirmer la réservation</button>
        </form>}
      </>}
      <h2>{role === 'client' ? 'Mes réservations' : role === 'artisan' ? 'Mes interventions' : 'Toutes les réservations'} ({shown.length})</h2>
      {!shown.length && <p className="card empty">Aucune réservation ici pour le moment.</p>}
      <section className="list">{shown.map(b => <article className="card" key={b.id}>
        <div className="line"><b>{b.offerTitle}</b><span className={'badge ' + b.status}>{labels[b.status]}</span></div>
        <p>{when(b.scheduledAt)} · {b.address}<br/>{b.amount} DT · {b.paid ? 'Payée' : 'Non payée'}{role !== 'client' && ' · client : ' + b.clientId}</p>
        {b.status !== 'CANCELLED' && <ol>{steps.map((s, i) =>
          <li key={s} className={i <= steps.indexOf(b.status) ? 'done' : ''}>{labels[s]}</li>)}</ol>}
        <div className="actions">
          {role !== 'client' && b.status === 'PENDING' && <button className="primary" disabled={busy} onClick={() => act(b, 'accept', 'Demande acceptée.')}>Accepter</button>}
          {role !== 'client' && b.status === 'ACCEPTED' && <button className="primary" disabled={busy} onClick={() => act(b, 'complete', 'Intervention terminée.')}>Terminer</button>}
          {role === 'admin' && !b.paid && b.status === 'COMPLETED' && <button className="primary" disabled={busy} onClick={() => act(b, 'mark-paid', 'Marquée comme payée.')}>Marquer payée</button>}
          {(b.status === 'PENDING' || b.status === 'ACCEPTED') && <button disabled={busy} onClick={() => act(b, 'cancel', 'Réservation annulée.')}>Annuler</button>}
          <button onClick={() => history(b.id)}>Historique</button>
        </div>
        {histories[b.id] && <ul>{histories[b.id].map(h =>
          <li key={h.id}>{when(h.changedAt)} : {labels[h.newStatus]} ({h.changedBy})</li>)}</ul>}
      </article>)}</section>
    </main>
    {toast && <div role="status" className={'toast' + (toast.error ? ' error' : '')}>{toast.text}</div>}
  </>
}
createRoot(document.getElementById('root')).render(<App/>)
