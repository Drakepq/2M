-- 99 · VERIFICAR (solo lee, no cambia nada). Pégalo en Supabase > SQL Editor > Run.
-- Cada fila dice OK o FALTA. Si algo dice FALTA, ejecuta el archivo indicado en "donde".
with chequeos(item, donde, ok) as (
  select 'tabla ' || t, '01_setup.sql',
         exists (select 1 from information_schema.tables where table_schema='public' and table_name=t)
  from unnest(array['clientes','productos','pedidos','detalle_pedido','roles','usuarios_roles']) t
  union all
  select 'tabla promociones', '04_precios_promociones.sql',
         exists (select 1 from information_schema.tables where table_schema='public' and table_name='promociones')
  union all
  select 'columna ' || c.t || '.' || c.col, c.f,
         exists (select 1 from information_schema.columns where table_schema='public' and table_name=c.t and column_name=c.col)
  from (values
    ('productos','image_url','03_imagenes.sql'),('productos','marca','03_imagenes.sql'),
    ('promociones','activa','04_precios_promociones.sql'),('promociones','precio_promo','04_precios_promociones.sql'),
    ('promociones','product_id','04_precios_promociones.sql'),('promociones','fecha_fin','04_precios_promociones.sql'),
    ('promociones','titulo','04_precios_promociones.sql'),('clientes','user_id','01_setup.sql')
  ) as c(t,col,f)
  union all
  select 'funcion ' || fn, '01_setup.sql',
         exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=fn)
  from unnest(array['es_admin','mi_cliente_id','al_crear_usuario']) fn
  union all
  select 'trigger cuenta_nueva (auth.users)', '01_setup.sql',
         exists (select 1 from pg_trigger where tgname='cuenta_nueva')
  union all
  select 'bucket de fotos "productos"', '03_imagenes.sql',
         exists (select 1 from storage.buckets where id='productos' and public)
  union all
  select 'politica ' || pol, f,
         exists (select 1 from pg_policies where policyname=pol)
  from (values
    ('publico ve productos','04_precios_promociones.sql'),('ver promociones','04_precios_promociones.sql'),
    ('admin gestiona promociones','04_precios_promociones.sql'),('fotos publicas','03_imagenes.sql'),
    ('admin sube fotos','03_imagenes.sql'),('admin gestiona productos','01_setup.sql'),
    ('cliente crea pedidos pendientes','01_setup.sql')
  ) as p(pol,f)
  union all
  select 'sin tablas en inglés (' || t || ')', '02_migrar_a_espanol...sql',
         not exists (select 1 from information_schema.tables where table_schema='public' and table_name=t)
  from unnest(array['customers','products','orders','order_items','promotions','product_promotions','inventory']) t
)
select item as revision, case when ok then 'OK' else 'FALTA' end as estado, case when ok then '' else donde end as donde
from chequeos
union all
select 'productos sin precio', case when n=0 then 'OK' else 'FALTA' end, case when n=0 then '' else n || ' sin precio · 04_precios_promociones.sql' end
from (select count(*) n from public.productos where price is null) x
union all
select 'hay al menos un admin asignado', case when n>0 then 'OK' else 'FALTA' end, case when n>0 then '' else 'insertar en usuarios_roles (ver README)' end
from (select count(*) n from public.usuarios_roles ur join public.roles r on r.id=ur.role_id where r.name='admin') y
order by estado desc, revision;
