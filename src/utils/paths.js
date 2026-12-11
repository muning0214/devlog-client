/** Keep router, API and media URLs on the same deployment base. */
export const appBase = import.meta.env.BASE_URL.replace(/\/$/, '')

export function appUrl(path = '') {
  return `${appBase}/${path.replace(/^\/+/, '')}`
}

export function mediaUrl(path) {
  if (!path) return null
  if (/^(https?:)?\/\//i.test(path) || /^(data|blob):/.test(path)) return path
  if (appBase && path.startsWith(`${appBase}/`)) return path
  if (path.startsWith('/uploads/') || path.startsWith('/images/')) return appUrl(path)
  if (path.startsWith('/')) return path
  return appUrl(`uploads/${path}`)
}
