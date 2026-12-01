-- Ejecutar en Supabase > SQL Editor > New query > Run.
-- Agrega la fecha de vencimiento opcional al catálogo de productos.
alter table public.productos
add column if not exists expiration_date date;

comment on column public.productos.expiration_date is
'Fecha de vencimiento del producto para el control visual del inventario en el panel administrativo.';
