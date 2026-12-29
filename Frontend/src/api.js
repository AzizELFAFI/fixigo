import axios from 'axios'
import { parseJwtUser } from './keycloak'

export const api = axios.create({ timeout: 12000 })

export function getSavedUser() {
  const token = sessionStorage.getItem('fixigo_token')
  if (!token) return null
  try {
    const user = parseJwtUser(token)
    if (user.exp * 1000 > Date.now()) return user
  } catch { /* session invalide */ }
  sessionStorage.removeItem('fixigo_token')
  return null
}

api.interceptors.request.use(config => {
  if (getSavedUser()) config.headers.Authorization = 'Bearer ' + sessionStorage.getItem('fixigo_token')
  return config
})
