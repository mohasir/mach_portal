# Métodos de pago por organización

Fecha: 2026-12-04. Rama: `feat/metodos-de-pago` (sale de `multitenant`). Estado: aprobada.

## 1. Intención

Cada organización define sus métodos de pago con los datos para cobrar. Sus clientes los ven en el
PDF de la cotización, y son las opciones al registrar un pago de un evento. Reemplazan la lista fija
actual (`zelle`, `cash`, `card`, `check`, `transfer`).

## 2. Alcance

**Incluye**
- Catálogo de métodos de pago por organización, gestionado desde Configuración.
- Selección de métodos en cada cotización.
- Bloque de métodos de pago en el PDF (portal y docgen).
- Registro y listado de pagos sobre el catálogo, con migración de los pagos existentes.

**No incluye**
- Imágenes QR, facturas, edición desde la consola de plataforma.
- Recargos según el método (siguen en cargos extra).
- Cambios en el portal de `main`.

La función está disponible para todas las organizaciones; no es un add-on.

## 3. Datos

### 3.1 `payment_methods`

| Dato | Regla |
|---|---|
| `type` | `bank`, `wallet`, `cash`, `card`, `check`. No cambia después de crear |
| `name` | Obligatorio, máx. 60, único por organización sin distinguir mayúsculas |
| `details` | JSON con los campos del tipo (3.2), máx. 120 cada uno |
| `notes` | Opcional, máx. 300 |
| `show_by_default` | Preseleccionado en cotizaciones nuevas |
| `is_active`, `sort_order` | Se desactiva, no se elimina |

Con `tenant_id`, RLS de aislamiento por organización y los timestamps habituales.

### 3.2 Campos por tipo

| Tipo | Campos (✱ obligatorio) |
|---|---|
| `bank` | banco ✱, titular ✱, número de cuenta ✱, tipo de cuenta, moneda, código interbancario (CCI, routing o SWIFT) |
| `wallet` | servicio ✱, titular ✱, teléfono o correo ✱ |
| `cash` | ninguno |
| `card` | enlace de pago |
| `check` | a nombre de ✱ |

Todos son texto libre, sin validar formato. Los esquemas Zod viven en `@repo/schemas`, como unión
discriminada por tipo, y la API los aplica; la base no valida el contenido de `details`.

### 3.3 Cotizaciones

`quote_payment_methods` (`tenant_id`, `quote_id`, `payment_method_id`) guarda la selección. Máximo
**6** por cotización. La cotización no copia los datos del método: el PDF usa los vigentes al
generarse. Los PDF ya generados no cambian.

### 3.4 Pagos de eventos

- `event_payments` gana `payment_method_id` (admite nulo), `method_name` y `method_type`, estos dos
  obligatorios. Se copian del método al registrar el pago, así el historial no cambia si se renombra.
- La columna `method`, el tipo enum `payment_method` y la columna sin uso `events.payment_method`
  desaparecen.

### 3.5 Migración

Los pagos existentes conservan su método sin crear entradas en el catálogo
(`payment_method_id` nulo):

| Antes | `method_name` | `method_type` |
|---|---|---|
| `zelle` | Zelle | `wallet` |
| `cash` | Efectivo | `cash` |
| `card` | Tarjeta | `card` |
| `check` | Cheque | `check` |
| `transfer` | Transferencia | `bank` |

Cambio de esquema por migración (`db:generate`, revisión del SQL, `db:migrate`). La conversión de
datos ocurre antes de eliminar la columna anterior.

## 4. Permisos

Recurso nuevo `payment_method` con `create`, `read`, `update`, `disable`, `enable`.

| Rol base | Permisos |
|---|---|
| Superadmin | Todos (rol dueño) |
| Admin | `create`, `read`, `update`, `disable` |
| Operator | `read` |

La migración los otorga a los roles Admin y Operator de las organizaciones existentes. Las opciones
para elegir un método también las puede leer quien crea o edita cotizaciones o registra pagos.

## 5. API

- Módulo `paymentMethods`: `list`, `options`, `create`, `update`, `disable`, `enable`, `reorder`.
- Cotizaciones: `create` y `update` reciben los ids elegidos; el detalle los devuelve.
- Pagos: registrar recibe `paymentMethodId`. El listado filtra por método o, para pagos sin método
  asociado, por tipo.
- Todo id recibido se resuelve con lecturas de la organización.

## 6. Web

Todo se diseña primero para móvil.

- **Configuración → Métodos de pago:** lista (nombre, tipo, dato principal, por defecto, estado),
  tarjetas en móvil y tabla en escritorio. Alta y edición en modal: primero el tipo, luego sus
  campos. Orden configurable; es el del PDF y los selectores. Estado vacío con botón para crear.
- **Cotización:** bloque con casillas de los métodos activos, con los marcados por defecto
  preseleccionados; puede quedar vacío. El detalle muestra los elegidos. Un método desactivado que ya
  estaba elegido aparece como inactivo, se puede quitar y no se puede volver a agregar. Cambiar la
  selección sigue las reglas de edición de la cotización y regenera el PDF como cualquier otra
  edición.
- **Evento → Registrar pago:** selector de métodos activos. Sin métodos, aviso con enlace a
  Configuración; sin permiso para crearlos, indica que lo pida a un administrador.
- **Pagos:** la columna y el historial muestran `method_name`. El filtro ofrece los métodos de la
  organización, incluidos los desactivados, y los tipos.
- Textos en `es` y `en`.

## 7. PDF y docgen

El portal agrega al pedido de la plantilla `quote`:

```json
"payment_methods": [
  { "name": "BCP soles",
    "details": ["Banco: BCP", "Titular: ACME SAC", "Cuenta: 123-456", "CCI: 002-123"] }
]
```

- Solo los métodos activos elegidos en la cotización, con sus datos vigentes y en el orden
  configurado.
- El portal arma las líneas en el idioma de la marca, omite los campos vacíos y pone las notas como
  última línea. El contenido escrito por la organización no se traduce.
- Sin métodos, el campo no se envía y el PDF queda como hoy.

**Contrato para docgen**

| Campo | Límite |
|---|---|
| `payment_methods` | Opcional, máx. 6 |
| `name` | Obligatorio, máx. 60 |
| `details` | Opcional, máx. 8 líneas de 320 caracteres |

docgen valida los límites y dibuja el bloque bajo "Métodos de pago" (`es`) o "Payment methods"
(`en`). La ubicación en la página se define en su spec.

## 8. Errores

| Caso | Respuesta |
|---|---|
| Nombre repetido | Error propio, mostrado en el formulario |
| Falta un campo obligatorio del tipo | Validación en web y API |
| Método inactivo, inexistente o de otra organización | La API lo rechaza |
| Más de 6 métodos en una cotización | La web lo impide y la API lo rechaza |

## 9. Comportamiento visible

- Una organización nueva nace sin métodos. Puede cotizar sin ellos, pero para registrar un pago
  necesita al menos uno.
- Los datos demo de `db:fresh` incluyen métodos de ejemplo.

## 10. Pruebas

Aislamiento entre organizaciones; permisos por rol; validación por tipo; límite y selección en
cotizaciones; armado del PDF en `es` y `en`, con y sin métodos; registro y filtro de pagos; migración
de pagos existentes.

## 11. Despliegue

1. docgen, con soporte para `payment_methods`. Si el portal saliera antes, los PDF no mostrarían el
   bloque.
2. Portal multitenant: migración y despliegue.
