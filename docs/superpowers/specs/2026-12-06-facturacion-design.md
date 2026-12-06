# Facturación

Fecha: 2026-12-06. Rama: `feat/tipos-de-documento` (continúa tras «Pagos en la cotización»). Estado: borrador para revisión.

## 1. Intención

La cotización es el documento base; de ella salen los pagos, el evento y la factura. La factura es un
documento comercial de cobro, sin requisitos de autoridad fiscal, que congela lo que se cobró y a
quién. Sirve a negocios que cobran al contado, a crédito o con anticipo, y a los que no facturan.

Es la segunda entrega; la primera movió los pagos a la cotización.

## 2. Alcance

**Incluye**
- Facturas por el total de una cotización aprobada, con copia fija de sus datos.
- Dos formas de emitirla: «Crear y facturar» y «Generar factura».
- Estado de pago derivado del saldo de la cotización; anulación.
- Numeración por organización con prefijo configurable.
- Ajuste por organización del cobro al facturar.
- Pantallas: lista y detalle de facturas, acciones en la cotización, ajuste.

**No incluye**
- PDF de la factura: se hace al final, coordinado con docgen.
- Notas de crédito, facturas parciales, varias facturas activas por cotización.
- Requisitos fiscales por país, envío al cliente, recordatorios de cobro.
- Cambios en docgen o en el portal de `main`.

## 3. Datos

`quotes` y los pagos no cambian; los pagos no apuntan a la factura.

### 3.1 `invoices`

| Dato | Regla |
|---|---|
| `quote_id` | Obligatorio. Índice único parcial: una sola factura no anulada por cotización |
| `type` | `invoice`. Reservado para notas de crédito; hoy es el único valor |
| `number`, `seq` | Prefijo y secuencia de 6 dígitos, p. ej. `INV-000001`. El prefijo se copia en cada factura |
| `status` | `issued` o `voided` |
| `issued_at` | Fecha de emisión |
| Totales | Copia de los de la cotización: subtotal, descuento, impuestos y total |
| Cliente | Copia: nombre completo, tipo y número de documento, correo, teléfono, dirección |
| Instrucciones de cobro | Copia del método elegido (nombre, tipo, detalles). Opcional |
| Anulación | Quién, cuándo y motivo (obligatorio al anular) |
| `created_by` | Autor |

Con `tenant_id`, RLS de aislamiento y los timestamps habituales.

### 3.2 `invoice_lines`

Copia de las líneas de la cotización (nombre del producto, unidad, cantidad, subtotal, tasa e
importe de impuesto) y de sus cargos adicionales (nombre e importe), distinguidas por un tipo de
fila. Con `tenant_id`.

### 3.3 `document_sequences`

Una fila por organización y tipo de documento: prefijo y siguiente número, única por
`(tenant_id, document_type)`. Las facturas son el primer uso; otros documentos la reutilizarían.

### 3.4 Ajustes de la organización

| Ajuste | Valores | Por defecto |
|---|---|---|
| Prefijo de factura | Texto corto | `INV` |
| Cobro al facturar | `never`, `ask`, `always` | `ask` |

## 4. Estados

- **Guardados:** emitida (`issued`) y anulada (`voided`).
- **Calculados** del saldo de su cotización: emitida (sin pagos), parcial, pagada. Anulada gana sobre
  cualquiera.
- No hay tabla de estados: dos valores guardados y tres calculados no la justifican.

## 5. Reglas

| Caso | Regla |
|---|---|
| Emitir | Solo cotización aprobada, no archivada y sin factura activa |
| Copia fija | La factura no cambia si después cambian el cliente o los productos |
| Cancelar la cotización | No se puede mientras tenga una factura activa. Una cotización aprobada ya no se edita |
| Anular | Exige motivo y permiso propio. Libera la cotización para emitir otra; el número no se reutiliza |
| Número | Se toma con bloqueo en la misma transacción que crea la factura: sin duplicados ni saltos |
| Pagos | Se registran como hoy, en la cotización. Registrar un pago no emite factura |

