# Lashes by Ine · Registro de clientas

App web instalable (PWA) para llevar el registro de clientas. Está pensada para tablet.

- **Los datos viven en una Google Sheet** en el Drive de la administradora. No hay servidor ni base de datos propia.
- **Cada persona entra con su cuenta de Google.** Los permisos de Drive deciden quién puede escribir:
  - **Admin**: dueña de la hoja o con permiso de Editor. Ve, crea, edita y elimina fichas.
  - **Lectora**: la hoja se le comparte como Lector. Solo ve y busca.
- **Los campos son configurables desde la propia hoja**, en la pestaña `_campos`. La lista, la ficha, el formulario, el buscador y los filtros se arman solos a partir de esa definición.

---

## 1. Probar el demo (sin configurar nada)

Sin credenciales de Google la app arranca en **modo demo**: 200 clientas de prueba y algunos campos de ejemplo (teléfono, servicio, última visita, sellos, alergias, activa, notas) para ver cómo funcionan los distintos tipos de campo y de filtro. Desde la barra del demo se puede cambiar entre la vista **Admin** y la vista **Lector**.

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

Si las variables están vacías se publica el modo demo. Sirve para mostrar la app antes de configurar Google.

> Si se prefiere un repositorio privado, Netlify o Cloudflare Pages también son gratis: comando `npm run build`, carpeta `dist`, y las mismas variables con prefijo `VITE_`. Hay que agregar esa URL en los orígenes y redirecciones del cliente OAuth.

---

## 4. Primer uso (admin)
1. La administradora abre la app y entra con su cuenta.
2. Aparece **Preparar la hoja → Configurar hoja**. Al tocarlo:
   - se crean las pestañas `Clientes`, `_campos` y `_usuarios`;
   - `_campos` queda con **Nombre, Apellido, Email**;
   - su cuenta queda registrada como **admin** en `_usuarios`.
3. La primera vez que quiera editar, Google le pide un permiso extra de edición. Las lectoras nunca lo ven.

## 5. Sumar lectoras
1. En Google Drive, **Compartir** la hoja con la cuenta de Google de la persona y elegir **Lector**.
   Recomendado: en ⚙️ desmarcar "Los lectores pueden descargar, imprimir y copiar".
2. Pasarle el link de la app. Con eso alcanza: quien no figura en `_usuarios` entra como lectora.

Para que otra persona sea **admin**:
1. Compartirle la hoja como **Editor**.
2. Agregar una fila `email | admin` en `_usuarios`.

> `_usuarios` solo decide qué botones muestra la app. Aunque alguien figure como admin ahí, si en Drive tiene permiso de Lector, Google rechaza cualquier cambio.

## 6. Instalar en la tablet
- **iPad (Safari)**: abrir el link → botón **Compartir** → **Agregar a inicio**.
- **Android (Chrome)**: abrir el link → menú ⋮ → **Instalar app** (o "Agregar a pantalla principal").

La app queda con el ícono del arco, se abre a pantalla completa y se actualiza sola cuando hay una versión nueva.

---

## 7. Agregar o cambiar campos (`_campos`)
Cada fila de `_campos` es un campo. Después de editarla, tocar **Actualizar** en la app: si hay columnas nuevas, la app las agrega sola al final de `Clientes`. También se puede usar el menú → **Sincronizar hoja**.

| columna | qué es | ejemplo |
|---|---|---|
| `clave` | nombre interno, sin espacios. Si se deja vacío, se genera desde la etiqueta | `ultima_visita` |
| `etiqueta` | lo que se ve en pantalla | Última visita |
| `tipo` | ver la tabla de tipos | `fecha` |
| `obligatorio` | sí / no | no |
| `en_lista` | se muestra en la lista | sí |
| `filtrable` | aparece en el panel de filtros | sí |
| `buscable` | el buscador lo tiene en cuenta | no |
| `opciones` | para los tipos de selección, separadas por comas. Si se deja vacío, se usan los valores ya cargados | Clásicas, Volumen, Lifting |
| `orden` | posición en la ficha y el formulario | 4 |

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
- Los dos primeros campos de tipo `texto` marcados `en_lista` forman el nombre que se ve en la lista (hoy, Nombre + Apellido).
- La app ubica las columnas de `Clientes` **por el encabezado**, no por la posición. Se pueden reordenar o agregar columnas propias, y la app no las toca.
- Se pueden cargar filas a mano en `Clientes`. La próxima vez que la admin abre la app, se les asigna un `id`.
- **No borrar ni renombrar** la columna `id`.
- Para cambiar "clienta/clientas" por "cliente/clientes", editar `src/config.ts` (`brand`).

---

## 8. ¿Se puede pasar todo a otra cuenta de Google?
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

## 9. Seguridad y respaldo
- Nadie puede leer la hoja sin que la dueña se la haya compartido, y nadie puede escribir sin permiso de Editor. Eso lo controla Google, no la app.
- La sesión dura una hora. Después, la app pide volver a entrar con un toque.
- No se guardan datos de clientas en la tablet: se leen de la hoja cada vez.
- Todo lo que la app escribe se guarda como texto tal cual, sin fórmulas.
- Respaldo: **Archivo → Historial de versiones** en Google Sheets permite volver atrás cualquier cambio, incluidas las fichas eliminadas.

## 10. Código y pruebas
```
src/config.ts            IDs de Google, nombres de pestañas, textos de la marca
src/auth/google.ts       login con Google (popup / redirección en iPad instalado)
src/data/sheetsClient.ts llamadas a la Google Sheets API
src/data/sheetsRepo.ts   leer / crear / editar / eliminar / sincronizar la hoja
src/data/demoRepo.ts     datos de prueba del modo demo
src/data/schema.ts       lectura de _campos y esquema por defecto
src/data/rows.ts         conversión fila de Sheets ↔ ficha
src/search/filter.ts     buscador, filtros por tipo y orden
src/ui/theme.css         paleta y tipografía de la marca (editar acá los colores)
src/ui/…                 pantallas y componentes
public/brand/            logo e íconos de las historias destacadas
```

Tests unitarios (buscador, filtros, esquema, filas):

```bash
npm test
```

Prueba de punta a punta contra una API de Google Sheets simulada (requiere Playwright con Chromium). Recorre configurar la hoja, alta, edición, campo nuevo, columnas reordenadas, fila cargada a mano, baja, vista de lectora, escritura rechazada, falta de acceso y login. Son tres pasos:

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

## Paleta
Tomada del logo, la página de reservas y las historias destacadas de Instagram:

| token | color | uso |
|---|---|---|
| `--lila` | `#CCABCF` | botones principales (con texto negro), insignias, detalles |
| `--negro` | `#000000` | barra superior, avatares, botón flotante, chips activos |
| `--lila-600` | `#7A4F80` | enlaces y etiquetas sobre blanco |
| `--rosa-neon` | `#F080B8` | foco, brillos, avisos del demo |
| `--violeta` / `--celeste` / `--dorado` | `#C890E0` / `#4FB3E0` / `#F8D080` | acentos de las ilustraciones |

Tipografía: **Lato**, la misma de la página de bienvenida. El texto blanco sobre lila de los botones de reservas tiene poco contraste (2:1), así que en la app los botones lila llevan **texto negro** (10:1), como el cartel de bienvenida.
