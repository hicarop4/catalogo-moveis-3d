import { Conjunto, Malha } from './geometria.mjs'

/**
 * Três móveis paramétricos. Origem no centro da largura e da profundidade, y = 0 no piso.
 * Cada função devolve { corpo, moveis: [{ no, pivo, malha, ... }] } em metros.
 */

const CORPO = 'mat_corpo'
const FRENTE = 'mat_frente'
const METAL = 'mat_metal'
const FERRAGEM = 'mat_ferragem'
const PAREDE_GAVETA = 0.015
const FOLGA_CORREDICA = 0.0127 // corrediça telescópica comum, por lado

export const exigir = (ok, texto) => {
  if (!ok) throw new Error(`Medidas incompatíveis: ${texto}`)
}
export const mm = (m) => `${Math.round(m * 1000)} mm`
export const dois = (n) => String(n).padStart(2, '0')

function puxadorHorizontal(malha, cx, cy, zFrente, comprimento) {
  const m = comprimento / 2
  malha.chapa(METAL, [cx - m, cy - 0.005, zFrente + 0.016], [cx + m, cy + 0.005, zFrente + 0.026], 'x', 0.0015)
  for (const s of [-1, 1])
    malha.chapa(METAL, [cx + s * (m - 0.02) - 0.005, cy - 0.005, zFrente], [cx + s * (m - 0.02) + 0.005, cy + 0.005, zFrente + 0.017], 'x')
}

function puxadorVertical(malha, cx, y0, y1, zFrente) {
  malha.chapa(METAL, [cx - 0.006, y0, zFrente + 0.022], [cx + 0.006, y1, zFrente + 0.034], 'y', 0.0015)
  for (const y of [y0 + 0.03, y1 - 0.03])
    malha.chapa(METAL, [cx - 0.005, y - 0.005, zFrente], [cx + 0.005, y + 0.005, zFrente + 0.023], 'y')
}

/**
 * Gaveta completa. O pivô fica na linha das corrediças: centro da largura,
 * base da caixa, face traseira da frente.
 */
function gaveta({ x0, x1, y0, y1, zFrente, zFundo, t, caixaX0, caixaX1, caixaBase = y0 + 0.012, puxador }) {
  const pivo = [(x0 + x1) / 2, caixaBase, zFrente - t]
  const m = new Malha(pivo)
  const [a, b] = [caixaX0, caixaX1]
  const p = PAREDE_GAVETA
  const [base, topo] = [caixaBase, y1 - 0.03]
  const z1 = zFrente - t
  exigir(topo - base > 0.04 && z1 - zFundo > 0.15 && b - a > 0.15, 'a gaveta ficou pequena demais.')
  m.chapa(FRENTE, [x0, y0, z1], [x1, y1, zFrente], 'x')
  m.chapa(CORPO, [a, base, zFundo], [a + p, topo, z1], 'z')
  m.chapa(CORPO, [b - p, base, zFundo], [b, topo, z1], 'z')
  m.chapa(CORPO, [a + p, base, zFundo], [b - p, topo, zFundo + p], 'x')
  m.chapa(CORPO, [a + p, base, zFundo + p], [b - p, base + 0.006, z1], 'x')
  puxadorHorizontal(m, (x0 + x1) / 2, (y0 + y1) / 2, zFrente, puxador)
  // Corrediças telescópicas, no vão entre a caixa e o móvel.
  const meio = (base + topo) / 2
  const alt = Math.min(0.045, (topo - base) * 0.5) / 2
  for (const [e, d] of [[a - 0.011, a], [b, b + 0.011]]) m.chapa(FERRAGEM, [e, meio - alt, zFundo + 0.01], [d, meio + alt, z1 - 0.004], 'z')
  return { pivo, malha: m, curso: Math.round((z1 - zFundo) * 0.85 * 1000) / 1000 }
}

/** Caixa externa comum aos dois guarda-roupas. zInterno: até onde vão base, topo e divisória. */
function caixa(L, { largura: W, altura: H, espessura_chapa: t, espessura_fundo: tf, altura_rodape: r }, z0, zFrente) {
  const m = new Conjunto()
  m.grupo('lateral_esq', [-0.32, 0, 0], `Lateral, ${mm(t)}`).chapa(L, [-W / 2, 0, z0], [-W / 2 + t, H, zFrente])
  m.grupo('lateral_dir', [0.32, 0, 0]).chapa(L, [W / 2 - t, 0, z0], [W / 2, H, zFrente])
  m.grupo('tampo', [0, 0.28, 0], `Tampo, ${mm(t)}`).chapa(L, [-W / 2 + t, H - t, z0], [W / 2 - t, H, zFrente], 'x')
  m.grupo('base').chapa(L, [-W / 2 + t, r, z0], [W / 2 - t, r + t, zFrente], 'x')
  m.grupo('rodape', [0, 0, 0.12]).chapa(L, [-W / 2 + t, 0, zFrente - 0.04 - t], [W / 2 - t, r, zFrente - 0.04], 'x')
  m.grupo('fundo', [0, 0, -0.4], `Fundo, ${mm(tf)}`).chapa(L, [-W / 2 + t, r + t, z0], [W / 2 - t, H - t, z0 + tf])
  return m
}

