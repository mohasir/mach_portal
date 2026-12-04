# Métodos de pago por organización

Fecha: 2026-12-04. Rama: `feat/metodos-de-pago` (sale de `multitenant`). Estado: aprobada.

## 1. Intención

Cada organización define sus métodos de pago con los datos para cobrar. Son las opciones al registrar
un pago de un evento y reemplazan la lista fija actual (`zelle`, `cash`, `card`, `check`,
`transfer`). La cotización y su PDF no llevan información de pago: el método se elige al facturar,
que se diseñará con el módulo de facturación.

## 2. Alcance

**Incluye**
- Catálogo de métodos de pago por organización, gestionado desde Catálogo.
- Registro y listado de pagos sobre el catálogo, con migración de los pagos existentes.

**No incluye**
- Selección de métodos en cotizaciones ni cambios en su PDF o en docgen.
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

### 3.3 Pagos de eventos

- `event_payments` gana `payment_method_id` (admite nulo), `method_name` y `method_type`, estos dos
  obligatorios. Se copian del método al registrar el pago, así el historial no cambia si se renombra.
- La columna `method`, el tipo enum `payment_method` y la columna sin uso `events.payment_method`
  desaparecen.

### 3.4 Migración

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

La migración los otorga a los roles de las organizaciones existentes: quien edita tasas de impuesto
administra el catálogo; quien crea cotizaciones o registra pagos lo lee. Las opciones para elegir un
método también las puede leer quien registra o consulta pagos.

## 5. API

- Módulo `paymentMethods`: `list`, `options`, `create`, `update`, `disable`, `enable`, `reorder`.
- Pagos: registrar recibe `paymentMethodId`. El listado filtra por método o, para pagos sin método
  asociado, por tipo.
- Todo id recibido se resuelve con lecturas de la organización.

## 6. Web

Todo se diseña primero para móvil.

- **Catálogo → Métodos de pago:** lista (nombre, tipo, dato principal, estado),
  tarjetas en móvil y tabla en escritorio. Alta y edición en una misma pantalla
  (`/admin/payment-methods/new` y `/[id]/edit`): primero el tipo (fijo al editar), luego sus
  campos. Orden configurable; es el de los selectores. Estado vacío con botón para crear.
- **Evento → Registrar pago:** selector de métodos activos. Sin métodos, aviso con enlace al
  catálogo; sin permiso para crearlos, indica que lo pida a un administrador.
- **Pagos:** la columna y el historial muestran `method_name`. El filtro ofrece los métodos de la
  organización, incluidos los desactivados, y los tipos.
- Textos en `es` y `en`.

## 7. Errores

| Caso | Respuesta |
|---|---|
| Nombre repetido | Error propio, mostrado en el formulario |
| Falta un campo obligatorio del tipo | Validación en web y API |
| Método inactivo, inexistente o de otra organización | La API lo rechaza |

## 8. Comportamiento visible

- Una organización nueva nace sin métodos. Para registrar un pago necesita al menos uno.
- Los datos demo de `db:fresh` incluyen métodos de ejemplo.

## 9. Pruebas

Aislamiento entre organizaciones; permisos por rol; validación por tipo; registro y filtro de pagos;
migración de pagos existentes.

## 10. Despliegue

Portal multitenant: migración y despliegue. docgen no cambia.
