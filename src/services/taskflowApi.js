// API-клієнт не записує серверні дані до Pinia чи IndexedDB.
const baseUrl = (import.meta.env.VITE_TASKFLOW_API_URL || 'http://localhost:8787').replace(/\/+$/, '')

export async function apiRequest(path, { timeoutMs = 5000, signal, ...options } = {}) {
  const controller = new AbortController()
  let timedOut = false
  const forwardAbort = () => controller.abort(signal.reason)
  if (signal?.aborted) forwardAbort()
  else signal?.addEventListener('abort', forwardAbort, { once: true })
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  try {
    const headers = new Headers(options.headers)
    if (!headers.has('Accept')) headers.set('Accept', 'application/json')
    if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
    const response = await fetch(baseUrl + path, { ...options, headers, signal: controller.signal })
    let data = null
    if (response.status !== 204) {
      const body = await response.text()
      try { data = JSON.parse(body) } catch { data = null }
    }

    if (!response.ok) {
      const error = new Error(data?.message || data?.error || 'Помилка API')
      error.status = response.status
      error.details = data
      throw error
    }
    return data
  } catch (error) {
    if (timedOut) {
      const timeout = new Error('Перевищено час очікування відповіді API.')
      timeout.code = 'API_TIMEOUT'
      throw timeout
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}

export function getHealth(options) {
  return apiRequest('/api/health', options)
}

export function getTasks({ status = '', search = '', priority, limit, offset } = {}, options) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (search) params.set('q', search)
  if (priority != null) params.set('priority', priority)
  if (limit != null) params.set('limit', limit)
  if (offset != null) params.set('offset', offset)
  const query = params.toString()
  return apiRequest('/api/tasks' + (query ? '?' + query : ''), options)
}

export function getTask(id, options) {
  return apiRequest('/api/tasks/' + encodeURIComponent(id), options)
}

export function validateTask(task, options) {
  return apiRequest('/api/tasks/validate', { ...options, method: 'POST', body: JSON.stringify(task) })
}

export function getStats(options) {
  return apiRequest('/api/stats', options)
}
