/**
 * Fotografa cada móvel em 3D e grava public/capas/<id>.webp, com fundo transparente.
 * Usa o Chrome ou o Edge já instalado. Só refaz o que mudou; --tudo refaz todos.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createServer } from 'vite'
import { assinatura, gravarIndice, montarCatalogo } from './catalogo.mjs'

const publico = fileURLToPath(new URL('../public', import.meta.url))
const opcional = process.argv.includes('--opcional')
const dorme = (ms) => new Promise((r) => setTimeout(r, ms))

const { PROGRAMFILES: pf = '', 'PROGRAMFILES(X86)': pf86 = '', LOCALAPPDATA: local = '' } = process.env
const navegador = [
  process.env.CHROME_PATH,
  ...[pf, pf86, local].filter(Boolean).map((p) => join(p, 'Google/Chrome/Application/chrome.exe')),
  ...[pf86, pf].filter(Boolean).map((p) => join(p, 'Microsoft/Edge/Application/msedge.exe')),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => p && existsSync(p))

const { itens, erros, semCapa } = await montarCatalogo()
if (erros.length) {
  console.error(`Corrija o catálogo antes:\n- ${erros.join('\n- ')}`)
  process.exit(1)
}
const fila = process.argv.includes('--tudo') ? itens.map((i) => i.id) : semCapa
if (!fila.length) {
  console.log('Imagens do catálogo já estão atualizadas.')
  process.exit(0)
}
if (!navegador) {
  console.error('Imagens não geradas: Chrome ou Edge não encontrado. Informe o caminho em CHROME_PATH.')
  process.exit(opcional ? 0 : 1)
}

const perfil = mkdtempSync(join(tmpdir(), 'capas-'))
const servidor = await createServer({ logLevel: 'error', server: { port: 5190, host: '127.0.0.1', hmr: false } })
let processo
let falhou = false
try {
  await servidor.listen()
  const { port } = servidor.httpServer.address()
  processo = spawn(navegador, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
  const arquivoPorta = join(perfil, 'DevToolsActivePort')
  for (let i = 0; i < 80 && !existsSync(arquivoPorta); i++) await dorme(150)
  const depuracao = readFileSync(arquivoPorta, 'utf8').split('\n')[0]
  const alvo = (await (await fetch(`http://127.0.0.1:${depuracao}/json`)).json()).find((t) => t.type === 'page')
  const ws = new WebSocket(alvo.webSocketDebuggerUrl)
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro })
  let n = 0
  const pendentes = new Map()
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    pendentes.get(m.id)?.(m.result)
    pendentes.delete(m.id)
  }
  const cmd = (method, params = {}) => new Promise((ok) => { pendentes.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })) })
  const ler = async (expression) => (await cmd('Runtime.evaluate', { expression, returnByValue: true })).result?.value

  mkdirSync(join(publico, 'capas'), { recursive: true })
  const registro = join(publico, 'capas/origem.json')
  const origem = existsSync(registro) ? JSON.parse(readFileSync(registro, 'utf8')) : {}
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1400, deviceScaleFactor: 1, mobile: false })
  // Sem animação, as peças abertas na foto já aparecem no lugar.
  await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  for (const id of fila) {
    await cmd('Page.navigate', { url: `http://127.0.0.1:${port}/scripts/capa/index.html?id=${id}` })
    let imagem
    for (let i = 0; i < 150 && !imagem; i++) {
      await dorme(200)
      const erro = await ler('window.erroCapa')
      if (erro) throw new Error(`${id}: ${erro}`)
      imagem = await ler('window.capa')
    }
    if (!imagem) throw new Error(`${id}: o 3D não ficou pronto em 30 segundos.`)
    // Renderiza no dobro e reduz: bordas e veios mais limpos.
    const bruto = sharp(Buffer.from(imagem.split(',')[1], 'base64'))
    const { width } = await bruto.metadata()
    const { size } = await bruto.resize(Math.round(width / 2)).webp({ quality: 82, alphaQuality: 90 }).toFile(join(publico, `capas/${id}.webp`))
    origem[id] = assinatura(publico, JSON.parse(readFileSync(join(publico, `moveis/${id}.json`), 'utf8')))
    console.log(`capas/${id}.webp`.padEnd(42), `${(size / 1024).toFixed(0)} KB`)
  }
  writeFileSync(registro, JSON.stringify(origem, null, 2) + '\n')
  gravarIndice((await montarCatalogo()).itens)
  await cmd('Browser.close')
} catch (e) {
  falhou = true
  console.error(`Imagens não geradas: ${e.message ?? e}`)
} finally {
  processo?.kill()
  await servidor.close()
  await dorme(500)
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5 }) } catch { /* o sistema limpa a pasta temporária */ }
}
process.exit(falhou && !opcional ? 1 : 0)