## 6. Flujos

**Crear y facturar** (al crear la cotización), en una sola transacción:
1. La cotización nace aprobada, y se crea el evento si la organización tiene el módulo.
2. Se emite la factura con el método de pago elegido como instrucciones de cobro.
3. Según el ajuste: `never` no cobra; `always` registra además un pago por el total con ese método;
   `ask` muestra el interruptor «Registrar el cobro total ahora» (apagado por defecto).

**Generar factura** (desde el detalle de una cotización aprobada): emite la factura sin pedir método
ni cobrar; el cobro se registra aparte. Las instrucciones de cobro quedan vacías.

## 7. Permisos y módulo

- Recurso `invoice` con `create`, `read`, `void`.
- Superadmin y Admin: todas. Operator: `create` y `read`.
- El alcance «solo lo propio» sigue el de la cotización.
- Feature `invoicing`, de tipo módulo, requiere `quotes`; no requiere `events`. La plataforma la
  activa por organización y nace apagada.

## 8. API

- Módulo `invoices`: `list`, `getById`, `createFromQuote({quoteId})`, `void({id, reason})`.
- `invoices.createAndInvoice({data, paymentMethodId, collect})`: crea, aprueba, emite y, si
  corresponde, cobra, todo en una transacción. Con `never` o `always` el servidor ignora `collect` y
  aplica el ajuste. Vive en `invoices` porque su recurso es `invoice`, y con él el guard del módulo.
- `invoices.settings` y `invoices.updateSettings`: prefijo y cobro al facturar, con el recurso
  `invoice_settings` (`view`, `update`; Superadmin y Admin).
- El detalle de la cotización devuelve su factura activa, si existe.
- Todo id recibido se resuelve con lecturas de la organización.

## 9. Web

Todo se diseña primero para móvil. Textos en `es` y `en`.

- **Facturas** (menú, solo con el módulo): tarjetas en móvil y tabla en escritorio con número,
  cliente, cotización, fecha, total y estado. Filtros por estado, fecha y cliente.
- **Detalle de la factura:** número y estado; datos del cliente, líneas, totales e instrucciones de
  cobro; la sección de pagos de la cotización con «Registrar pago». Acciones: ver la cotización y
  anular con motivo.
- **Detalle de la cotización:** «Generar factura» si está aprobada y sin factura activa; si la tiene,
  una etiqueta con su número que enlaza a ella. Sin sección nueva de cobros y facturas.
- **Constructor:** «Crear y facturar» junto a guardar. Bottom sheet en móvil y modal en escritorio con
  el método de pago (solo activos) y, con `ask`, el interruptor. Sin métodos activos, el aviso que ya
  existe en pagos.
- **Ajustes → Facturación:** prefijo y cobro al facturar.

## 10. Errores

| Caso | Respuesta |
|---|---|
| Cotización no aprobada, archivada o ya facturada | Error propio |
| Cancelar una cotización con factura activa | Error propio |
| Anular sin motivo o una factura ya anulada | Validación / error propio |
| Factura o cotización de otra organización o fuera del alcance | No encontrado |
| Módulo apagado | `FEATURE_NOT_ENABLED` |

## 11. Pruebas

Dos emisiones simultáneas de una cotización dejan una; dos números simultáneos no se repiten ni se
saltan; la copia no cambia al editar cliente o productos; anular libera la cotización y no reutiliza
el número; cancelar con factura activa se rechaza; los tres modos del ajuste y el cobro total;
estado derivado con pagos parciales y totales; permisos y alcance «propio»; aislamiento entre
organizaciones; con y sin módulo de eventos; datos demo con los cuatro estados.

## 12. Despliegue

Portal multitenant: migración, despliegue y activación del módulo en las organizaciones que lo usen.
docgen no cambia hasta la entrega del PDF.
