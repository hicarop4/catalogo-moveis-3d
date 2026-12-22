/** Confere se peças em movimento atravessam alguma coisa, sólido contra sólido. Usado nos testes. */
import { Matrix4, Quaternion, Vector3 } from 'three'
import { criarTrajeto, valorEm } from '../src/dominio/movimento.ts'

const PASSO = 0.025 // distância entre os pontos de prova numa aresta
const TOLERANCIA = 0.0004 // encostar não é atravessar

/** Sólidos de uma malha, no espaço do próprio nó, com pontos de prova sobre a superfície. */
function solidos(malha, no) {
  return malha.solidos.map(({ material, inicio, fim }) => {
    const p = malha.partes.get(material)
    const ponto = (i) => new Vector3().fromArray(p.posicao, p.indice[i] * 3)
    const triangulos = []
    const provas = new Map()
    const provar = (v) => provas.set(v.toArray().map((x) => Math.round(x * 5000)).join(), v)
    for (let i = inicio; i < fim; i += 3) {
      const t = [ponto(i), ponto(i + 1), ponto(i + 2)]
      if (new Vector3().crossVectors(t[1].clone().sub(t[0]), t[2].clone().sub(t[0])).length() < 1e-10) continue
      triangulos.push(t)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [t[k], t[(k + 1) % 3]]
        const n = Math.max(1, Math.ceil(a.distanceTo(b) / PASSO))
        for (let j = 0; j < n; j++) provar(a.clone().lerp(b, j / n))
      }
    }
    return { no, material, triangulos, provas: [...provas.values()] }
  })
}

const noMundo = (s, m) => {
  const triangulos = s.triangulos.map((t) => t.map((v) => v.clone().applyMatrix4(m)))
  const min = new Vector3(Infinity, Infinity, Infinity)
  const max = min.clone().negate()
  for (const t of triangulos) for (const v of t) { min.min(v); max.max(v) }
  return { ...s, triangulos, min, max, provas: s.provas.map((v) => v.clone().applyMatrix4(m)) }
}

const RAIO = new Vector3(0.5371, 0.6113, 0.5812).normalize()
const [e1, e2, h, s, q, c] = Array.from({ length: 6 }, () => new Vector3())

function dentro(v, solido) {
  let cruzamentos = 0
  for (const [a, b, d] of solido.triangulos) {
    e1.subVectors(b, a); e2.subVectors(d, a); h.crossVectors(RAIO, e2)
    const det = e1.dot(h)
    if (Math.abs(det) < 1e-14) continue
    s.subVectors(v, a)
    const u = s.dot(h) / det
    if (u < 0 || u > 1) continue
    q.crossVectors(s, e1)
    const w = RAIO.dot(q) / det
    if (w >= 0 && u + w <= 1 && e2.dot(q) / det > 0) cruzamentos++
  }
  return cruzamentos % 2 === 1
}

/** Menor distância até o plano de cada face, só nas faces próximas: basta para descartar contatos. */
function fundo(v, solido) {
  let menor = Infinity
  for (const [a, b, d] of solido.triangulos) {
    e1.subVectors(b, a); e2.subVectors(d, a); c.crossVectors(e1, e2)
    const area2 = c.length()
    c.divideScalar(area2)
    s.subVectors(v, a)
    const dist = s.dot(c)
    if (Math.abs(dist) >= menor) continue
    // Ponto projetado em coordenadas do triângulo, com folga para as bordas.
    const p = s.addScaledVector(c, -dist)
    const u = h.crossVectors(p, e2).dot(c) / area2
    const w = h.crossVectors(e1, p).dot(c) / area2
    if (u >= -0.02 && w >= -0.02 && u + w <= 1.02) menor = Math.abs(dist)
  }
  return menor
}

function penetra(a, b) {
  for (const k of ['x', 'y', 'z']) if (a.min[k] > b.max[k] - TOLERANCIA || b.min[k] > a.max[k] - TOLERANCIA) return 0
  for (const v of a.provas) {
    if (v.x < b.min.x || v.x > b.max.x || v.y < b.min.y || v.y > b.max.y || v.z < b.min.z || v.z > b.max.z) continue
    if (!dentro(v, b)) continue
    const f = fundo(v, b)
    if (f > TOLERANCIA) return f
  }
  return 0
}

