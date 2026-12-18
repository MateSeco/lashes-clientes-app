# Lashes by Ine · Registro de clientas

App web instalable (PWA) para llevar el registro de clientas. Está pensada para tablet.

- **Los datos viven en una Google Sheet** en el Drive de la administradora. No hay servidor ni base de datos propia.
- **Cada persona entra con su cuenta de Google.** Los permisos de Drive deciden quién puede escribir:
  - **Admin**: dueña de la hoja o con permiso de Editor. Ve, crea, edita y desactiva fichas, y carga los servicios de cada una (los servicios sí se pueden eliminar).
  - **Lectora**: la hoja se le comparte como Lector. Solo ve y busca.
- **Cada clienta tiene su ficha y sus servicios.** La ficha guarda los datos generales (nombre, celular, Instagram, fecha de nacimiento, datos importantes). Los servicios realizados (Lifting, Laminado, Perfilado, Alisado, Micropigmentación) se cargan desde la ficha, y una clienta puede tener muchos. Ver la sección 8.
- **Los campos son configurables desde la propia hoja**, en la pestaña `_campos`. La lista, la ficha, el formulario, el buscador y los filtros se arman solos a partir de esa definición.

---

## 1. Correr la app en tu computadora

La app siempre trabaja contra la hoja real de Google Sheets: no hay modo demo. Antes de correrla hay que copiar `.env.example` a `.env.local` y completar `VITE_GOOGLE_CLIENT_ID` y `VITE_SPREADSHEET_ID` (se obtienen en la sección 2). Sin esos dos valores la app muestra un aviso de que falta configurarla.

> **Cuidado: `npm run dev` escribe en la hoja real.** Para probar cambios sin riesgo, hacé una copia de la hoja (Archivo → Hacer una copia) y poné el ID de la copia en `.env.local`. La copia conserva la pestaña `_usuarios`, así que tu cuenta sigue siendo admin.

```bash
npm install
```

```bash
npm run dev
```

Abrir http://localhost:5173 (desde la tablet, en la misma red: `npm run dev -- --host` y usar la IP de la computadora).

---

## 2. Configuración de Google (una sola vez)

### 2.1 La hoja de datos
1. Con la cuenta de la **administradora**, crear una Google Sheet vacía. El nombre puede ser, por ejemplo, "Clientas Lashes by Ine".
2. Copiar su **ID**: es la parte de la URL entre `/d/` y `/edit`.
   `https://docs.google.com/spreadsheets/d/`**`1AbC...xyz`**`/edit`

No hace falta crear pestañas ni columnas: la app lo hace en el primer uso (sección 4).

### 2.2 El proyecto de Google Cloud (gratis)
Sirve solo para registrar la app y poder mostrar "Entrar con Google". No guarda datos, no cobra y no pide tarjeta.

1. Entrar a https://console.cloud.google.com, crear un proyecto (p. ej. `clientas-app`) y seleccionarlo.
2. **APIs y servicios → Biblioteca**: buscar **Google Sheets API** y tocar **Habilitar**.
3. **Google Auth Platform**. Si lo pide, elegir "Comenzar".
   - **Información de la marca**: nombre de la app "Lashes by Ine · Clientas", email de soporte y logo (opcional).
   - **Público**: tipo **Externo**. Después, **Publicar app** para pasarla a **En producción**.
     No hace falta pedir la verificación a Google. Lo único que cambia es que la primera vez aparece el aviso "Google no verificó esta app" (ver 2.3) y que hay un límite de 100 usuarias.
   - **Acceso a los datos → Agregar o quitar permisos**. Agregar:
     - `.../auth/spreadsheets.readonly`
     - `.../auth/spreadsheets`
     - `openid`
     - `.../auth/userinfo.email`
4. **Google Auth Platform → Clientes → Crear cliente**, de tipo **Aplicación web**.
   - **Orígenes de JavaScript autorizados**:
     - `https://<usuario-github>.github.io`
     - `http://localhost:5173`
   - **URI de redireccionamiento autorizados** (con la barra final):
     - `https://<usuario-github>.github.io/<nombre-del-repo>/`
     - `http://localhost:5173/`
5. Copiar el **ID de cliente**. Termina en `.apps.googleusercontent.com`. No es un secreto: puede ir en el código.

