/** Gera os móveis de exemplo e os acabamentos em GLB, a partir de medidas.json. */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Document } from '@gltf-transform/core'
import { KHRTextureTransform } from '@gltf-transform/extensions'
import sharp from 'sharp'
import { criarTrajeto } from '../src/dominio/movimento.ts'
import { comprimir, criarIO } from './glb.mjs'
import { lerMedidas } from './medidas.mjs'
import { MADEIRAS, MARFIM, PEDRAS, texturasCouro, texturasLaca, texturasMadeira, texturasMetal, texturasPedra } from './madeira.mjs'
import { aparadorEsteira, escrivaninha, mesaExtensivel } from './marcenaria.mjs'
import { comoda, guardaRoupaAbrir, guardaRoupaCorrer } from './moveis.mjs'

const raiz = new URL('../', import.meta.url)
const caminho = (p) => new URL(p, raiz)

/** Do mais complexo ao mais simples: é a ordem do catálogo. */
const MOVEIS = [
  {
    chave: 'escrivaninha', id: 'escrivaninha', construir: escrivaninha, madeira: 'nogueira',
    nome: 'Escrivaninha secretária', titulo_fundo: 'Secretária', categoria: 'Escrivaninhas',
    descricao: 'Tampo que desce sobre apoios automáticos, escaninhos, marchetaria, malhetes e dois compartimentos secretos.',
    camera: { azimute: [-75, 75], polar: [25, 90], inicio: [24, 76], alcance: 0.43 },
    abertas_na_foto: ['tampo', 'gaveta_01'],
    slots: [
      { id: 'frentes', nome: 'Frentes', alvos: ['mat_frente'], tipo: 'madeira' },
      { id: 'corpo', nome: 'Estrutura', alvos: ['mat_corpo'], tipo: 'madeira' },
      { id: 'couro', nome: 'Couro', alvos: ['mat_couro'], tipo: 'couro' },
      { id: 'metal', nome: 'Metais', alvos: ['mat_metal'], tipo: 'latao' },
    ],
  },
  {
    chave: 'aparador_esteira', id: 'aparador-esteira', construir: aparadorEsteira, madeira: 'freijo', pedra: 'verde',
    nome: 'Aparador de esteira', titulo_fundo: 'Aparador', categoria: 'Aparadores',
    descricao: 'Portas de ripas que dobram a curva e somem dentro do móvel. Por dentro, gavetas com malhetes e adega em X.',
    camera: { azimute: [-75, 75], polar: [30, 90], inicio: [24, 78] },
    abertas_na_foto: ['esteira_dir'],
    slots: [
      { id: 'frentes', nome: 'Esteiras', alvos: ['mat_frente'], tipo: 'madeira' },
      { id: 'tampo', nome: 'Tampo', alvos: ['mat_tampo'], tipo: 'pedra' },
      { id: 'corpo', nome: 'Estrutura', alvos: ['mat_corpo'], tipo: 'madeira' },
      { id: 'metal', nome: 'Metais', alvos: ['mat_metal'], tipo: 'latao' },
    ],
  },
  {
    chave: 'mesa_extensivel', id: 'mesa-extensivel', construir: mesaExtensivel, madeira: 'carvalho',
    nome: 'Mesa extensível', titulo_fundo: 'Extensível', categoria: 'Mesas',
    descricao: 'Os tampos se afastam e a folha guardada se desdobra e sobe sozinha. Cavaletes travados por espiga e cunha.',
    camera: { azimute: [-170, 170], polar: [25, 90], inicio: [28, 68] },
    slots: [
      { id: 'tampo', nome: 'Tampo', alvos: ['mat_frente'], tipo: 'madeira' },
      { id: 'corpo', nome: 'Base', alvos: ['mat_corpo'], tipo: 'madeira' },
    ],
  },
  {
    chave: 'guarda_roupa_correr', id: 'guarda-roupa-correr', construir: guardaRoupaCorrer, madeira: 'nogueira',
    nome: 'Guarda-roupa de correr', titulo_fundo: 'De correr', categoria: 'Guarda-roupas',
    descricao: 'Duas portas em trilhos paralelos. Não precisa de espaço livre à frente para abrir.',
  },
  {
    chave: 'guarda_roupa_abrir', id: 'guarda-roupa-abrir', construir: guardaRoupaAbrir, madeira: 'carvalho',
    nome: 'Guarda-roupa de abrir', titulo_fundo: 'De abrir', categoria: 'Guarda-roupas',
    descricao: 'Duas portas com dobradiça, gavetas internas à esquerda e cabideiro à direita.',
  },
  {
    chave: 'comoda', id: 'comoda', construir: comoda, madeira: 'freijo',
    nome: 'Cômoda', categoria: 'Cômodas',
    descricao: 'Gavetas em corrediças, tampo inteiro e pés metálicos.',
  },
]

