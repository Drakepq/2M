import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Gift, History, Coins, Sparkles, ShoppingBag, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import './Fidelidad.css'

type Reward = { id: string; nombre: string; descripcion: string | null; tipo: 'descuento' | 'producto'; costo_puntos: number; valor: number | null; stock: number | null; activa: boolean }
type Movement = { id: string; tipo: string; puntos: number; monto_compra: number | null; descripcion: string; created_at: string }
type Customer = { id: string; name: string; phone: string | null }
type Claim = { id: string; puntos: number; estado: string; created_at: string; clientes?: { name: string } | { name: string }[] | null; recompensas?: { nombre: string } | { nombre: string }[] | null }
const relationName = (
  value:
    | { name?: string; nombre?: string }
    | { name?: string; nombre?: string }[]
    | null
    | undefined,
  key: 'name' | 'nombre'
) => {
  const item = Array.isArray(value) ? value[0] : value
  return item?.[key] ?? item?.name ?? item?.nombre
}
const money = (n: number) => `S/ ${Number(n || 0).toFixed(2)}`
const date = (s: string) => new Date(s).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' })

export function FidelidadCliente() {
  const navigate = useNavigate()
  const [saldo, setSaldo] = useState(0)
  const [acumulado, setAcumulado] = useState(0)
  const [rewards, setRewards] = useState<Reward[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [claims, setClaims] = useState<Claim[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data: user } = await supabase.auth.getUser()
    if (!user.user) { navigate('/acceso'); return }
    const { data: customer } = await supabase.from('clientes').select('id').eq('user_id', user.user.id).maybeSingle()
    if (!customer) { setError('Tu cuenta todavía no está vinculada a una ficha de cliente.'); setLoading(false); return }
    const [account, rewardRows, movementRows, claimRows] = await Promise.all([
      supabase.from('puntos_cuentas').select('saldo, acumulado').eq('cliente_id', customer.id).maybeSingle(),
      supabase.from('recompensas').select('*').eq('activa', true).order('costo_puntos'),
      supabase.from('puntos_movimientos').select('*').eq('cliente_id', customer.id).order('created_at', { ascending: false }).limit(30),
      supabase.from('puntos_canjes').select('id, puntos, estado, created_at, recompensas(nombre)').eq('cliente_id', customer.id).order('created_at', { ascending: false }).limit(20),
    ])
    const problem = account.error || rewardRows.error || movementRows.error || claimRows.error
    if (problem) setError(problem.message)
    setSaldo(account.data?.saldo ?? 0); setAcumulado(account.data?.acumulado ?? 0)
    setRewards((rewardRows.data || []) as Reward[]); setMovements((movementRows.data || []) as Movement[]); setClaims((claimRows.data || []) as Claim[])
    setLoading(false)
  }, [navigate])

  useEffect(() => { void load() }, [load])

  async function redeem(reward: Reward) {
    if (!window.confirm(`¿Solicitar ${reward.nombre} por ${reward.costo_puntos} puntos?`)) return
    setBusy(reward.id); setError(''); setNotice('')
    const { error: redeemError } = await supabase.rpc('solicitar_canje_puntos', { p_recompensa_id: reward.id })
    if (redeemError) setError(redeemError.message)
    else setNotice('Canje solicitado. La tienda confirmará la entrega.')
    await load(); setBusy(null)
  }

  if (loading) return <main className="loyalty-loading">Cargando tus puntos…</main>
  return <main className="loyalty-page">
    <header className="loyalty-header"><Link to="/cliente" className="loyalty-back"><ArrowLeft size={17}/> Mi cuenta</Link><span className="loyalty-brand">2M<span>.</span> PUNTOS</span><Link to="/cliente" className="loyalty-header-link">Volver a mi lista</Link></header>
    <div className="loyalty-container">
      <section className="loyalty-hero">
        <div><p className="loyalty-kicker">PROGRAMA DE FIDELIZACIÓN</p><h1>Cada compra<br/><em>te acerca a más.</em></h1><p>Acumula puntos con tus compras en 2M y cámbialos por beneficios.</p></div>
        <div className="loyalty-balance"><div className="loyalty-coin"><Coins size={25}/></div><span>PUNTOS DISPONIBLES</span><strong>{saldo.toLocaleString('es-PE')}</strong><small>{acumulado.toLocaleString('es-PE')} puntos acumulados en total</small></div>
      </section>
      <section className="loyalty-rule"><Sparkles size={19}/><div><strong>Acumula 1 punto por cada S/ 10 de compra.</strong><span>Los puntos se calculan sobre compras registradas por el equipo de la tienda.</span></div></section>
      {error && <p className="loyalty-alert error">{error}</p>}{notice && <p className="loyalty-alert success">{notice}</p>}
      <section className="loyalty-section"><div className="loyalty-section-title"><div><p className="loyalty-kicker">TUS BENEFICIOS</p><h2>Canjea tus puntos</h2></div><span>{rewards.length} recompensas</span></div>
        {rewards.length ? <div className="loyalty-rewards">{rewards.map(r => <article className="loyalty-reward" key={r.id}><div className="loyalty-reward-icon">{r.tipo === 'descuento' ? <Sparkles/> : <Gift/>}</div><div className="loyalty-reward-copy"><span>{r.tipo === 'descuento' ? 'DESCUENTO' : 'PRODUCTO'}</span><h3>{r.nombre}</h3><p>{r.descripcion || 'Una recompensa por ser parte de 2M.'}</p>{r.stock !== null && <small>{r.stock} disponibles</small>}</div><div className="loyalty-reward-action"><strong>{r.costo_puntos} pts</strong><button disabled={saldo < r.costo_puntos || busy === r.id || r.stock === 0} onClick={() => void redeem(r)}>{busy === r.id ? 'Procesando…' : saldo < r.costo_puntos ? 'Te faltan puntos' : 'Canjear'}</button></div></article>)}</div> : <div className="loyalty-empty">Pronto encontrarás recompensas disponibles.</div>}
      </section>
      <div className="loyalty-columns"><section className="loyalty-section"><div className="loyalty-section-title"><div><p className="loyalty-kicker">MOVIMIENTOS</p><h2>Actividad reciente</h2></div><History size={19}/></div>{movements.length ? <div className="loyalty-history">{movements.map(m => <div className="loyalty-movement" key={m.id}><span className={`loyalty-movement-icon ${m.tipo}`}><Coins size={16}/></span><div><strong>{m.descripcion}</strong><small>{date(m.created_at)}{m.monto_compra ? ` · Compra ${money(m.monto_compra)}` : ''}</small></div><b className={m.tipo === 'canje' ? 'negative' : 'positive'}>{m.tipo === 'canje' ? '−' : '+'}{m.puntos}</b></div>)}</div> : <p className="loyalty-empty">Tus compras registradas aparecerán aquí.</p>}</section>
      <section className="loyalty-section"><div className="loyalty-section-title"><div><p className="loyalty-kicker">SOLICITUDES</p><h2>Mis canjes</h2></div><ShoppingBag size={19}/></div>{claims.length ? <div className="loyalty-history">{claims.map(c => <div className="loyalty-movement" key={c.id}><span className="loyalty-movement-icon"><Gift size={16}/></span><div><strong>{relationName(c.recompensas, 'nombre') || 'Recompensa'}</strong><small>{date(c.created_at)} · {c.puntos} puntos</small></div><b className={`claim-status ${c.estado}`}>{c.estado === 'pendiente' ? 'Pendiente' : c.estado === 'entregado' ? 'Entregado' : 'Cancelado'}</b></div>)}</div> : <p className="loyalty-empty">Todavía no has solicitado canjes.</p>}</section></div>
      <footer className="loyalty-footer">2M Abarrotes · Mercado 2 de Mayo, Chimbote</footer>
    </div>
  </main>
}

