import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, test } from 'node:test'
import { validarMovel } from '../src/dominio/movel.ts'
import { abrir, abrirTudo, criarTrajeto, fechar, podeMover, suavizar, valorEm } from '../src/dominio/movimento.ts'
import { montarCatalogo } from './catalogo.mjs'
import { criarIO } from './glb.mjs'
import { resolverMedidas } from './medidas.mjs'
import { prepararColisao } from './colisao.mjs'
import { aparadorEsteira, escrivaninha, mesaExtensivel } from './marcenaria.mjs'
import { comoda, guardaRoupaAbrir, guardaRoupaCorrer } from './moveis.mjs'

const publico = fileURLToPath(new URL('../public', import.meta.url))
const ler = (id) => JSON.parse(readFileSync(join(publico, 'moveis', `${id}.json`), 'utf8'))
const ids = ['escrivaninha', 'aparador-esteira', 'mesa-extensivel', 'guarda-roupa-correr', 'guarda-roupa-abrir', 'comoda']
const construtores = { guarda_roupa_abrir: guardaRoupaAbrir, guarda_roupa_correr: guardaRoupaCorrer, comoda }
const mecanismos = { escrivaninha, aparador_esteira: aparadorEsteira, mesa_extensivel: mesaExtensivel }

/** Caixas de cada chapa (44 triângulos com vértices em blocos), já no espaço do móvel. */
function limites(malha, desloc = [0, 0, 0], giroY = 0) {
  const [c, s] = [Math.cos(giroY), Math.sin(giroY)]
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { posicao } of malha.partes.values())
    for (let i = 0; i < posicao.length; i += 3) {
      const [x, y, z] = posicao.slice(i, i + 3)
      const p = [x * c + z * s, y, -x * s + z * c]
      p.forEach((v, k) => {
        const w = v + malha.origem[k] + desloc[k]
        min[k] = Math.min(min[k], w); max[k] = Math.max(max[k], w)
      })
    }
  return { min, max }
}
const cruzam = (a, b, e = 1e-4) => [0, 1, 2].every((k) => a.min[k] < b.max[k] - e && b.min[k] < a.max[k] - e)

describe('medidas', () => {
  test('faltando vira estimativa; informada é respeitada', () => {
    const { moveis } = resolverMedidas({ unidade: 'cm', comoda: { largura: 140, altura: null } })
    assert.equal(moveis.comoda.valores.largura, 1.4)
    const origem = Object.fromEntries(moveis.comoda.lista.map((m) => [m.nome, m.origem]))
    assert.equal(origem.Largura, 'informada')
    assert.equal(origem.Altura, 'estimativa')
  })
  test('valor inválido falha e chave desconhecida avisa', () => {
    assert.throws(() => resolverMedidas({ comoda: { largura: -1 } }), /comoda\.largura/)
    assert.throws(() => resolverMedidas({ comoda: { linhas: 2.5 } }), /inteiro/)
    assert.equal(resolverMedidas({ comoda: { larg: 1 } }).avisos.length, 1)
  })
})

describe('geometria', () => {
  const variacoes = {
    padrao: {},
    grande: { largura: 1.3, altura: 1.25, espessura_chapa: 1.4 },
  }
  for (const [chave, construir] of Object.entries(construtores))
    for (const [nome, fatores] of Object.entries(variacoes))
      test(`${chave} (${nome}) respeita as medidas e nada colide`, () => {
        const { valores: v } = resolverMedidas({}).moveis[chave]
        for (const [k, f] of Object.entries(fatores)) v[k] *= f
        const { corpo, moveis } = construir(v)
        const ext = limites(corpo)
        assert.ok(Math.abs(ext.max[0] - ext.min[0] - v.largura) < 1e-6, 'largura')
        assert.ok(Math.abs(ext.max[1] - ext.min[1] - v.altura) < 1e-6, 'altura')
        assert.ok(Math.abs(ext.min[1]) < 1e-6, 'apoiado no piso')

        const fechadas = moveis.map((m) => ({ no: m.no, ...limites(m.malha) }))
        for (const a of fechadas) for (const b of fechadas) if (a.no < b.no) assert.ok(!cruzam(a, b), `${a.no} x ${b.no} fechadas`)

        // Com as portas exigidas abertas, as gavetas percorrem todo o curso livres.
        const gavetas = moveis.filter((m) => m.no.startsWith('gaveta'))
        for (const g of gavetas) {
          const curso = limites(g.malha)
          curso.max[2] += g.peca.limites.aberto
          for (const r of g.peca.requer ?? []) {
            const porta = moveis.find((m) => m.no === r)
            const { movimento, limites: l } = porta.peca
            const aberta = movimento === 'girar'
              ? limites(porta.malha, [0, 0, 0], (l.aberto * Math.PI) / 180)
              : limites(porta.malha, [l.aberto, 0, 0])
            assert.ok(!cruzam(curso, aberta), `${g.no} bate em ${r}`)
          }
        }
      })

  test('pivô da porta fica na aresta da dobradiça e a chapa tem a espessura pedida', () => {
    const { valores: v } = resolverMedidas({}).moveis.guarda_roupa_abrir
    const { moveis } = guardaRoupaAbrir(v)
    const [esq, dir] = moveis
    assert.equal(esq.pivo[0], -v.largura / 2)
    assert.equal(dir.pivo[0], v.largura / 2)
    const frente = esq.malha.partes.get('mat_frente').posicao.filter((_, i) => i % 3 === 2)
    assert.ok(Math.abs(Math.max(...frente) - Math.min(...frente) - v.espessura_chapa) < 1e-9)
  })
})