const LACAS = [
  ['branco', 'Branco', '#eeeeea'], ['areia', 'Areia', '#cbbfae'], ['musgo', 'Musgo', '#5f6b4f'],
  ['petroleo', 'Petróleo', '#27474e'], ['vinho', 'Vinho', '#6a2c3a'], ['grafite', 'Grafite', '#3b3d40'],
].map(([id, nome, cor]) => ({ id: `laca-${id}`, nome, grupo: 'Laca fosca', amostra: cor, tipo: 'glb', arquivo: 'materiais/laca.glb', cor }))

const METAIS = [
  { id: 'metal-preto', nome: 'Preto', amostra: '#26272a', tipo: 'original' },
  { id: 'metal-escovado', nome: 'Aço escovado', amostra: '#b9bcbe', tipo: 'glb', arquivo: 'materiais/metal.glb', cor: '#b9bcbe' },
  { id: 'metal-latao', nome: 'Latão', amostra: '#b9975b', tipo: 'glb', arquivo: 'materiais/metal.glb', cor: '#b9975b' },
]

/** Mesmas opções, com o latão já no modelo. */
const METAIS_LATAO = [
  { ...METAIS[2], tipo: 'original' },
  { id: 'metal-preto', nome: 'Preto', amostra: '#26272a', tipo: 'glb', arquivo: 'materiais/metal.glb', cor: '#26272a' },
  METAIS[1],
].map(({ arquivo, cor, ...o }) => (o.tipo === 'original' ? o : { ...o, arquivo, cor }))

const COUROS = [['conhaque', 'Conhaque', '#8a4f2c'], ['verde', 'Verde-garrafa', '#2f4a3c'], ['preto', 'Preto', '#26231f']]
  .map(([id, nome, cor], i) => ({ id: `couro-${id}`, nome, grupo: 'Couro', amostra: cor, ...(i ? { tipo: 'glb', arquivo: 'materiais/couro.glb', cor } : { tipo: 'original' }) }))

const opcoesPedra = (original) =>
  Object.entries(PEDRAS)
    .sort(([a], [b]) => Number(b === original) - Number(a === original))
    .map(([id, p]) => ({
      id, nome: p.nome, grupo: 'Pedra', amostra: p.amostra, amostra_imagem: `materiais/${id}.webp`,
      ...(id === original ? { tipo: 'original' } : { tipo: 'glb', arquivo: `materiais/${id}.glb` }),
    }))

/** Fator de cor do glTF, que é linear, a partir de uma cor comum. */
const linear = (hex) => [...[1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16) / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}), 1]

const opcoesMadeira = (original) =>
  Object.entries(MADEIRAS)
    .sort(([a], [b]) => Number(b === original) - Number(a === original))
    .map(([id, m]) => ({
      id, nome: m.nome, grupo: 'Madeira', amostra: m.amostra, amostra_imagem: `materiais/${id}.webp`,
      ...(id === original ? { tipo: 'original' } : { tipo: 'glb', arquivo: `materiais/${id}.glb` }),
    }))