/** Prepara um móvel (o que as funções construtoras devolvem) para ser posicionado e conferido. */
export function prepararColisao({ corpo, moveis }) {
  const fixos = corpo.grupos.flatMap((g) => solidos(g.malha, g.no)).map((x) => noMundo(x, new Matrix4()))
  const pecas = moveis.flatMap((m) => m.peca ?? [])
  const comando = new Map(pecas.flatMap((p) => [p, ...(p.acompanha ?? [])].map((m) => [m.no, { peca: p, m }])))
  const nos = new Map(moveis.map((m) => [m.no, m]))
  const corpos = moveis.flatMap((m) => m.elos ? m.elos.map((e) => ({ dono: m, elo: e, partes: solidos(e.malha, e.no) })) : [{ dono: m, partes: solidos(m.malha, m.no) }])

  /** Matriz do nó, a partir da posição já deslocada pelo pivô. */
  const matriz = (dono, posicoes) => {
    const pai = dono.pai && nos.get(dono.pai)
    const local = new Matrix4().makeTranslation(...dono.pivo.map((v, i) => v - (pai ? pai.pivo[i] : 0)))
    const ligado = comando.get(dono.no)
    if (ligado && ligado.m.movimento !== 'percorrer') {
      const valor = valorEm(ligado.m, posicoes[ligado.peca.no] ?? 0)
      const eixo = new Vector3(...ligado.m.eixo).normalize()
      local.multiply(ligado.m.movimento === 'girar' ? new Matrix4().makeRotationAxis(eixo, (valor * Math.PI) / 180) : new Matrix4().makeTranslation(...eixo.multiplyScalar(valor)))
    }
    return pai ? matriz(pai, posicoes).multiply(local) : local
  }
  const trajetos = new Map(pecas.filter((p) => p.trajeto).map((p) => [p.no, criarTrajeto(p.trajeto)]))
  const posicionar = ({ dono, elo }, posicoes) => {
    const m = matriz(dono, posicoes)
    if (!elo) return m
    const t = trajetos.get(dono.no)
    const s = elo.s + valorEm(dono.peca, posicoes[dono.no] ?? 0)
    const [a, b] = [t.direcao(0), t.direcao(s)].map((v) => new Vector3(...v))
    const eixo = new Vector3(...dono.peca.eixo)
    const giro = new Quaternion().setFromAxisAngle(eixo, Math.atan2(new Vector3().crossVectors(a, b).dot(eixo), a.dot(b)))
    return m.multiply(new Matrix4().compose(new Vector3(...t.ponto(s)), giro, new Vector3(1, 1, 1)))
  }

  /** Lista de choques com as peças nas posições dadas. movendo: só confere estas contra o resto. */
  const conferir = (posicoes, movendo) => {
    const ligados = new Set(movendo.flatMap((no) => { const p = pecas.find((x) => x.no === no); return [no, ...(p.acompanha ?? []).map((a) => a.no)] }))
    const mundo = corpos.map((x) => ({ ...x, id: x.elo?.no ?? x.dono.no, partes: x.partes.map((p) => noMundo(p, posicionar(x, posicoes))) }))
    const choques = new Map()
    const registrar = (a, b) => {
      const f = Math.max(penetra(a, b), penetra(b, a))
      const chave = `${a.no} (${a.material}) x ${b.no} (${b.material})`
      if (f > (choques.get(chave) ?? 0)) choques.set(chave, f)
    }
    for (const x of mundo) {
      if (!ligados.has(x.dono.no)) continue
      for (const a of x.partes) {
        for (const b of fixos) registrar(a, b)
        for (const y of mundo) {
          if (y.id === x.id || (ligados.has(y.dono.no) && y.id < x.id)) continue
          if (x.elo && y.elo && x.dono === y.dono && Math.abs(x.elo.s - y.elo.s) < 0.06) continue // ripas vizinhas são coladas na mesma lona
          for (const b of y.partes) registrar(a, b)
        }
      }
    }
    return [...choques].map(([nome, f]) => `${nome}: ${(f * 1000).toFixed(1)} mm`)
  }
  return { pecas, conferir }
}
