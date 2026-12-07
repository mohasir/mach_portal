# Eliminar productos, grupos y opciones

Fecha: 2026-12-07. Rama: `multitenant`. Estado: implementada.

## 1. Intención

Quien administra el catálogo decide entre **desactivar** (reversible) y **eliminar** (definitivo para
el usuario) un producto, un grupo de opciones o una opción, sin romper las cotizaciones, eventos y
facturas que ya los usan.

## 2. Alcance

**Incluye:** productos, grupos de opciones y opciones.

**No incluye:** categorías, unidades, cargos y otros catálogos; recuperar lo eliminado desde la app;
borrado físico ni limpieza de archivos.

## 3. Datos

- `products`, `option_groups` y `options` ganan `deleted_at` (nulo = no eliminado).
- Eliminar no cambia `is_active`: así se sabe si el elemento estaba activo al eliminarlo.
- Eliminar un producto marca también sus grupos y opciones; eliminar un grupo, sus opciones. Todo con
  la misma fecha y en la misma transacción.
- Los índices únicos de nombre y SKU de `products` pasan a ser parciales (`deleted_at is null`), para
  poder crear otro producto con el mismo nombre o SKU.
- No hay borrado físico: reemplaza el borrado de grupos y opciones sin uso que existe hoy.

## 4. Reglas

| Dónde | Un elemento eliminado |
|---|---|
| Catálogo, detalle y formularios de producto | No aparece. No se puede editar, activar, reordenar ni duplicar (responde «no encontrado»). |
| Duplicar un producto | La copia no incluye grupos ni opciones eliminados. |
| Cotizar | No se ofrece. Una línea nueva con él se rechaza, igual que con uno desactivado. |
| Editar una cotización que lo usa | Producto: la línea se marca como no disponible; se puede quitar o dejar igual, no modificar. Grupo u opción: lo ya elegido se conserva y la línea se puede modificar. |
| Detalle de cotización y de evento | La línea y las selecciones se siguen mostrando con su nombre. |
| Selecciones de un evento | No se ofrece ni cuenta como selección pendiente. Lo ya elegido se conserva; si es una opción, se puede desmarcar. |
| Facturas | Sin cambios: guardan su propia copia. |
| Dashboard | Sigue contando en los históricos. |
| Unidades y categorías | Un producto eliminado las sigue «usando» (la referencia existe). |

### PDF de cotización

El PDF imprime el menú completo del producto, no solo lo elegido. Un grupo u opción eliminado se
imprime si **estaba activo y todavía existía cuando se creó la cotización**
(`deleted_at > quotes.created_at`). Las cotizaciones creadas después de eliminarlo no lo muestran.
La línea de un producto eliminado se imprime siempre.

### Cambio incluido sobre lo desactivado

Hoy el detalle de cotización y el de evento leen solo el catálogo activo, así que una línea de un
producto **desactivado** no se muestra. Esas pantallas pasan a leer el catálogo completo, con lo que
la corrección vale para desactivados y eliminados.

## 5. Permisos

- Grupos y opciones: `product_option.delete`, que ya existe.
- Productos: `product.delete`, que ya existe y tienen superadmin y administrador. Sin migración de
  permisos.
- Desactivar y reactivar siguen con sus permisos actuales.

## 6. Interfaz

- El botón de basura abre una elección entre **Desactivar** y **Eliminar**. En móvil es una hoja
  inferior.
- Un elemento desactivado muestra **Reactivar** y la basura, que solo ofrece **Eliminar**.
- Cada opción aparece solo si el usuario tiene su permiso; con una sola, se confirma directamente.
- Eliminar pide confirmación y avisa que no se puede recuperar. En productos y grupos, avisa que
  arrastra sus grupos y opciones.
- El botón de eliminar de los formularios de grupo y opción se quita: queda un solo camino.

## 7. Errores

`PRODUCT_NOT_FOUND`, `OPTION_GROUP_NOT_FOUND` y `OPTION_NOT_FOUND` para cualquier escritura sobre algo
eliminado o de otra organización. `OPTION_GROUP_IN_USE` y `OPTION_IN_USE` dejan de usarse.

## 8. Pruebas

- Eliminar en cascada, aislamiento entre organizaciones y permisos.
- Catálogo y cotizador no devuelven lo eliminado; las escrituras sobre ello fallan.
- Reutilizar nombre y SKU.
- PDF: cotización anterior y posterior a la eliminación.
- Detalle de cotización y evento con productos desactivados y eliminados.
- Migración de `deleted_at` y de los índices únicos.