function gravarMalha(doc, buffer, malha, materiais, nome) {
  const mesh = doc.createMesh(nome)
  for (const [mat, p] of malha.partes) {
    const attr = (tipo, dados) => doc.createAccessor().setType(tipo).setArray(new Float32Array(dados)).setBuffer(buffer)
    const total = p.posicao.length / 3
    const Indice = total > 65535 ? Uint32Array : Uint16Array
    mesh.addPrimitive(
      doc.createPrimitive()
        .setAttribute('POSITION', attr('VEC3', p.posicao))
        .setAttribute('NORMAL', attr('VEC3', p.normal))
        .setAttribute('TEXCOORD_0', attr('VEC2', p.uv))
        .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Indice(p.indice)).setBuffer(buffer))
        .setMaterial(materiais[mat]),
    )
  }
  return mesh
}

const io = await criarIO()
for (const pasta of ['public/moveis', 'public/modelos', 'public/materiais']) mkdirSync(caminho(pasta), { recursive: true })
const relatar = (rel) => console.log(`${rel.padEnd(42)} ${(statSync(caminho(rel)).size / 1024).toFixed(0)} KB`)
const salvar = async (rel, doc) => {
  await comprimir(doc)
  await io.write(fileURLToPath(caminho(rel)), doc)
  relatar(rel)
}

const UV_PLANO = { partes: new Map([['m', {
  posicao: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], normal: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
  uv: [0, 0, 1, 0, 1, 1, 0, 1], indice: [0, 1, 2, 0, 2, 3],
}]]) }

/** Material com os mapas disponíveis. repetir: quantas vezes a textura cabe no UV padrão. */
function materialTexturizado(doc, nome, mapas, { repetir, metal = 0, relevo = 1, rugosidade = 1 } = {}) {
  const tex = (tipo) => {
    if (!mapas[tipo]) return null
    const existente = doc.getRoot().listTextures().find((t) => t.getName() === `${mapas.id}_${tipo}`)
    return existente ?? doc.createTexture(`${mapas.id}_${tipo}`).setImage(mapas[tipo].bytes).setMimeType(mapas[tipo].mime)
  }
  const m = doc.createMaterial(nome).setRoughnessFactor(rugosidade).setMetallicFactor(metal).setNormalScale(relevo)
  m.setBaseColorTexture(tex('cor')).setNormalTexture(tex('normal')).setMetallicRoughnessTexture(tex('rugosidade'))
  if (repetir) {
    const ext = doc.createExtension(KHRTextureTransform)
    for (const info of [m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo()])
      info?.setExtension('KHR_texture_transform', ext.createTransform().setScale(repetir))
  }
  return m
}
const emPng = (id, mapas) =>
  Object.fromEntries([['id', id], ...Object.entries(mapas).map(([k, b]) => [k, { bytes: new Uint8Array(b), mime: 'image/png' }])])

