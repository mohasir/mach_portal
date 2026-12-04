# Marca por organización en el PDF de cotización

Fecha: 2026-12-03. Rama: `multitenant`. Estado: aprobada.

## 1. Intención

La cotización de cada organización debe salir con su logo, colores, datos y pie. Hoy el
portal envía siempre `mach_quote` y docgen aplica la marca de Mach.

Es la primera de tres entregas. Las siguientes son los datos fiscales del cliente y el módulo de
facturación, cada una con su spec.

## 2. Alcance

**Incluye**
- Tabla `tenant_branding`, escrita solo por la plataforma.
- Pestaña **Marca** en el detalle de organización de la consola, con subida de logo.
- Envío del PDF con la plantilla `quote` de docgen.
- Localización (`es` / `en`) de los textos que la API pone en el PDF.
- Timeout en la llamada a docgen.

**No incluye**
- Facturas, método de pago, firma y datos fiscales.
- Edición de la marca por usuarios de la organización.
- Elección de tipografía: el documento usa la de docgen.
- Regeneración masiva de PDFs ya emitidos, ni vista previa.
- Cambios en el portal de `main`.

## 3. Dependencia: contrato de docgen

El contrato está en el repo `docgen`,
`docs/superpowers/specs/2026-12-03-fase2-marca-por-org-design.md`, ya aprobado.

## 4. Datos

Tabla `tenant_branding`, una fila por organización. Una fila ausente o una columna nula significan
"usar el valor por defecto".

| Columna | Regla |
|---|---|
| `tenant_id` | PK, referencia a `organization` |
| `logo_url`, `logo_key` | Ambas o ninguna |
| `color_primary`, `color_on_primary`, `color_table_row_band`, `color_muted_text` | `#RRGGBB` |
| `title` | Título del documento, máx. 60 |
| `display_name` | Máx. 120; por defecto, el nombre de la organización |
| `legal_name`, `tax_id`, `address`, `email`, `phone`, `social` | Máx. 120 cada uno |
| `footer_title`, `footer_subtitle` | Máx. 80 cada uno |
| `footer_contact` | Hasta 6 textos de 120, en orden |
| `locale` | `es` o `en`; por defecto `es` |
| `updated_at` | |

- RLS con `tenantReadPolicy`; la tabla entra en `PLATFORM_MANAGED_TABLES`.
- Cambio de esquema por migración (`db:generate`, revisión del SQL, `db:migrate`).
- Los límites y enumeraciones viven en `@repo/schemas`.

## 5. API de consola

- Router `console.branding` con `platformProcedure`: leer y guardar la marca de una organización.
- Subida y borrado del logo por una ruta Express. Hoy solo existe `guardTenantSession`, así que hace
  falta un guard de plataforma con las mismas condiciones que `platformProcedure`.
- Logo: PNG, JPEG o WebP según el contenido real, hasta 2 MB, con el límite de píxeles antes de
  decodificar. Se guarda como PNG conservando la transparencia, en
  `tenant/{tenantId}/brand/{uuid}.png`. Cada cambio genera una URL nueva y borra el archivo anterior.
- Cada escritura registra auditoría en la misma transacción: `branding.set`, `branding.logo.set`,
  `branding.logo.remove`.

## 6. Web

- Dos pestañas en `OrganizationDetailPage`, diseñadas primero para móvil: **Marca** (logo y datos de
  la organización) y **Documento** (idioma, título, colores y pie). Ambas guardan en la misma fila.
- Los colores usan `ColorPicker`, cada uno con opción de volver al valor por defecto.
- Textos en `es` y `en`.

## 7. Envío del PDF

`QuotePdfGenerator` lee la marca, el nombre de la organización y la moneda en la misma transacción de
tenant en la que arma el resto del documento.

| Campo | Valor |
|---|---|
| `template` | `quote` |
| `tenant_id` | Organización de la sesión |
| `brand` | `logo_url`, `colors`, `title`; se omite lo no configurado |
| `organization` | `name` (nombre visible o el de la organización, recortado a 120) y lo configurado de `legal_name`, `tax_id`, `address`, `email`, `phone`, `social`. Con logo, docgen no imprime `name` |
| `footer` | `title`, `subtitle`, `contact`; sin ninguno no se envía y el PDF sale sin pie |
| `client` | `name`, `address`, `phone` y `email` de la ficha del cliente, recortados a 120; se omite lo vacío. Reemplaza a `client_name`. `document_number` llega con los datos fiscales |
| `locale` | El de la marca; `es` si no hay |
| `currency` | `app_settings.currency` |
| `issue_date` | Fecha de creación de la cotización en la zona horaria del negocio, la misma que usa `todayInBusinessTimezone` |
| `totals.total` | Total de la cotización, en decimal |

El resto de los campos conserva su forma actual. `mach_quote` desaparece de los tipos del portal
multitenant.

Textos que genera la API:

| `en` | `es` |
|---|---|
| `Discount` | `Descuento` |
| `Tax`, `Tax (x%)` | `Impuesto`, `Impuesto (x%)` |
| `(Included)` | `(Incluido)` |
| `(Choose any N)` | `(Elige hasta N)` |

El contenido escrito por la organización (productos, cargos, términos, notas) no se traduce.

## 8. Errores

- La llamada a docgen tiene un timeout de 30 s.
- Un fallo se trata como hoy: en segundo plano queda en el log y la cotización se guarda; en la
  generación pedida por el usuario responde `PDF_GENERATION_FAILED`.
- Un logo inaccesible hace fallar la generación; docgen no emite el PDF sin él.
- La subida de un logo inválido o demasiado grande responde con un código de error propio, traducido
  en la web.

## 9. Comportamiento visible

- Una organización sin marca obtiene el diseño neutro de docgen con su nombre.
- Un cambio de marca aplica a los PDFs generados o regenerados después.
- docgen crea un archivo nuevo en cada generación; los anteriores se acumulan en R2.
- El logo y los PDFs son accesibles para quien tenga el enlace.

## 10. Pruebas

- Aislamiento: una organización no lee la marca de otra; el rol de la app no puede escribirla.
- Consola: solo un administrador de plataforma lee, guarda y sube; cada escritura deja auditoría.
- Logo: formato falso, tamaño y píxeles excedidos; reemplazo y borrado.
- Envío: sin marca, con marca completa y parcial, en `es` y `en`; `issue_date` estable al regenerar.
- Las pruebas actuales del PDF se actualizan a `quote`.

## 11. Despliegue

1. docgen en QA, con el host público de R2 del staging multitenant en `ASSET_HOSTS`. Sin ese valor
   rechaza cualquier logo.
2. Portal multitenant en staging: migración y despliegue.
3. Producción, en el mismo orden.
