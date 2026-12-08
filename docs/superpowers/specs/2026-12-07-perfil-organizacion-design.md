# Perfil de la organización: marca y documento en Configuración

Fecha: 2026-12-07. Rama: `multitenant`. Estado: implementada.

## 1. Intención

Hoy solo un administrador de plataforma puede configurar la marca de una organización, desde la
consola. El superadmin de cada organización debe poder hacerlo desde su propio panel.

## 2. Alcance

**Incluye**
- Secciones **Marca** y **Documento** en Configuración, con subida y borrado del logo.
- Permiso nuevo para verlas y editarlas.
- La organización puede escribir su propia fila de `tenant_branding`.

**No incluye**
- Tipo de catálogo (productos o servicios) ni módulos activos: siguen siendo de la plataforma.
- Nombre y slug de la organización.
- Historial de los cambios hechos por la organización.
- Cambios en lo que imprime el PDF o en el contrato con docgen.

Esta spec reemplaza dos puntos de `2026-12-03-marca-por-org-design.md`: la tabla deja de ser
escrita solo por la plataforma y la organización puede editar su marca.

## 3. Comportamiento

| Sección | Campos |
|---|---|
| Marca | Logo, nombre visible, razón social, ID fiscal, dirección, email, teléfono, redes |
| Documento | Idioma, título, colores y pie |

- Son los mismos campos, límites y validaciones de la consola, y escriben la misma fila. Gana el
  último guardado.
- Cada sección guarda solo sus campos y conserva los de la otra.
- El teléfono arranca en el país donde opera la organización.
- Con permiso de ver pero no de editar, los formularios salen deshabilitados y sin botón de guardar.
- Un cambio aplica a los PDFs generados o regenerados después.
- La consola se comporta igual que hoy.

## 4. Permisos

- Recurso nuevo `organization_profile`, acciones ver y editar.
- El rol dueño (superadmin) lo tiene por ser dueño. Las plantillas de los demás roles no lo incluyen
  y no hay migración de permisos; el superadmin puede asignarlo desde Permisos.
- No depende de ningún módulo: la marca sale en cotizaciones y facturas.
- Un administrador de plataforma que entra a la organización puede editar; ese acceso queda en
  `platform_access_log`, como cualquier otro.

## 5. Datos

- `tenant_branding` cambia su política de solo lectura por la de aislamiento por organización
  (`tenantIsolationPolicy`) y sale de `PLATFORM_MANAGED_TABLES`.
- Migración con `db:generate`, revisión del SQL (incluido `FORCE ROW LEVEL SECURITY`) y
  `db:migrate`. No cambian columnas.

Se descartó escribir desde las peticiones de la organización con el rol de plataforma: evita la
migración, pero deja esas escrituras sin aislamiento de la base de datos.

## 6. API

- Módulo de la organización con lectura (marca y país de operación) y guardado, protegidos por el
  permiso nuevo. El `tenant_id` sale siempre de la sesión, nunca del input.
- Subida y borrado del logo por una ruta Express con `guardTenantSession`. Mismas reglas de formato,
  tamaño y píxeles; misma clave `tenant/{tenantId}/brand/{uuid}.png`; el archivo anterior se borra.
- La lógica de guardado y de logo se comparte con la consola, que además sigue registrando su
  auditoría.

## 7. Web

- Grupo **Organización** en Configuración, en escritorio y móvil.
- Los formularios de marca pasan a un lugar común que usan la consola y Configuración; cada una les
  entrega cómo leer, guardar y subir el logo.
- Textos en `es` y `en`.

## 8. Errores

Los mismos códigos de logo inválido o demasiado grande que en la consola. Sin permiso, la API
responde `FORBIDDEN`.

## 9. Pruebas

- Aislamiento: con el rol de la app, una organización no lee ni escribe la marca de otra.
- Sin permiso no se puede leer, guardar ni subir; el superadmin sí.
- Guardar Marca no borra Documento, ni al revés.
- Logo: formato falso, tamaño excedido, reemplazo y borrado por la ruta de la organización.
- Las pruebas de la consola siguen pasando; la que exige que la app no pueda escribir la tabla pasa
  a exigir que solo escriba la suya.

## 10. Despliegue

Migración y despliegue juntos: sin la migración, guardar desde la organización falla.
