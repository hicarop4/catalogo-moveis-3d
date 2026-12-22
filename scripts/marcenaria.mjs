import { arco, Conjunto, Malha, paralela, recortar, retangulo } from './geometria.mjs'
import { dois, exigir, mm } from './moveis.mjs'

/**
 * Três móveis de marcenaria fina, com mecanismos: escrivaninha secretária, aparador de esteira e
 * mesa de folha borboleta. Mesma convenção de moveis.mjs: origem no centro, y = 0 no piso, metros.
 */

const CORPO = 'mat_corpo'
const FRENTE = 'mat_frente'
const METAL = 'mat_metal'
const INTERIOR = 'mat_interior'
const COURO = 'mat_couro'
const TAMPO = 'mat_tampo'

/** Botão torneado, com base, pescoço e cabeça. */
function botao(m, x, y, z, r) {
  m.torneado(METAL, 'z', [x, y], [
    [z - 0.0005, r * 0.72], [z + r * 0.18, r * 0.7], [z + r * 0.35, r * 0.42], [z + r * 0.95, r * 0.4], [z + r * 1.3, r * 0.82],
    [z + r * 1.65, r], [z + r * 2, r * 0.86], [z + r * 2.2, r * 0.5], [z + r * 2.26, 0.0003],
  ], { lados: 24 })
}

/** Puxador de barra torneada, mais fina perto das pontas. */
function barra(m, x, y, z, comprimento) {
  const c = comprimento / 2
  m.torneado(METAL, 'x', [z + 0.022, y], [
    [x - c, 0.0004], [x - c + 0.001, 0.004], [x - c + 0.006, 0.0062], [x - c + 0.013, 0.0045], [x - c * 0.4, 0.0052],
    [x + c * 0.4, 0.0052], [x + c - 0.013, 0.0045], [x + c - 0.006, 0.0062], [x + c - 0.001, 0.004], [x + c, 0.0004],
  ], { lados: 16 })
  for (const s of [-1, 1])
    m.torneado(METAL, 'z', [x + s * (c - 0.022), y], [[z - 0.0005, 0.008], [z + 0.002, 0.0075], [z + 0.005, 0.0036], [z + 0.021, 0.0036]], { lados: 14 })
}

/**
 * Gaveta com malhetes semiocultos: as caudas das laterais entram na frente e só aparecem de lado,
 * quando ela abre. cava: raio do recorte para os dedos, no lugar do puxador.
 */
function gavetaMalhete({ x0, x1, y0, y1, zFrente, zFundo, tFrente = 0.02, tLado = 0.011, cava = 0, alcance = 0.82 }) {
  const zi = zFrente - tFrente // face interna da frente
  const zp = zi + tFrente * 0.7 // ponta das caudas
  const pivo = [(x0 + x1) / 2, y0, zi]
  const m = new Malha(pivo)
  const [a, b] = [y0 + 0.002, y1 - 0.007]
  exigir(b - a > 0.03 && x1 - x0 > 0.08 && zi - zFundo > 0.1, 'uma gaveta ficou pequena demais.')

  const n = Math.max(2, Math.round((b - a) / 0.042))
  const passo = (b - a) / n
  const pino = Math.min(0.012, passo * 0.32)
  const abre = tFrente * 0.7 * 0.2
  const caudas = Array.from({ length: n }, (_, i) => [a + i * passo + pino / 2, a + (i + 1) * passo - pino / 2])
  const lateral = [
    [zFundo, a], [zi, a], ...caudas.flatMap(([p, q]) => [[zi, p], [zp, p - abre], [zp, q + abre], [zi, q]]), [zi, b], [zFundo, b],
  ]
  const pinos = [...caudas, null].map((c, i) => {
    const antes = caudas[i - 1]
    const [d0, d1] = antes ? [antes[1], antes[1] + abre] : [y0, y0]
    const [u0, u1] = c ? [c[0], c[0] - abre] : [y1, y1]
    return [[zi, d0], [zp, d1], [zp, u1], [zi, u0]]
  })
  for (const [e, d] of [[x0, x0 + tLado], [x1 - tLado, x1]]) {
    m.placa(INTERIOR, 'x', lateral, e, d, { quina: 0.0003, veio: 'z' })
    for (const p of pinos) m.placa(FRENTE, 'x', p, e, d, { quina: 0.0001, veio: 'x' })
  }

  const cx = (x0 + x1) / 2
  const face = (e, d) => {
    if (!cava) return [[d, y1], [e, y1], [e, y0], [d, y0]]
    const g = (Math.asin(0.25) * 180) / Math.PI
    return [[d, y1], ...arco([cx, y1 + cava * 0.25], cava, -g, g - 180, 18), [e, y1], [e, y0], [d, y0]]
  }
  m.placa(FRENTE, 'z', face(x0 + tLado, x1 - tLado), zi, zp, { quina: 0.0002, veio: 'x' })
  m.placa(FRENTE, 'z', face(x0, x1), zp, zFrente, { quina: 0.0009, veio: 'x' })
  m.chapa(INTERIOR, [x0 + tLado, a + 0.011, zFundo + 0.008], [x1 - tLado, b - 0.004, zFundo + 0.008 + tLado], 'x', 0.0005)
  m.chapa(INTERIOR, [x0 + tLado, a + 0.006, zFundo + 0.002], [x1 - tLado, a + 0.011, zi], 'x', 0.0003)
  return { pivo, malha: m, curso: Math.round((zi - zFundo) * alcance * 1000) / 1000 }
}

const deslizante = (no, nome, g, extra = {}) => ({
  no, nome, movimento: 'deslizar', eixo: [0, 0, 1], limites: { fechado: 0, aberto: g.curso }, duracao: 0.8, ...extra,
})

