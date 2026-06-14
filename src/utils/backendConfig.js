export function normalizeApiBaseUrl(input) {
  let url = input.trim()
  if (!url) return ''

  url = url.replace(/\/+$/, '')

  if (url.endsWith('/api')) return url
  if (url.endsWith('/index.php')) return `${url}/api`
  if (url.includes('/public')) return `${url}/index.php/api`
  if (/^https?:\/\//i.test(url)) return `${url}/api`

  return url
}

export function normalizeErpUrl(input) {
  let url = input.trim()
  if (!url) return 'https://finance.skytechsl.com/sky_erp/'
  if (!url.endsWith('/')) url += '/'
  return url
}