describe('mecanismos', () => {
  const variacoes = { padrao: {}, maior: { largura: 1.2, altura: 1.12, profundidade: 1.1 }, menor: { largura: 0.92, profundidade: 0.96 } }
  for (const [chave, construir] of Object.entries(mecanismos))
    for (const [nome, fatores] of Object.entries(variacoes))
      test(`${chave} (${nome}): nada se atravessa em todo o curso`, () => {
        const { valores: v } = resolverMedidas({}).moveis[chave]
        for (const [k, f] of Object.entries(fatores)) v[k] *= f
        const movel = construir(v)
        const { pecas, conferir } = prepararColisao(movel)
        const partes = [limites(movel.corpo), ...movel.moveis.filter((m) => m.malha).map((m) => limites(m.malha))]
        for (const [k, medida] of [[0, v.largura], [1, v.altura]]) {
          const vao = Math.max(...partes.map((p) => p.max[k])) - Math.min(...partes.map((p) => p.min[k]))
          assert.ok(Math.abs(vao - medida) < 0.002, `mede ${vao} e devia medir ${medida}`)
        }
        for (const p of pecas) {
          const abertas = Object.fromEntries((p.requer ?? []).map((r) => [r, 1]))
          const n = p.acompanha || p.trajeto ? 24 : 6
          for (let i = 0; i <= n; i++) assert.deepEqual(conferir({ ...abertas, [p.no]: i / n }, [p.no]), [], `${p.no} a ${Math.round((i / n) * 100)}%`)
        }
        assert.deepEqual(conferir(Object.fromEntries(pecas.map((p) => [p.no, 1])), pecas.map((p) => p.no)), [], 'tudo aberto')
      })

  test('a conferência acusa um choque provocado', () => {
    const movel = mesaExtensivel(resolverMedidas({}).moveis.mesa_extensivel.valores)
    // A folha tenta se desdobrar antes de os tampos se afastarem.
    movel.moveis[0].peca.acompanha.find((a) => a.movimento === 'girar').intervalo = [0, 0.4]
    const { conferir } = prepararColisao(movel)
    assert.ok(conferir({ tampo_dir: 0.06 }, ['tampo_dir']).length > 0)
  })
  test('tampo da escrivaninha para na horizontal, no nível do leito', () => {
    const { valores: v } = resolverMedidas({}).moveis.escrivaninha
    const { peca, malha, pivo } = escrivaninha(v).moveis[0]
    const a = (peca.limites.aberto * Math.PI) / 180
    const { posicao } = malha.partes.get('mat_couro')
    const alturas = []
    for (let i = 0; i < posicao.length; i += 3) alturas.push(pivo[1] + posicao[i + 1] * Math.cos(a) - posicao[i + 2] * Math.sin(a))
    assert.ok(Math.max(...alturas) - Math.min(...alturas) < 0.0015 && Math.abs(Math.max(...alturas) - v.altura_escrita) < 0.0015)
  })
  test('etapas e trajeto', () => {
    const m = { limites: { fechado: 0, aberto: 10 }, intervalo: [0.5, 1] }
    assert.deepEqual([0, 0.5, 0.75, 1].map((p) => valorEm(m, p)), [0, 0, 5, 10])
    const t = criarTrajeto([[0, 0, 0], [1, 0, 0], [1, 0, -1]])
    assert.equal(t.comprimento, 2)
    assert.deepEqual(t.ponto(1.5), [1, 0, -0.5])
    assert.ok(Math.abs(t.projetar([1.001, 0, -0.25]).s - 1.25) < 1e-9)
  })
})

describe('GLB publicado', () => {
  test('Meshopt, KTX2, nós separados e pivôs intactos após a compressão', async () => {
    const io = await criarIO()
    const { moveis: medidas } = resolverMedidas(JSON.parse(readFileSync(new URL('../medidas.json', import.meta.url), 'utf8')))
    for (const [chave, construir] of Object.entries({ ...construtores, ...mecanismos })) {
      const doc = await io.read(join(publico, 'modelos', `${chave.replaceAll('_', '-')}.glb`))
      const root = doc.getRoot()
      assert.ok(root.listExtensionsUsed().some((e) => /meshopt/i.test(e.extensionName)))
      assert.ok(root.listTextures().length > 0 && root.listTextures().every((t) => t.getMimeType() === 'image/ktx2'))
      for (const { no, pivo } of construir(medidas[chave].valores).moveis) {
        const n = root.listNodes().find((x) => x.getName() === no)
        n.getWorldTranslation().forEach((v, i) => assert.ok(Math.abs(v - pivo[i]) < 1e-5, `${chave}/${no} pivô`))
        assert.deepEqual(n.getScale(), [1, 1, 1])
      }
    }
  })
})