### 2.3 El aviso "Google no verificó esta app"
La primera vez que cada persona entra, Google muestra esa advertencia porque la app accede a hojas de cálculo. Es esperable en una app interna:
1. Tocar **Configuración avanzada**.
2. Tocar **Ir a Lashes by Ine · Clientas (no seguro)**.
3. Aceptar los permisos.

---

## 3. Configurar y publicar la app

### En desarrollo
Copiar `.env.example` a `.env.local` y completar:
```
VITE_GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
VITE_SPREADSHEET_ID=1AbC...xyz
```

### Publicación gratis en GitHub Pages
1. Subir este proyecto a un repositorio de GitHub. Puede ser público: no contiene datos ni secretos.
2. **Settings → Pages → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables**, crear:
   - `GOOGLE_CLIENT_ID`
   - `SPREADSHEET_ID`
4. Cada `push` a `main` compila, corre los tests y publica en `https://<usuario>.github.io/<repo>/`. También se puede lanzar a mano desde **Actions → Publicar en GitHub Pages → Run workflow**.

Si falta alguna de las dos variables, el deploy falla con un mensaje que lo explica, para no reemplazar el sitio funcionando por uno sin conexión.

> Si se prefiere un repositorio privado, Netlify o Cloudflare Pages también son gratis: comando `npm run build`, carpeta `dist`, y las mismas variables con prefijo `VITE_`. Hay que agregar esa URL en los orígenes y redirecciones del cliente OAuth.

---

## 4. Primer uso (admin)
1. La administradora abre la app y entra con su cuenta.
2. Aparece **Preparar la hoja → Configurar hoja**. Al tocarlo:
   - se crean las pestañas `Clientes`, una por cada tipo de servicio (`Lifting`, `Laminado`, `Henna`, `Alisado`, `Micropigmentacion`), `_campos` y `_usuarios`;
   - `_campos` queda con los campos de la clienta (**Nombre, Celular, Instagram, Fecha de nacimiento, Datos importantes**) y los propios de cada servicio;
   - su cuenta queda registrada como **admin** en `_usuarios`.
3. La primera vez que quiera editar, Google le pide un permiso extra de edición. Las lectoras nunca lo ven.

## 5. Sumar lectoras
1. En Google Drive, **Compartir** la hoja con la cuenta de Google de la persona y elegir **Lector**.
   Recomendado: en ⚙️ desmarcar "Los lectores pueden descargar, imprimir y copiar".
2. Pasarle el link de la app. Con eso alcanza: quien no figura en `_usuarios` entra como lectora.

Para que otra persona sea **admin**:
1. Compartirle la hoja como **Editor**.
2. Agregar la cuenta como admin: desde la app (menú → **Usuarios**) o con una fila `email | admin` en `_usuarios`.

`_usuarios` es una **pestaña de la propia hoja de Google Sheets** (queda al lado de `Clientes`; la crea **Configurar hoja**). Tiene dos columnas, `email` y `rol`, y se edita abriendo la hoja desde Google Drive.

Los roles posibles son `admin`, `lector` y `desarrollador`:
- Se toleran errores de tipeo (por ejemplo, `desarolador` se toma como `desarrollador`).
- `desarrollador` es un admin que además ve, en el menú de la app, el enlace **Abrir la hoja en Google Sheets**. Las demás admins no lo ven. Sirve para que quien usa la app día a día no abra la hoja por accidente.
- Ese enlace se oculta, pero **no se puede bloquear**: la app guarda con el permiso de Drive de cada persona, así que quien es Editora o dueña de la hoja siempre puede abrirla desde Drive. Si hace falta una barrera real, habría que agregar un servidor intermedio.
- Quien toca **Configurar hoja** la primera vez queda como `admin`. Si es quien desarrolla, cambiar su propia fila a `desarrollador`.

> `_usuarios` solo decide qué botones muestra la app. Aunque alguien figure como admin ahí, si en Drive tiene permiso de Lector, Google rechaza cualquier cambio.

## 6. Instalar en la tablet
- **iPad (Safari)**: abrir el link → botón **Compartir** → **Agregar a inicio**.
- **Android (Chrome)**: abrir el link → menú ⋮ → **Instalar app** (o "Agregar a pantalla principal").