/** Pé quadrado que afina e abre para fora, com ponteira de metal. centro e desvio em (x, z). */
function peAfilado(c, [x, z], [dx, dz], altura, lado, ponta) {
  const ponteira = Math.min(0.036, altura * 0.25)
  const reto = altura - Math.min(0.03, altura * 0.2)
  const secao = (h, folga = 0) => {
    const t = h >= reto ? 0 : (reto - h) / reto
    const m = (lado + (ponta - lado) * t) / 2 + folga
    const [cx, cz] = [x + dx * t, z + dz * t]
    return { h, contorno: retangulo([cx - m, cz - m], [cx + m, cz + m], m * 0.25, 3) }
  }
  c.perfilado(CORPO, 'y', [secao(ponteira), secao(reto), secao(altura)])
  c.perfilado(METAL, 'y', [secao(0, -0.0008), secao(0.0015, 0.0006), secao(ponteira - 0.001, 0.0008), secao(ponteira + 0.0005, 0.0002)])
}

/** Travessa com a borda de baixo em arco. Contorno em duas coordenadas: comprimento e altura. */
const arqueada = (e, d, topo, pontas, meio, passos = 20) => [
  [d, topo], [e, topo],
  ...Array.from({ length: passos + 1 }, (_, i) => {
    const t = i / passos
    return [e + (d - e) * t, topo - pontas + (pontas - meio) * Math.sin(Math.PI * t)]
  }),
]

/** Folha de madeira em raios, clara e escura, recortada num retângulo (marchetaria em estrela). */
function estrela(m, [x0, y0], [x1, y1], z0, z1, raios = 16) {
  const c = [(x0 + x1) / 2, (y0 + y1) / 2]
  const longe = Math.hypot(x1 - x0, y1 - y0) * 2
  for (let i = 0; i < raios; i++) {
    const [a, b] = [(i * 360) / raios, ((i + 1) * 360) / raios]
    const ponta = (g) => [c[0] + Math.cos((g * Math.PI) / 180) * longe, c[1] + Math.sin((g * Math.PI) / 180) * longe]
    const cunha = recortar([c, ponta(a), ponta(b)], [x0, y0], [x1, y1])
    if (cunha.length > 2) m.placa(i % 2 ? INTERIOR : FRENTE, 'z', cunha, z0, z1, { quina: 0.00005, veio: (a + b) / 2 })
  }
}

/** Fio de metal embutido em volta de um retângulo no plano (x, z). */
function filete(m, [x0, z0], [x1, z1], y0, y1, largura) {
  for (const z of [z0, z1 - largura]) m.chapa(METAL, [x0, y0, z], [x1, y1, z + largura], 'x', 0.0001)
  for (const x of [x0, x1 - largura]) m.chapa(METAL, [x, y0, z0 + largura], [x + largura, y1, z1 - largura], 'z', 0.0001)
}

/**
 * Escrivaninha secretária. O tampo inclinado gira até a horizontal, no nível do leito interno, e
 * pousa em dois apoios que saem da estrutura no mesmo comando.
 */