/** Módulo de gavetas com prateleiras acima; devolve as gavetas. */
function gavetasInternas(corpo, { x0, x1, y0, topo, z0, zMax, t, folga, quantidade, alturaGaveta, prateleiras }) {
  const recuo = 0.045 // sobra para o puxador atrás da porta
  const zFrente = zMax - recuo
  const lista = []
  let y = y0
  for (let i = 1; i <= quantidade; i++) {
    lista.push(
      gaveta({
        x0: x0 + folga, x1: x1 - folga, y0: y + folga, y1: y + alturaGaveta, zFrente, zFundo: z0 + 0.02, t,
        caixaX0: x0 + FOLGA_CORREDICA, caixaX1: x1 - FOLGA_CORREDICA, puxador: 0.16,
      }),
    )
    y += alturaGaveta
  }
  y += folga
  corpo.grupo('prateleiras')
  corpo.chapa(CORPO, [x0, y, z0], [x1, y + t, zMax], 'x')
  const livre = topo - (y + t)
  exigir(livre > 0.25, 'as gavetas ocupam quase toda a altura interna.')
  for (let i = 1; i <= prateleiras; i++) {
    const py = y + t + (livre * i) / (prateleiras + 1)
    corpo.chapa(CORPO, [x0, py - t / 2, z0], [x1, py + t / 2, zMax - 0.02], 'x')
  }
  return lista
}

function cabideiro(corpo, { x0, x1, topo, z0, zMax, t }) {
  const yMaleiro = topo - 0.32
  corpo.grupo('cabideiro', [0, 0, 0], 'Cabideiro')
  corpo.chapa(CORPO, [x0, yMaleiro - t, z0], [x1, yMaleiro, zMax - 0.02], 'x')
  corpo.tubo(METAL, [x0, yMaleiro - t - 0.06, (z0 + zMax) / 2], x1 - x0, 'x', 0.0125)
}

export function guardaRoupaAbrir(v) {
  const { largura: W, altura: H, profundidade: D, espessura_chapa: t, espessura_fundo: tf, altura_rodape: r, folga } = v
  exigir(W >= 0.6 && H >= 1.4 && D >= 0.4, 'o guarda-roupa de abrir precisa de ao menos 600 x 1400 x 400 mm.')
  exigir(v.abertura_graus <= 175, 'a abertura das portas passa de 175 graus.')
  const z0 = -D / 2
  const zPorta = D / 2 - t // face traseira das portas
  const zCorpo = zPorta - 0.002
  const corpo = caixa(CORPO, v, z0, zCorpo)
  const [y0, topo] = [r + t, H - t]
  const zi = z0 + tf
  const zMax = zCorpo - 0.004
  corpo.grupo('divisoria')
  corpo.chapa(CORPO, [-t / 2, y0, zi], [t / 2, topo, zMax])

  const internas = gavetasInternas(corpo, {
    x0: -W / 2 + t, x1: -t / 2, y0, topo, z0: zi, zMax, t, folga,
    quantidade: v.gavetas, alturaGaveta: v.altura_gaveta, prateleiras: 3,
  })
  cabideiro(corpo, { x0: t / 2, x1: W / 2 - t, topo, z0: zi, zMax, t })

  const [p0, p1] = [r + folga, H]
  const centro = Math.min(1.05, (p0 + p1) / 2)
  const portas = [
    { no: 'porta_esq', nome: 'Porta esquerda', lado: -1 },
    { no: 'porta_dir', nome: 'Porta direita', lado: 1 },
  ].map(({ no, nome, lado }) => {
    // Eixo das dobradiças: quina externa da porta, encostada na lateral.
    const pivo = [(lado * W) / 2, p0, zPorta]
    const malha = new Malha(pivo)
    malha.chapa(FRENTE, [(lado * W) / 2, p0, zPorta], [(lado * folga) / 2, p1, zPorta + t])
    // Canecos de 35 mm na face interna; o de baixo fica acima das gavetas.
    const y0Dobradica = y0 + v.gavetas * v.altura_gaveta + t + 0.14
    for (const y of [y0Dobradica, (y0Dobradica + p1 - 0.12) / 2, p1 - 0.12]) {
      const x = lado * (W / 2 - 0.0385)
      malha.tubo(FERRAGEM, [x, y, zPorta - 0.0015], 0.002, 'z', 0.0175, 0.0175, 20)
      malha.chapa(FERRAGEM, [x - 0.006, y - 0.026, zPorta - 0.0012], [x + 0.006, y + 0.026, zPorta + 0.0005])
      corpo.atual = corpo.grupos.find((g) => g.no === (lado < 0 ? 'lateral_esq' : 'lateral_dir'))
      const parede = lado * (W / 2 - t)
      corpo.chapa(FERRAGEM, [parede, y - 0.008, zCorpo - 0.075], [parede - lado * 0.013, y + 0.008, zCorpo - 0.006], 'z')
      corpo.chapa(FERRAGEM, [parede, y - 0.024, zCorpo - 0.05], [parede - lado * 0.003, y + 0.024, zCorpo - 0.03], 'y')
    }
    puxadorVertical(malha, lado * 0.045, centro - 0.16, centro + 0.16, zPorta + t)
    return {
      no, pivo, malha, desloca: [lado * 0.12, 0, 0.75],
      peca: {
        no, nome, movimento: 'girar', eixo: [0, 1, 0],
        limites: { fechado: 0, aberto: lado * v.abertura_graus }, duracao: 1.1,
      },
    }
  })
  const gavetas = internas.map((g, i) => ({
    no: `gaveta_${dois(i + 1)}`, ...g, desloca: [0, 0, 0.35],
    peca: {
      no: `gaveta_${dois(i + 1)}`, nome: `Gaveta ${i + 1}`, movimento: 'deslizar', eixo: [0, 0, 1],
      limites: { fechado: 0, aberto: g.curso }, duracao: 0.8, requer: ['porta_esq'],
    },
  }))
  return { corpo, moveis: [...portas, ...gavetas] }
}