La app queda con el ícono del arco, se abre a pantalla completa y se actualiza sola cuando hay una versión nueva.

---

## 7. Agregar o cambiar campos (`_campos`)
Cada fila de `_campos` es un campo. Después de editarla, tocar **Actualizar** en la app: si hay columnas nuevas, la app las agrega sola al final de `Clientes` y de las pestañas de servicios, y las filas cargadas a mano reciben su `id`. También se puede usar el menú → **Sincronizar hoja**. Hasta que la columna exista, la app no deja guardar (avisa y sincroniza) para no descartar datos en silencio.

| columna | qué es | ejemplo |
|---|---|---|
| `entidad` | a qué pertenece el campo: `cliente` (o vacío) para la ficha, o el tipo de servicio: `lifting`, `laminado`, `henna`, `alisado`, `micropigmentacion` | `henna` |
| `clave` | nombre interno, sin espacios. Si se deja vacío, se genera desde la etiqueta | `ultima_visita` |
| `etiqueta` | lo que se ve en pantalla | Última visita |
| `tipo` | ver la tabla de tipos | `fecha` |
| `obligatorio` | sí / no | no |
| `en_lista` | se muestra en la lista | sí |
| `filtrable` | aparece en el panel de filtros | sí |
| `buscable` | el buscador lo tiene en cuenta | no |
| `opciones` | para los tipos de selección, separadas por comas. Si se deja vacío, se usan los valores ya cargados | Clásicas, Volumen, Lifting |
| `orden` | posición en la ficha y el formulario | 4 |
| `min` | solo para `numero`: valor mínimo permitido | 0 |
| `max` | solo para `numero`: valor máximo permitido | 10 |
| `entero` | solo para `numero`: sí = no admite decimales | sí |

| tipo | se edita con | filtro |
|---|---|---|
| `texto`, `email`, `telefono` | campo de texto (email y teléfono son tocables para escribir o llamar) | "contiene" |
| `texto_largo` | área de texto | — (usar el buscador) |
| `numero` | teclado numérico | rango desde / hasta |
| `fecha` | calendario | rango de fechas |
| `seleccion` | botones de opción | opciones (una o varias) |
| `multiseleccion` | botones que se pueden combinar | opciones |
| `booleano` | Sí / No | Todas / Sí / No |

Notas:
- Los dos primeros campos de tipo `texto` marcados `en_lista` forman el nombre que se ve en la lista. Hoy es solo **Nombre**: Instagram es de texto pero no está en la lista. Si se agrega, por ejemplo, un campo `Apellido` con `en_lista: sí`, pasa a mostrarse "Nombre Apellido".
- En los servicios, `en_lista`, `filtrable` y `buscable` no se usan: los servicios se ven siempre dentro de la ficha de su clienta.
- En `entidad` se puede escribir `cliente`, `clienta`, `clientes` o `clientas` para la ficha. Una fila con una `entidad` que no existe (por ejemplo, un error de tipeo) se ignora.
- **Los campos de un tipo de servicio se reemplazan en bloque:** mientras `_campos` no tenga ninguna fila de un tipo, la app usa los campos que vienen por defecto. En cuanto agregás una sola fila de ese tipo, solo valen las que estén escritas ahí. Para sumar un campo sin perder los demás, tienen que estar todos en `_campos` (la primera configuración ya los copia). Esto no borra datos: lo que dejás de listar sigue en su columna de la hoja, solo que la app deja de mostrarlo.
- Los datos que antes se pensaron como "texto y número" (moldes, colores, agujas, productos, Instagram…) son simplemente `texto`: aceptan letras y números.
- La app ubica las columnas de `Clientes` **por el encabezado**, no por la posición. Se pueden reordenar o agregar columnas propias, y la app no las toca: al guardar una ficha o un servicio solo escribe las columnas que administra, así que fórmulas y formatos de tus columnas quedan intactos. Si una celda tiene algo que la app no entiende (por ejemplo, `20 min` en un campo numérico), se ve vacía en el formulario pero no se borra al guardar otro dato.
- Se pueden cargar filas a mano en `Clientes`. La próxima vez que la admin abre la app, se les asigna un `id`.
- **No borrar ni renombrar** la columna `id`.
- Para cambiar "clienta/clientas" por "cliente/clientes", editar `src/config.ts` (`brand`).

