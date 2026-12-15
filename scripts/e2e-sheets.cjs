// E2E de la capa de datos contra una API de Google Sheets simulada en memoria.
// Uso: ver README, sección "Código y pruebas". Requiere Playwright con Chromium.
// Opcional: CHROME_PATH=/ruta/al/chrome para usar un Chrome ya instalado en vez del de Playwright.
const { chromium } = require('playwright')
const assert = require('assert')
const out = (process.env.SHOTS || 'e2e-shots') + '/'
require('fs').mkdirSync(out, { recursive: true })
const APP = process.env.APP_URL || 'http://localhost:4174/'

function makeFake() {
  let nextId = 100
  const book = { sheets: [{ sheetId: 0, title: 'Hoja 1', rows: [] }] }
  const byTitle = (t) => book.sheets.find((s) => s.title === t)
  const colNum = (letters) => letters.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)
  function parse(range) {
    const m = range.match(/^'((?:[^']|'')+)'(?:!(.+))?$/)
    if (!m) throw new Error('rango raro ' + range)
    const title = m[1].replace(/''/g, "'")
    let r0 = 0, c0 = 0
    if (m[2]) {
      const a = m[2].split(':')[0]
      const cm = a.match(/^([A-Z]+)?(\d+)?$/)
      if (cm[1]) c0 = colNum(cm[1]) - 1
      if (cm[2]) r0 = Number(cm[2]) - 1
    }
    return { title, r0, c0, sub: m[2] }
  }
  function write(title, r0, c0, values) {
    const s = byTitle(title)
    values.forEach((row, i) => {
      s.rows[r0 + i] = s.rows[r0 + i] || []
      row.forEach((v, j) => (s.rows[r0 + i][c0 + j] = v))
    })
  }
  const trim = (rows) => rows.map((r) => { const x = [...(r || [])]; while (x.length && (x[x.length - 1] === '' || x[x.length - 1] == null)) x.pop(); return x })
  return {
    book,
    denyAll: false,
    readOnlyToken: false,
    writes: [], // rangos escritos con values:batchUpdate (para comprobar qué columnas se tocan)
    handle(method, url, body) {
      if (this.denyAll) return [403, { error: { message: 'The caller does not have permission' } }]
      const u = new URL(url)
      const path = decodeURIComponent(u.pathname.replace(/^\/v4\/spreadsheets\/TEST123/, ''))
      const isWrite = method !== 'GET'
      if (isWrite && this.readOnlyToken) return [403, { error: { message: 'no write' } }]
      if (method === 'GET' && path === '') return [200, { sheets: book.sheets.map((s) => ({ properties: { sheetId: s.sheetId, title: s.title } })) }]
      if (method === 'GET' && path === '/values:batchGet') {
        const ranges = u.searchParams.getAll('ranges')
        return [200, { valueRanges: ranges.map((r) => {
          const p = parse(r); const s = byTitle(p.title)
          if (!s) return { range: r }
          let rows = trim(s.rows)
          if (p.sub === '1:1') rows = rows.slice(0, 1)
          while (rows.length && rows[rows.length - 1].length === 0) rows.pop()
          return rows.length ? { range: r, values: rows } : { range: r }
        }) }]
      }
      if (method === 'PUT' && path.startsWith('/values/')) {
        const p = parse(path.slice(8)); write(p.title, p.r0, p.c0, body.values); return [200, {}]
      }
      if (method === 'POST' && path.endsWith(':append')) {
        const p = parse(path.slice(8, -7)); const s = byTitle(p.title)
        const rows = trim(s.rows); let last = rows.length; while (last > 0 && rows[last - 1].length === 0) last--
        write(p.title, last, 0, body.values); return [200, {}]
      }
      if (method === 'POST' && path === '/values:batchUpdate') {
        this.writes.push(...body.data.map((d) => d.range))
        body.data.forEach((d) => { const p = parse(d.range); write(p.title, p.r0, p.c0, d.values) }); return [200, {}]
      }
      if (method === 'POST' && path === ':batchUpdate') {
        for (const r of body.requests) {
          if (r.addSheet) book.sheets.push({ sheetId: nextId++, title: r.addSheet.properties.title, rows: [] })
          if (r.deleteDimension) {
            const { sheetId, startIndex, endIndex } = r.deleteDimension.range
            book.sheets.find((s) => s.sheetId === sheetId).rows.splice(startIndex, endIndex - startIndex)
          }
        }
        return [200, {}]
      }
      return [404, { error: { message: 'no implementado ' + method + ' ' + path } }]
    },
  }
}