export function escrivaninha(v) {
  const {
    largura: W, altura: H, profundidade: D, profundidade_topo: pt, altura_escrita: yE, espessura_chapa: t, espessura_fundo: tf,
    altura_pes: r, folga: f,
  } = v
  exigir(W >= 0.75 && D >= 0.42 && pt >= 0.18 && pt <= D - 0.15, 'a escrivaninha precisa de ao menos 750 x 420 mm e topo mais raso que a base.')
  exigir(H - yE >= 0.26 && yE - r >= 0.4, 'sobra pouca altura acima ou abaixo do nível de escrita.')
  const [z0, zF, zT] = [-D / 2, D / 2, -D / 2 + pt]
  const X = W / 2 - t
  const zi = z0 + tf

  // d: direção da rampa; n: para fora dela, em (z, y). O eixo fica na quina interna do tampo, no nível de escrita.
  let yA = yE
  let [d, n] = [[0, 1], [1, 0]]
  for (let i = 0; i < 30; i++) {
    const l = Math.hypot(zT - zF, H - yA)
    d = [(zT - zF) / l, (H - yA) / l]
    n = [d[1], -d[0]]
    yA = yE + n[1] * t
  }
  const zE = zF - n[0] * t
  const graus = (Math.atan2(d[1], d[0]) * 180) / Math.PI
  const comprimento = Math.hypot(zT - zF, H - yA) - 0.002

  const c = new Conjunto()
  const perfil = [[z0, r], [zF, r], [zF, yA], [zT, H], [z0, H]]
  c.grupo('lateral_esq', [-0.3, 0, 0]).placa(CORPO, 'x', perfil, -W / 2, -X)
  c.grupo('lateral_dir', [0.3, 0, 0], `Lateral, ${mm(t)}`).placa(CORPO, 'x', perfil, X, W / 2)
  c.grupo('topo', [0, 0.24, 0], `Topo, ${mm(t)}`)
    .placa(CORPO, 'x', [[z0, H - t], [zT - (n[0] * t) / n[1], H - t], [zT, H], [z0, H]], -X, X, { veio: 'x' })
  c.grupo('fundo', [0, 0, -0.35]).chapa(CORPO, [-X, r + t, z0], [X, H - t, zi], 'x')
  c.grupo('leito').chapa(CORPO, [-X, yE - t, zi], [X, yE, zE - 0.0006], 'x')

  // Faixa logo abaixo do leito: apoio, gaveta de lápis, apoio.
  const tr = 0.016
  const yL = yE - t - 0.07
  const apoio = { dentro: X - 0.025, fora: X - 0.001 }
  const xp = apoio.dentro - 0.001
  c.grupo('caixa').chapa(CORPO, [-X, r, z0], [X, r + t, zF], 'x')
  c.chapa(CORPO, [-X, yL - tr, zi], [X, yL, zF], 'x')
  for (const s of [-1, 1]) c.chapa(CORPO, [s * (xp - 0.012), yL, zi], [s * xp, yE - t, zF - 0.001], 'y')
  const livre = yL - tr - (r + t) - tr
  const yM = r + t + livre * 0.54
  c.chapa(CORPO, [-X, yM, zi], [X, yM + tr, zF], 'x')
  c.chapa(CORPO, [-tr / 2, yM + tr, zi], [tr / 2, yL - tr, zF - 0.0005], 'y')

  c.grupo('pes', [0, -0.12, 0])
  const [px, pz] = [W / 2 - 0.042, D / 2 - 0.042]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) peAfilado(c, [sx * px, sz * pz], [sx * 0.012, sz * 0.012], r, 0.046, 0.024)
  for (const s of [-1, 1]) {
    c.placa(CORPO, 'z', arqueada(-px + 0.023, px - 0.023, r, 0.042, 0.016), s * (pz + 0.006), s * (pz - 0.01), { veio: 'x' })
    c.placa(CORPO, 'x', arqueada(-pz + 0.023, pz - 0.023, r, 0.042, 0.02), s * (px + 0.006), s * (px - 0.01), { veio: 'z' })
  }

  // Galeria: recuada o bastante para o tampo fechar na frente dela.
  const [y0, y1] = [yE, H - t]
  const zg = zE + ((y1 - yE) * d[0]) / d[1] - 0.02
  exigir(zg - zi > 0.14, 'a galeria interna ficou rasa demais; aumente a profundidade do topo.')
  const tp = 0.007
  const xa = 0.09
  const xb = xa + tp
  const xc = xb + 0.04
  const xd = xc + tp
  c.grupo('galeria', [0, 0.05, 0.3], 'Escaninhos')
  const yS = y0 + 0.066
  const vao = (X - xd - 2 * tp) / 3
  for (const s of [-1, 1]) {
    const lado = (p, q, ya, yb, zf = zg) => c.chapa(CORPO, [s * p, ya, zi], [s * q, yb, zf], 'y', 0.0006)
    lado(xa, xb, y0, y1)
    lado(xc, xd, y0, y1)
    c.chapa(CORPO, [s * xd, yS, zi], [s * X, yS + tp, zg], 'x', 0.0006)
    for (let i = 0; i < 3; i++) {
      const e = xd + i * (vao + tp)
      if (i < 2) lado(e + vao, e + vao + tp, yS + tp, y1, zg - 0.002)
      // Sanefa recortada em arco no alto de cada escaninho.
      const [p, q] = [s * e, s * (e + vao)].sort((a, b) => a - b)
      const sanefa = [[q, y1], [p, y1], [p, y1 - 0.046], ...arco([(p + q) / 2, y1 - 0.046], (q - p) / 2 - 0.006, 180, 0, 16).map(([x, y]) => [x, y1 - 0.046 + (y - y1 + 0.046) * 0.72]), [q, y1 - 0.046]]
      c.placa(FRENTE, 'z', sanefa, zg - 0.009, zg - 0.003, { quina: 0.0006, veio: 'x' })
    }
    const ultimo = xd + 2 * (vao + tp)
    c.chapa(CORPO, [s * ultimo, yS + (y1 - yS) * 0.48, zi], [s * X, yS + (y1 - yS) * 0.48 + tp, zg - 0.004], 'x', 0.0006)
  }
  c.chapa(CORPO, [-xa, (y0 + y1) / 2, zi], [xa, (y0 + y1) / 2 + tp, zg - 0.03], 'x', 0.0006)

  // Tampo de escrever, desenhado aberto e girado para a posição fechada.
  const pivo = [0, yE, zE]
  const malha = new Malha(pivo)
  const [bx, z1] = [X - 0.0015, zE + comprimento]
  malha.girado('x', -graus, pivo, (m) => {
    m.chapa(CORPO, [-bx, yE - t + 0.0012, zE + 0.0004], [bx, yE, z1], 'x')
    // Por fora: moldura com veio atravessado, fio de metal e quatro folhas espelhadas formando losangos.
    const [e0, e1] = [yE - t + 0.0004, yE - t + 0.0012]
    const [f0, f1] = [zE + 0.0004, z1]
    const b = 0.042
    const cantos = (g) => [[-bx + g, f0 + g], [bx - g, f0 + g], [bx - g, f1 - g], [-bx + g, f1 - g]]
    const [fora, dentro] = [cantos(0), cantos(b)]
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.placa(CORPO, 'y', [fora[i], fora[j], dentro[j], dentro[i]], e0, e1, { quina: 0.00005, veio: i % 2 ? 'x' : 'z' })
    }
    filete(m, dentro[0], dentro[2], e0 - 0.0003, e1, 0.003)
    const g = b + 0.003
    const zc = (f0 + f1) / 2
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [ax, az] = [sx * (bx - g), sz > 0 ? f1 - g : f0 + g]
      m.placa(FRENTE, 'y', [[0, zc], [ax, zc], [ax, az], [0, az]], e0, e1, {
        quina: 0.00005, veio: -45, uv: [0.23, 0.41], espelhar: ([x, z]) => [Math.abs(x), Math.abs(z - zc)],
      })
    }
    // Espelho da fechadura e dois botões, no lado de fora.
    m.torneado(METAL, 'y', [0, f1 - 0.075], [[e0, 0.013], [e0 - 0.0012, 0.0125], [e0 - 0.002, 0.009], [e0 - 0.0022, 0.0004]].reverse(), { lados: 28 })
    for (const s of [-1, 1])
      m.torneado(METAL, 'y', [s * bx * 0.5, f1 - 0.075], [[-0.0195, 0.0003], [-0.0185, 0.005], [-0.0145, 0.0095], [-0.011, 0.0078], [-0.008, 0.0042], [-0.003, 0.0044], [-0.0008, 0.0078], [0, 0.008]].map(([h, q]) => [e0 + h, q]), { lados: 22 })
    // Por dentro: couro com fio de metal em volta.
    const q = 0.05
    m.placa(COURO, 'y', retangulo([-bx + q, f0 + 0.03], [bx - q, f1 - q], 0.004, 3), yE - 0.0002, yE + 0.0009, { quina: 0.0004, veio: 'x' })
    filete(m, [-bx + q - 0.008, f0 + 0.022], [bx - q + 0.008, f1 - q + 0.008], yE - 0.0002, yE + 0.0004, 0.002)
  })
  const saida = Math.min(comprimento * 0.7, (zF - zi) * 0.68)
  const moveis = [{
    no: 'tampo', pivo, malha, desloca: [-0.62, 0.02, 0.55], rotulo: 'Tampo de escrever',
    peca: {
      no: 'tampo', nome: 'Tampo de escrever', movimento: 'girar', eixo: [1, 0, 0],
      limites: { fechado: 0, aberto: Math.round(graus * 1000) / 1000 }, intervalo: [0.3, 1], duracao: 1.7,
      acompanha: ['esq', 'dir'].map((l) => ({
        no: `apoio_${l}`, movimento: 'deslizar', eixo: [0, 0, 1], limites: { fechado: 0, aberto: Math.round(saida * 1000) / 1000 }, intervalo: [0, 0.5],
      })),
    },
  }]
  for (const [l, s] of [['esq', -1], ['dir', 1]]) {
    const p = [(s * (apoio.dentro + apoio.fora)) / 2, yL, zF]
    const m = new Malha(p)
    m.chapa(CORPO, [s * apoio.dentro, yL + 0.001, zi + 0.03], [s * apoio.fora, yE - t - 0.0004, zF - 0.0008], 'z')
    botao(m, p[0], (yL + yE - t) / 2, zF - 0.0008, 0.0068)
    moveis.push({ no: `apoio_${l}`, pivo: p, malha: m, desloca: [0, 0, 0.3] })
  }

  const externa = (no, nome, x0, x1, ya, yb, puxar, opcoes) => {
    const g = gavetaMalhete({ x0: x0 + f, x1: x1 - f, y0: ya + f, y1: yb - f, zFrente: zF - 0.0012, zFundo: zi + 0.02, ...opcoes })
    puxar(g.malha, (ya + yb) / 2, zF - 0.0012)
    moveis.push({ no, ...g, desloca: [0, 0, 0.42], peca: deslizante(no, nome, g) })
  }
  externa('gaveta_lapis', 'Gaveta de lápis', -xp + 0.012, xp - 0.012, yL, yE - t, (m, y, z) => barra(m, 0, y, z, 0.13), { tFrente: 0.026, tLado: 0.009 })
  externa('gaveta_01', 'Gaveta 1', -X, -tr / 2, yM + tr, yL - tr, (m, y, z) => barra(m, -(X + tr / 2) / 2, y, z, 0.13))
  externa('gaveta_02', 'Gaveta 2', tr / 2, X, yM + tr, yL - tr, (m, y, z) => barra(m, (X + tr / 2) / 2, y, z, 0.13))
  externa('gaveta_03', 'Gavetão', -X, X, r + t, yM, (m, y, z) => { for (const s of [-1, 1]) barra(m, (s * (X + tr / 2)) / 2, y, z, 0.13) })

  // Dentro da galeria: tudo depende do tampo aberto.
  const requer = ['tampo']
  for (const [l, nome, s] of [['esq', 'esquerda', -1], ['dir', 'direita', 1]]) {
    const [p, q] = [s * (xd + 0.001), s * (X - 0.001)].sort((a, b) => a - b)
    const g = gavetaMalhete({ x0: p, x1: q, y0: y0 + 0.0014, y1: yS - 0.001, zFrente: zg - 0.001, zFundo: zi + 0.004, tFrente: 0.012, tLado: 0.006, alcance: 0.7 })
    botao(g.malha, (p + q) / 2, (y0 + yS) / 2, zg - 0.001, 0.0062)
    const no = `gavetinha_${l}`
    moveis.push({ no, ...g, desloca: [0, 0, 0.56], peca: deslizante(no, `Gavetinha ${nome}`, g, { duracao: 0.6, requer }) })
  }
  {
    const p = [xa - 0.001, y0, zg]
    const m = new Malha(p)
    const [e, b0, b1] = [xa - 0.001, y0 + 0.0014, y1 - 0.0014]
    m.chapa(CORPO, [-e, b0, zg - 0.014], [e, b1, zg - 0.001], 'y', 0.0005)
    const b = 0.013
    const cantos = (g) => [[-e + g, b0 + g], [e - g, b0 + g], [e - g, b1 - g], [-e + g, b1 - g]]
    const [fora, dentro] = [cantos(0), cantos(b)]
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      m.placa(CORPO, 'z', [fora[i], fora[j], dentro[j], dentro[i]], zg - 0.001, zg, { quina: 0.00005, veio: i % 2 ? 'y' : 'x' })
    }
    estrela(m, dentro[0], dentro[2], zg - 0.001, zg - 0.0001)
    m.torneado(METAL, 'z', [0, (b0 + b1) / 2], [[zg - 0.0005, 0.007], [zg + 0.0008, 0.0065], [zg + 0.0016, 0.0003]], { lados: 24 })
    botao(m, -e + b / 2, (b0 + b1) / 2, zg, 0.0045)
    moveis.push({
      no: 'portinha', pivo: p, malha: m, desloca: [0, -0.02, 0.62],
      peca: { no: 'portinha', nome: 'Portinha', movimento: 'girar', eixo: [0, 1, 0], limites: { fechado: 0, aberto: 88 }, duracao: 0.8, requer },
    })
  }
  for (const [l, nome, s] of [['esq', 'esquerdo', -1], ['dir', 'direito', 1]]) {
    // A meia-coluna parece fixa, mas é a frente de um porta-documentos.
    const [p, q] = [s * (xb + 0.0008), s * (xc - 0.0008)].sort((a, b) => a - b)
    const x = (p + q) / 2
    const o = [x, y0, zg]
    const m = new Malha(o)
    const [b0, b1] = [y0 + 0.0012, y1 - 0.0012]
    m.chapa(CORPO, [p, b0, zg - 0.01], [q, b1, zg - 0.0015], 'y', 0.0006)
    m.torneado(FRENTE, 'y', [x, zg - 0.0015], [
      [b0 + 0.0002, 0.0145], [b0 + 0.012, 0.0145], [b0 + 0.014, 0.0115], [b0 + 0.02, 0.0135], [b0 + 0.026, 0.0112], [b0 + 0.032, 0.0104],
      [(b0 + b1) / 2, 0.0108], [b1 - 0.036, 0.0092], [b1 - 0.03, 0.0112], [b1 - 0.024, 0.0096], [b1 - 0.016, 0.0125], [b1 - 0.012, 0.0145], [b1 - 0.0002, 0.0145],
    ], { lados: 28 })
    const fundoCaixa = zi + 0.004
    const alto = b0 + (b1 - b0) * 0.72
    m.chapa(INTERIOR, [p, b0, fundoCaixa], [q, b0 + 0.004, zg - 0.01], 'z', 0.0004)
    for (const a of [p, q - 0.003]) m.chapa(INTERIOR, [a, b0 + 0.004, fundoCaixa], [a + 0.003, alto, zg - 0.01], 'z', 0.0004)
    m.chapa(INTERIOR, [p + 0.003, b0 + 0.004, fundoCaixa], [q - 0.003, alto, fundoCaixa + 0.003], 'y', 0.0004)
    const no = `segredo_${l}`
    const g = { curso: Math.round((zg - zi) * 0.72 * 1000) / 1000 }
    moveis.push({ no, pivo: o, malha: m, desloca: [0, 0, 0.7], ...(s > 0 && { rotulo: 'Compartimento secreto' }), peca: deslizante(no, `Segredo ${nome}`, g, { requer }) })
  }
  return { corpo: c, moveis }
}