export default function FidelidadAdmin() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [claims, setClaims] = useState<Claim[]>([])
  const [rewards, setRewards] = useState<Reward[]>([])
  const [customerId, setCustomerId] = useState('')
  const [amount, setAmount] = useState('100')
  const [reference, setReference] = useState('Compra en tienda')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<'descuento'|'producto'>('descuento')
  const [cost, setCost] = useState('50')
  const [value, setValue] = useState('5')
  const [stock, setStock] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [c, r, cl] = await Promise.all([
      supabase.from('clientes').select('id, name, phone').order('name'),
      supabase.from('recompensas').select('*').order('costo_puntos'),
      supabase.from('puntos_canjes').select('id, puntos, estado, created_at, clientes(name), recompensas(nombre)').order('created_at', { ascending: false }).limit(50),
    ])
    const e = c.error || r.error || cl.error
    if (e) setError(e.message)
    setCustomers((c.data || []) as Customer[]); setRewards((r.data || []) as Reward[]); setClaims((cl.data || []) as Claim[])
    if (!customerId && c.data?.[0]) setCustomerId(c.data[0].id)
  }, [customerId])
  useEffect(() => { void load() }, [load])

  async function registerPurchase(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    const { data, error: rpcError } = await supabase.rpc('registrar_compra_puntos', { p_cliente_id: customerId, p_monto: Number(amount), p_referencia: reference })
    if (rpcError) setError(rpcError.message); else setNotice(`Compra registrada. Se acreditaron ${data} puntos.`)
    setBusy(false); await load()
  }
  async function saveReward(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('')
    const { error: insertError } = await supabase.from('recompensas').insert({ nombre: name, descripcion: description || null, tipo: type, costo_puntos: Number(cost), valor: type === 'descuento' ? Number(value || 0) : null, stock: stock.trim() ? Number(stock) : null })
    if (insertError) setError(insertError.message); else { setNotice('Recompensa creada.'); setName(''); setDescription('') }
    setBusy(false); await load()
  }
  async function resolveClaim(id: string, delivered: boolean) {
    setBusy(true); setError(''); setNotice('')
    const { error: rpcError } = await supabase.rpc('resolver_canje_puntos', { p_canje_id: id, p_entregado: delivered })
    if (rpcError) setError(rpcError.message); else setNotice(delivered ? 'Canje marcado como entregado.' : 'Canje cancelado y puntos devueltos.')
    setBusy(false); await load()
  }
  async function toggleReward(r: Reward) {
    const { error: updateError } = await supabase.from('recompensas').update({ activa: !r.activa }).eq('id', r.id)
    if (updateError) setError(updateError.message); else setNotice('Estado de recompensa actualizado.')
    await load()
  }

  return <div className="loyalty-admin">
    <section className="loyalty-admin-intro"><div><p className="loyalty-kicker">FIDELIZACIÓN</p><h2>2M Puntos</h2><p>Registra compras reales, administra beneficios y valida los canjes de tus clientes.</p></div><div className="loyalty-admin-rule"><Coins/><strong>1 punto</strong><span>por cada S/ 10</span></div></section>
    {error && <p className="loyalty-alert error">{error}</p>}{notice && <p className="loyalty-alert success">{notice}</p>}
    <div className="loyalty-admin-grid"><section className="admin-panel"><h2>Registrar compra</h2><p className="admin-muted">Solo las compras realizadas y cobradas en tienda generan puntos. Las listas de compra no acumulan.</p><form className="loyalty-form" onSubmit={registerPurchase}><label>Cliente<select required value={customerId} onChange={e => setCustomerId(e.target.value)}><option value="">Selecciona un cliente</option>{customers.map(c => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}</select></label><label>Monto pagado (S/)<input type="number" min="10" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)}/></label><label>Referencia / nota<input value={reference} onChange={e => setReference(e.target.value)} maxLength={120}/></label><div className="loyalty-calc"><span>Puntos que recibirá</span><strong>{Math.floor(Math.max(0, Number(amount) || 0) / 10)} pts</strong></div><button className="admin-button" disabled={busy || !customerId || Number(amount) < 10}>{busy ? 'Procesando…' : 'Registrar compra y acreditar'}</button></form></section>
    <section className="admin-panel"><h2>Crear recompensa</h2><p className="admin-muted">Puedes ofrecer descuentos o productos. Ajusta el costo según el margen del negocio.</p><form className="loyalty-form" onSubmit={saveReward}><label>Nombre<input required value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Descuento de S/ 5"/></label><label>Tipo<select value={type} onChange={e => setType(e.target.value as 'descuento'|'producto')}><option value="descuento">Descuento</option><option value="producto">Producto</option></select></label><label>Costo en puntos<input type="number" min="1" required value={cost} onChange={e => setCost(e.target.value)}/></label>{type === 'descuento' && <label>Valor del descuento (S/)<input type="number" min="0.01" step="0.01" value={value} onChange={e => setValue(e.target.value)}/></label>}<label>Stock (opcional)<input type="number" min="0" value={stock} onChange={e => setStock(e.target.value)} placeholder="Sin límite"/></label><label>Descripción<input value={description} onChange={e => setDescription(e.target.value)} placeholder="Condiciones o detalles"/></label><button className="admin-button" disabled={busy}>{busy ? 'Guardando…' : 'Crear recompensa'}</button></form></section></div>
    <section className="admin-panel"><div className="loyalty-panel-heading"><div><h2>Recompensas disponibles</h2><p className="admin-muted">Activa o pausa beneficios sin eliminar su historial.</p></div><span>{rewards.length} en total</span></div><div className="loyalty-admin-rewards">{rewards.map(r => <div className="loyalty-admin-reward" key={r.id}><div><strong>{r.nombre}</strong><small>{r.costo_puntos} puntos · {r.tipo === 'descuento' ? money(Number(r.valor || 0)) : 'Producto'}{r.stock !== null ? ` · Stock ${r.stock}` : ''}</small></div><button className="admin-button secondary" onClick={() => void toggleReward(r)}>{r.activa ? 'Pausar' : 'Activar'}</button></div>)}</div></section>
    <section className="admin-panel"><div className="loyalty-panel-heading"><div><h2>Solicitudes de canje</h2><p className="admin-muted">Al confirmar entrega se cierra la solicitud; al cancelar se devuelven los puntos.</p></div><span>{claims.filter(c => c.estado === 'pendiente').length} pendientes</span></div>{claims.length ? <div className="loyalty-claims">{claims.map(c => <div className="loyalty-claim" key={c.id}><div><strong>{relationName(c.clientes, 'name') || 'Cliente'}</strong><span>{relationName(c.recompensas, 'nombre') || 'Recompensa'} · {c.puntos} puntos</span><small>{date(c.created_at)}</small></div><div className="loyalty-claim-actions">{c.estado === 'pendiente' ? <><button className="admin-button" disabled={busy} onClick={() => void resolveClaim(c.id, true)}><CheckCircle2 size={15}/> Entregado</button><button className="admin-button secondary" disabled={busy} onClick={() => void resolveClaim(c.id, false)}>Cancelar</button></> : <span className={`claim-status ${c.estado}`}>{c.estado === 'entregado' ? 'Entregado' : 'Cancelado'}</span>}</div></div>)}</div> : <p className="loyalty-empty">Todavía no hay solicitudes de canje.</p>}</section>
  </div>
}