---

## 8. Servicios y baja de clientas

### Cómo se organizan los datos
Una clienta puede tener **muchos** servicios. En la hoja eso se resuelve con **una pestaña por tipo de servicio**; cada fila es un servicio realizado y su columna `cliente_id` apunta al `id` de la clienta en `Clientes`.

Todos los servicios comparten los mismos campos base y cada tipo agrega los suyos:

| campo | todos los servicios | |
|---|---|---|
| `id` | identificador incremental por tipo | `LIF-0001`, `LIF-0002`… |
| `cliente_id` | a qué clienta pertenece | |
| `fecha` | obligatoria; al crear arranca en hoy | |
| `resultado` | número **entero de 0 a 10**; opcional | |
| `creado`, `actualizado` | las completa la app | |

| pestaña | prefijo del id | campos propios |
|---|---|---|
| `Lifting` | `LIF` | Molde paso 1, Tiempo paso 1 (min), Molde paso 2, Tiempo paso 2 (min) |
| `Laminado` | `LAM` | Tiempo paso 1 (min), Tiempo paso 2 (min) |
| `Henna` | `HEN` | Color, Tiempo (min) |
| `Alisado` | `ALI` | Producto, Tiempo de acción (min), Temperatura plancha (°C) |
| `Micropigmentacion` | `MIC` | Aguja, Color |

> En pantalla, el servicio de la pestaña `Henna` se llama **Perfilado**. La pestaña (`Henna`), el prefijo (`HEN`) y la entidad de `_campos` (`henna`) conservan el nombre original para no romper la hoja ya cargada.

- **Esto es herencia solo en el código.** `fecha` y `resultado` se definen una vez (`src/data/entities.ts`) y se suman a cada tipo; la hoja queda plana, sin fórmulas ni búsquedas entre pestañas. Por eso `fecha` y `resultado` no se pueden cambiar desde `_campos`; los campos propios de cada tipo sí (con la columna `entidad`).
- **Ids:** al crear un servicio, la app toma el mayor número que hay en la pestaña y suma uno. Si se elimina el último servicio de un tipo, su número se vuelve a usar. Si dos tablets guardan un servicio del mismo tipo en el mismo instante, podrían elegir el mismo id (con una o dos personas es muy improbable). Google Sheets no permite impedirlo de antemano, así que la app lo comprueba justo después de guardar: la fila que quedó segunda en la hoja se deshace y se muestra un aviso, y hay que volver a guardar (el formulario queda abierto con lo cargado). Así nunca quedan dos servicios con el mismo id. Solo si esa comprobación no puede completarse (por ejemplo, se cortó internet justo en ese momento), el servicio queda guardado y el id podría repetirse; en ese caso se corrige a mano en la columna `id`.
- **Filas cargadas a mano:** en una pestaña de servicio hay que completar `cliente_id` (copiando el `id` de la clienta). Si falta el `id`, la app lo asigna al sincronizar, siguiendo la numeración del tipo.
- **Servicios:** se pueden ver (todas), crear y editar (admin) y eliminar (admin). Eliminar borra la fila; si fue un error se recupera desde el historial de versiones.

### Baja de clientas (baja lógica)
Una ficha **nunca se borra** desde la app. El botón **Desactivar** de la ficha pone `activo = FALSE` en la columna `activo` de `Clientes`:
- la clienta deja de aparecer en la lista y en el buscador, pero **conserva todos sus servicios**;
- para verlas, abrí **Filtros → Estado → Inactivas (o Todas)**; aparecen marcadas, y **Reactivar** la devuelve a la lista;
- una celda `activo` vacía cuenta como activa, así que las filas cargadas a mano entran activas. Para dar de baja a mano, escribí `no` o `FALSE`; un texto que la app no reconoce (por ejemplo, `baja`) también se toma como activa.

