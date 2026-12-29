import React, { useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { api, getSavedUser } from './api'
import { handleKeycloakCallback, logoutKeycloakRedirect, startKeycloakLogin } from './keycloak'

function hasRole(user, allowed) {
  if (!user || !user.roles) return false
  return allowed.some((r) => user.roles.includes(r))
}

function RequireRole({ user, roles, children }) {
  if (!user) {
    return (
      <div className="forbidden-box">
        <h2>Authentification requise (401)</h2>
        <p>Connectez-vous via Keycloak pour accéder à cet espace ({roles.join(' / ')}).</p>
        <button className="btn" onClick={() => startKeycloakLogin()}>Se connecter avec Keycloak</button>
      </div>
    )
  }
  if (!hasRole(user, roles)) {
    return (
      <div className="forbidden-box">
        <h2>403 — Accès refusé</h2>
        <p>
          Votre compte <b>{user.username}</b> ({user.roles.join(', ')}) n&apos;a pas le role requis :{' '}
          <b>{roles.join(' ou ')}</b>.
        </p>
        <span className="badge err">Protection RBAC Keycloak</span>
      </div>
    )
  }
  return children
}

function AuthBar({ user }) {
  if (!user) {
    return <button className="btn sm" onClick={() => startKeycloakLogin()}>Connexion</button>
  }
  return (
    <div className="row">
      <span>{user.username}</span>
      <button className="btn sm outline" onClick={() => logoutKeycloakRedirect()}>Déconnexion</button>
    </div>
  )
}

function ClientHome({ user }) {
  const [offers, setOffers] = useState([])
  const [categories, setCategories] = useState([])
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')
  const [catId, setCatId] = useState('')

  const [selected, setSelected] = useState(null)
  const [sort, setSort] = useState('')
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [params, setParams] = useState({})
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    setLoading(true)
    setError(false)
    Promise.all([api.get('/api/offers', { params, signal }), api.get('/api/categories', { signal })])
      .then(([o,c]) => { setOffers(o.data); setCategories(c.data) })
      .catch(() => { if (!signal.aborted) setError(true) })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [params])

  const visible = [...offers]
  if (sort) visible.sort((a,b) => (a.price - b.price) * Number(sort))
  function reset() {
    setQ(''); setCity(''); setCatId(''); setSort(''); setParams({}); setSelected(null)
  }
  return (
    <div>
      <div className="hero">
        <div>
          <h1>FixiGo — Vos artisans de confiance en Tunisie</h1>
          <p>Trouvez un artisan près de chez vous et comparez les prestations, les tarifs et les durées.</p>
        </div>
        <form className="row" onSubmit={e => {
          e.preventDefault()
          setSelected(null)
          setParams({ q: q.trim() || undefined, city: city.trim() || undefined, categoryId: catId || undefined })
        }}>
          <input type="search" aria-label="Service ou artisan" placeholder="Rechercher un service…" value={q} onChange={e => setQ(e.target.value)} />
          <input placeholder="Ville (ex. Tunis, Ariana)" aria-label="Ville" value={city} onChange={e => setCity(e.target.value)} />
          <select aria-label="Catégorie" value={catId} onChange={e => setCatId(e.target.value)}>
            <option value="">Toutes catégories</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn">Filtrer</button>
          <button className="btn outline" type="button" onClick={reset}>Réinitialiser</button>
        </form>
      </div>
      <div className="row between results">
        <strong aria-live="polite">{loading ? 'Chargement…' : error ? 'Catalogue indisponible' : visible.length + (visible.length === 1 ? ' prestation' : ' prestations')}</strong>
        <select aria-label="Trier par prix" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="">Tri par défaut</option>
          <option value="1">Prix croissant</option>
          <option value="-1">Prix décroissant</option>
        </select>
      </div>
      {error && <button className="btn" onClick={() => setParams({...params})}>Réessayer</button>}
      {!error && !loading && !visible.length && <p>Aucune offre pour ces critères. Essayez une autre ville ou catégorie.</p>}
      {!error && !loading && <div className="grid section-gap">
        {visible.map(o => (
          <article className="card offer" key={o.id}>
              <div className="row between" style={{ marginBottom: 8 }}>
                <span className="badge">{o.categoryName}</span>
                <span className="badge navy">{o.city}</span>
              </div>
              <h3>{o.title}</h3>
              <p>Par <b>{o.professionalName}</b>{o.durationMinutes ? ' · ' + o.durationMinutes + ' min' : ''}</p>
              {selected === o.id && <p className="details">{o.description || 'Description indisponible.'}</p>}
              <div className="row between">
                <span className="price">{o.price} DT</span>
                <button className="btn sm" aria-expanded={selected === o.id} onClick={() => setSelected(selected === o.id ? null : o.id)}>
                  {selected === o.id ? 'Fermer' : 'Voir les détails'}
                </button>
              </div>
          </article>
        ))}
      </div>}
    </div>
  )
}

