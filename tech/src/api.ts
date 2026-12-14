import axios from 'axios'
import { create } from 'zustand'

export interface Machine {
  id: number
  name: string
  category: string
  specs: string
  description: string
  price: number
}
interface Login { username: string; password: string }
interface Token { access_token: string }
interface OrderInput { machine_id: number; shifts: number }
export interface Order extends OrderInput { id: number; name: string; total: number }

export type Result<T> = { status: 'loading' } | { status: 'error'; error: string }
  | { status: 'data'; data: T }

export const useAuth = create<{token: string | null}>(() => ({
  token: localStorage.getItem('token')
}))

export function logout() {
  localStorage.removeItem('token')
  useAuth.setState({token: null})
}

const api = axios.create({baseURL: '/api', timeout: 10000})
api.interceptors.request.use(config => {
  const token = useAuth.getState().token
  if (token && config.url !== '/login') config.headers.Authorization = 'Bearer ' + token
  return config
})
api.interceptors.response.use(response => response, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401 &&
      error.config?.headers.Authorization === 'Bearer ' + useAuth.getState().token) logout()
  return Promise.reject(error)
})

export async function request<T>(run: () => Promise<{data: T}>): Promise<Result<T>> {
  try {
    return {status: 'data', data: (await run()).data}
  } catch (e) {
    const detail = axios.isAxiosError<{detail: unknown}>(e) ? e.response?.data?.detail : null
    return {status: 'error', error: typeof detail === 'string' ? detail : 'Ошибка запроса. Проверьте соединение и повторите попытку.'}
  }
}

export const login = (data: Login) => request(() => api.post<Token>('/login', data))
export const getMachine = (id: string) => request(() => api.get<Machine>('/machines/' + id))
export const getOrders = () => request(() => api.get<Order[]>('/orders'))
export const sendOrder = (data: OrderInput) => request(() => api.post<Order>('/orders', data))

interface Catalog {
  items: Result<Machine[]>
  load: () => Promise<void>
}
export const useCatalog = create<Catalog>(set => ({
  items: {status: 'loading'},
  async load() {
    set({items: {status: 'loading'}})
    set({items: await request(() => api.get<Machine[]>('/machines'))})
  }
}))