export function guardaRoupaCorrer(v) {
  const { largura: W, altura: H, profundidade: D, espessura_chapa: t, espessura_fundo: tf, altura_rodape: r, folga } = v
  exigir(W >= 1.2 && H >= 1.4 && D >= 0.5, 'o guarda-roupa de correr precisa de ao menos 1200 x 1400 x 500 mm.')
  const z0 = -D / 2
  const zF = D / 2
  const corpo = caixa(CORPO, v, z0, zF)
  const [y0, topo] = [r + t, H - t]
  const vao = 0.01 // entre as folhas e entre a folha e o interior
  const frente = { atras: zF - 0.006 - t, dentro: zF - 0.006 }
  const tras = { atras: frente.atras - vao - t, dentro: frente.atras - vao }
  const zi = z0 + tf
  const zMax = tras.atras - vao
  const X = W / 2 - t
  const larguraPorta = (2 * X + v.transpasse) / 2
  const curso = 2 * X - larguraPorta - folga
  exigir(v.transpasse < X, 'o transpasse é maior que a porta.')

  // A divisória respeita o vão livre da porta aberta, para as gavetas passarem.
  const xDiv = -X + curso - 0.012
  corpo.grupo('divisoria')
  corpo.chapa(CORPO, [xDiv, y0, zi], [xDiv + t, topo, zMax])
  const internas = gavetasInternas(corpo, {
    x0: -X, x1: xDiv, y0, topo, z0: zi, zMax, t, folga,
    quantidade: v.gavetas, alturaGaveta: v.altura_gaveta, prateleiras: 3,
  })
  cabideiro(corpo, { x0: xDiv + t, x1: X, topo, z0: zi, zMax, t })

  const trilho = 0.012
  corpo.grupo('trilhos', [0, 0, 0.2], 'Trilhos')
  for (const y of [y0, topo - trilho])
    corpo.chapa(METAL, [-X, y, tras.atras - 0.002], [X, y + trilho, frente.dentro + 0.002], 'x')

  const [p0, p1] = [y0 + trilho + 0.003, topo - trilho - 0.003]
  const centro = Math.min(1.05, (p0 + p1) / 2)
  const folha = (no, nome, x0, x1, plano, xPux, sentido, outra) => {
    // Pivô sobre o trilho inferior, no centro da folha.
    const pivo = [(x0 + x1) / 2, p0, (plano.atras + plano.dentro) / 2]
    const malha = new Malha(pivo)
    malha.chapa(FRENTE, [x0, p0, plano.atras], [x1, p1, plano.dentro])
    malha.chapa(METAL, [xPux - 0.018, centro - 0.14, plano.dentro - 0.001], [xPux + 0.018, centro + 0.14, plano.dentro + 0.003])
    return {
      no, pivo, malha, desloca: [0, 0, plano === frente ? 0.9 : 0.68],
      peca: {
        no, nome, movimento: 'deslizar', eixo: [1, 0, 0],
        limites: { fechado: 0, aberto: Math.round(sentido * curso * 10000) / 10000 }, duracao: 1.3, fecha_ao_abrir: [outra],
      },
    }
  }
  const e = folga / 2
  const portas = [
    folha('porta_esq', 'Porta esquerda', -X + e, -X + larguraPorta, tras, -X + 0.06, 1, 'porta_dir'),
    folha('porta_dir', 'Porta direita', X - larguraPorta, X - e, frente, X - 0.06, -1, 'porta_esq'),
  ]
  const gavetas = internas.map((g, i) => ({
    no: `gaveta_${dois(i + 1)}`, ...g, desloca: [0, 0, 0.35],
    peca: {
      no: `gaveta_${dois(i + 1)}`, nome: `Gaveta ${i + 1}`, movimento: 'deslizar', eixo: [0, 0, 1],
      limites: { fechado: 0, aberto: g.curso }, duracao: 0.8, requer: ['porta_esq'],
    },
  }))
  return { corpo, moveis: [...portas, ...gavetas] }
}

