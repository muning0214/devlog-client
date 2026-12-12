import request from './request'

export const fetchCreativeCards = () => request.get('/author/creative-cards')
export const createCreativeCard = (payload) => request.post('/author/creative-cards', payload)
export const updateCreativeCard = (id, payload) =>
  request.put(`/author/creative-cards/${id}`, payload)
export const deleteCreativeCard = (id) => request.delete(`/author/creative-cards/${id}`)