function ArtisanSpace({ user }) {
  const [offers, setOffers] = useState([])
  const [professionals, setProfessionals] = useState([])
  const [categories, setCategories] = useState([])
  const [me, setMe] = useState(null)
  const [msg, setMsg] = useState(null)
  const isAdmin = hasRole(user, ['ADMIN'])
  const canCreate = isAdmin || me?.status === 'APPROVED'

  // New offer form
  const [title, setTitle] = useState('')
  const [price, setPrice] = useState('95')
  const [duration, setDuration] = useState('60')
  // Edition d'une offre (bouton Modifier)
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState({ title: '', description: '', price: '', durationMinutes: '', categoryId: '' })
  const [proId, setProId] = useState('')
  const [catId, setCatId] = useState('')


  const [description, setDescription] = useState('')
  const load = async () => {
    try {
      const [o, pr, ca] = await Promise.all([
        api.get('/api/offers/mine'), api.get('/api/professionals'), api.get('/api/categories')
      ])
      setOffers(o.data); setProfessionals(pr.data); setCategories(ca.data)
      if (!isAdmin) {
        try {
          const mine = await api.get('/api/professionals/me')
          setMe(mine.data)
          setProId(mine.data.id)
        } catch (e) { setMe(null); setMsg({ err: true, text: e.response?.data?.message || 'Profil artisan introuvable pour ce compte.' }) }
      } else if (!proId && pr.data.length) setProId(pr.data[0].id)
      setCatId(current => ca.data.some(c => c.id === current) ? current : '')
    } catch (e) { setMsg({ err: true, text: e.response?.status === 403 ? 'Accès 403 réservé aux artisans/admins.' : e.message }) }
  }
  useEffect(() => { load() }, [user])
  const createOffer = async (e) => {
    e.preventDefault()
    if (!canCreate) return
    try {
      await api.post('/api/offers', {
        title,
        price: Number(price),
        durationMinutes: Number(duration),
        description,
        professionalId: proId,
        categoryId: catId,
        active: true
      })
      setMsg({ err: false, text: `Offre "${title}" créée !` })
      setTitle(''); setDescription('')
      load()
    } catch (err) { setMsg({ err: true, text: err.response?.data?.message || err.message }) }
  }

  const deleteOffer = async (o) => {
    if (!window.confirm('Supprimer l\'offre « ' + o.title + ' » ?')) return
    try {
      await api.delete('/api/offers/' + o.id)
      setMsg({ err: false, text: 'Offre « ' + o.title + ' » supprimée.' })
      load()
    } catch (err) { setMsg({ err: true, text: err.response?.status === 403 ? 'Accès refusé (403) : cette offre appartient à un autre artisan.' : (err.response?.data?.message || err.message) }) }
  }

  const startEdit = (o) => {
    setEditing(o)
    setEditForm({ title: o.title || '', description: o.description || '', price: String(o.price ?? ''), durationMinutes: String(o.durationMinutes ?? ''), categoryId: o.categoryId || '' })
  }

  const saveEdit = async (e) => {
    e.preventDefault()
    try {
      await api.put('/api/offers/' + editing.id, {
        title: editForm.title,
        price: Number(editForm.price),
        durationMinutes: editForm.durationMinutes ? Number(editForm.durationMinutes) : null,
        description: editForm.description,
        professionalId: editing.professionalId,
        categoryId: editForm.categoryId,
        active: editing.active !== false
      })
      setMsg({ err: false, text: 'Offre « ' + editForm.title + ' » modifiée.' })
      setEditing(null)
      load()
    } catch (err) { setMsg({ err: true, text: err.response?.status === 403 ? 'Accès refusé (403) : cette offre appartient à un autre artisan.' : (err.response?.data?.message || err.message) }) }
  }

  return (
    <div>
      {msg && <div className={`alert ${msg.err ? 'err' : ''}`}>{msg.text}</div>}

      {!canCreate && me && (
        <section className="card section-gap row between" role="status">
          <div>
            <strong>{me.status === 'PENDING' ? 'Profil en attente d’approbation' : 'Profil non approuvé'}</strong>
            <p>Vous pourrez ajouter des offres dès que l’administrateur aura approuvé votre profil.</p>
          </div>
          <button className="btn sm outline" onClick={load}>Vérifier mon statut</button>
        </section>
      )}
      <div className="card section-gap">
        <h3>Mes Offres de Services ({offers.length}){me && !isAdmin ? ' — ' + me.name : ''}{isAdmin ? ' — vue administrateur (tous les artisans)' : ''}</h3>
        {canCreate && (<form onSubmit={createOffer} className="form-grid">
          <input required placeholder="Titre de la prestation" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input placeholder="Description" value={description} onChange={e => setDescription(e.target.value)} />
          <label>Durée (min)<input type="number" min="1" required value={duration} onChange={e => setDuration(e.target.value)} /></label>
          <label>Prix (DT)<input required min="0.01" step="0.01" type="number" placeholder="Prix (DT)" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
          {isAdmin ? (
            <select value={proId} onChange={(e) => setProId(e.target.value)}>
              {professionals.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.city})</option>)}
            </select>
          ) : (
            <input readOnly value={me ? me.name + ' (' + me.city + ')' : 'Profil artisan…'} title="Vos offres sont rattachées à votre profil artisan" />
          )}
          <select required aria-label="Catégorie de la prestation" value={catId} onChange={(e) => setCatId(e.target.value)}>
            <option value="" disabled>{categories.length ? 'Choisir une catégorie' : 'Aucune catégorie disponible'}</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn" type="submit" disabled={!catId}>+ Ajouter une offre</button>
        </form>)}
        <table>
          <thead><tr><th>Titre</th><th>Artisan</th><th>Catégorie</th><th>Ville</th><th>Prix</th><th>Actions</th></tr></thead>
          <tbody>
            {offers.map((o) => (
              <tr key={o.id}><td><b>{o.title}</b></td><td>{o.professionalName}</td><td>{o.categoryName}</td><td>{o.city}</td><td><b>{o.price} DT</b></td>
                <td className="row"><button className="btn sm navy" onClick={() => startEdit(o)}>Modifier</button><button className="btn sm danger" onClick={() => deleteOffer(o)}>Supprimer</button></td></tr>
            ))}
          </tbody>
        </table>
        {editing && (
          <form onSubmit={saveEdit} className="form-grid section-gap" style={{ marginTop: '1rem', border: '1px solid #cbd5e1', borderRadius: 8, padding: '0.8rem' }}>
            <h4 style={{ gridColumn: '1 / -1', margin: 0 }}>Modifier l'offre « {editing.title} »</h4>
            <input required placeholder="Titre" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
            <input required type="number" step="0.01" min="0.01" placeholder="Prix (DT)" value={editForm.price} onChange={(e) => setEditForm({ ...editForm, price: e.target.value })} />
            <input type="number" min="1" placeholder="Durée (min)" value={editForm.durationMinutes} onChange={(e) => setEditForm({ ...editForm, durationMinutes: e.target.value })} />
            <select value={editForm.categoryId} onChange={(e) => setEditForm({ ...editForm, categoryId: e.target.value })}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input placeholder="Description" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
            <div className="row">
              <button className="btn" type="submit">Enregistrer les modifications</button>
              <button className="btn sm" type="button" onClick={() => setEditing(null)}>Annuler</button>
            </div>
          </form>
        )}
      </div>

    </div>
  )
}

