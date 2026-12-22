/**
 * Lê todo public/moveis/*.json, confere cada um com o GLB correspondente e escreve
 * public/moveis/index.json. Roda sozinho antes de "dev" e "build".
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { validarMovel } from '../src/dominio/movel.ts'
import { criarTrajeto } from '../src/dominio/movimento.ts'
import { criarIO } from './glb.mjs'

const raizPadrao = fileURLToPath(new URL('../public', import.meta.url))

const aplicar = (m, [x, y, z]) => [0, 1, 2].map((i) => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12])

/** Caixas das partes soltas de uma primitiva: cada chapa vira um retângulo na elevação. */
function caixasSoltas(prim, matriz) {
  const pos = prim.getAttribute('POSITION')
  const pai = Array.from({ length: pos.getCount() }, (_, i) => i)
  const achar = (i) => {
    while (pai[i] !== i) i = pai[i] = pai[pai[i]]
    return i
  }
  const pontos = pai.map((_, i) => aplicar(matriz, pos.getElement(i, [])))
  // Une vértices no mesmo ponto, menos quando as normais divergem: aí são chapas que só se encostam.
  const nor = prim.getAttribute('NORMAL')
  const normais = nor ? pai.map((_, i) => nor.getElement(i, [])) : null
  const vistos = new Map()
  pontos.forEach((p, i) => {
    const chave = p.map((v) => Math.round(v * 5e3)).join()
    const grupo = vistos.get(chave) ?? []
    for (const j of grupo) {
      const cos = normais ? normais[i].reduce((s, v, k) => s + v * normais[j][k], 0) : 1
      if (cos > 0.5) pai[achar(i)] = achar(j)
    }
    grupo.push(i)
    vistos.set(chave, grupo)
  })
  const indices = prim.getIndices()?.getArray() ?? pai.map((_, i) => i)
  for (let i = 0; i + 2 < indices.length; i += 3) {
    pai[achar(indices[i + 1])] = achar(indices[i])
    pai[achar(indices[i + 2])] = achar(indices[i])
  }
  const caixas = new Map()
  pontos.forEach((p, i) => {
    const c = caixas.get(achar(i)) ?? { min: [...p], max: [...p] }
    p.forEach((v, k) => { c.min[k] = Math.min(c.min[k], v); c.max[k] = Math.max(c.max[k], v) })
    caixas.set(achar(i), c)
  })
  return [...caixas.values()]
}

function elevacao(caixas) {
  const mm = (v) => Math.round(v * 1000) / 1000
  const ordenadas = caixas
    .filter((c) => c.max[0] - c.min[0] > 0.004 && c.max[1] - c.min[1] > 0.004)
    .sort((a, b) => a.max[2] - b.max[2])
  const e = 0.0005
  const cobre = (a, b) => a.min[0] <= b.min[0] + e && a.max[0] >= b.max[0] - e && a.min[1] <= b.min[1] + e && a.max[1] >= b.max[1] - e
  const visiveis = ordenadas.filter((c, i) => !ordenadas.slice(i + 1).some((f) => cobre(f, c)))
  const area = (c) => (c.max[0] - c.min[0]) * (c.max[1] - c.min[1])
  const corte = visiveis.map(area).sort((a, b) => b - a)[119] ?? 0
  return visiveis.filter((c) => area(c) >= corte).slice(-120).map((c) => ({
    x: mm(c.min[0]), y: mm(c.min[1]), largura: mm(c.max[0] - c.min[0]), altura: mm(c.max[1] - c.min[1]), material: c.material,
  }))
}

/** Muda quando o modelo ou o acabamento padrão muda; indica se a imagem ainda corresponde ao móvel. */
export function assinatura(pasta, movel) {
  const h = createHash('sha256').update(readFileSync(join(pasta, movel.modelo)))
  h.update(JSON.stringify([movel.dimensoes, movel.abertas_na_foto, movel.pecas, movel.materiais.map((s) => [s.alvos, s.opcoes.find((o) => o.id === s.padrao)])]))
  return h.digest('hex').slice(0, 12)
}

function lerCapas(pasta) {
  try {
    return JSON.parse(readFileSync(join(pasta, 'capas/origem.json'), 'utf8'))
  } catch {
    return {}
  }
}

