/** Geometria de marcenaria: chapas, contornos livres, peças torneadas e tubos. Metros, Y para cima, frente em +Z. */
import { ShapeUtils, Vector2 } from 'three'

const LARGURA_TEXTURA = 0.6 // metros cobertos pela textura, na transversal do veio
const COMPRIMENTO_TEXTURA = 2.4 // metros cobertos ao longo do veio
const EIXOS = { x: 0, y: 1, z: 2 }
/** Coordenadas do contorno em cada eixo de extrusão. */
const PLANOS = { x: [2, 1], y: [0, 2], z: [0, 1] }

const sub = (a, b) => a.map((v, i) => v - b[i])
const somar = (a, b) => a.map((v, i) => v + b[i])
const escalar = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)
const vetorial = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unitario = (a) => {
  const m = Math.hypot(...a) || 1
  return a.map((v) => v / m)
}
const area = (c) => c.reduce((s, [x, y], i) => s + x * c[(i + 1) % c.length][1] - c[(i + 1) % c.length][0] * y, 0) / 2

export const circulo = ([x, y], r, lados = 20) =>
  Array.from({ length: lados }, (_, i) => [x + Math.cos((i / lados) * 2 * Math.PI) * r, y + Math.sin((i / lados) * 2 * Math.PI) * r])

/** Arco de círculo, em graus, com os dois extremos. */
export const arco = ([x, y], r, de, ate, passos = 12) =>
  Array.from({ length: passos + 1 }, (_, i) => {
    const t = ((de + ((ate - de) * i) / passos) * Math.PI) / 180
    return [x + Math.cos(t) * r, y + Math.sin(t) * r]
  })

/** Retângulo com raio por canto, na ordem: (max,max), (min,max), (min,min), (max,min). */
export function retangulo([x0, y0], [x1, y1], raios = 0, passos = 6) {
  const r = Array.isArray(raios) ? raios : [raios, raios, raios, raios]
  const canto = (x, y, k, de) => (r[k] > 0 ? arco([x, y], r[k], de, de + 90, passos) : [[x, y]])
  return [
    ...canto(x1 - r[0], y1 - r[0], 0, 0), ...canto(x0 + r[1], y1 - r[1], 1, 90),
    ...canto(x0 + r[2], y0 + r[2], 2, 180), ...canto(x1 - r[3], y0 + r[3], 3, 270),
  ]
}

/** Afasta cada ponto d metros para a esquerda de quem percorre a linha. */
export function paralela(linha, d, fechada = false) {
  const n = linha.length
  return linha.map((p, i) => {
    const antes = fechada || i > 0 ? unitario(sub(p, linha[(i + n - 1) % n])) : null
    const depois = fechada || i < n - 1 ? unitario(sub(linha[(i + 1) % n], p)) : null
    const [a, b] = [antes ?? depois, depois ?? antes]
    const m = unitario([-(a[1] + b[1]), a[0] + b[0]])
    const k = d / Math.max(0.3, m[0] * -b[1] + m[1] * b[0])
    return [p[0] + m[0] * k, p[1] + m[1] * k]
  })
}

/** Encolhe um contorno fechado em c metros. */
export const recuar = (contorno, c) => paralela(contorno, area(contorno) > 0 ? c : -c, true)

/** Parte de um polígono convexo dentro de um retângulo. */
export function recortar(poligono, [x0, y0], [x1, y1]) {
  const cortes = [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]
  return cortes.reduce((pts, [k, lim, s]) => pts.flatMap((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const [dp, dq] = [(p[k] - lim) * s, (q[k] - lim) * s]
    const meio = () => { const t = dp / (dp - dq); return p.map((v, j) => v + (q[j] - v) * t) }
    return dp >= 0 ? (dq >= 0 ? [p] : [p, meio()]) : dq >= 0 ? [meio()] : []
  }), poligono).filter((p, i, l) => Math.hypot(...sub(p, l[(i + 1) % l.length])) > 1e-6)
}

export class Malha {
  /** origem: ponto do móvel que vira (0,0,0) desta malha, ou seja, o pivô do nó. */
  constructor(origem = [0, 0, 0]) {
    this.origem = origem
    this.partes = new Map()
    this.contador = 0
    this.giro = null
    /** Trecho de cada sólido nos índices, para conferir colisões nos testes. */
    this.solidos = []
  }

  /** Desenha com tudo girado em torno de um eixo que passa por pivo. */
  girado(eixo, graus, pivo, desenhar) {
    const e = EIXOS[eixo]
    const [u, v] = [(e + 1) % 3, (e + 2) % 3]
    const [c, s] = [Math.cos((graus * Math.PI) / 180), Math.sin((graus * Math.PI) / 180)]
    const anterior = this.giro
    this.giro = (q, normal) => {
      const o = normal ? [0, 0, 0] : pivo
      const [a, b] = [q[u] - o[u], q[v] - o[v]]
      const r = [...q]
      r[u] = o[u] + a * c - b * s
      r[v] = o[v] + a * s + b * c
      return anterior ? anterior(r, normal) : r
    }
    desenhar(this)
    this.giro = anterior
    return this
  }