describe('contrato JSON', () => {
  test('os exemplos são válidos', () => ids.forEach((id) => assert.deepEqual(validarMovel(ler(id)), [])))
  test('erros comuns são apontados', () => {
    const m = ler('comoda')
    m.pecas[0].eixo = [0, 0, 0]
    m.pecas[1].requer = ['nao_existe']
    m.materiais[0].padrao = 'xadrez'
    m.modelo = 'https://exemplo.com/a.glb'
    assert.equal(validarMovel(m).length, 4)
    const c = ler('comoda')
    c.pecas[0].requer = [c.pecas[1].no]
    c.pecas[1].requer = [c.pecas[0].no]
    assert.match(validarMovel(c).join(), /ciclo/)
    const a = ler('aparador-esteira')
    delete a.pecas[0].trajeto
    a.pecas[1].intervalo = [0.8, 0.2]
    a.abertas_na_foto = ['nao_existe']
    assert.equal(validarMovel(a).length, 3)
    const e = ler('escrivaninha')
    e.pecas[0].acompanha[1].no = e.pecas[1].no
    assert.match(validarMovel(e).join(), /repetidos/)
  })
  test('o catálogo segue a ordem pedida', () => {
    const indice = JSON.parse(readFileSync(join(publico, 'moveis/index.json'), 'utf8'))
    assert.deepEqual(indice.map((i) => i.id).filter((id) => ids.includes(id)), ids)
  })
  test('móvel novo entra só com arquivos', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'catalogo-'))
    try {
      for (const sub of ['moveis', 'modelos', 'materiais']) {
        mkdirSync(join(pasta, sub))
        for (const f of readdirSync(join(publico, sub))) copyFileSync(join(publico, sub, f), join(pasta, sub, f))
      }
      copyFileSync(join(pasta, 'modelos/comoda.glb'), join(pasta, 'modelos/gaveteiro.glb'))
      const novo = { ...ler('comoda'), id: 'gaveteiro', nome: 'Gaveteiro', modelo: 'modelos/gaveteiro.glb' }
      writeFileSync(join(pasta, 'moveis/gaveteiro.json'), JSON.stringify(novo))
      const { itens, erros } = await montarCatalogo(pasta)
      assert.deepEqual(erros, [])
      assert.ok(itens.some((i) => i.id === 'gaveteiro' && i.elevacao.length > 5))
    } finally {
      rmSync(pasta, { recursive: true, force: true })
    }
  })
  test('o código do site não cita móveis nem peças', () => {
    const src = fileURLToPath(new URL('../src', import.meta.url))
    for (const f of readdirSync(src, { recursive: true }).filter((x) => /\.tsx?$/.test(x)))
      assert.doesNotMatch(readFileSync(join(src, f), 'utf8'), /porta_|gaveta_|gavetinha|esteira_|ripa_|segredo_|guarda-roupa|guarda_roupa|escrivaninha|aparador|mesa[-_]|mat_(corpo|frente|metal|couro|tampo|interior)/i, f)
  })
})

describe('movimento', () => {
  const simular = (pecas, alvos, pos) => {
    const vel = {}
    for (let i = 0; i < 600; i++)
      for (const p of pecas) {
        const alvo = alvos[p.no] ? 1 : 0
        const x = pos[p.no] ?? 0
        if (x === alvo) continue
        if (!podeMover(pecas, pos, p, alvo > x)) continue
        const r = suavizar(x, alvo, vel[p.no] ?? 0, p.duracao, 1 / 60)
        assert.ok(r.valor > -0.01 && r.valor < 1.01, 'passou do limite')
        pos[p.no] = r.valor
        vel[p.no] = r.velocidade
        // Invariante: gaveta para fora só com a porta exigida aberta.
        for (const q of pecas) for (const req of q.requer ?? []) if ((pos[q.no] ?? 0) > 0.03) assert.ok(pos[req] > 0.97, `${q.no} atravessou ${req}`)
      }
    return pos
  }
  for (const id of ids)
    test(`${id}: abre tudo, troca e fecha sem travar`, () => {
      const { pecas } = ler(id)
      let alvos = abrirTudo(pecas)
      const pos = {}
      const conferir = () => {
        simular(pecas, alvos, pos)
        for (const p of pecas) assert.equal(pos[p.no] ?? 0, alvos[p.no] ? 1 : 0, p.no)
      }
      conferir()
      for (const p of pecas) { alvos = (alvos[p.no] ? fechar : abrir)(pecas, alvos, p.no); conferir() }
      alvos = {}
      conferir()
    })
  test('abrir gaveta interna abre a porta; folhas de correr se alternam', () => {
    const { pecas } = ler('guarda-roupa-correr')
    let a = abrir(pecas, {}, 'gaveta_01')
    assert.ok(a.porta_esq)
    a = abrir(pecas, a, 'porta_dir')
    assert.deepEqual([a.porta_esq, a.porta_dir, a.gaveta_01], [false, true, false])
  })
})
