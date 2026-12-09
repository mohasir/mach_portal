# Servicios recurrentes: período por línea de cotización

Fecha: 2026-12-09. Rama: `mejoras`. Estado: propuesta, pendiente de revisión.

## 1. Intención

Algunos clientes contratan servicios que se repiten (por ejemplo, manejo de redes sociales) y sus
documentos deben decir a qué período corresponde cada servicio: "Redes sociales — Marzo 2027".
Hoy no hay dónde registrarlo. No todas las organizaciones ni todos los productos lo necesitan, así
que se activa como add-on y solo aplica a los productos marcados como recurrentes.

Éxito: al armar una cotización, una línea de un producto recurrente trae el período en curso por
defecto, se puede cambiar, y ese período aparece en el preview, el PDF de la cotización y la
factura.

## 2. Alcance

**Incluye**
- Add-on `recurringServices`, activable por organización desde la consola de plataforma.
- Campo de periodicidad en el producto: puntual (sin valor), semanal, quincenal, mensual,
  trimestral o anual.
- Período por línea de cotización, con valor por defecto y selector.
- El período en el builder, el preview, el PDF de la cotización, la factura y su PDF.

**No incluye**
- Generar cotizaciones o facturas de forma automática cada período.
- Rangos de varios períodos en una línea (por ejemplo, enero a marzo).
- Reportes o filtros por período.
- Atajo para aplicar un mismo período a todas las líneas.
- Cambios en el contrato con el servicio de PDF.

## 3. Comportamiento

- Un producto es **recurrente** cuando tiene periodicidad; sin ella es puntual, como hoy.
- Precio, cantidad y unidad de medida no cambian ni se vinculan a la periodicidad. El precio de
  la línea sigue siendo editable como ahora.
- Con el add-on activo, al agregar al builder un producto recurrente la línea nace con el período
  que contiene la fecha de hoy: el mes actual para uno mensual, la quincena actual para uno
  quincenal, y así.
- La línea muestra su período y permite cambiarlo con un selector acorde a la periodicidad:

| Periodicidad | Selector | Inicio guardado |
|---|---|---|
| Semanal | Semana | lunes de esa semana |
| Quincenal | Mes y mitad (1.ª o 2.ª quincena) | día 1 o día 16 |
| Mensual | Mes y año | día 1 |
| Trimestral | Trimestre y año | 1 de enero, abril, julio u octubre |
| Anual | Año | 1 de enero |

- Etiquetas, según el idioma: "Marzo 2027", "1.ª quincena de marzo 2027", "T1 2027", "2027",
  "Semana del 1 de marzo de 2027". Es una sola función compartida por la web y la API, con tablas
  de nombres de mes en es y en, para que el preview, el PDF y la factura digan lo mismo.
- Las líneas de productos puntuales no muestran ni guardan período.
- **Add-on apagado:** el formulario de producto no ofrece periodicidad y la API rechaza
  escribirla. Lo ya guardado se conserva: los productos mantienen su periodicidad y las líneas ya
  cotizadas mantienen su período y lo siguen imprimiendo. Las líneas nuevas no lo reciben. Es la
  misma regla que ya siguen los cargos adicionales.
- **Producto que deja de ser recurrente:** las líneas ya cotizadas conservan el período que
  tenían, porque guardan su propia copia del tipo.

## 4. Modelo de datos

Una migración nueva (`db:generate`, revisar el SQL, `db:migrate`).

- `products.billing_period` — texto, nulo. Valores: `week`, `biweekly`, `month`, `quarter`,
  `year`. Restricción `CHECK` con esa lista. La lista vive en `@repo/schemas` y la del esquema de
  Drizzle se mantiene igual con una prueba, como ya se hace con las dimensiones de unidades.
- `quote_lines.period_type` (texto, nulo) y `quote_lines.period_start` (fecha, nula).
  `period_type` es la copia de la periodicidad del producto al cotizar, igual que `uom_id` y
  `tax_rate` se congelan en la línea. `CHECK`: ambos nulos o ambos con valor.
- `invoice_lines.period_type` y `invoice_lines.period_start`, copiados de la línea de la
  cotización al emitir la factura, para que la factura siga siendo una copia congelada.
- Feature `recurringServices` en el registro de `@repo/guards`: `kind: 'addon'`, `requires: []`,
  con su nombre en `common.json` (es: "Servicios recurrentes", en: "Recurring services").