// Comprimir texturas é o passo lento. O resultado fica guardado até o código que as desenha mudar.
const cache = new URL('node_modules/.cache/texturas/', raiz)
mkdirSync(cache, { recursive: true })
const receita = ['madeira.mjs', 'glb.mjs'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join() + materialTexturizado

/**
 * Cada acabamento é um GLB pequeno: um plano com o material. O site baixa só quando alguém escolhe.
 * amostra: recorte da cor que vira a miniatura do botão. publicar: false se só os modelos usam.
 */
async function salvarAcabamento(id, criarMapas, { amostra, publicar = true, ...opcoes } = {}) {
  const chave = createHash('sha256').update(JSON.stringify([id, opcoes, amostra]) + criarMapas + receita).digest('hex').slice(0, 16)
  const guardado = (ext) => new URL(`${id}-${chave}.${ext}`, cache)
  if (!existsSync(guardado('glb')) || (amostra && !existsSync(guardado('webp')))) {
    const mapas = await criarMapas()
    if (amostra)
      await sharp(mapas.cor).extract(amostra).resize(112, 112, { fit: 'fill' }).sharpen().webp({ quality: 85 }).toFile(fileURLToPath(guardado('webp')))
    const doc = new Document()
    const mesh = gravarMalha(doc, doc.createBuffer(), UV_PLANO, { m: materialTexturizado(doc, 'acabamento', emPng(id, mapas), opcoes) }, 'amostra')
    doc.createScene().addChild(doc.createNode('amostra').setMesh(mesh))
    await comprimir(doc)
    await io.write(fileURLToPath(guardado('glb')), doc)
  }
  if (publicar) {
    copyFileSync(guardado('glb'), caminho(`public/materiais/${id}.glb`))
    if (amostra) copyFileSync(guardado('webp'), caminho(`public/materiais/${id}.webp`))
    relatar(`public/materiais/${id}.glb`)
  }
  // Devolve as texturas já em KTX2, para os móveis não codificarem tudo outra vez.
  const doc = await io.read(fileURLToPath(guardado('glb')))
  return Object.fromEntries([['id', id], ...doc.getRoot().listTextures().map((t) => [
    t.getName().slice(id.length + 1), { bytes: t.getImage(), mime: t.getMimeType() },
  ])])
}

const madeirasKtx = {}
for (const [id, m] of Object.entries(MADEIRAS))
  madeirasKtx[id] = await salvarAcabamento(id, () => texturasMadeira(m), { amostra: { left: 340, top: 500, width: 340, height: 680 } })
await salvarAcabamento('laca', () => texturasLaca(), { repetir: [3, 12] })
const metalKtx = await salvarAcabamento('metal', () => texturasMetal(), { repetir: [6, 6], metal: 0.9 })
const COURO_REPETE = { repetir: [6, 24], relevo: 0.8 }
const couroKtx = await salvarAcabamento('couro', () => texturasCouro(), COURO_REPETE)
const PEDRA_REPETE = { repetir: [0.5, 2] }
const pedrasKtx = {}
for (const [id, p] of Object.entries(PEDRAS))
  pedrasKtx[id] = await salvarAcabamento(id, () => texturasPedra(p), { ...PEDRA_REPETE, amostra: { left: 100, top: 100, width: 460, height: 460 } })
// O interior das gavetas não troca de acabamento: vai só dentro dos modelos, com a cor em metade do tamanho.
const marfimKtx = await salvarAcabamento('marfim', async () => ({
  cor: await sharp((await texturasMadeira(MARFIM)).cor).resize(512, 1024).png().toBuffer(),
}), { publicar: false })

const { moveis: medidas, avisos } = lerMedidas(caminho('medidas.json'))
for (const a of avisos) console.warn(`Aviso: ${a}.`)

for (const m of MOVEIS) {
  const { valores, lista } = medidas[m.chave]
  let resultado
  try {
    resultado = m.construir(valores)
  } catch (e) {
    throw new Error(`${m.nome}: ${e.message}`)
  }
  const doc = new Document()
  const buffer = doc.createBuffer()
  const materiais = {
    mat_corpo: materialTexturizado(doc, 'mat_corpo', madeirasKtx[m.madeira]),
    mat_frente: materialTexturizado(doc, 'mat_frente', madeirasKtx[m.madeira]),
    mat_metal: m.slots
      ? materialTexturizado(doc, 'mat_metal', metalKtx, { repetir: [6, 6], metal: 0.9 }).setBaseColorFactor(linear(METAIS[2].cor))
      : materialTexturizado(doc, 'mat_metal', metalKtx, { repetir: [6, 6], metal: 0.5 }).setBaseColorFactor([0.02, 0.021, 0.024, 1]),
    mat_interior: materialTexturizado(doc, 'mat_interior', marfimKtx, { rugosidade: 0.58 }),
    mat_couro: materialTexturizado(doc, 'mat_couro', couroKtx, COURO_REPETE).setBaseColorFactor(linear(COUROS[0].amostra)),
    mat_tampo: materialTexturizado(doc, 'mat_tampo', pedrasKtx[m.pedra ?? 'verde'], PEDRA_REPETE),
    mat_ferragem: materialTexturizado(doc, 'mat_ferragem', metalKtx, { repetir: [6, 6], metal: 0.9 }).setBaseColorFactor([0.33, 0.335, 0.34, 1]),
  }
  const raizMovel = doc.createNode(m.id.replaceAll('-', '_'))
  doc.createScene(m.nome).addChild(raizMovel)
  const corpo = doc.createNode('corpo')
  raizMovel.addChild(corpo)
  for (const { no, malha } of resultado.corpo.grupos)
    corpo.addChild(doc.createNode(no).setMesh(gravarMalha(doc, buffer, malha, materiais, no)))
  const nos = new Map()
  for (const { no, pai, pivo, malha, elos, peca } of resultado.moveis) {
    const base = pai ? resultado.moveis.find((x) => x.no === pai).pivo : [0, 0, 0]
    const node = doc.createNode(no).setTranslation(pivo.map((v, i) => v - base[i]))
    if (malha) node.setMesh(gravarMalha(doc, buffer, malha, materiais, no))
    if (elos) {
      // Cada ripa repousa no ponto do trajeto em que fica com a porta fechada, virada com a curva.
      const trajeto = criarTrajeto(peca.trajeto)
      const d0 = trajeto.direcao(0)
      for (const elo of elos) {
        const d = trajeto.direcao(elo.s)
        const meio = Math.atan2(d0[2] * d[0] - d0[0] * d[2], d0[0] * d[0] + d0[2] * d[2]) / 2
        node.addChild(doc.createNode(elo.no).setTranslation(trajeto.ponto(elo.s)).setRotation([0, Math.sin(meio), 0, Math.cos(meio)])
          .setMesh(gravarMalha(doc, buffer, elo.malha, materiais, elo.no)))
      }
    }
    nos.set(no, node)
    ;(nos.get(pai) ?? raizMovel).addChild(node)
  }
  await salvar(`public/modelos/${m.id}.glb`, doc)

  const madeiras = opcoesMadeira(m.madeira)
  const json = {
    id: m.id, nome: m.nome, ...(m.titulo_fundo && { titulo_fundo: m.titulo_fundo }), categoria: m.categoria, ordem: MOVEIS.indexOf(m) + 1, descricao: m.descricao, modelo: `modelos/${m.id}.glb`,
    dimensoes: { largura: valores.largura, altura: valores.altura, profundidade: valores.profundidade },
    medidas: lista,
    camera: m.camera ?? { azimute: [-75, 75], polar: [35, 90] },
    pecas: resultado.moveis.flatMap((p) => p.peca ?? []),
    ...(m.abertas_na_foto && { abertas_na_foto: m.abertas_na_foto }),
    desmontagem: [...resultado.corpo.grupos, ...resultado.moveis]
      .filter((p) => p.rotulo || p.desloca.some(Boolean))
      .map(({ no, desloca, rotulo }) => ({ no, desloca, ...(rotulo && { rotulo }) })),
    materiais: m.slots?.map(({ tipo, ...slot }) => {
      const opcoes = {
        madeira: () => [...madeiras, ...LACAS], pedra: () => [...opcoesPedra(m.pedra), ...opcoesMadeira()], couro: () => COUROS, latao: () => METAIS_LATAO,
      }[tipo]()
      return { ...slot, padrao: opcoes[0].id, opcoes }
    }) ?? [
      { id: 'frentes', nome: m.id === 'comoda' ? 'Gavetas' : 'Portas', alvos: ['mat_frente'], padrao: m.madeira, opcoes: [...madeiras, ...LACAS] },
      { id: 'corpo', nome: 'Estrutura', alvos: ['mat_corpo'], padrao: m.madeira, opcoes: [...madeiras, ...LACAS] },
      { id: 'metal', nome: 'Metais', alvos: ['mat_metal'], padrao: 'metal-preto', opcoes: METAIS },
    ],
  }
  writeFileSync(caminho(`public/moveis/${m.id}.json`), JSON.stringify(json, null, 2) + '\n')

  const estimadas = lista.filter((x) => x.origem === 'estimativa').length
  console.log(`  ${m.nome}: ${lista.length - estimadas} medidas informadas, ${estimadas} estimativas`)
}