export async function montarCatalogo(pasta = raizPadrao) {
  const capas = lerCapas(pasta)
  const semCapa = []
  const io = await criarIO()
  const itens = []
  const erros = []
  const arquivos = readdirSync(join(pasta, 'moveis')).filter((f) => f.endsWith('.json') && f !== 'index.json').sort()
  for (const arquivo of arquivos) {
    const falha = (texto) => erros.push(`${arquivo}: ${texto}`)
    let movel
    try {
      movel = JSON.parse(readFileSync(join(pasta, 'moveis', arquivo), 'utf8').replace(/^\uFEFF/, ''))
    } catch (e) {
      falha(`JSON inválido (${e.message}).`)
      continue
    }
    const problemas = validarMovel(movel)
    problemas.forEach(falha)
    if (problemas.length) continue
    if (arquivo !== `${movel.id}.json`) falha(`o nome do arquivo deve ser ${movel.id}.json.`)
    const glb = join(pasta, movel.modelo)
    if (!existsSync(glb)) {
      falha(`modelo ${movel.modelo} não encontrado.`)
      continue
    }
    let doc
    try {
      doc = await io.read(glb)
    } catch (e) {
      falha(`não foi possível ler ${movel.modelo} (${e.message}).`)
      continue
    }
    const root = doc.getRoot()
    const usadas = root.listExtensionsUsed().map((x) => x.extensionName)
    if (!usadas.some((x) => /meshopt_compression|draco_mesh_compression/i.test(x)))
      falha('o GLB não usa Draco nem Meshopt. Passe por "npm run otimizar".')
    if (root.listTextures().some((t) => t.getMimeType() !== 'image/ktx2'))
      falha('o GLB tem texturas fora de KTX2. Passe por "npm run otimizar".')

    const nos = root.listNodes()
    for (const p of movel.pecas.flatMap((x) => [x, ...(x.acompanha ?? [])])) {
      const iguais = nos.filter((n) => n.getName() === p.no)
      if (iguais.length !== 1) falha(`o nó "${p.no}" aparece ${iguais.length} vezes no GLB; deve aparecer uma.`)
      else if (p.movimento === 'percorrer') {
        const trajeto = criarTrajeto(p.trajeto)
        const elos = iguais[0].listChildren().map((n) => trajeto.projetar(n.getTranslation()))
        if (!elos.length) falha(`o nó "${p.no}" percorre um trajeto, mas não tem filhos para mover.`)
        if (elos.some((e) => e.desvio > 0.003)) falha(`há filhos de "${p.no}" a mais de 3 mm do trajeto.`)
        const alcance = Math.max(p.limites.aberto, p.limites.fechado)
        if (elos.some((e) => e.s + alcance > trajeto.comprimento + 0.001)) falha(`o trajeto de "${p.no}" é curto para o curso pedido.`)
      }
    }
    for (const { no } of movel.desmontagem ?? [])
      if (nos.filter((n) => n.getName() === no).length !== 1) falha(`desmontagem: o nó "${no}" deve aparecer uma vez no GLB.`)
    const nomesMat = new Set(root.listMaterials().map((m) => m.getName()))
    for (const s of movel.materiais) {
      for (const alvo of s.alvos) if (!nomesMat.has(alvo)) falha(`o material "${alvo}" não existe no GLB.`)
      for (const o of s.opcoes)
        if (o.tipo === 'glb' && !existsSync(join(pasta, o.arquivo))) falha(`acabamento ${o.arquivo} não encontrado.`)
        else if (o.amostra_imagem && !existsSync(join(pasta, o.amostra_imagem))) falha(`miniatura ${o.amostra_imagem} não encontrada.`)
    }

    const caixas = []
    for (const n of nos)
      for (const prim of n.getMesh()?.listPrimitives() ?? [])
        for (const c of caixasSoltas(prim, n.getWorldMatrix())) caixas.push({ ...c, material: prim.getMaterial()?.getName() ?? '' })
    const extensao = [0, 1, 2].map((k) => Math.max(...caixas.map((c) => c.max[k])) - Math.min(...caixas.map((c) => c.min[k])))
    const { largura, altura } = movel.dimensoes
    // Só largura e altura: puxadores salientes alteram a profundidade medida.
    if (Math.abs(extensao[0] - largura) > 0.02 || Math.abs(extensao[1] - altura) > 0.02)
      falha(`o GLB mede ${extensao.map((v) => v.toFixed(3)).join(' x ')} m e o JSON declara ${largura} x ${altura} m. Verifique a escala.`)

    const marca = assinatura(pasta, movel)
    const temCapa = capas[movel.id] === marca && existsSync(join(pasta, `capas/${movel.id}.webp`))
    if (!temCapa) semCapa.push(movel.id)

    const cores = {}
    for (const s of movel.materiais) for (const a of s.alvos) cores[a] = s.opcoes.find((o) => o.id === s.padrao).amostra
    itens.push({
      id: movel.id, ordem: movel.ordem, nome: movel.nome, categoria: movel.categoria, descricao: movel.descricao, dimensoes: movel.dimensoes,
      estimado: movel.medidas.some((m) => m.origem === 'estimativa'), bytes: statSync(glb).size,
      ...(temCapa && { capa: `capas/${movel.id}.webp?v=${marca}` }), elevacao: elevacao(caixas), cores,
    })
  }
  const lugar = (i) => i.ordem ?? Infinity
  itens.sort((a, b) => (lugar(a) === lugar(b) ? 0 : lugar(a) - lugar(b)))
  for (const i of itens) delete i.ordem
  return { itens, erros, semCapa }
}

export const gravarIndice = (itens) => writeFileSync(join(raizPadrao, 'moveis/index.json'), JSON.stringify(itens) + '\n')

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Decodificadores servidos pelo próprio site, sem CDN.
  const libs = fileURLToPath(new URL('../node_modules/three/examples/jsm/libs/', import.meta.url))
  // Arquivo por arquivo: cpSync falha no Windows quando o caminho tem acento.
  for (const [origem, destino] of [['basis', 'basis'], ['draco/gltf', 'draco']]) {
    const saida = join(raizPadrao, 'decoders', destino)
    mkdirSync(saida, { recursive: true })
    for (const f of readdirSync(join(libs, origem)))
      if (/\.(js|wasm)$/.test(f)) copyFileSync(join(libs, origem, f), join(saida, f))
  }

  const { itens, erros, semCapa } = await montarCatalogo()
  if (erros.length) {
    console.error(`Catálogo com ${erros.length} problema(s):\n- ${erros.join('\n- ')}`)
    process.exit(1)
  }
  gravarIndice(itens)
  console.log(`Catálogo pronto: ${itens.length} móveis conferidos com seus GLBs.`)
  if (semCapa.length) console.warn(`Sem imagem atualizada: ${semCapa.join(', ')}. Rode "npm run capas"; até lá o catálogo mostra o desenho.`)
}