### Buscar, filtrar y ordenar
- **El buscador** mira todos los campos marcados `buscable` en `_campos` (por defecto: Nombre, Celular, Instagram y Datos importantes). Cada palabra tiene que aparecer, en cualquier campo y orden, sin importar tildes ni mayúsculas.
- **Filtros fijos** (arriba en el panel **Filtros**; no dependen de `_campos`):
  - **Estado:** Activas (por defecto), Inactivas o Todas, con la cantidad de cada una.
  - **Servicios realizados:** elegís uno o varios tipos y aparecen las clientas que se hicieron **alguno** de ellos.
  - **Último servicio:** rango de fechas del servicio más reciente. Si además hay tipos elegidos, se toma el último servicio **entre esos tipos**: si su último servicio fue un Lifting pero filtrás por Laminado o Perfilado, cuenta su último Laminado o Perfilado. Las clientas sin servicios no aparecen cuando se usa este filtro.
- Después vienen los filtros de los campos de la ficha marcados `filtrable`.
- **Ordenar por → Último servicio** deja arriba a quienes vinieron más recientemente (con la flecha, a quienes hace más que no vienen); las que no tienen servicios quedan al final. Mientras se ordena o filtra por esa fecha, cada fila muestra "Último servicio: …".

### Usuarios desde la app
En el menú de la cuenta (arriba a la derecha), las admins tienen **Usuarios**: agrega, cambia de rol y quita filas de `_usuarios` sin abrir la hoja.
- **No da ni quita acceso a los datos.** Para que una cuenta pueda entrar, la hoja tiene que estar compartida con ella en Google Drive (Editor para admins, Lector para solo lectura). Esta pantalla solo decide qué botones ve cada cuenta.
- Quien no figura en la lista entra como solo lectura si la hoja está compartida con ella. Por eso agregar una lectora es solo llevar un registro, y quitarla de la lista **no** le corta el acceso: eso se hace en Drive → Compartir.
- Quitar a una admin la deja como solo lectura. Toda baja pide confirmación.
- Nadie puede cambiarse ni quitarse a sí misma, y el rol `desarrollador` solo se cambia en la hoja.

---

## 9. ¿Se puede pasar todo a otra cuenta de Google?
Sí. Son **tres piezas independientes**, y cada una se puede quedar donde está o cambiar de dueño:

| pieza | qué guarda | dónde conviene |
|---|---|---|
| **Hoja de datos** (Drive) | todas las fichas | en la cuenta de la administradora |
| **Proyecto de Google Cloud** | solo el registro de la app para el login; **ningún dato** | puede quedar en la cuenta de quien desarrolla |
| **Repositorio / hosting** (GitHub) | el código | en la cuenta de quien desarrolla, o transferirlo |

**Escenario recomendado:** quien desarrolla crea el proyecto de Google Cloud y el repo en su cuenta, y la hoja vive desde el principio en la cuenta de la administradora. El proyecto de Cloud no puede ver los datos: cada persona accede con sus propios permisos de Drive.

**Pasar la hoja a otra cuenta** (por ejemplo, si se creó para probar con otra cuenta):
1. Drive → **Compartir** → agregar la cuenta nueva como **Editor**.
2. En esa misma persona, elegir **Transferir propiedad**. La otra cuenta recibe un email y **tiene que aceptar**.
3. **El ID de la hoja no cambia**, así que la app sigue funcionando sin tocar nada.
4. En `_usuarios`, poner la cuenta nueva como `admin`. La cuenta anterior se puede quitar o dejar como `lector`. Si se la quita también de Drive, deja de tener acceso.

> Ojo: quien toca **Configurar hoja** por primera vez queda como admin en `_usuarios`. Si lo hizo el desarrollador mientras probaba, hay que agregar a la administradora como `admin`.

Alternativa: crear una hoja nueva en la otra cuenta, configurarla desde la app, copiar las filas de `Clientes` y cambiar la variable `SPREADSHEET_ID` en GitHub.

**Pasar el proyecto de Google Cloud** (opcional):
1. **IAM y administración → IAM → Otorgar acceso**: la cuenta nueva con rol **Propietario**. Tiene que aceptar la invitación.
2. En **Google Auth Platform → Información de la marca**, cambiar el email de soporte y el de contacto del desarrollador por los de la cuenta nueva.
3. Recién entonces quitar la cuenta original del IAM.

El ID de cliente no cambia, así que no hay que tocar la app.