async function open(browser, fake, email, { width = 1180, height = 820 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await ctx.addInitScript((em) => {
    sessionStorage.setItem('auth-session', JSON.stringify({
      token: 'tok', expiresAt: Date.now() + 3600e3, email: em,
      scopes: ['openid', 'email', 'https://www.googleapis.com/auth/spreadsheets.readonly', 'https://www.googleapis.com/auth/spreadsheets'],
    }))
  }, email)
  await ctx.route('https://accounts.google.com/**', (r) => r.fulfill({ status: 200, body: '' }))
  await ctx.route('https://sheets.googleapis.com/**', async (route) => {
    const req = route.request()
    const [status, json] = fake.handle(req.method(), req.url(), req.postData() ? JSON.parse(req.postData()) : null)
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) })
  })
  await page.goto(APP)
  return { page, errors, ctx }
}

const sheet = (fake, t) => fake.book.sheets.find((s) => s.title === t).rows.filter((r) => r && r.some((c) => c !== '' && c != null))
const today = (() => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` })()
const TABS = ['Lifting', 'Laminado', 'Henna', 'Alisado', 'Micropigmentacion']

;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  const fake = makeFake()

  // 1. Hoja vacía → pantalla de configuración → Configurar
  let { page, errors } = await open(browser, fake, 'ine@example.com')
  await page.waitForSelector('text=Preparar la hoja')
  await page.screenshot({ path: out + 'e2e-1-setup.png' })
  await page.click('button:has-text("Configurar hoja")')
  await page.waitForSelector('text=Todavía no hay clientas cargadas.')
  assert.deepStrictEqual(sheet(fake, 'Clientes')[0], ['id', 'nombre', 'celular', 'instagram', 'fecha_de_nacimiento', 'datos_importantes', 'activo', 'creado', 'actualizado'])
  assert.deepStrictEqual(sheet(fake, '_usuarios'), [['email', 'rol'], ['ine@example.com', 'admin']])
  assert.strictEqual(sheet(fake, '_campos').length, 1 + 5 + 4 + 2 + 2 + 3 + 2, '_campos con los campos de la clienta y de cada servicio')
  for (const t of TABS) assert.ok(fake.book.sheets.some((x) => x.title === t), 'pestaña ' + t)
  assert.deepStrictEqual(sheet(fake, 'Lifting')[0], ['id', 'cliente_id', 'fecha', 'molde_paso_1', 'tiempo_paso_1', 'molde_paso_2', 'tiempo_paso_2', 'resultado', 'creado', 'actualizado'])
  assert.deepStrictEqual(sheet(fake, 'Alisado')[0], ['id', 'cliente_id', 'fecha', 'producto', 'tiempo_de_accion', 'temperatura_plancha', 'resultado', 'creado', 'actualizado'])
  console.log('✓ configuración inicial: Clientes, 5 pestañas de servicios y _campos')

  // 2. Crear clienta con los campos acordados
  await page.click('text=Agregar la primera')
  await page.fill('#f-nombre', 'Lucía Méndez')
  await page.fill('#f-celular', 'abc')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('text=Usá solo números')
  await page.fill('#f-celular', '099 123 456')
  await page.fill('#f-instagram', '@lucia.mendez')
  await page.fill('#f-fecha_de_nacimiento', '1990-05-20')
  await page.fill('#f-datos_importantes', 'Ojos sensibles.\nUsar parches de gel.')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('.client-row >> text=Lucía Méndez')
  let rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows.length, 2)
  assert.deepStrictEqual(rows[1].slice(1, 6), ['Lucía Méndez', '099 123 456', '@lucia.mendez', '1990-05-20', 'Ojos sensibles.\nUsar parches de gel.'])
  assert.strictEqual(rows[1][6], true, 'nace activa')
  const id = rows[1][0]
  assert.ok(id && id.length > 10)
  console.log('✓ alta de la clienta con validación de celular')

  // 3. Editar
  await page.click('.detail button:has-text("Editar")')
  await page.fill('#f-nombre', 'Lucía Méndez Silva')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('.client-row >> text=Lucía Méndez Silva')
  rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows[1][1], 'Lucía Méndez Silva')
  assert.strictEqual(rows[1][0], id)
  assert.strictEqual(rows[1][6], true, 'editar no cambia el estado')
  console.log('✓ edición (misma fila, mismo id)')

  // 4. Servicios: alta con ids incrementales por tipo
  const newService = async (label, fill) => {
    await page.click('.services button:has-text("Nuevo servicio")')
    if (label === 'Lifting') await page.screenshot({ path: out + 'e2e-2a-selector.png' })
    await page.click(`.dialog .chip >> text=${label}`)
    await page.waitForSelector(`.sheet >> text=Nuevo servicio · ${label}`)
    await fill()
    await page.click('.sheet button[type=submit]')
  }
  await page.waitForSelector('text=Todavía no hay servicios registrados.')
  await newService('Lifting', async () => {
    assert.strictEqual(await page.inputValue('#f-fecha'), today, 'la fecha arranca en hoy')
    await page.screenshot({ path: out + 'e2e-2b-form-servicio.png' })
    await page.fill('#f-molde_paso_1', 'M')
    await page.fill('#f-tiempo_paso_1', '12')
    await page.fill('#f-molde_paso_2', 'L')
    await page.fill('#f-tiempo_paso_2', '8')
    await page.fill('#f-resultado', '7.5')
    await page.click('.sheet button[type=submit]')
    await page.waitForSelector('text=número entero')
    await page.fill('#f-resultado', '11')
    await page.click('.sheet button[type=submit]')
    await page.waitForSelector('text=entre 0 y 10')
    await page.fill('#f-resultado', '8')
  })
  await page.waitForSelector('.service-row >> text=LIF-0001')
  await newService('Lifting', async () => { await page.fill('#f-molde_paso_1', 'S'); await page.fill('#f-resultado', '6') })
  await page.waitForSelector('.service-row >> text=LIF-0002')
  await newService('Henna', async () => {
    await page.fill('#f-color', 'Marrón')
    await page.fill('#f-tiempo', '15')
    await page.fill('#f-resultado', '10')
  })
  await page.waitForSelector('.service-row >> text=HEN-0001')
  let lif = sheet(fake, 'Lifting')
  assert.strictEqual(lif.length, 3)
  assert.deepStrictEqual(lif[1].slice(0, 8), ['LIF-0001', id, today, 'M', 12, 'L', 8, 8])
  assert.deepStrictEqual([lif[2][0], lif[2][1], lif[2][3], lif[2][7]], ['LIF-0002', id, 'S', 6])
  assert.ok(lif[1][8], 'guarda la fecha de creación')
  const hen = sheet(fake, 'Henna')
  assert.deepStrictEqual(hen[1].slice(0, 6), ['HEN-0001', id, today, 'Marrón', 15, 10])
  assert.strictEqual(await page.locator('.service-row').count(), 3)
  await page.screenshot({ path: out + 'e2e-2-servicios.png' })
  console.log('✓ servicios: ids incrementales por tipo (LIF-0001, LIF-0002, HEN-0001) y validación del resultado')

  // 5. Editar y eliminar un servicio
  // la admin agregó una columna propia (columna K) a la pestaña: la app no tiene que tocarla
  const lifTab = fake.book.sheets.find((s) => s.title === 'Lifting')
  lifTab.rows[0][10] = 'nota_manual'
  lifTab.rows[1][10] = 'a mano'
  fake.writes.length = 0
  await page.click('.service-row >> text=LIF-0001')
  await page.click('.sheet button:has-text("Editar")')
  await page.waitForSelector('.sheet >> text=Editar servicio · Lifting')
  await page.fill('#f-resultado', '9')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('.service-row:has-text("LIF-0001") >> text=9/10')
  lif = sheet(fake, 'Lifting')
  assert.deepStrictEqual([lif[1][0], lif[1][1], lif[1][7]], ['LIF-0001', id, 9], 'misma fila, mismo id y misma clienta')
  assert.strictEqual(lif[1][10], 'a mano', 'la columna propia de la admin sigue igual')
  assert.ok(fake.writes.length > 0 && !fake.writes.some((r) => /!K\d+$/.test(r)), 'no se escribió en la columna propia: ' + fake.writes)
  await page.click('.service-row >> text=LIF-0002')
  await page.click('.sheet button:has-text("Eliminar")')
  await page.click('.dialog button:has-text("Eliminar")')
  await page.waitForSelector('text=Servicio eliminado.')
  lif = sheet(fake, 'Lifting')
  assert.strictEqual(lif.length, 2)
  assert.strictEqual(lif[1][0], 'LIF-0001')
  console.log('✓ edición y baja de un servicio')

  // 6. La admin agrega un campo, reordena columnas y carga filas a mano (una clienta y un servicio sin id)
  const campos = fake.book.sheets.find((s) => s.title === '_campos').rows
  campos.push(['cliente', 'etapa', 'Etapa', 'selección', 'no', 'sí', 'sí', 'sí', 'Nueva, Frecuente', 6, '', '', ''])
  const cl = fake.book.sheets.find((s) => s.title === 'Clientes')
  cl.rows = cl.rows.map((r) => [r[0], r[2], r[1], ...r.slice(3)]) // intercambia nombre/celular
  cl.rows.push(['', '098 765 432', 'Sofía Pereira'])
  fake.book.sheets.find((s) => s.title === 'Henna').rows.push(['', id, '2026-11-01', 'Negro', 20, 7])
  await page.click('[aria-label="Actualizar datos"]')
  await page.waitForSelector('.client-row >> text=Sofía Pereira')
  rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows[0][9], 'etapa', 'columna nueva agregada al final')
  assert.ok(rows[2][0], 'la clienta cargada a mano recibió id')
  assert.ok(sheet(fake, 'Henna')[2][0] === 'HEN-0002', 'el servicio cargado a mano recibió el id incremental siguiente')
  assert.strictEqual(sheet(fake, 'Henna')[2][1], id)
  await page.click('.btn--filter')
  await page.waitForSelector('.filter >> text=Frecuente')
  await page.click('.drawer [aria-label="Cerrar filtros"]')
  await page.click('.client-row >> text=Lucía Méndez Silva')
  await page.waitForSelector('.service-row >> text=HEN-0002')
  await page.click('.client-row >> text=Sofía Pereira')
  await page.click('.detail button:has-text("Editar")')
  await page.click('.sheet .chip >> text=Frecuente')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('.client-row >> text=Frecuente')
  rows = sheet(fake, 'Clientes')
  assert.deepStrictEqual([rows[2][1], rows[2][2], rows[2][9]], ['098 765 432', 'Sofía Pereira', 'Frecuente'], 'respeta el orden de columnas de la hoja')
  await page.screenshot({ path: out + 'e2e-3-synced.png' })
  console.log('✓ campo nuevo, columnas reordenadas y filas manuales (clienta y servicio) sincronizadas')

  // 7. Baja lógica: la clienta se oculta pero no se borra; sus servicios se conservan
  await page.click('.client-row >> text=Lucía Méndez Silva')
  await page.click('.detail button:has-text("Desactivar")')
  await page.click('.dialog button:has-text("Desactivar")')
  await page.waitForSelector('text=Ficha desactivada.')
  rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows.length, 3, 'la fila sigue en la hoja')
  assert.strictEqual(rows[1][6], false)
  assert.strictEqual(rows[1][0], id)
  assert.strictEqual(sheet(fake, 'Lifting').length, 2, 'sus servicios se conservan')
  await page.waitForSelector('.detail >> text=Inactiva')
  assert.strictEqual(await page.locator('.client-row >> text=Lucía').count(), 0, 'sale de la lista')
  await page.click('text=Ver inactivas (1)')
  await page.waitForSelector('.client-row--inactive >> text=Lucía Méndez Silva')
  await page.screenshot({ path: out + 'e2e-4-inactiva.png' })
  await page.click('.detail button:has-text("Reactivar")')
  await page.waitForSelector('text=Ficha reactivada.')
  assert.strictEqual(sheet(fake, 'Clientes')[1][6], true)
  assert.strictEqual(await page.locator('text=Ver inactivas').count(), 0, 'sin inactivas no hay enlace')
  console.log('✓ baja lógica y reactivación (la fila y los servicios no se pierden)')

  // Hoja a la que le falta la columna `activo` (por ejemplo, de una versión anterior): no se finge que se guardó,
  // se sincroniza y recién entonces se puede desactivar.
  const clTab = fake.book.sheets.find((s) => s.title === 'Clientes')
  const activoCol = clTab.rows[0].indexOf('activo')
  clTab.rows = clTab.rows.map((r) => { const x = [...r]; x.splice(activoCol, 1); return x })
  await page.click('.detail button:has-text("Desactivar")')
  await page.click('.dialog button:has-text("Desactivar")')
  await page.waitForSelector('text=necesita sincronizarse')
  await page.waitForSelector('text=La hoja se sincronizó.')
  assert.ok(sheet(fake, 'Clientes')[0].includes('activo'), 'la sincronización volvió a crear la columna activo')
  await page.click('.dialog button:has-text("Desactivar")')
  await page.waitForSelector('text=Ficha desactivada.')
  rows = sheet(fake, 'Clientes')
  const aCol = rows[0].indexOf('activo')
  assert.strictEqual(rows[1][aCol], false, 'ahora sí quedó guardada la baja')
  assert.notStrictEqual(rows[2][aCol], false, 'las demás clientas siguen activas')
  await page.click('.detail button:has-text("Reactivar")')
  await page.waitForSelector('text=Ficha reactivada.')
  assert.strictEqual(sheet(fake, 'Clientes')[1][aCol], true)
  console.log('✓ columna activo ausente: se sincroniza y la baja se guarda de verdad')
  assert.deepStrictEqual(errors, [])

  // 8. Lectora: sin botones de edición, pero ve los servicios
  fake.readOnlyToken = true
  ;({ page, errors } = await open(browser, fake, 'ayudante@example.com'))
  await page.waitForSelector('text=Solo lectura')
  await page.waitForSelector('.service-row')
  assert.strictEqual(await page.locator('.fab').count(), 0)
  assert.strictEqual(await page.locator('.detail >> text=Editar').count(), 0)
  assert.strictEqual(await page.locator('.detail >> text=Desactivar').count(), 0)
  assert.strictEqual(await page.locator('.services >> text=Nuevo servicio').count(), 0)
  await page.click('.service-row >> nth=0')
  await page.waitForSelector('.sheet >> text=Resultado')
  assert.strictEqual(await page.locator('.sheet button:has-text("Editar")').count(), 0)
  await page.screenshot({ path: out + 'e2e-5-lector.png' })
  console.log('✓ vista de solo lectura')

  // 9. Admin cuya cuenta perdió el permiso de Editor en Drive → aviso claro (en la ficha y en un servicio)
  ;({ page } = await open(browser, fake, 'ine@example.com'))
  await page.waitForSelector('.client-row')
  await page.click('.fab')
  await page.fill('#f-nombre', 'X')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('text=Tu cuenta no tiene permiso de edición')
  await page.click('.sheet [aria-label="Cerrar"]')
  await page.click('.services button:has-text("Nuevo servicio")')
  await page.click('.dialog .chip >> text=Laminado')
  await page.fill('#f-tiempo_paso_1', '10')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('text=Tu cuenta no tiene permiso de edición')
  assert.strictEqual(sheet(fake, 'Laminado').length, 1, 'no se escribió nada')
  console.log('✓ escritura rechazada por Google (403) informada')
  fake.readOnlyToken = false

  // 10. Sin acceso a la hoja
  fake.denyAll = true
  ;({ page } = await open(browser, fake, 'extrana@example.com'))
  await page.waitForSelector('text=Sin acceso a la hoja')
  await page.screenshot({ path: out + 'e2e-6-noaccess.png' })
  console.log('✓ pantalla sin acceso')

  // 11. Sin sesión → login
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } })
  await ctx.route('https://accounts.google.com/**', (r) => r.fulfill({ status: 200, body: '' }))
  const lp = await ctx.newPage()
  await lp.goto(APP)
  await lp.waitForSelector('text=Entrar con Google')
  await lp.screenshot({ path: out + 'e2e-7-login.png' })
  console.log('✓ pantalla de login')

  await browser.close()
})().catch((e) => {
  console.error('FALLÓ:', e)
  process.exit(1)
})
