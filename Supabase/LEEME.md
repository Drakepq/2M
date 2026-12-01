# SQL de Supabase (orden)

1. `01_setup.sql` — tablas, roles, trigger de cuentas y políticas. Primero.
2. `02_migrar_a_espanol_SOLO_si_tenias_tablas_en_ingles.sql` — solo si tu base aún tiene tablas en inglés.
3. `03_imagenes.sql` — columnas `image_url` y `marca` + bucket público `productos`.
4. `04_precios_promociones.sql` — precios referenciales + tabla `promociones` + catálogo público.
5. `05_2m_puntos.sql` — programa de fidelización: saldos, movimientos, recompensas y canjes. Ejecutar después de `01_setup.sql`.
6. `99_verificar.sql` — solo lee; muestra OK/FALTA de cada pieza. Ejecútalo cuando quieras comprobar.

Los scripts de creación están preparados para ejecutarse nuevamente; `02_migrar...` solo debe utilizarse cuando la base todavía conserva los nombres antiguos en inglés.


## Control de fechas de vencimiento

Si la base de datos ya estaba creada, ejecuta `06_fechas_vencimiento.sql` en Supabase → SQL Editor → New query → Run. En instalaciones nuevas, la columna `expiration_date` también está incluida en `01_setup.sql`.

En el panel de administración puedes registrar o modificar la fecha de vencimiento de cada producto. El sistema clasifica las fechas así: verde (más de 30 días), amarillo (15 a 30 días), rojo/naranja (0 a 14 días) y CADUCADO (fecha anterior a hoy). Los productos sin fecha registrada no se clasifican ni aparecen en el resumen del Dashboard.
