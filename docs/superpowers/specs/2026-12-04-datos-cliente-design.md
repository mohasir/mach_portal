# Datos del cliente: tipo, documento y datos personales

Fecha: 2026-12-04. Rama: `feat/datos-fiscales-cliente` (sale de `feat/metodos-de-pago`). Estado:
aprobada.

## 1. Intención

La ficha del cliente debe guardar sus datos personales y, en las organizaciones que lo usen, sus
datos fiscales: si es persona natural o jurídica y su documento. Es la entrega previa a la
facturación, que copiará estos datos.

## 2. Alcance

**Incluye**
- Datos personales nuevos en el cliente, para todas las organizaciones.
- Add-on **Datos fiscales de clientes** (`clientTaxData`): tipo de cliente y documento.
- Nombre completo del cliente en todo el portal y en el PDF.
- Número de documento en el PDF de cotización.

**No incluye**
- Validar formato o duplicados de documentos, ni reglas por país.
- Filtrar clientes por tipo, género u otro campo nuevo.
- Facturación.
- Cambios en docgen o en el portal de `main`.

El add-on lo activa la plataforma por organización, nace apagado en todas y no depende de otras
funciones. Los permisos de clientes no cambian.

## 3. Datos

| Campo | Disponible | Natural | Jurídico | Regla |
|---|---|---|---|---|
| Nombre | Todas | ✓ (Nombre) | ✓ (Razón social) | **Obligatorio**, máx. 120 |
| Apellido | Todas | ✓ | — | Máx. 120 |
| Correo, teléfono, dirección, notas | Todas | ✓ | ✓ | Como hoy |
| Tipo de teléfono | Todas | ✓ | ✓ | móvil, casa, trabajo |
| Fecha de nacimiento | Todas | ✓ | — | No puede ser futura |
| Género | Todas | ✓ | — | femenino, masculino, otro |
| Tipo de cliente | Add-on | ✓ | ✓ | `natural` o `legal`. Natural por defecto |
| Tipo de documento | Add-on | cédula, pasaporte | registro fiscal | |
| Número de documento | Add-on | ✓ | ✓ | Texto libre, máx. 40 |

Todo es opcional salvo el nombre (el tipo de cliente siempre tiene valor).

### 3.1 Tipo de cliente fijo

El tipo se elige al crear el cliente y **no se puede cambiar**.

La migración deja a **todos los clientes existentes como naturales**, sin posibilidad de cambiarlos.
Decisión tomada sabiendo que un cliente existente que sea una empresa queda como natural; para
registrarlo como jurídico hay que crear uno nuevo, y su historial permanece en el anterior.

### 3.2 Nombre completo

En un cliente natural es el nombre más el apellido; en uno jurídico, la razón social. Los clientes
existentes conservan en el nombre lo que ya tenían.

### 3.3 Con el add-on apagado

- Todo cliente se crea como natural y, por 3.1, así se queda aunque el add-on se active después.
- Los datos fiscales ya guardados se conservan: no se muestran ni se editan, y vuelven al reactivar.
- Un cliente jurídico sigue mostrando su razón social y el resto de sus datos se edita.
- El PDF no lleva número de documento y la búsqueda no lo considera.

## 4. API

- Crear recibe el tipo de cliente. Actualizar no lo cambia: un valor distinto del guardado se
  rechaza.
- Los campos que no corresponden al tipo se rechazan, igual que un tipo de documento ajeno a él.
- Sin el add-on, crear un cliente jurídico o escribir tipo o número de documento responde
  `FEATURE_NOT_ENABLED`, también al crear el cliente desde una cotización. Las lecturas no se
  bloquean.
- Cotizaciones, eventos, pagos y tablero devuelven el nombre completo como nombre del cliente. La
  ficha y la lista de clientes devuelven además nombre y apellido por separado.
- La búsqueda de clientes encuentra por nombre completo, correo, teléfono y, con el add-on, número
  de documento. El orden por nombre usa el nombre completo.

## 5. Web

Todo se diseña primero para móvil. Textos en `es` y `en`.

- **Pantallas:** crear (`/admin/clients/new`) y editar (`/admin/clients/[id]/edit`) usan la misma
  pantalla, sin modal. Al guardar se abre el detalle del cliente.
- **Formulario:** datos personales para todas las organizaciones. Con el add-on, el tipo de cliente
  arriba; según el tipo aparecen sus campos y la etiqueta del nombre. Al editar, el tipo se muestra
  bloqueado.
- **Alta rápida desde la cotización:** nombre, apellido, teléfono y correo. Con el add-on pide
  primero el tipo de cliente; un jurídico pide razón social y no apellido. El resto se completa en
  la ficha.
- **Detalle del cliente:** muestra los datos cargados; los fiscales solo con el add-on.
- **Listas:** muestran el nombre completo.

## 6. PDF de cotización

`client.name` lleva el nombre completo y, con el add-on, `client.document_number` el número de
documento, si lo hay. docgen ya lo admite y lo imprime junto al nombre. Los PDF ya emitidos no se
regeneran.

## 7. Errores

| Caso | Respuesta |
|---|---|
| Falta el nombre | Validación en web y API |
| Intento de cambiar el tipo | La API lo rechaza con error propio |
| Campo o documento ajeno al tipo | La API lo rechaza |
| Fecha de nacimiento futura | Validación en web y API |
| Datos fiscales sin el add-on | `FEATURE_NOT_ENABLED` |

## 8. Pruebas

Reglas por tipo; tipo inmutable; add-on activo y apagado; aislamiento entre organizaciones; migración de los clientes
existentes; nombre completo en listas, búsqueda y orden; datos enviados al PDF.

## 9. Despliegue

Portal multitenant: migración, despliegue y activación del add-on en las organizaciones que lo usen.
Los datos demo lo tienen activo e incluyen clientes de ambos tipos.
