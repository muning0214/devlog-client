// Verified against the public engine configuration on https://poetize.cn/nav.
// Keep destinations fixed; user input is only placed in the provider's query parameter.
export const DEFAULT_SEARCH_PROVIDER = 'bing'

export const SEARCH_PROVIDERS = [
  { id: 'baidu', label: '百度', mark: '🐾', url: 'https://www.baidu.com/s?wd=', queryParam: 'wd' },
  { id: 'bing', label: '必应', mark: 'b', url: 'https://www.bing.com/search?q=', queryParam: 'q' },
  {
    id: 'google',
    label: 'Google',
    mark: 'G',
    url: 'https://www.google.com/search?q=',
    queryParam: 'q',
  },
  {
    id: 'sogou',
    label: '搜狗',
    mark: 'Ⓢ',
    url: 'https://www.sogou.com/sogou?query=',
    queryParam: 'query',
  },
  { id: 'so360', label: '360 搜索', mark: '◉', url: 'https://www.so.com/s?q=', queryParam: 'q' },
  { id: 'weibo', label: '微博', mark: '◉', url: 'https://s.weibo.com/weibo?q=', queryParam: 'q' },
  {
    id: 'bilibili',
    label: 'BiliBili',
    mark: '▣',
    url: 'https://search.bilibili.com/all?keyword=',
    queryParam: 'keyword',
  },
  {
    id: 'github',
    label: 'Github',
    mark: '◉',
    url: 'https://github.com/search?q=',
    queryParam: 'q',
  },
  {
    id: 'zhihu',
    label: '知乎',
    mark: '知',
    url: 'https://www.zhihu.com/search?q=',
    queryParam: 'q',
  },
]

export function buildSearchUrl(providerId, keyword) {
  const provider =
    SEARCH_PROVIDERS.find((entry) => entry.id === providerId) ||
    SEARCH_PROVIDERS.find((entry) => entry.id === DEFAULT_SEARCH_PROVIDER)
  const url = new URL(provider.url)
  url.searchParams.set(provider.queryParam, String(keyword ?? '').trim())
  return url.toString()
}
