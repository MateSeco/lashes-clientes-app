// E2E de la capa de datos contra una API de Google Sheets simulada en memoria.
// Uso: ver README, sección "Pruebas". Requiere Playwright con Chromium.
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

;(async () => {
  const browser = await chromium.launch()
  const fake = makeFake()

  // 1. Hoja vacía → pantalla de configuración → Configurar
  let { page, errors } = await open(browser, fake, 'ine@example.com')
  await page.waitForSelector('text=Preparar la hoja')
  await page.screenshot({ path: out + 'e2e-1-setup.png' })
  await page.click('button:has-text("Configurar hoja")')
  await page.waitForSelector('text=Todavía no hay clientas cargadas.')
  assert.deepStrictEqual(sheet(fake, 'Clientes')[0], ['id', 'nombre', 'apellido', 'email', 'creado', 'actualizado'])
  assert.deepStrictEqual(sheet(fake, '_usuarios'), [['email', 'rol'], ['ine@example.com', 'admin']])
  assert.strictEqual(sheet(fake, '_campos').length, 4)
  console.log('✓ configuración inicial de la hoja')

  // 2. Crear
  await page.click('text=Agregar la primera')
  await page.fill('#f-nombre', 'Lucía')
  await page.fill('#f-apellido', 'Méndez')
  await page.fill('#f-email', 'lucia@ejemplo')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('text=El email no parece válido.')
  await page.fill('#f-email', 'lucia@ejemplo.com')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('.client-row >> text=Lucía Méndez')
  let rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows.length, 2)
  assert.deepStrictEqual(rows[1].slice(1, 4), ['Lucía', 'Méndez', 'lucia@ejemplo.com'])
  const id = rows[1][0]
  assert.ok(id && id.length > 10)
  console.log('✓ alta con validación de email')

  // 3. Editar
  await page.click('.detail button:has-text("Editar")')
  await page.fill('#f-apellido', 'Méndez Silva')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('.client-row >> text=Lucía Méndez Silva')
  rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows[1][2], 'Méndez Silva')
  assert.strictEqual(rows[1][0], id)
  console.log('✓ edición (misma fila, mismo id)')

  // 4. La admin agrega un campo y una fila a mano en Sheets, y cambia el orden de columnas
  const campos = fake.book.sheets.find((s) => s.title === '_campos').rows
  campos.push(['servicio', 'Servicio', 'selección', 'no', 'sí', 'sí', 'sí', 'Clásicas, Volumen', 4])
  const cl = fake.book.sheets.find((s) => s.title === 'Clientes')
  cl.rows = cl.rows.map((r) => [r[0], r[2], r[1], ...r.slice(3)]) // intercambia nombre/apellido
  cl.rows.push(['', 'Pereira', 'Sofía', 'sofi@ejemplo.com'])
  await page.click('[aria-label="Actualizar datos"]')
  await page.waitForSelector('.client-row >> text=Sofía Pereira')
  rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows[0][6], 'servicio', 'columna nueva agregada al final')
  assert.ok(rows[2][0], 'la fila cargada a mano recibió id')
  await page.click('.btn--filter')
  await page.waitForSelector('.filter >> text=Volumen')
  await page.click('.drawer [aria-label="Cerrar filtros"]')
  // editar la fila manual y asignar servicio
  await page.click('.client-row >> text=Sofía Pereira')
  await page.click('.detail button:has-text("Editar")')
  await page.click('.sheet .chip >> text=Volumen')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('.client-row >> text=Volumen')
  rows = sheet(fake, 'Clientes')
  assert.deepStrictEqual([rows[2][1], rows[2][2], rows[2][6]], ['Pereira', 'Sofía', 'Volumen'], 'respeta el orden de columnas de la hoja')
  await page.screenshot({ path: out + 'e2e-2-synced.png' })
  console.log('✓ campo nuevo, columnas reordenadas y fila manual sincronizados')

  // 5. Eliminar
  await page.click('.client-row >> text=Lucía Méndez Silva')
  await page.click('.detail button:has-text("Eliminar")')
  await page.click('.dialog button:has-text("Eliminar")')
  await page.waitForSelector('text=Ficha eliminada.')
  rows = sheet(fake, 'Clientes')
  assert.strictEqual(rows.length, 2)
  assert.strictEqual(rows[1][2], 'Sofía')
  console.log('✓ baja')
  assert.deepStrictEqual(errors, [])

  // 6. Lectora: sin botones de edición; un intento de escritura rechazado se informa
  fake.readOnlyToken = true
  ;({ page, errors } = await open(browser, fake, 'ayudante@example.com'))
  await page.waitForSelector('text=Solo lectura')
  assert.strictEqual(await page.locator('.fab').count(), 0)
  assert.strictEqual(await page.locator('.detail >> text=Editar').count(), 0)
  await page.screenshot({ path: out + 'e2e-3-lector.png' })
  console.log('✓ vista de solo lectura')

  // 7. Admin cuya cuenta perdió el permiso de Editor en Drive → aviso claro
  ;({ page } = await open(browser, fake, 'ine@example.com'))
  await page.waitForSelector('.client-row')
  await page.click('.fab')
  await page.fill('#f-nombre', 'X')
  await page.fill('#f-apellido', 'Y')
  await page.click('.sheet button[type=submit]')
  await page.waitForSelector('text=Tu cuenta no tiene permiso de edición')
  console.log('✓ escritura rechazada por Google (403) informada')
  fake.readOnlyToken = false

  // 8. Sin acceso a la hoja
  fake.denyAll = true
  ;({ page } = await open(browser, fake, 'extrana@example.com'))
  await page.waitForSelector('text=Sin acceso a la hoja')
  await page.screenshot({ path: out + 'e2e-4-noaccess.png' })
  console.log('✓ pantalla sin acceso')

  // 9. Sin sesión → login
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } })
  await ctx.route('https://accounts.google.com/**', (r) => r.fulfill({ status: 200, body: '' }))
  const lp = await ctx.newPage()
  await lp.goto(APP)
  await lp.waitForSelector('text=Entrar con Google')
  await lp.screenshot({ path: out + 'e2e-5-login.png' })
  console.log('✓ pantalla de login')

  await browser.close()
})().catch((e) => {
  console.error('FALLÓ:', e)
  process.exit(1)
})
