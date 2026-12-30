import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from './api'
import { startKeycloakLogin, startKeycloakRegistration } from './keycloak'

export default function Registration({ user }) {
  return (
    <section className="card registration">
      <h2>Créer un compte</h2>
      {user ? (
        <div className="row">
          <Link to="/" className="btn">Voir le catalogue</Link>
          <Link to="/inscription/artisan" className="btn outline">Devenir artisan</Link>
        </div>
      ) : (
        <div className="row">
          <button type="button" className="btn" onClick={() => startKeycloakRegistration('/')}>Je suis client</button>
          <button type="button" className="btn" onClick={() => startKeycloakRegistration('/inscription/artisan')}>Je suis artisan</button>
        </div>
      )}
    </section>
  )
}

export function ArtisanApplication({ user, onStatus }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user || user.roles.includes('ARTISAN')) return
    let active = true
    setLoading(true)
    api.get('/api/professionals/application')
      .then(({ data }) => { if (active) setProfile(data) })
      .catch((err) => {
        if (active && err.response?.status !== 404) {
          setError('Impossible de charger votre demande. Rechargez la page pour réessayer.')
        }
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user])

  async function submit(event) {
    event.preventDefault()
    const { city } = Object.fromEntries(new FormData(event.currentTarget))
    setSaving(true)
    setError('')
    try {
      const { data } = await api.post('/api/professionals/application', { city: city.trim() })
      setProfile(data)
      onStatus(data.status)
    } catch (err) {
      setError(err.response?.data?.message || 'Impossible d’envoyer la demande. Réessayez.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card registration">
      <h2>Devenir artisan</h2>
      {!user ? (
        <button className="btn" onClick={() => startKeycloakLogin('/inscription/artisan')}>Se connecter</button>
      ) : user.roles.includes('ARTISAN') ? (
        <Link className="btn" to="/artisan">Ouvrir mon espace artisan</Link>
      ) : loading ? (
        <p role="status">Chargement de votre demande…</p>
      ) : profile ? (
        <div>
          <p role="status">{profile.status === 'APPROVED' ? 'Votre profil a été approuvé.' : 'Votre profil est en attente d’approbation.'}</p>
          {profile.status === 'APPROVED' &&
            <Link className="btn" to="/artisan" onClick={() => onStatus('APPROVED')}>Ouvrir mon espace artisan</Link>}
        </div>
      ) : (
        <form onSubmit={submit}>
          <p>Votre profil sera transmis à un administrateur pour approbation.</p>
          <label>Ville<input name="city" autoComplete="address-level2" maxLength={100} required /></label>
          <button className="btn" type="submit" disabled={saving}>{saving ? 'Envoi…' : 'Envoyer ma demande'}</button>
        </form>
      )}
      {error && <p className="alert" role="alert">{error}</p>}
    </section>
  )
}
