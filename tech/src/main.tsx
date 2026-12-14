import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Link, NavLink, Navigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { getOrders, logout, useAuth, type Order, type Result } from './api'
import { Catalog, Details, Login, Missing, money, Feedback } from './pages'
import s from './style.module.css'

function PrivateRoute() {
  const token = useAuth(state => state.token)
  if (!token) return <Navigate to="/login" state={{from: '/orders'}} replace />
  return <Orders key={token} />
}

function Orders() {
  const [orders, setOrders] = useState<Result<Order[]>>({status: 'loading'})
  useEffect(() => { getOrders().then(setOrders) }, [])
  if (orders.status !== 'data') return <Feedback result={orders} />
  return <>
    <h1>Мои заявки</h1>
    {!orders.data.length && <p>Пока нет заявок. <Link to="/">Выбрать технику</Link></p>}
    {orders.data.map(o => <article key={o.id} className={s.row}>
      <Link to={'/machines/' + o.machine_id}>№ {o.id} · {o.name}</Link>
      <span>Смен — {o.shifts}</span><strong>{money(o.total)}</strong>
    </article>)}
  </>
}

function App() {
  const token = useAuth(state => state.token)
  const {pathname} = useLocation()
  return <>
    <header className={s.header}>
      <nav>
        <Link className={s.logo} to="/">Стройтехника</Link>
        <NavLink to="/">Каталог</NavLink>
        {token ? <><NavLink to="/orders">Мои заявки</NavLink>
          <button onClick={logout}>Выйти</button></> :
          <NavLink state={{from: pathname}} to="/login">Войти</NavLink>}
      </nav>
    </header>
    <main className={s.main}>
      <Routes>
        <Route path="/" element={<Catalog />} />
        <Route path="/machines/:id" element={<Details key={pathname} />} />
        <Route path="/login" element={<Login />} />
        <Route path="/orders" element={<PrivateRoute />} />
        <Route path="*" element={<Missing />} />
      </Routes>
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<BrowserRouter><App /></BrowserRouter>)
