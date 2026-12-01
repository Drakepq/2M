-- 05 · 2M PUNTOS
-- Ejecutar una sola vez en Supabase > SQL Editor > Run.
-- Regla inicial: 1 punto por cada S/ 10 completos de compra.

create table if not exists public.puntos_cuentas (
  cliente_id uuid primary key references public.clientes(id) on delete cascade,
  saldo integer not null default 0 check (saldo >= 0),
  acumulado integer not null default 0 check (acumulado >= 0),
  actualizado_en timestamptz not null default now()
);

create table if not exists public.puntos_movimientos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  tipo text not null check (tipo in ('acumulacion','canje','ajuste','reembolso')),
  puntos integer not null check (puntos > 0),
  monto_compra numeric(12,2),
  descripcion text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.recompensas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  tipo text not null check (tipo in ('descuento','producto')),
  costo_puntos integer not null check (costo_puntos > 0),
  valor numeric(12,2),
  activa boolean not null default true,
  stock integer check (stock is null or stock >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.puntos_canjes (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  recompensa_id uuid not null references public.recompensas(id),
  puntos integer not null check (puntos > 0),
  estado text not null default 'pendiente' check (estado in ('pendiente','entregado','cancelado')),
  created_at timestamptz not null default now(),
  resuelto_en timestamptz
);

create index if not exists puntos_movimientos_cliente_fecha_idx
  on public.puntos_movimientos(cliente_id, created_at desc);
create index if not exists puntos_canjes_cliente_fecha_idx
  on public.puntos_canjes(cliente_id, created_at desc);

alter table public.puntos_cuentas enable row level security;
alter table public.puntos_movimientos enable row level security;
alter table public.recompensas enable row level security;
alter table public.puntos_canjes enable row level security;

drop policy if exists "cliente consulta su saldo" on public.puntos_cuentas;
create policy "cliente consulta su saldo" on public.puntos_cuentas
  for select to authenticated using (cliente_id = public.mi_cliente_id() or public.es_admin());
drop policy if exists "cliente consulta sus movimientos" on public.puntos_movimientos;
create policy "cliente consulta sus movimientos" on public.puntos_movimientos
  for select to authenticated using (cliente_id = public.mi_cliente_id() or public.es_admin());
drop policy if exists "todos consultan recompensas activas" on public.recompensas;
create policy "todos consultan recompensas activas" on public.recompensas
  for select to authenticated using (activa or public.es_admin());
drop policy if exists "admin gestiona recompensas" on public.recompensas;
create policy "admin gestiona recompensas" on public.recompensas
  for all to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "cliente consulta sus canjes" on public.puntos_canjes;
create policy "cliente consulta sus canjes" on public.puntos_canjes
  for select to authenticated using (cliente_id = public.mi_cliente_id() or public.es_admin());
drop policy if exists "admin resuelve canjes" on public.puntos_canjes;
create policy "admin resuelve canjes" on public.puntos_canjes
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

create or replace function public.registrar_compra_puntos(
  p_cliente_id uuid,
  p_monto numeric,
  p_referencia text default 'Compra registrada en tienda'
) returns integer
language plpgsql security definer set search_path = public
as $$
declare v_puntos integer;
begin
  if not public.es_admin() then raise exception 'No tienes permisos para registrar compras.'; end if;
  if p_monto is null or p_monto < 10 then raise exception 'El monto mínimo para acumular puntos es S/ 10.'; end if;
  if not exists (select 1 from public.clientes where id = p_cliente_id) then raise exception 'Cliente no encontrado.'; end if;
  v_puntos := floor(p_monto / 10)::integer;
  insert into public.puntos_cuentas(cliente_id, saldo, acumulado)
  values (p_cliente_id, v_puntos, v_puntos)
  on conflict (cliente_id) do update
    set saldo = public.puntos_cuentas.saldo + excluded.saldo,
        acumulado = public.puntos_cuentas.acumulado + excluded.acumulado,
        actualizado_en = now();
  insert into public.puntos_movimientos(cliente_id, tipo, puntos, monto_compra, descripcion)
  values (p_cliente_id, 'acumulacion', v_puntos, p_monto, coalesce(nullif(trim(p_referencia),''),'Compra registrada en tienda'));
  return v_puntos;
end;
$$;

create or replace function public.solicitar_canje_puntos(p_recompensa_id uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_cliente uuid; v_recompensa public.recompensas%rowtype; v_saldo integer; v_canje uuid;
begin
  v_cliente := public.mi_cliente_id();
  if v_cliente is null then raise exception 'No se encontró tu ficha de cliente.'; end if;
  select * into v_recompensa from public.recompensas where id = p_recompensa_id and activa = true for update;
  if not found then raise exception 'Esta recompensa ya no está disponible.'; end if;
  insert into public.puntos_cuentas(cliente_id) values (v_cliente) on conflict do nothing;
  select saldo into v_saldo from public.puntos_cuentas where cliente_id = v_cliente for update;
  if v_saldo < v_recompensa.costo_puntos then raise exception 'No tienes puntos suficientes.'; end if;
  if v_recompensa.stock is not null and v_recompensa.stock < 1 then raise exception 'Esta recompensa no tiene stock.'; end if;
  update public.puntos_cuentas set saldo = saldo - v_recompensa.costo_puntos, actualizado_en = now() where cliente_id = v_cliente;
  if v_recompensa.stock is not null then update public.recompensas set stock = stock - 1 where id = p_recompensa_id; end if;
  insert into public.puntos_movimientos(cliente_id, tipo, puntos, descripcion)
  values (v_cliente, 'canje', v_recompensa.costo_puntos, 'Canje solicitado: ' || v_recompensa.nombre);
  insert into public.puntos_canjes(cliente_id, recompensa_id, puntos)
  values (v_cliente, p_recompensa_id, v_recompensa.costo_puntos) returning id into v_canje;
  return v_canje;
end;
$$;

create or replace function public.resolver_canje_puntos(p_canje_id uuid, p_entregado boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare v_canje public.puntos_canjes%rowtype;
begin
  if not public.es_admin() then raise exception 'No tienes permisos para resolver canjes.'; end if;
  select * into v_canje from public.puntos_canjes where id = p_canje_id for update;
  if not found or v_canje.estado <> 'pendiente' then raise exception 'El canje ya fue resuelto o no existe.'; end if;
  if p_entregado then
    update public.puntos_canjes set estado = 'entregado', resuelto_en = now() where id = p_canje_id;
  else
    update public.puntos_canjes set estado = 'cancelado', resuelto_en = now() where id = p_canje_id;
    update public.puntos_cuentas set saldo = saldo + v_canje.puntos, actualizado_en = now() where cliente_id = v_canje.cliente_id;
    insert into public.puntos_movimientos(cliente_id, tipo, puntos, descripcion)
    values (v_canje.cliente_id, 'reembolso', v_canje.puntos, 'Devolución por canje cancelado');
    update public.recompensas set stock = stock + 1 where id = v_canje.recompensa_id and stock is not null;
  end if;
end;
$$;

grant execute on function public.registrar_compra_puntos(uuid,numeric,text) to authenticated;
grant execute on function public.solicitar_canje_puntos(uuid) to authenticated;
grant execute on function public.resolver_canje_puntos(uuid,boolean) to authenticated;

-- Recompensas de ejemplo editables desde el panel administrativo.
insert into public.recompensas(nombre, descripcion, tipo, costo_puntos, valor)
select 'Descuento de S/ 5', 'Descuento para una próxima compra en tienda.', 'descuento', 50, 5
where not exists (select 1 from public.recompensas where nombre = 'Descuento de S/ 5');
insert into public.recompensas(nombre, descripcion, tipo, costo_puntos, valor)
select 'Descuento de S/ 10', 'Descuento para una próxima compra en tienda.', 'descuento', 100, 10
where not exists (select 1 from public.recompensas where nombre = 'Descuento de S/ 10');

-- Permisos SQL explícitos; RLS sigue limitando las filas visibles.
grant select on public.puntos_cuentas, public.puntos_movimientos, public.recompensas, public.puntos_canjes to authenticated;
grant insert, update, delete on public.recompensas to authenticated;
