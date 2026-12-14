import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { getMachine, login, sendOrder, useAuth, useCatalog, type Machine, type Order, type Result } from './api'
import s from './style.module.css'

export const money = (value: number) => value.toLocaleString('ru-RU') + ' ₽'

interface FeedbackProps { result: Result<unknown> }
export function Feedback({result}: FeedbackProps) {
  if (result.status === 'loading') return <p role="status">Загрузка…</p>
  if (result.status === 'error') return <p role="alert">{result.error}</p>
  return null
}

interface MachineProps { item: Machine }
function Card({item}: MachineProps) {
  return <Link className={s.card} to={'/machines/' + item.id}>
    <small>{item.category}</small>
    <h2>{item.name}</h2><p>{item.specs}</p>
    <div className={s.row}><strong>{money(item.price)} / смена</strong><b>↗</b></div>
  </Link>
}

export function Catalog() {
  const {items, load} = useCatalog()
  const [filter, setFilter] = useState('Все')
  useEffect(() => { void load() }, [load])
  if (items.status !== 'data') return <>
    <Feedback result={items} />
    {items.status === 'error' && <button onClick={load}>Повторить</button>}
  </>
  const categories = ['Все', ...new Set(items.data.map(m => m.category))]
  return <>
    <h1>Аренда спецтехники</h1>
    <p>Москва и область · Смена 8 часов с оператором</p>
    <div className={s.filters}>{categories.map(c =>
      <button key={c} aria-pressed={filter === c} onClick={() => setFilter(c)}>{c}</button>)}</div>
    <section className={s.grid}>
      {items.data.filter(m => filter === 'Все' || m.category === filter)
        .map(m => <Card key={m.id} item={m} />)}
    </section>
  </>
}

export function Details() {
  const {id} = useParams<'id'>()
  const [result, setResult] = useState<Result<Machine>>({status:'loading'})
  const valid = id && /^[1-9][0-9]*$/.test(id)
  useEffect(() => {
    if (valid && id) getMachine(id).then(setResult)
  }, [id, valid])
  if (!valid) return <Missing />
  return <>
    <Link to="/">← Каталог</Link>
    {result.status === 'data' ? <Booking item={result.data} /> : <Feedback result={result} />}
  </>
}

function Booking({item}: MachineProps) {
  const token = useAuth(state => state.token)
  const [shifts, setShifts] = useState('1')
  const [result, setResult] = useState<Result<Order> | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setResult({status:'loading'})
    setResult(await sendOrder({machine_id:item.id, shifts:Number(shifts)}))
  }
  return <>
    <h1>{item.name}</h1>
    <strong>{item.category} · {item.specs}</strong>
    <p>{item.description}</p>
    {!token ? <Link className={s.action} to="/login" state={{from:'/machines/' + item.id}}>
      {money(item.price)} / смена · Войти для заказа</Link> :
      result?.status === 'data' ? <p>Заявка № {result.data.id} принята на сумму {money(result.data.total)}. <Link to="/orders">Мои заявки</Link></p> :
      <form onSubmit={submit}>
        <label>Количество смен<input type="number" required min="1" max="30" value={shifts}
          onChange={e => setShifts(e.target.value)} /></label>
        <strong>Итого {money(item.price * Number(shifts))}</strong>
        <button disabled={result?.status === 'loading'}>Оставить заявку</button>
        {result && <Feedback result={result} />}
      </form>}
  </>
}

export function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [result, setResult] = useState<Result<unknown> | null>(null)
  const token = useAuth(state => state.token)
  const {state} = useLocation()
  if (token) return <Navigate replace to={state?.from === '/login' ? '/' : state?.from || '/orders'} />
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (username.trim().length < 3 || password.length < 6) {
      setResult({status:'error', error:'Минимум 3 символа в логине и 6 в пароле'})
      return
    }
    setResult({status:'loading'})
    const response = await login({username:username.trim(), password})
    setResult(response)
    if (response.status === 'data') {
      localStorage.setItem('token', response.data.access_token)
      useAuth.setState({token:response.data.access_token})
    }
  }
  return <form onSubmit={submit}>
    <h2>Вход в кабинет</h2>
    <label>Логин<input required maxLength={50} autoComplete="username" value={username}
      onChange={e => setUsername(e.target.value)} /></label>
    <label>Пароль<input required type="password" maxLength={100} autoComplete="current-password"
      value={password} onChange={e => setPassword(e.target.value)} /></label>
    <button disabled={result?.status === 'loading'}>Войти</button>
    {result && <Feedback result={result} />}
    <small>Демо-вход · demo / demo123</small>
  </form>
}

export function Missing() {
  return <><h1>404</h1><p>Страница не найдена</p><Link to="/">Вернуться в каталог</Link></>
}