function CategoryManager() {
  const [items, setItems] = useState(null)
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    api.get('/api/categories').then(r => setItems(r.data))
      .catch(() => setNotice({ err: true, text: 'Impossible de charger les catégories. Actualisez la page.' }))
  }, [])

  const open = category => {
    setNotice(null)
    setDraft({ id: category?.id, name: category?.name || '', description: category?.description || '' })
  }

  const save = async event => {
    event.preventDefault()
    if (busy || !draft.name.trim()) return
    setBusy(true)
    const body = { name: draft.name.trim(), description: draft.description.trim() }
    try {
      const { data } = draft.id
        ? await api.put('/api/categories/' + draft.id, body)
        : await api.post('/api/categories', body)
      setItems(list => [...list.filter(c => c.id !== data.id), data])
      setDraft(null)
      setNotice({ text: draft.id ? 'Catégorie modifiée.' : 'Catégorie ajoutée.' })
    } catch (e) {
      setNotice({ err: true, text: e.response?.status === 409 ? 'Une catégorie porte déjà ce nom.' : 'Enregistrement impossible. Veuillez réessayer.' })
    } finally { setBusy(false) }
  }

  const remove = async category => {
    if (!window.confirm('Supprimer la catégorie « ' + category.name + ' » ?')) return
    setBusy(true)
    try {
      await api.delete('/api/categories/' + category.id)
      setItems(list => list.filter(c => c.id !== category.id))
      setNotice({ text: 'Catégorie supprimée.' })
    } catch (e) {
      setNotice({ err: true, text: e.response?.status === 409
        ? 'Cette catégorie est utilisée. Réaffectez ses offres avant de la supprimer.'
        : 'Suppression impossible. Veuillez réessayer.' })
    } finally { setBusy(false) }
  }

  return (
    <section className="card section-gap categories">
      <div className="row between">
        <h3>Gestion des catégories {items && '(' + items.length + ')'}</h3>
        {!draft && <button className="btn sm" disabled={busy || !items} onClick={() => open(null)}>+ Ajouter une catégorie</button>}
      </div>
      {draft && <form className="form-grid" onSubmit={save}>
        <label>Nom<input autoFocus required maxLength={255} placeholder="Ex. Jardinage" value={draft.name}
          onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Description (facultative)<input maxLength={255} placeholder="Ex. Entretien des jardins" value={draft.description}
          onChange={e => setDraft({ ...draft, description: e.target.value })} /></label>
        <div className="row">
          <button className="btn sm navy" disabled={busy || !draft.name.trim()}>{draft.id ? 'Enregistrer' : 'Ajouter'}</button>
          <button type="button" className="btn sm outline" disabled={busy} onClick={() => { setDraft(null); setNotice(null) }}>Annuler</button>
        </div>
      </form>}
      {notice && <div role="status" className={notice.err ? 'alert err' : 'alert'}>{notice.text}</div>}
      {items?.length === 0 && <p>Aucune catégorie pour le moment.</p>}
      {items && [...items].sort((a,b) => a.name.localeCompare(b.name, 'fr')).map(c => (
        <div className="row between category-entry" key={c.id}>
          <div><strong>{c.name}</strong>{c.description && <small>{c.description}</small>}</div>
          <div className="row">
            <button className="btn sm outline" disabled={busy || !!draft} onClick={() => open(c)}>Modifier</button>
            <button className="btn sm danger" disabled={busy || !!draft} onClick={() => remove(c)}>Supprimer</button>
          </div>
        </div>
      ))}
    </section>
  )
}

