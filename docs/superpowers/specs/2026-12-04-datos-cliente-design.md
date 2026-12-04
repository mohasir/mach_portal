# Datos del cliente: tipo, documento y datos personales

Fecha: 2026-12-04. Rama: `feat/datos-fiscales-cliente` (sale de `feat/metodos-de-pago`). Estado:
aprobada.

## 1. Intención

La ficha del cliente debe distinguir personas naturales y jurídicas y guardar su documento y sus
datos personales. Es la entrega previa a la facturación, que copiará estos datos, y permite que la
cotización muestre el número de documento.

## 2. Alcance

**Incluye**
- Campos nuevos en el cliente, en la API, el formulario y el detalle.
- Nombre completo del cliente en todo el portal y en el PDF.
- Número de documento en el PDF de cotización.

**No incluye**
- Validar formato o duplicados de documentos, ni reglas por país.
- Filtrar clientes por tipo, género u otro campo nuevo.
- Facturación.
- Cambios en docgen o en el portal de `main`.

Está disponible para todas las organizaciones; no es un add-on. Los permisos de clientes no cambian.

## 3. Datos

| Campo | Natural | Jurídico | Regla |
|---|---|---|---|
| Tipo de cliente | ✓ | ✓ | `natural` o `legal`. Natural por defecto al crear |
| Nombre | ✓ (Nombre) | ✓ (Razón social) | **Obligatorio**, máx. 120 |
| Apellido | ✓ | — | Máx. 120 |
| Tipo de documento | cédula, pasaporte | registro fiscal | |
| Número de documento | ✓ | ✓ | Texto libre, máx. 40 |
| Fecha de nacimiento | ✓ | — | No puede ser futura |
| Género | ✓ | — | femenino, masculino, otro |
| Tipo de teléfono | ✓ | ✓ | móvil, casa, trabajo |
| Correo, teléfono, dirección, notas | ✓ | ✓ | Como hoy |

Todo es opcional salvo el nombre (el tipo de cliente siempre tiene valor).

### 3.1 Tipo de cliente fijo

El tipo se elige al crear el cliente y **no se puede cambiar**.

La migración deja a **todos los clientes existentes como naturales**, sin posibilidad de cambiarlos.
Decisión tomada sabiendo que un cliente existente que sea una empresa queda como natural; para
registrarlo como jurídico hay que crear uno nuevo, y su historial permanece en el anterior.

### 3.2 Nombre completo

En un cliente natural es el nombre más el apellido; en uno jurídico, la razón social. Los clientes
existentes conservan en el nombre lo que ya tenían.

## 4. API

- Crear recibe el tipo de cliente. Actualizar no lo cambia: un valor distinto del guardado se
  rechaza.
- Los campos que no corresponden al tipo se rechazan, igual que un tipo de documento ajeno a él.
- Donde hoy se devuelve el nombre del cliente (clientes, cotizaciones, eventos, pagos, tablero) se
  devuelve el nombre completo. La ficha además devuelve nombre y apellido por separado.
- La búsqueda de clientes encuentra por nombre completo, correo, teléfono y número de documento. El
  orden por nombre usa el nombre completo.

## 5. Web

Todo se diseña primero para móvil. Textos en `es` y `en`.

- **Formulario:** el tipo de cliente arriba; según el tipo aparecen sus campos y la etiqueta del
  nombre. Al editar, el tipo se muestra bloqueado.
- **Detalle del cliente:** muestra los datos cargados.
- **Listas:** muestran el nombre completo.

## 6. PDF de cotización

`client.name` lleva el nombre completo y `client.document_number` el número de documento, si lo hay.
docgen ya lo admite y lo imprime junto al nombre. Los PDF ya emitidos no se regeneran.

## 7. Errores

| Caso | Respuesta |
|---|---|
| Falta el nombre | Validación en web y API |
| Intento de cambiar el tipo | La API lo rechaza con error propio |
| Campo o documento ajeno al tipo | La API lo rechaza |
| Fecha de nacimiento futura | Validación en web y API |

## 8. Pruebas

Reglas por tipo; tipo inmutable; aislamiento entre organizaciones; migración de los clientes
existentes; nombre completo en listas, búsqueda y orden; datos enviados al PDF.

## 9. Despliegue

Portal multitenant: migración y despliegue. Los datos demo incluyen clientes de ambos tipos.