## 5. API

- `createProductSchema` / `updateProductSchema`: `billingPeriod` opcional y nulable. Omitido
  conserva el valor guardado al actualizar; `null` lo borra. Escribirlo sin el add-on activo se
  rechaza, igual que `uomId` sin `unitsOfMeasure`.
- `quoteLineInputSchema`: `periodStart` opcional (`YYYY-MM-DD`). El cliente nunca envía el tipo:
  la API lo toma del producto.
- Reglas de la API al crear o actualizar cotizaciones:
  - Línea nueva de un producto recurrente con el add-on activo: `periodStart` es obligatorio y
    debe ser un inicio válido para esa periodicidad (la tabla de arriba). Si no lo es, se rechaza.
  - Línea de un producto puntual: no puede traer `periodStart`.
  - Línea que se conserva sin cambios en una actualización: queda congelada con su período; solo
    se valida si el cliente la modifica. Se aplica el mismo criterio que hoy usa la API para el
    impuesto y la unidad de las líneas que no cambian.
  - Sin el add-on activo, las líneas nuevas no reciben período.
- La fecha de "hoy" para el valor por defecto la calcula el cliente con su día local, como ya se
  hace con `paidAt` en crear y facturar. La API no asume zona horaria.
- `createAndInvoice` y la emisión de factura copian `periodType` y `periodStart` a
  `invoice_lines`. Nada más cambia en esos flujos.
- Los recursos de cotización y de factura exponen `periodType` y `periodStart` por línea.
- Códigos de error nuevos en `ErrorCodes` para período faltante o inválido, con su traducción.

## 6. Interfaz

- **Producto** ([features/catalog](../../../apps/web/src/features/catalog)): selector
  "Periodicidad" (Puntual, Semanal, Quincenal, Mensual, Trimestral, Anual), visible solo con el
  add-on activo. Se ve en el detalle del producto.
- **Builder** ([features/quotes](../../../apps/web/src/features/quotes)): las líneas de productos
  recurrentes muestran una etiqueta con el período y, al tocarla, abren el selector. En móvil el
  selector es un bottom sheet (`WrapperDialog`); en desktop, un popover o modal. Se usan los
  componentes de fecha del proyecto (`WrapperDatePicker`) y los helpers de fecha con `dayjs`.
  Mobile-first. Sin `<button>` nativos: botones de AntD.
- **Estado del builder:** `LineDraft` gana `periodStart` y `periodType`. El valor por defecto se
  fija al agregar la línea. Quedan incluidos en el caché del borrador en curso.
- **Preview y detalle de cotización:** el período se muestra bajo el nombre de la línea.
- **PDF de la cotización:** el período va en la descripción de la línea ("Redes sociales — Marzo
  2027"). `description` ya es un campo de texto del contrato con el servicio de PDF, así que el
  contrato no cambia.
- **Factura y su PDF:** mismo criterio, tomado de `invoice_lines`.
- Textos nuevos en es y en (`catalog`, `quotes`, `invoices`, `common`).

## 7. Pruebas

- Unitarias (`@repo/schemas`): inicio válido por periodicidad, período que contiene una fecha,
  etiquetas en es y en, y la lista de periodicidades igual a la del esquema.
- Unitarias (web): valor por defecto al agregar una línea recurrente y puntual, y el caché del
  borrador con períodos.
- Integración (API, con `TEST_DATABASE_URL`):
  - Escribir `billingPeriod` exige el add-on.
  - Línea recurrente exige `periodStart` válido; línea puntual lo rechaza.
  - El período queda congelado aunque el producto cambie o deje de ser recurrente.
  - Crear y facturar y la emisión copian el período a `invoice_lines`.
  - Aislamiento entre organizaciones, como en el resto de los módulos.

## 8. Riesgos

- **Líneas conservadas en una actualización:** hay que respetar con cuidado qué se considera
  "sin cambios" para no re-validar ni borrar el período de una línea antigua. Se resuelve en el
  plan con el código actual de `quotes.service.ts`.
- **Etiquetas duplicadas:** una sola función compartida evita que la web y el PDF difieran.
- **Producto con add-on apagado:** una organización que apague el add-on sigue viendo períodos en
  documentos ya emitidos. Es deliberado, para no alterar lo que ya se envió al cliente.