function AdminSpace({ user }) {
  const [professionals, setProfessionals] = useState([])
  const [msg, setMsg] = useState(null)

  const load = () => api.get('/api/professionals')
    .then(r => setProfessionals(r.data))
    .catch(() => setMsg({ err: true, text: 'Impossible de charger les artisans.' }))
  useEffect(() => { load() }, [])
  const approvePro = async (id) => {
    try {
      await api.patch(`/api/professionals/${id}/approve`)
      setMsg({ err: false, text: 'Artisan approuvé avec succès !' })
      load()
    } catch (e) { setMsg({ err: true, text: e.response?.data?.message || e.message }) }
  }

  return (
    <div>
      {msg && <div className={`alert ${msg.err ? 'err' : ''}`}>{msg.text}</div>}
      <CategoryManager />

      <div className="card section-gap">
        <h3>Artisans &amp; Utilisateurs ({professionals.length} artisans)</h3>
        <table>
          <thead><tr><th>Nom</th><th>Ville</th><th>Email</th><th>Statut</th><th>Action</th></tr></thead>
          <tbody>
            {professionals.map((p) => (
              <tr key={p.id}>
                <td><b>{p.name}</b></td>
                <td>{p.city}</td>
                <td>{p.email || '-'}</td>
                <td><span className={`badge ${p.status === 'APPROVED' ? 'ok' : 'warn'}`}>{p.status}</span></td>
                <td>{p.status !== 'APPROVED' && <button className="btn sm" onClick={() => approvePro(p.id)}>Approuver</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(getSavedUser())
  const [authMsg, setAuthMsg] = useState(null)

  useEffect(() => {
    handleKeycloakCallback()
      .then((u) => {
        if (u) {
          setUser(u)
          setAuthMsg(null)
        }
      })
      .catch((e) => setAuthMsg('Erreur callback Keycloak : ' + e.message))
  }, [])

  const isArtisan = hasRole(user, ['ARTISAN', 'ADMIN'])
  const isAdmin = hasRole(user, ['ADMIN'])

  return (
    <>
      <nav className="navbar">
        <div className="brand"><span className="brand-dot" />Fixi<span>Go</span></div>
        {user && <div className="nav-links">
          <NavLink to="/" end>Catalogue</NavLink>
          { isArtisan && <NavLink to="/artisan">Espace Artisan</NavLink>}
          { isAdmin && <NavLink to="/admin">Administration</NavLink>}
        </div>}
        <AuthBar user={user} />
      </nav>
      <div className="container">
        {authMsg && <div className="alert">{authMsg}</div>}
        <Routes>
          <Route path="/" element={<ClientHome user={user} />} />
          <Route path="/artisan" element={<RequireRole user={user} roles={['ARTISAN', 'ADMIN']}><ArtisanSpace user={user} /></RequireRole>} />
          <Route path="/admin" element={<RequireRole user={user} roles={['ADMIN']}><AdminSpace user={user} /></RequireRole>} />
        </Routes>
      </div>
    </>
  )
}
