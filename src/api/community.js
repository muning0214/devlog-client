import request from './request'
export const fetchStatistics = () => request.get('/statistics')
export const fetchAuthorStatistics = () => request.get('/author/statistics')
export const fetchCategories = () => request.get('/categories')
export const fetchArchives = (page = 1) => request.get('/archives', { params: { page, size: 24 } })
export const fetchLinks = () => request.get('/links')
export const fetchMoments = (page = 1) => request.get('/moments', { params: { page, size: 10 } })
export const fetchComments = (slug, page = 1) =>
  request.get(`/articles/${encodeURIComponent(slug)}/comments`, { params: { page, size: 20 } })
export const postComment = (slug, payload) =>
  request.post(`/member/articles/${encodeURIComponent(slug)}/comments`, payload)
export const fetchManaged = (resource, params = {}) =>
  resource === 'categories' ? fetchCategories() : request.get(`/author/${resource}`, { params })
export const saveManaged = (resource, id, payload) =>
  id
    ? request.put(`/author/${resource}/${id}`, payload)
    : request.post(`/author/${resource}`, payload)
export const deleteManaged = (resource, id) => request.delete(`/author/${resource}/${id}`)
