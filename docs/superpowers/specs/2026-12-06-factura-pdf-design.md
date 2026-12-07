# PDF de la factura

Fecha: 2026-12-06. Rama: `multitenant` (continúa tras «Facturación»). Estado: borrador para revisión.

## 1. Intención

La factura ya guarda una copia fija de lo que se cobró y a quién. Este cambio la convierte en un PDF
con la plantilla `invoice` de docgen, por la misma vía que el PDF de la cotización. Es la tercera
entrega de documentos; la plantilla la implementa la sesión de docgen, el portal solo la consume.

## 2. Alcance

**Incluye**
- Generar y descargar el PDF de una factura vigente.
- Texto libre «Notas de la factura» por organización, impreso en el PDF.
- Guardar el PDF generado en la factura y poder regenerarlo.
- Botón «Descargar PDF» en el detalle de la factura.

**No incluye**
- Marca «Anulada», estado, pagado o saldo en el PDF: docgen no los imprime.
- Fecha de vencimiento, datos del evento, términos ni detalle por línea.
- Envío al cliente por correo.
- Cambios en docgen (los hace su sesión).

## 3. Contrato con docgen

Misma llamada que la cotización (`POST` al servicio con `X-Api-Key`), con `template: 'invoice'`.
Respuesta `{ url, key }`; el archivo queda en `tenant/<tenant_id>/invoices/<número>-<16 hex>.pdf`.

| Campo | Origen |
|---|---|
| `tenant_id`, `locale`, `currency` | Organización y su marca, como en la cotización |
| `brand`, `organization`, `footer` | Marca vigente al generar (helpers de `quotes.pdf.ts`) |
| `document_number` | `invoices.number` |
| `issue_date` | `invoices.issued_at` en la zona horaria del negocio |
| `client` | Copia de la factura: nombre, documento, dirección, teléfono, correo |
| `items` | Líneas `line` de la factura: `description` = nombre, `quantity`, `total` = importe |
| `summary.rows` | Subtotal de las líneas, descuento (negativo), impuestos por tasa y cargos `charge`; docgen imprime las filas tal cual y no suma nada. Máximo 10: el exceso se agrupa en «Otros» |
| `summary.total` | `invoices.total` |
| `payment_instructions` | `name` y `details` de la copia del método; vacío si no hay |
| `notes` | Ajuste «Notas de la factura»; vacío si no hay |

`type` del método, `status`, evento, depósito y términos no se envían: docgen los ignora.

Límites de docgen, que el portal respeta recortando por caracteres con `fit`: organización y cliente
120 por campo; footer 80 por línea; título 60; `payment_instructions.name` 60; `details` hasta 8
líneas de 320; `notes` 1000. Las claves del detalle del método se aplanan en líneas `Clave: valor`.
Los valores en blanco no se envían (docgen los rechaza).

## 4. Datos

| Cambio | Detalle |
|---|---|
| `invoices` | `pdf_url`, `pdf_key`, `pdf_generated_at`, los tres nulos |
| `app_settings` | `invoice_notes` (texto, nulo, máximo 1000) |

Una migración nueva; sin cambios en RLS (las tablas ya tienen aislamiento por organización).

## 5. Reglas

| Caso | Regla |
|---|---|
| Quién genera | Quien puede leer la factura; el alcance «propio» sigue el de la factura |
| Factura anulada | No se genera ni se descarga el PDF, aunque ya exista uno: el detalle no devuelve su URL |
| Reuso | Si la factura ya tiene PDF, se devuelve el guardado sin llamar a docgen |
| Regenerar | Fuerza uno nuevo (para tomar marca o notas nuevas); acción `invoice.regenerate_pdf`, Superadmin y Admin |
| Copia fija | El contenido sale de la copia de la factura. Marca y notas son las vigentes al generar |
| Fallo de docgen | La factura no cambia; error propio y se puede reintentar |
| Sin conexión abierta | Como en la cotización: lecturas y escritura en transacciones cortas, sin conexión mientras docgen trabaja |

## 6. API

- `invoices.generatePdf({id})`: guardado por `invoice.read`; devuelve la factura con su PDF.
- `invoices.regeneratePdf({id})`: igual, guardado por `invoice.regenerate_pdf`.
- `invoices.settings` / `invoices.updateSettings` incluyen `notes`.
- El detalle de la factura devuelve `pdfUrl` y `pdfGeneratedAt`, nulos si está anulada.
- Módulo apagado: `FEATURE_NOT_ENABLED`. Factura de otra organización o fuera del alcance: no encontrado.

## 7. Web

Mobile-first; textos en `es` y `en`.

- **Detalle de la factura:** «Descargar PDF» (genera si hace falta y abre el archivo) y, con permiso,
  «Regenerar PDF». Oculto si está anulada. Estado de carga y mensaje claro si docgen falla.
- **Ajustes → Facturación:** campo «Notas de la factura», con contador de 1000 caracteres.

## 8. Errores

| Caso | Respuesta |
|---|---|
| Factura anulada | `INVOICE_PDF_NOT_ALLOWED` |
| Docgen falla o no responde | `INVOICE_PDF_GENERATION_FAILED` (el detalle queda en el log) |
| Notas de más de 1000 caracteres | Validación |

## 9. Pruebas

El payload sale de la copia aunque el cliente o los productos cambien después; descuento, impuestos y
cargos suman el total; instrucciones y notas ausentes no viajan; recortes por caracteres en los
límites de docgen; reuso del PDF guardado; regenerar lo reemplaza; anulada rechaza generar y no expone
la URL; un fallo de docgen no toca la factura; permisos, alcance «propio» y aislamiento; módulo apagado.
Las pruebas del cliente de docgen usan una respuesta simulada.

## 10. Despliegue

Orden: docgen primero (QA, para probar con el staging del portal), luego el portal. Antes de que
docgen lo tenga, responde 400 «plantilla no soportada: invoice» y el portal muestra el error de
generación. Migración y activación como en «Facturación»; sin datos que migrar.