/** Fila de pontos: frente reta, curva, lateral, curva de trás e fundo, em (x, z), para o lado direito. */
function caminhoEsteira({ xt, zt, zb, R, Rb }) {
  return [
    [0.001, zt], ...arco([xt - R, zt - R], R, 90, 0, 18), ...arco([xt - Rb, zb + Rb], Rb, 0, -90, 14), [0.02, zb],
  ]
}

/**
 * Aparador de esteira. As portas são filas de ripas coladas em lona: correm num sulco, dobram a
 * curva e se escondem entre a lateral e o forro, atrás das gavetas.
 */
export function aparadorEsteira(v) {
  const {
    largura: W, altura: H, profundidade: D, raio_curva: R, largura_ripa: ripa, espessura_tampo: tt, espessura_chapa: t, altura_pes: r, folga: f,
    gavetas: nGavetas,
  } = v
  exigir(W >= 1.2 && D >= 0.4 && H - r >= 0.4, 'o aparador precisa de ao menos 1200 x 400 mm e 400 mm de corpo.')
  exigir(R >= 0.08 && R <= D * 0.32, 'o raio da curva deve ficar entre 80 mm e um terço da profundidade.')
  exigir(ripa >= 0.015 && ripa <= R * 0.3, 'a ripa é larga demais para fazer a curva.')
  const c = new Conjunto()
  const [z0, zF] = [-D / 2, D / 2]
  const [y0, y1] = [r + t, H - tt - t] // faces internas da base e do subtampo
  const tl = 0.018
  const xo = W / 2 - 0.004
  const xt = xo - tl - 0.0095 // linha de centro das ripas
  const zt = zF - 0.0175
  const zb = z0 + 0.006 + 0.0095
  const Rb = 0.09
  const caminho = caminhoEsteira({ xt, zt, zb, R, Rb })
  const espelhado = (l, s) => l.map(([x, z]) => [s * x, z])

  const planta = (g) => retangulo([-W / 2 + g, z0 + g * 0.5], [W / 2 - g, zF - g], [R + 0.02, R + 0.02, 0.012, 0.012], 16)
  c.grupo('tampo', [0, 0.3, 0], `Tampo, ${mm(tt)}`).placa(TAMPO, 'y', planta(0), H - tt, H, { quina: 0.0025, veio: 'x' })
  c.grupo('subtampo', [0, 0.16, 0]).placa(CORPO, 'y', planta(0.005), H - tt - t, H - tt, { veio: 'x' })
  c.grupo('base', [0, 0, 0]).placa(CORPO, 'y', planta(0), r, r + t, { quina: 0.002, veio: 'x' })
  // Sulcos: fios de metal por onde as ripas correm.
  for (const s of [-1, 1]) {
    const visivel = caminho.slice(0, 21)
    const sulco = [...paralela(visivel, 0.004), ...paralela(visivel, -0.004).reverse()]
    c.placa(METAL, 'y', espelhado(sulco, s), y0 - 0.0005, y0 + 0.0012, { quina: 0.0002, veio: 'x' })
  }
  c.grupo('lateral_esq', [-0.26, 0, 0], `Lateral, ${mm(tl)}`)
  const zl = zt - R - 0.003
  const lateral = (s) => retangulo([Math.min(s * xo, s * (xo - tl)), z0 + 0.007], [Math.max(s * xo, s * (xo - tl)), zl], [0.007, 0.007, 0, 0], 6)
  c.placa(CORPO, 'y', lateral(-1), y0, y1)
  c.grupo('lateral_dir', [0.26, 0, 0]).placa(CORPO, 'y', lateral(1), y0, y1)
  c.grupo('fundo', [0, 0, -0.4]).chapa(CORPO, [-xo, y0, z0 + 0.0005], [xo, y1, z0 + 0.0065], 'x')

  // Forro curvo: separa a esteira aberta do interior.
  const giro = caminho.slice(19) // do fim da curva da frente até o centro do fundo
  const forro = (s) => espelhado([...paralela(giro, -0.0105), ...paralela(giro, -0.0175).reverse()], s)
  c.grupo('forro', [0, 0, -0.2], 'Forro curvo')
  for (const s of [-1, 1]) c.placa(INTERIOR, 'y', forro(s), y0 + 0.0002, y1 - 0.0002, { quina: 0.0005 })

  const zInterno = zb + 0.0175
  const zDiv = zt - 0.014
  const xDiv = Math.min(0.3, W * 0.17)
  const td = 0.018
  c.grupo('divisorias')
  for (const s of [-1, 1]) c.chapa(CORPO, [s * xDiv, y0, zInterno], [s * (xDiv + td), y1, zDiv], 'y')

  // Lado esquerdo: prateleiras que acompanham a curva. Lado direito: adega em X.
  c.grupo('prateleiras', [0, 0, 0.5], 'Prateleira curva')
  const linha = paralela(caminho.slice(1), -0.0182).filter(([x]) => x > xDiv + td)
  const prateleira = espelhado([[xDiv + td, zt - 0.0182], ...linha, [xDiv + td, zb + 0.0182]], -1)
  for (let i = 1; i <= 2; i++) c.placa(CORPO, 'y', prateleira, y0 + ((y1 - y0) * i) / 3 - 0.009, y0 + ((y1 - y0) * i) / 3 + 0.009, { veio: 'x' })
  c.grupo('adega', [0, 0, 0.5], 'Adega em X')
  // O forro é curvo nos cantos: a adega tem lateral própria, até onde a caixa reta cabe na curva de trás.
  const zAdega = [zInterno + 0.012, zt - R + 0.02]
  const xAdega = xt - Rb + Math.sqrt((Rb - 0.0185) ** 2 - (zb + Rb - zAdega[0]) ** 2) - 0.001
  c.chapa(CORPO, [xAdega - 0.01, y0, zAdega[0]], [xAdega, y1, zAdega[1] + 0.001], 'y')
  const [a0, a1] = [[xDiv + td, y0], [xAdega - 0.01, y1]]
  const centro = [(a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2]
  const passo = 0.128
  const q = Math.SQRT1_2
  for (const [s, recuo] of [[1, 0], [-1, 0.0008]])
    for (let k = -4; k <= 4; k++) {
      const o = [centro[0] + k * passo * q, centro[1] - s * k * passo * q]
      const canto = (l, e) => [o[0] + (l * q + e * q), o[1] + s * (l * q - e * q)]
      const tabua = recortar([canto(-2, -0.004), canto(2, -0.004), canto(2, 0.004), canto(-2, 0.004)], a0, a1)
      if (tabua.length > 2 && Math.max(...tabua.map((p) => p[0])) - Math.min(...tabua.map((p) => p[0])) > 0.05)
        c.placa(CORPO, 'z', tabua, zAdega[0], zAdega[1] - recuo, { quina: 0.0006, veio: s * 45 })
    }

  c.grupo('pes', [0, -0.14, 0])
  const [px, pz] = [W * 0.37, D / 2 - 0.075]
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) peAfilado(c, [sx * px, sz * pz], [sx * 0.05, sz * 0.022], r, 0.05, 0.026)
  for (const s of [-1, 1]) {
    c.placa(CORPO, 'z', arqueada(-px + 0.02, px - 0.02, r, 0.05, 0.024), s * (pz + 0.01), s * (pz - 0.01), { veio: 'x' })
    c.placa(CORPO, 'x', arqueada(-pz + 0.02, pz - 0.02, r, 0.05, 0.03), s * (px + 0.01), s * (px - 0.01), { veio: 'z' })
  }

  // Esteiras. Cada ripa é um nó filho e segue o trajeto.
  const reto = xt - R - 0.001
  const montante = 0.046
  const curso = Math.round((reto - montante - 0.004) * 1000) / 1000
  const quantas = Math.ceil((reto + (R * Math.PI) / 2 + 0.01 - montante) / ripa)
  const [h0, h1] = [y0 + 0.0025, y1 - 0.0025]
  const meio = (h0 + h1) / 2
  const w = ripa - 0.0006
  const canelura = (cx, m) => Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6) * Math.PI
    return [cx + Math.cos(a) * m, 0.0012 + Math.sin(a) * 0.0042]
  })
  const contornoRipa = [...canelura(w / 4, w / 4), ...canelura(-w / 4, w / 4).slice(1), [-w / 2, -0.0045], [w / 2, -0.0045]]
  const moveis = []
  for (const [l, nome, s] of [['esq', 'esquerda', -1], ['dir', 'direita', 1]]) {
    const elos = []
    const elo = (i, pos, desenhar) => {
      const pivo = [0, meio, 0]
      const malha = new Malha(pivo)
      desenhar(malha, 0.35 - (s * pos) / 0.6)
      elos.push({ no: `ripa_${l}_${dois(i)}`, s: pos, malha })
    }
    elo(0, montante / 2 + 0.0002, (m, u) => {
      const e = montante / 2 - 0.0004
      m.placa(FRENTE, 'y', [[e, 0.0052], [-e, 0.0052], [-e, -0.0045], [e, -0.0045]], h0, h1, { uv: [u, 0.2] })
      m.torneado(METAL, 'y', [0, 0.0145], [[-0.13, 0.0004], [-0.129, 0.0032], [-0.124, 0.005], [-0.06, 0.0042], [0.06, 0.0042], [0.124, 0.005], [0.129, 0.0032], [0.13, 0.0004]].map(([h, k]) => [meio + h, k]), { lados: 14 })
      for (const k of [-0.1, 0.1]) m.torneado(METAL, 'z', [0, meio + k], [[0.0048, 0.0062], [0.0062, 0.0058], [0.0078, 0.003], [0.014, 0.003]], { lados: 12 })
    })
    for (let i = 1; i <= quantas; i++)
      elo(i, montante + (i - 0.5) * ripa, (m, u) => m.placa(FRENTE, 'y', contornoRipa, h0, h1, { quina: 0.0005, uv: [u, 0.2] }))
    const no = `esteira_${l}`
    moveis.push({
      no, pivo: [0, meio, 0], elos, desloca: [s * 0.1, 0, 0.75], ...(s > 0 && { rotulo: 'Esteira de ripas' }),
      peca: {
        no, nome: `Esteira ${nome}`, movimento: 'percorrer', eixo: [0, 1, 0], limites: { fechado: 0, aberto: curso }, duracao: 1.9,
        trajeto: caminho.map(([x, z]) => [s * x, 0, z].map((k) => Math.round(k * 1e5) / 1e5)),
      },
    })
  }

  // Gavetas centrais, mais altas embaixo.
  const pesos = Array.from({ length: nGavetas }, (_, i) => 1 + i * 0.16)
  const total = pesos.reduce((a, b) => a + b, 0)
  let topo = y1
  pesos.forEach((p, i) => {
    const h = ((y1 - y0) * p) / total
    const g = gavetaMalhete({
      x0: -xDiv + f / 2, x1: xDiv - f / 2, y0: topo - h + f, y1: topo - (i ? 0 : f), zFrente: zt - 0.0125, zFundo: zInterno + 0.012, cava: 0.027,
    })
    topo -= h
    const no = `gaveta_${dois(i + 1)}`
    moveis.push({ no, ...g, desloca: [0, 0, 0.3], peca: deslizante(no, `Gaveta ${i + 1}`, g, { requer: ['esteira_esq', 'esteira_dir'] }) })
  })
  return { corpo: c, moveis }
}