**Pasar el repositorio** (opcional): GitHub → Settings → **Transfer ownership**. La URL pasa a ser `https://<cuenta-nueva>.github.io/<repo>/`. Hay que:
- agregarla en los orígenes y redirecciones del cliente OAuth (sección 2.2);
- volver a cargar las variables del repositorio;
- volver a instalar la app en las tablets.

---

## 10. Seguridad y respaldo
- Nadie puede leer la hoja sin que la dueña se la haya compartido, y nadie puede escribir sin permiso de Editor. Eso lo controla Google, no la app.
- La sesión dura una hora. Después, la app pide volver a entrar con un toque.
- No se guardan datos de clientas en la tablet: se leen de la hoja cada vez.
- Todo lo que la app escribe se guarda como texto tal cual, sin fórmulas.
- Respaldo: **Archivo → Historial de versiones** en Google Sheets permite volver atrás cualquier cambio, incluidos los servicios eliminados.

## 11. Código y pruebas
```
src/config.ts            IDs de Google, nombres de pestañas, textos de la marca
src/auth/google.ts       login con Google (popup / redirección en iPad instalado)
src/data/sheetsClient.ts llamadas a la Google Sheets API
src/data/sheetsRepo.ts   leer / crear / editar / eliminar / sincronizar la hoja
src/data/schema.ts       lectura de _campos (por entidad) y esquema por defecto de la ficha
src/data/entities.ts     tipos de servicio, campos base y propios, ids incrementales
src/data/rows.ts         conversión fila de Sheets ↔ ficha / servicio
src/search/filter.ts     buscador, filtros por tipo de campo y orden
src/search/serviceFilter.ts  filtros por estado, servicios realizados y último servicio
src/ui/theme.css         paleta y tipografía de la marca (editar acá los colores)
src/ui/…                 pantallas y componentes
public/brand/            logo e íconos de las historias destacadas
```

Tests unitarios (buscador, filtros, esquema, servicios, ids, filas, roles):

```bash
npm test
```

Prueba de punta a punta contra una API de Google Sheets simulada. Playwright ya está en las dependencias de desarrollo (`npm install`); solo falta su Chromium (`npx playwright install chromium`) o usar el Chrome del sistema (ver más abajo). **También corre sola en GitHub Actions en cada `push` a `main`, antes de publicar: si falla, no se publica** (las capturas del fallo quedan como artefacto de esa ejecución). Recorre configurar la hoja, alta de la clienta, edición, alta/edición/baja de servicios con ids incrementales, ids repetidos por guardado simultáneo, campo nuevo, columnas reordenadas, filas cargadas a mano (clienta y servicio), baja lógica y reactivación, filtros por servicios y último servicio, gestión de usuarios, vista de lectora, escritura rechazada, falta de acceso y login. Son tres pasos:

1. Compilar con credenciales falsas:

   ```bash
   VITE_GOOGLE_CLIENT_ID=test VITE_SPREADSHEET_ID=TEST123 npx vite build --outDir dist-e2e
   ```

2. En otra terminal, servir esa compilación:

   ```bash
   npx vite preview --outDir dist-e2e --port 4174 --bypass-lock
   ```

3. Correr la prueba:

   ```bash
   node scripts/e2e-sheets.cjs
   ```

   Si Playwright no tiene su propio Chromium instalado, se puede usar un Chrome existente con `CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" node scripts/e2e-sheets.cjs`. Las capturas quedan en `e2e-shots/`.

## Paleta
Tomada del logo, la página de reservas y las historias destacadas de Instagram:

| token | color | uso |
|---|---|---|
| `--lila` | `#CCABCF` | botones principales (con texto negro), insignias, detalles |
| `--negro` | `#000000` | barra superior, avatares, botón flotante, chips activos |
| `--lila-600` | `#7A4F80` | enlaces y etiquetas sobre blanco |
| `--rosa-neon` | `#F080B8` | foco y brillos |
| `--violeta` / `--celeste` / `--dorado` | `#C890E0` / `#4FB3E0` / `#F8D080` | acentos de las ilustraciones |

Tipografía: **Lato**, la misma de la página de bienvenida. El texto blanco sobre lila de los botones de reservas tiene poco contraste (2:1), así que en la app los botones lila llevan **texto negro** (10:1), como el cartel de bienvenida.
