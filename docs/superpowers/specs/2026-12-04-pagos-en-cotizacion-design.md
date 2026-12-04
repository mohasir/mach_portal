# Pagos en la cotización

Fecha: 2026-12-04. Rama: `feat/tipos-de-documento` (sale de `multitenant`). Estado: aprobada.

## 1. Intención

La cotización es el documento base: de ella salen los pagos, el evento y, más adelante, la factura.
Hoy un pago solo existe dentro de un evento, así que una organización sin el módulo de eventos no
puede cobrar. Esta entrega mueve los pagos a la cotización.

Es la primera de dos entregas. La segunda es facturación (sección 10).

## 2. Alcance

**Incluye**
- Pagos y sus comprobantes ligados a la cotización, con migración de los existentes.
- Registro y consulta desde el detalle de la cotización y desde el evento.
- Pagos disponibles para toda organización con cotizaciones.

**No incluye**
- Facturas, recibos o cualquier PDF.
- Pagos sin cotización, saldos a favor o devoluciones.
- Cambios en docgen o en el portal de `main`.

## 3. Datos

| Antes | Después |
|---|---|
| `event_payments.event_id` | `quote_payments.quote_id`, obligatorio |
| `event_payment_attachments` | `quote_payment_attachments` |
| `events.deposit_paid`, `events.balance_paid` | `quotes.deposit_paid`, `quotes.balance_paid` |

El resto de cada pago no cambia: método (con nombre y tipo copiados), monto, fecha, referencia,
notas y autor. Las tablas se renombran, no se recrean.

**Migración:** cada pago toma la cotización de su evento, y cada cotización con evento, sus dos
marcas de pagado. Los archivos de comprobantes no se mueven.

## 4. Reglas

| Caso | Regla |
|---|---|
| Registrar | Solo en una cotización **aprobada** y no archivada |
| Monto | No puede superar el saldo: total de la cotización menos lo pagado |
| Cotización cancelada | Sus pagos se ven y se pueden eliminar o documentar; no se registran nuevos |
| Cancelada que vuelve a enviada y se edita | El total no puede quedar por debajo de lo ya pagado |
| Archivar | Sigue bloqueado si tiene pagos |
| Historial del evento | Si la cotización tiene evento, registrar y eliminar quedan en su historial |

Hoy se puede registrar un pago en el evento de una cotización cancelada. **Deja de ser posible.**

## 5. Permisos y módulos

- Los permisos de pago no cambian. El alcance «solo lo propio» sigue siendo el de las cotizaciones
  creadas por la persona o asignadas a ella.
- El recurso `payment` y la pantalla Pagos pasan del módulo `events` a `quotes`. Una organización
  sin eventos gana la pantalla y los pagos para los roles que ya tengan esos permisos.

## 6. API

- Registrar, eliminar y adjuntar o quitar comprobantes pasan al módulo `payments` y reciben la
  cotización. Los procedimientos equivalentes de eventos desaparecen.
- El detalle de la cotización devuelve pagos, total pagado y estado (pendiente, parcial, pagado) a
  quien puede leer pagos. El detalle del evento devuelve los de su cotización.
- El listado y los ingresos de Pagos incluyen número de cotización; la fecha y el tipo de evento
  solo cuando hay evento.
- Todo id recibido se resuelve con lecturas de la organización.

## 7. Web

Todo se diseña primero para móvil. Textos en `es` y `en`.

- **Detalle de la cotización:** sección Pagos con total, pagado, saldo, historial y «Registrar
  pago». Aparece en cotizaciones aprobadas y en cualquiera que ya tenga pagos.
- **Detalle del evento:** la pestaña Pagos muestra la misma sección.
- **Pagos:** cada pago enlaza a su cotización. Sin el módulo de eventos no aparecen la fecha ni el
  tipo de evento, ni el filtro por tipo.

## 8. Errores

| Caso | Respuesta |
|---|---|
| Cotización no aprobada o archivada | La API rechaza el registro con error propio |
| Monto mayor que el saldo | Error actual de saldo excedido |
| Edición que deja el total bajo lo pagado | Error propio, mostrado en el formulario |
| Pago o cotización de otra organización o fuera del alcance | No encontrado |

## 9. Pruebas

Migración de pagos y marcas existentes; reglas por etapa; saldo; total mínimo al editar; con y sin
módulo de eventos; permisos y alcance; aislamiento entre organizaciones; listado, ingresos y
tablero.

## 10. Entrega siguiente: facturación (referencia)

Acordado, con spec propia:

- Documento comercial de cobro, sin requisitos de autoridad fiscal. Módulo activable.
- **Crear y facturar** al crear la cotización: un bottom sheet pide el método de pago; la
  cotización nace aprobada, se crea el evento si hay módulo de eventos y se genera la factura.
- **Generar factura** desde el detalle de una cotización aprobada.
- Registrar un pago no genera factura.
- Por el total de la cotización, una activa a la vez, anulable. Copia fija y numeración por
  organización. Una cotización con factura activa no se cancela.
- El PDF de la factura se hace al final, coordinado con docgen.

## 11. Despliegue

Portal multitenant: migración y despliegue. docgen no cambia.