/**
 * Mesa com folha borboleta. Num só comando: os dois tampos se afastam, a folha guardada se
 * desdobra e sobe até ficar no mesmo nível.
 */
export function mesaExtensivel(v) {
  const { largura: W, altura: H, profundidade: D, extensao: E, espessura_tampo: tt, espessura_folha: te } = v
  exigir(W >= 1.2 && D >= 0.75 && H >= 0.65, 'a mesa precisa de ao menos 1200 x 750 x 650 mm.')
  exigir(E >= 0.3 && E <= W * 0.4, 'a extensão deve ficar entre 300 mm e 40% da largura.')
  exigir(te >= 0.015 && te < tt, 'a folha deve ser mais fina que o tampo.')
  const [a, b] = [W / 2, D / 2]
  const yT = H - tt
  const N = 4.2
  const metade = (s, g) => Array.from({ length: 57 }, (_, i) => {
    const x = Math.PI / 2 - (i / 56) * Math.PI
    const k = (q) => Math.sign(q) * Math.abs(q) ** (2 / N)
    return [s * (i === 0 || i === 56 ? 0 : k(Math.cos(x)) * (a - g)), k(Math.sin(x)) * (b - g)]
  })
  // Recuo da borda em cada altura: por baixo, um chanfro largo deixa o tampo leve.
  const chanfro = [[yT, 0.055], [yT + tt * 0.6, 0.004], [yT + tt * 0.7, 0], [H - 0.003, 0], [H - 0.0009, 0.0011], [H, 0.003]]
  const recuo = (h) => {
    const i = Math.max(1, chanfro.findIndex(([y]) => y >= h - 1e-9))
    const [[h0, g0], [h1, g1]] = [chanfro[i - 1], chanfro[i]]
    return g0 + ((g1 - g0) * (h - h0)) / (h1 - h0)
  }
  const uv = [0.12, 0.31]

  // Folha guardada: uma metade deitada e a outra dobrada sobre ela.
  const yB = yT - 0.006 - 2 * te - 0.002
  const yDobra = yB + te + 0.001
  const subida = H - (yB + te)
  const [l, vaoFolha] = [E / 2 - 0.0015, 0.0003]
  const alturasFolha = [H - te, ...chanfro.map(([h]) => h).filter((h) => h > H - te + 1e-6)]
  const folha = (m, s) => m.perfilado(FRENTE, 'y', alturasFolha.map((h) => {
    const g = recuo(h)
    const [p, q] = [s * vaoFolha, s * l]
    return { h: h - subida, contorno: [[p, b - g], [q, b - g], [q, -b + g], [p, -b + g]] }
  }), { veio: 'x', uv })

  const c = new Conjunto()
  const yR = yB - 0.004 // topo das longarinas
  const zR = D * 0.3
  const hR = 0.052
  const xs = W * 0.295
  const yU = yR - hR - 0.066 // base da travessa do cavalete
  c.grupo('longarinas', [0, 0.12, 0], 'Longarinas')
  for (const s of [-1, 1]) {
    c.chapa(CORPO, [-W * 0.4, yR - hR, s * zR - 0.015], [W * 0.4, yR, s * zR + 0.015], 'x')
    for (const q of [-1, 1]) c.chapa(CORPO, [q * (E / 2 + 0.03), yR, s * zR - 0.013], [q * W * 0.4, yT - 0.0145, s * zR + 0.013], 'x')
  }
  for (const [no, s] of [['cavalete_esq', -1], ['cavalete_dir', 1]]) {
    c.grupo(no, [s * 0.32, 0, 0], s < 0 ? 'Cavalete' : undefined)
    const x = s * xs
    // Sapata com arco por baixo e pontas afinadas.
    const m = b * 0.78
    c.placa(CORPO, 'x', [
      [-m, 0], [-m + 0.1, 0], ...Array.from({ length: 17 }, (_, i) => [(-m + 0.1) * (1 - i / 8), 0.026 * Math.sin((Math.PI * i) / 16)]).slice(1, -1),
      [m - 0.1, 0], [m, 0], [m, 0.034], ...Array.from({ length: 13 }, (_, i) => { const k = i / 12; return [m - 0.004 - (m - 0.15) * k, 0.038 + 0.052 * (k * k * (3 - 2 * k))] }),
      ...Array.from({ length: 13 }, (_, i) => { const k = 1 - i / 12; return [-m + 0.004 + (m - 0.15) * k, 0.038 + 0.052 * (k * k * (3 - 2 * k))] }), [-m, 0.034],
    ], x - 0.038, x + 0.038, { quina: 0.003, veio: 'z' })
    // Montante com cintura.
    const perfil = (lado) => Array.from({ length: 25 }, (_, i) => {
      const k = i / 24
      return [lado * (0.062 + 0.085 * Math.abs(2 * k - 0.86) ** 2.2), 0.0895 + (yU + 0.0005 - 0.0895) * k]
    })
    c.placa(CORPO, 'x', [...perfil(1), ...perfil(-1).reverse()], x - 0.0225, x + 0.0225, { quina: 0.004 })
    c.placa(CORPO, 'x', [[b * 0.8, yR - hR], [-b * 0.8, yR - hR], [-b * 0.8, yR - hR - 0.026], [-0.16, yU], [0.16, yU], [b * 0.8, yR - hR - 0.026]], x - 0.03, x + 0.03, { quina: 0.003, veio: 'z' })
  }
  // Travessão com espiga passante, travada por cunha de madeira clara.
  const yV = H * 0.4
  c.grupo('travessao', [0, 0, 0], 'Espiga com cunha')
  c.placa(CORPO, 'z', arqueada(-xs + 0.022, xs - 0.022, yV + 0.05, 0.1, 0.062), -0.019, 0.019, { quina: 0.003, veio: 'x' })
  for (const s of [-1, 1]) {
    const x = s * (xs + 0.0225)
    c.chapa(CORPO, [s * (xs - 0.02), yV - 0.032, -0.015], [x + s * 0.06, yV + 0.032, 0.015], 'x', 0.003)
    c.placa(INTERIOR, 'z', [[x, yV - 0.058], [x + s * 0.013, yV - 0.058], [x + s * 0.024, yV + 0.066], [x, yV + 0.066]], -0.0065, 0.0065, { quina: 0.0015 })
  }

  const metadeTampo = (no, s) => {
    const pivo = [0, yT, 0]
    const m = new Malha(pivo)
    m.perfilado(FRENTE, 'y', chanfro.map(([h, g]) => ({ h, contorno: metade(s, g) })), { veio: 'x', uv })
    for (const q of [-1, 1]) m.chapa(METAL, [s * (E / 2 + 0.022), yT - 0.0135, q * zR - 0.011], [s * a * 0.88, yT, q * zR + 0.011], 'x')
    return { no, pivo, malha: m, desloca: [s * 0.18, 0.42, 0] }
  }
  const pivoFolha = [0, yB, 0]
  const fixa = new Malha(pivoFolha)
  folha(fixa, -1)
  const pivoDobra = [0, yDobra, 0]
  const dobra = new Malha(pivoDobra)
  dobra.girado('z', 180, pivoDobra, (m) => folha(m, 1))
  const passo = Math.round((E / 2) * 1e5) / 1e5
  const etapa = (no, movimento, eixo, aberto, intervalo) => ({ no, movimento, eixo, limites: { fechado: 0, aberto }, intervalo })
  const moveis = [
    {
      ...metadeTampo('tampo_dir', 1), rotulo: `Tampo, ${mm(tt)}`,
      peca: {
        ...etapa('tampo_dir', 'deslizar', [1, 0, 0], passo, [0, 0.4]), nome: 'Extensão', duracao: 3.4,
        acompanha: [
          etapa('tampo_esq', 'deslizar', [1, 0, 0], -passo, [0, 0.4]),
          etapa('folha_dobra', 'girar', [0, 0, 1], -180, [0.4, 0.78]),
          etapa('folha', 'deslizar', [0, 1, 0], Math.round(subida * 1e5) / 1e5, [0.76, 1]),
        ],
      },
    },
    metadeTampo('tampo_esq', -1),
    { no: 'folha', pivo: pivoFolha, malha: fixa, desloca: [0, 0.24, 0], rotulo: 'Folha borboleta' },
    { no: 'folha_dobra', pai: 'folha', pivo: pivoDobra, malha: dobra, desloca: [0, 0, 0] },
  ]
  return { corpo: c, moveis }
}