  #vertice(p, q, normal, uv) {
    const [r, n] = this.giro ? [this.giro(q), this.giro(normal, true)] : [q, normal]
    p.posicao.push(r[0] - this.origem[0], r[1] - this.origem[1], r[2] - this.origem[2])
    p.normal.push(...n)
    p.uv.push(...uv)
  }

  #solido(material, desenhar) {
    const p = this.parte(material)
    const inicio = p.indice.length
    desenhar(p)
    this.solidos.push({ material, inicio, fim: p.indice.length })
    return this
  }

  /** Deslocamento estável por peça: evita veios idênticos em peças vizinhas. */
  #deslocar(min) {
    const n = this.contador++ + Math.abs(Math.round((min[0] + min[1] * 3 + min[2] * 7) * 100))
    return [(n * 0.381966) % 1, (n * 0.618034) % 1]
  }

  parte(material) {
    if (!this.partes.has(material)) this.partes.set(material, { posicao: [], normal: [], uv: [], indice: [] })
    return this.partes.get(material)
  }

  /** Chapa entre dois cantos opostos, em coordenadas do móvel. veio: direção das fibras. */
  chapa(material, a, b, veio = 'y', quina = 0.0012) {
    const min = a.map((v, i) => Math.min(v, b[i]))
    const max = a.map((v, i) => Math.max(v, b[i]))
    const menor = Math.min(...max.map((v, i) => v - min[i]))
    if (!(menor > 0)) throw new Error(`Chapa sem espessura entre [${a}] e [${b}]. Revise as medidas.`)
    const c = Math.min(quina, menor / 4)
    const g = EIXOS[veio]
    const desloc = this.#deslocar(min)
    const inicio = this.parte(material).indice.length

    // Ponto do canto (sinais s) que pertence à face do eixo f.
    const ponto = (s, f) => [0, 1, 2].map((i) => (s[i] > 0 ? max[i] - (i === f ? 0 : c) : min[i] + (i === f ? 0 : c)))
    const poligono = (pontos, normal, face) => this.#poligono(material, pontos, normal, face, g, desloc)

    for (const f of [0, 1, 2]) {
      const [u, v] = [0, 1, 2].filter((i) => i !== f)
      for (const s of [-1, 1]) {
        const canto = (su, sv) => {
          const r = [0, 0, 0]
          r[f] = s; r[u] = su; r[v] = sv
          return ponto(r, f)
        }
        const normal = [0, 0, 0]
        normal[f] = s
        poligono([canto(-1, -1), canto(1, -1), canto(1, 1), canto(-1, 1)], normal, f)
      }
      // Arestas paralelas ao eixo f, entre as faces u e v.
      for (const su of [-1, 1])
        for (const sv of [-1, 1]) {
          const em = (sf, face) => {
            const r = [0, 0, 0]
            r[f] = sf; r[u] = su; r[v] = sv
            return ponto(r, face)
          }
          const normal = [0, 0, 0]
          normal[u] = su * Math.SQRT1_2
          normal[v] = sv * Math.SQRT1_2
          poligono([em(-1, u), em(-1, v), em(1, v), em(1, u)], normal, u)
        }
    }
    const k = 1 / Math.sqrt(3)
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const s = [x, y, z]
      poligono([ponto(s, 0), ponto(s, 1), ponto(s, 2)], [x * k, y * k, z * k], 0)
    }
    this.solidos.push({ material, inicio, fim: this.parte(material).indice.length })
    return this
  }

  #poligono(material, pontos, normal, face, g, desloc) {
    const p = this.parte(material)
    const base = p.posicao.length / 3
    const outros = [0, 1, 2].filter((i) => i !== face)
    const v = outros.includes(g) ? g : outros[1]
    const u = outros.find((i) => i !== v)
    for (const q of pontos)
      this.#vertice(p, q, normal, [q[u] / LARGURA_TEXTURA + desloc[0], q[v] / COMPRIMENTO_TEXTURA + desloc[1]])
    const [a, b, c] = pontos
    const ab = b.map((x, i) => x - a[i])
    const ac = c.map((x, i) => x - a[i])
    const cruz = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]]
    const direto = cruz.reduce((s, x, i) => s + x * normal[i], 0) > 0
    for (let i = 1; i < pontos.length - 1; i++)
      p.indice.push(...(direto ? [base, base + i, base + i + 1] : [base, base + i + 1, base + i]))
  }

  /**
   * Sólido com contorno livre. secoes: [{ h, contorno }] ao longo do eixo, todas com o mesmo número de
   * pontos. O contorno usa (x, z) para eixo y, (z, y) para eixo x e (x, y) para eixo z.
   * veio: 'x', 'y', 'z' ou o ângulo em graus dentro do plano do contorno. suave: arredonda entre seções.
   * uv: início fixo do veio, para peças vizinhas continuarem o mesmo desenho. espelhar: muda o ponto do
   * contorno só para o veio, como em folhas de madeira abertas em livro.
   */
  perfilado(material, eixo, secoes, { veio = 'y', suave = false, uv: continuo, espelhar = (q) => q } = {}) {
    const [a, b] = PLANOS[eixo]
    const e = EIXOS[eixo]
    const lugar = ([x, y], h) => {
      const q = [0, 0, 0]
      q[a] = x; q[b] = y; q[e] = h
      return q
    }
    const n = secoes[0].contorno.length
    if (secoes.some((s) => s.contorno.length !== n)) throw new Error('As seções precisam ter o mesmo número de pontos.')
    const anti = area(secoes[0].contorno) > 0
    const aneis = secoes.map((s) => (anti ? s.contorno : [...s.contorno].reverse()).map((p) => lugar(p, s.h)))
    const planos = secoes.map((s) => (anti ? s.contorno : [...s.contorno].reverse()))
    const desloc = continuo ?? this.#deslocar(aneis[0][0])

    // Normal de cada face lateral, apontando para fora do contorno.
    const faces = []
    for (let k = 0; k < aneis.length - 1; k++)
      faces.push(planos[k].map((_, i) => {
        const j = (i + 1) % n
        const maior = Math.hypot(...sub(planos[k][j], planos[k][i])) > Math.hypot(...sub(planos[k + 1][j], planos[k + 1][i])) ? k : k + 1
        const normal = unitario(vetorial(sub(aneis[maior][j], aneis[maior][i]), sub(aneis[k + 1][i], aneis[k][i])))
        const [dx, dy] = sub(planos[maior][j], planos[maior][i])
        return normal[a] * dy - normal[b] * dx >= 0 ? normal : normal.map((v) => -v)
      }))
    const vizinha = (atual, outra, limite) => (outra && escalar(atual, outra) > limite ? outra : [0, 0, 0])
    const arco = planos[0].reduce((s, p, i) => [...s, s[i] + Math.hypot(...sub(planos[0][(i + 1) % n], p))], [0])
    const uvLado = (i, h) => {
      const [c, t] = veio === eixo ? [arco[i], h] : [h, arco[i]]
      return [c / LARGURA_TEXTURA + desloc[0], t / COMPRIMENTO_TEXTURA + desloc[1]]
    }
    const graus = typeof veio === 'number' ? veio : EIXOS[veio] === a ? 0 : 90
    const [cx, cy] = [Math.cos((graus * Math.PI) / 180), Math.sin((graus * Math.PI) / 180)]
    const uvTampa = ([x, y]) => [(-x * cy + y * cx) / LARGURA_TEXTURA + desloc[0], (x * cx + y * cy) / COMPRIMENTO_TEXTURA + desloc[1]]

    return this.#solido(material, (p) => {
      const triangulo = (base, i, j, k, normal) => {
        const pos = (m) => p.posicao.slice((base + m) * 3, (base + m) * 3 + 3)
        const giro = escalar(vetorial(sub(pos(j), pos(i)), sub(pos(k), pos(i))), this.giro ? this.giro(normal, true) : normal)
        p.indice.push(...(giro >= 0 ? [base + i, base + j, base + k] : [base + i, base + k, base + j]))
      }
      for (let k = 0; k < faces.length; k++)
        for (let i = 0; i < n; i++) {
          const f = faces[k][i]
          const base = p.posicao.length / 3
          for (const [fim, nivel] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
            const lado = faces[k][(i + (fim ? 1 : n - 1)) % n]
            let soma = somar(f, vizinha(f, lado, 0.72))
            if (suave) {
              const faixa = faces[k + (nivel ? 1 : -1)]
              soma = somar(soma, vizinha(f, faixa?.[i], 0.55))
            }
            this.#vertice(p, aneis[k + nivel][(i + fim) % n], unitario(soma), uvLado(i + fim, secoes[k + nivel].h))
          }
          triangulo(base, 0, 1, 2, f)
          triangulo(base, 0, 2, 3, f)
        }
      for (const [k, s] of [[0, -1], [aneis.length - 1, 1]]) {
        const normal = [0, 0, 0]
        normal[e] = s * Math.sign(secoes.at(-1).h - secoes[0].h)
        const base = p.posicao.length / 3
        planos[k].forEach((q, i) => this.#vertice(p, aneis[k][i], normal, uvTampa(espelhar(q))))
        for (const [i, j, l] of ShapeUtils.triangulateShape(planos[k].map((q) => new Vector2(...q)), [])) triangulo(base, i, j, l, normal)
      }
    })
  }

  /** Chapa de contorno livre entre h0 e h1, com as arestas quebradas. */
  placa(material, eixo, contorno, h0, h1, { quina = 0.0012, ...opcoes } = {}) {
    const [i, f] = h0 < h1 ? [h0, h1] : [h1, h0]
    if (!(f > i)) throw new Error('Placa sem espessura. Revise as medidas.')
    const c = Math.min(quina, (f - i) / 4)
    const dentro = recuar(contorno, c)
    return this.perfilado(material, eixo, [
      { h: i, contorno: dentro }, { h: i + c, contorno }, { h: f - c, contorno }, { h: f, contorno: dentro },
    ], opcoes)
  }

  /** Peça torneada: perfil é uma lista de [posição ao longo do eixo, raio]. centro nas outras duas coordenadas. */
  torneado(material, eixo, centro, perfil, { lados = 20, veio = eixo } = {}) {
    return this.perfilado(material, eixo, perfil.map(([h, r]) => ({ h, contorno: circulo(centro, Math.max(r, 0.0002), lados) })), { veio, suave: true })
  }

  /** Tubo ou pé cônico ao longo de um eixo, com tampas. */
  tubo(material, inicio, comprimento, eixo, raioA, raioB = raioA, lados = 16) {
    const p = this.parte(material)
    const inicioIndice = p.indice.length
    const e = EIXOS[eixo]
    const [u, v] = [(e + 1) % 3, (e + 2) % 3]
    const no = (t, r, ang) => {
      const q = [...inicio]
      q[e] += t * comprimento
      q[u] += Math.cos(ang) * r
      q[v] += Math.sin(ang) * r
      return q.map((x, i) => x - this.origem[i])
    }
    const inclinacao = (raioA - raioB) / comprimento
    const base = p.posicao.length / 3
    for (let i = 0; i <= lados; i++) {
      const ang = (i / lados) * Math.PI * 2
      const n = [0, 0, 0]
      const m = Math.hypot(1, inclinacao)
      n[u] = Math.cos(ang) / m; n[v] = Math.sin(ang) / m; n[e] = inclinacao / m
      for (const [t, r] of [[0, raioA], [1, raioB]]) {
        p.posicao.push(...no(t, r, ang)); p.normal.push(...n); p.uv.push(i / lados, t)
      }
      if (i < lados) {
        const k = base + i * 2
        p.indice.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      }
    }
    for (const [t, r, s] of [[0, raioA, -1], [1, raioB, 1]]) {
      const centro = p.posicao.length / 3
      const n = [0, 0, 0]
      n[e] = s
      p.posicao.push(...no(t, 0, 0)); p.normal.push(...n); p.uv.push(0.5, 0.5)
      for (let i = 0; i <= lados; i++) {
        const ang = (i / lados) * Math.PI * 2
        p.posicao.push(...no(t, r, ang)); p.normal.push(...n)
        p.uv.push(0.5 + Math.cos(ang) / 2, 0.5 + Math.sin(ang) / 2)
        if (i < lados) p.indice.push(...(s > 0 ? [centro, centro + i + 1, centro + i + 2] : [centro, centro + i + 2, centro + i + 1]))
      }
    }
    this.solidos.push({ material, inicio: inicioIndice, fim: p.indice.length })
    return this
  }
}

/** Estrutura fixa dividida em partes nomeadas: cada uma vira um nó, para a vista desmontada. */
export class Conjunto {
  constructor() {
    this.origem = [0, 0, 0]
    this.grupos = []
  }

  /** As chapas seguintes entram nesta parte. desloca: metros que ela se afasta ao desmontar. */
  grupo(no, desloca = [0, 0, 0], rotulo) {
    this.atual = { no, desloca, rotulo, malha: new Malha() }
    this.atual.malha.contador = this.grupos.length * 5
    this.grupos.push(this.atual)
    return this
  }

  chapa(...a) { this.atual.malha.chapa(...a); return this }
  tubo(...a) { this.atual.malha.tubo(...a); return this }
  placa(...a) { this.atual.malha.placa(...a); return this }
  perfilado(...a) { this.atual.malha.perfilado(...a); return this }
  torneado(...a) { this.atual.malha.torneado(...a); return this }
  girado(...a) { this.atual.malha.girado(...a); return this }

  get partes() {
    return new Map(this.grupos.flatMap((g) => [...g.malha.partes].map(([m, p]) => [`${g.no}/${m}`, p])))
  }
}
