// Test de bout en bout de la demo locale : node demo/check.mjs
import assert from 'node:assert/strict'
const root = 'http://127.0.0.1:15175'
async function login(username) {
  const r = await fetch(root + '/session', {method: 'POST', body: new URLSearchParams({
    grant_type: 'password', client_id: 'booking-local', username, password: username + '-demo'})})
  assert.equal(r.status, 200)
  return (await r.json()).access_token
}
const client = await login('client'), artisan = await login('artisan')
async function call(path, status, method = 'GET', data, token = client) {
  const r = await fetch(root + path, {method, body: JSON.stringify(data),
    headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + token}})
  const result = await r.json().catch(() => null)
  assert.equal(r.status, status, `${method} ${path} : ${r.status} ${result?.message || ''}`)
  console.log('OK', method, path, status)
  return result
}
const offer = (await call('/catalogue/offers', 200))[0]
const slot = (await call('/catalogue/slots?professionalId=' + offer.professionalId, 200)).find(s => s.available)
const input = {clientId: 'client', offerId: offer.id, slotId: slot.id, address: '[Démo] Ariana'}
const booking = await call('/api/bookings', 201, 'POST', input)
await call('/api/bookings', 409, 'POST', input)
const path = '/api/bookings/' + booking.id
await call(path + '/accept', 403, 'PATCH', {})
await call(path + '/accept', 200, 'PATCH', {}, artisan)
await call(path + '/complete', 200, 'PATCH', {}, artisan)
assert.equal((await call(path + '/history', 200)).length, 3)
console.log('Tout est bon.')