export function comoda(v) {
  const { largura: W, altura: H, profundidade: D, espessura_chapa: t, espessura_fundo: tf, altura_pes: r, folga } = v
  exigir(W >= 0.4 && H >= 0.5 && D >= 0.3, 'a cômoda precisa de ao menos 400 x 500 x 300 mm.')
  const z0 = -D / 2
  const zF = D / 2 - 0.002 // face das gavetas, um fio atrás do tampo
  const zCorpo = zF - t - 0.002
  const corpo = new Conjunto()
  corpo.grupo('tampo', [0, 0.22, 0], `Tampo, ${mm(t)}`).chapa(CORPO, [-W / 2, H - t, z0], [W / 2, H, D / 2], 'x')
  corpo.grupo('lateral_esq', [-0.24, 0, 0], `Lateral, ${mm(t)}`).chapa(CORPO, [-W / 2, r, z0], [-W / 2 + t, H - t, zCorpo])
  corpo.grupo('lateral_dir', [0.24, 0, 0]).chapa(CORPO, [W / 2 - t, r, z0], [W / 2, H - t, zCorpo])
  corpo.grupo('base').chapa(CORPO, [-W / 2 + t, r, z0], [W / 2 - t, r + t, zCorpo], 'x')
  corpo.grupo('fundo', [0, 0, -0.35], `Fundo, ${mm(tf)}`).chapa(CORPO, [-W / 2 + t, r + t, z0], [W / 2 - t, H - t, z0 + tf], 'x')
  corpo.grupo('pes')
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    corpo.tubo(METAL, [sx * (W / 2 - 0.07), 0, sz * (D / 2 - 0.07)], r, 'y', 0.011, 0.018)

  const passo = W / v.colunas
  const alturaUtil = H - t - r
  const passoY = alturaUtil / v.linhas
  exigir(passoY >= 0.1, 'as gavetas da cômoda ficaram com menos de 100 mm de altura.')
  if (v.colunas > 1) corpo.grupo('divisorias')
  for (let c = 1; c < v.colunas; c++) {
    const x = -W / 2 + c * passo
    corpo.chapa(CORPO, [x - t / 2, r + t, z0 + tf], [x + t / 2, H - t, zCorpo])
  }
  const moveis = []
  for (let l = 0; l < v.linhas; l++)
    for (let c = 0; c < v.colunas; c++) {
      const n = l * v.colunas + c + 1
      const no = `gaveta_${dois(n)}`
      const x0 = -W / 2 + c * passo + (c === 0 ? 0 : folga / 2)
      const x1 = -W / 2 + (c + 1) * passo - (c === v.colunas - 1 ? 0 : folga / 2)
      const y1 = H - t - folga - l * passoY
      const y0 = H - t - (l + 1) * passoY
      const internoEsq = c === 0 ? -W / 2 + t : x0 - folga / 2 + t / 2
      const internoDir = c === v.colunas - 1 ? W / 2 - t : x1 + folga / 2 - t / 2
      const g = gaveta({
        x0, x1, y0, y1, zFrente: zF, zFundo: z0 + tf + 0.012, t,
        caixaX0: internoEsq + FOLGA_CORREDICA, caixaX1: internoDir - FOLGA_CORREDICA,
        // A fileira de baixo sobe a caixa para passar por cima da base.
        caixaBase: Math.max(y0 + 0.012, r + t + 0.005),
        puxador: Math.min(0.2, (x1 - x0) * 0.4),
      })
      moveis.push({
        no, ...g, desloca: [0, 0, 0.42 + 0.16 * (v.linhas - 1 - l)],
        peca: {
          no, nome: `Gaveta ${n}`, movimento: 'deslizar', eixo: [0, 0, 1],
          limites: { fechado: 0, aberto: g.curso }, duracao: 0.8,
        },
      })
    }
  return { corpo, moveis }
}
