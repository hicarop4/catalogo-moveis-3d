import sharp from 'sharp'

/**
 * Texturas procedurais, contínuas nas quatro bordas: cor, relevo (normal) e brilho (rugosidade).
 * V acompanha o veio. Uma repetição cobre 0,6 m na largura e 2,4 m no comprimento.
 */

const suave = (t) => t * t * (3 - 2 * t)
const limitar = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)

function aleatorio(semente) {
  let a = (semente * 0x9e3779b1) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Ruído de período inteiro (px, py): a borda direita emenda na esquerda. */
function criarRuido(px, py, semente) {
  const r = aleatorio(semente)
  const tabela = Float32Array.from({ length: px * py }, r)
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * px
    const y = (((v % 1) + 1) % 1) * py
    const x0 = Math.floor(x) % px
    const y0 = Math.floor(y) % py
    const x1 = (x0 + 1) % px
    const y1 = (y0 + 1) % py
    const fx = suave(x - Math.floor(x))
    const fy = suave(y - Math.floor(y))
    const a = tabela[y0 * px + x0] * (1 - fx) + tabela[y0 * px + x1] * fx
    const b = tabela[y1 * px + x0] * (1 - fx) + tabela[y1 * px + x1] * fx
    return a + (b - a) * fy
  }
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

export const MADEIRAS = {
  carvalho: { nome: 'Carvalho', clara: '#cfb691', escura: '#9c7b55', poros: 1, aneis: 25, semente: 3, amostra: '#c4a171' },
  nogueira: { nome: 'Nogueira', clara: '#83624a', escura: '#432d21', poros: 0.75, aneis: 19, semente: 11, amostra: '#74503a' },
  freijo: { nome: 'Freijó', clara: '#b4936a', escura: '#7c5c3d', poros: 0.85, aneis: 21, semente: 23, amostra: '#a67a4c' },
  cinza: { nome: 'Carvalho cinza', clara: '#b5afa6', escura: '#7b746b', poros: 1, aneis: 25, semente: 31, amostra: '#a19b90' },
}

const png = (dados, w, h) => sharp(dados, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer()

/** Normal map a partir de um mapa de alturas que se repete. forca: inclinação máxima aproximada. */
function normais(altura, w, h, forca, razao = 1) {
  const saida = Buffer.alloc(w * h * 3)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const dx = (altura[j * w + ((i + 1) % w)] - altura[j * w + ((i + w - 1) % w)]) * forca
      // Em glTF, V cresce para baixo na imagem e o verde aponta para cima.
      const dy = (altura[((j + 1) % h) * w + i] - altura[((j + h - 1) % h) * w + i]) * forca * razao
      const m = 1 / Math.hypot(dx, dy, 1)
      const k = (j * w + i) * 3
      saida[k] = (-dx * m * 0.5 + 0.5) * 255
      saida[k + 1] = (dy * m * 0.5 + 0.5) * 255
      saida[k + 2] = (m * 0.5 + 0.5) * 255
    }
  return saida
}

const rugosidadeRGB = (r) => {
  const b = Buffer.alloc(r.length * 3)
  for (let i = 0; i < r.length; i++) {
    b[i * 3] = 255
    b[i * 3 + 1] = limitar(r[i]) * 255
    b[i * 3 + 2] = 0
  }
  return b
}

export async function texturasMadeira({ clara, escura, poros, aneis, semente: s }) {
  const [W, H] = [1024, 2048]
  const [A, B] = [rgb(clara), rgb(escura)]
  const n = (px, py, k) => criarRuido(px, py, s * 100 + k)
  const [curva, abertura, ondaG, ondaM, ondaF, tom, faixa, fibra, fibraF, poro, poroFino, raio] = [
    n(1, 3, 1), n(1, 4, 2), n(3, 4, 3), n(9, 9, 4), n(30, 24, 5), n(4, 3, 6), n(26, 2, 7), n(300, 14, 8), n(512, 40, 9),
    n(420, 90, 10), n(512, 170, 11), n(120, 160, 12),
  ]
  const cor = Buffer.alloc(W * H * 3)
  const altura = new Float32Array(W * H)
  const brilho = new Float32Array(W * H)
  for (let j = 0; j < H; j++) {
    const v = j / H
    const centro = 0.5 + (curva(0, v) - 0.5) * 0.22
    // Corte tangencial: a tora é cônica, então os anéis avançam com o comprimento e formam arcos num só sentido.
    const fundo = 0.05 + abertura(0, v) * 0.05
    for (let i = 0; i < W; i++) {
      const u = i / W
      let d = Math.abs(u - centro)
      d = Math.min(d, 1 - d) // simétrico nas bordas, portanto contínuo
      const onda = (ondaG(u, v) - 0.5) * 0.09 + (ondaM(u, v) - 0.5) * 0.022 + (ondaF(u, v) - 0.5) * 0.005
      const fase = (Math.sqrt(d * d + fundo * fundo) + onda) * aneis * 2 + v * 11
      const f = fase - Math.floor(fase)
      // Lenho inicial claro, tardio escuro, com fim abrupto em cada anel.
      const anel = f < 0.86 ? Math.pow(f / 0.86, 2.4) : 1 - suave((f - 0.86) / 0.14)
      const inicio = f < 0.45 ? 1 - f / 0.45 : 0
      const fb = fibra(u, v)
      const ff = fibraF(u, v)
      const p = limitar((poro(u, v) - 0.7) * 5) * (0.25 + inicio * 0.75) * poros
      const pf = limitar((poroFino(u, v) - 0.74) * 5) * 0.55 * poros
      const furo = Math.max(p, pf)
      const espelho = limitar((raio(u, v) - 0.86) * 7) * 0.12

      const t = limitar(0.3 + (anel - 0.3) * (0.2 + tom(v, u) * 0.16) + (tom(u, v) - 0.5) * 0.3 + (faixa(u, v) - 0.5) * 0.3 + (fb - 0.5) * 0.4 + (ff - 0.5) * 0.22)
      const luz = 1 - furo * 0.36 + espelho * 0.5 + (ff - 0.5) * 0.05
      const k = j * W + i
      for (let c = 0; c < 3; c++) cor[k * 3 + c] = Math.max(0, Math.min(255, (A[c] + (B[c] - A[c]) * t) * luz))
      altura[k] = -furo * 0.9 + anel * 0.1 + fb * 0.18 + ff * 0.12
      brilho[k] = 0.5 + furo * 0.3 - anel * 0.07 + (fb - 0.5) * 0.14 + (tom(u, v) - 0.5) * 0.1
    }
  }
  const metade = (dados, canais) => sharp(dados, { raw: { width: W, height: H, channels: canais } })
  return {
    cor: await png(cor, W, H),
    normal: await metade(normais(altura, W, H, 0.42, 0.5), 3).resize(1024, 1024, { fit: 'fill' }).png().toBuffer(),
    rugosidade: await metade(rugosidadeRGB(brilho), 3).resize(512, 1024, { fit: 'fill' }).png().toBuffer(),
  }
}

/** Laca: leve "casca de laranja" da pintura e manchas suaves de brilho. */
export async function texturasLaca() {
  const T = 512
  const [a, b, c] = [criarRuido(64, 64, 71), criarRuido(150, 150, 72), criarRuido(5, 5, 73)]
  const altura = new Float32Array(T * T)
  const brilho = new Float32Array(T * T)
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const [u, v] = [i / T, j / T]
      altura[j * T + i] = a(u, v) * 0.6 + b(u, v) * 0.4
      brilho[j * T + i] = 0.42 + (c(u, v) - 0.5) * 0.12 + (b(u, v) - 0.5) * 0.08
    }
  return { normal: await png(normais(altura, T, T, 0.12), T, T), rugosidade: await png(rugosidadeRGB(brilho), T, T) }
}

/** Metal escovado: riscos finos ao longo da peça. */
export async function texturasMetal() {
  const T = 512
  const [a, b, c] = [criarRuido(256, 4, 81), criarRuido(120, 9, 82), criarRuido(6, 6, 83)]
  const altura = new Float32Array(T * T)
  const brilho = new Float32Array(T * T)
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const [u, v] = [i / T, j / T]
      altura[j * T + i] = a(u, v) * 0.7 + b(u, v) * 0.3
      brilho[j * T + i] = 0.32 + (a(u, v) - 0.5) * 0.2 + (c(u, v) - 0.5) * 0.08
    }
  return { normal: await png(normais(altura, T, T, 0.16), T, T), rugosidade: await png(rugosidadeRGB(brilho), T, T) }
}

/** Pau-marfim das caixas de gaveta: claro, para os malhetes aparecerem contra a frente. */
export const MARFIM = { clara: '#e2cfa6', escura: '#bf9f6e', poros: 0.35, aneis: 17, semente: 47 }

/** Couro: grão irregular em células, com vincos finos. Uma repetição cobre 10 cm. */
export async function texturasCouro() {
  const T = 512
  const N = 44
  const r = aleatorio(91)
  const centros = Array.from({ length: N * N }, () => [r(), r(), r()])
  const [mancha, fino] = [criarRuido(4, 4, 92), criarRuido(170, 170, 93)]
  const altura = new Float32Array(T * T)
  const brilho = new Float32Array(T * T)
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const [x, y] = [(i / T) * N, (j / T) * N]
      const [cx, cy] = [Math.floor(x), Math.floor(y)]
      let [d1, d2] = [9, 9]
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const [px, py] = [cx + a, cy + b]
          const [ox, oy] = centros[((py + N) % N) * N + ((px + N) % N)]
          const d = Math.hypot(px + ox - x, py + oy - y)
          if (d < d1) [d1, d2] = [d, d1]
          else if (d < d2) d2 = d
        }
      const grao = suave(limitar((d2 - d1) * 2.6)) // 0 no vinco, 1 no alto do grão
      const k = j * T + i
      altura[k] = grao * 0.8 + fino(i / T, j / T) * 0.2
      brilho[k] = 0.62 - grao * 0.14 + (mancha(i / T, j / T) - 0.5) * 0.14
    }
  return { normal: await png(normais(altura, T, T, 0.55), T, T), rugosidade: await png(rugosidadeRGB(brilho), T, T) }
}

export const PEDRAS = {
  marmore: { nome: 'Mármore branco', fundo: '#e9e6e0', nuvem: '#cfccc6', veio: '#85837f', fino: '#aaa7a1', semente: 5, amostra: '#dddad4' },
  verde: { nome: 'Verde Guatemala', fundo: '#22392f', nuvem: '#16271f', veio: '#8fa893', fino: '#4c6a59', semente: 14, amostra: '#2b4539' },
}

/** Pedra polida com veios que se ramificam. Uma repetição cobre 1,2 x 1,2 m. */
export async function texturasPedra({ fundo, nuvem, veio, fino, semente: s }) {
  const T = 1024
  const [F, C, V, D] = [fundo, nuvem, veio, fino].map(rgb)
  const n = (p, k) => criarRuido(p, p, s * 100 + k)
  const oitavas = (p, k) => {
    const camadas = [0, 1, 2, 3, 4].map((o) => n(p * 2 ** o, k + o))
    return (u, v) => camadas.reduce((soma, f, o) => soma + (f(u, v) - 0.5) / 2 ** o, 0)
  }
  const [dx, dy, base, malha, forca, po] = [oitavas(3, 1), oitavas(3, 11), oitavas(2, 21), oitavas(5, 31), oitavas(3, 41), n(300, 51)]
  const cor = Buffer.alloc(T * T * 3)
  const brilho = new Float32Array(T * T)
  for (let j = 0; j < T; j++)
    for (let i = 0; i < T; i++) {
      const [u, v] = [i / T, j / T]
      const [a, b] = [u + dx(u, v) * 0.16, v + dy(u, v) * 0.16]
      // Um veio é onde o ruído cruza zero; a força varia, então ele some e reaparece.
      const largo = Math.pow(limitar(1 - Math.abs(base(a, b)) * 17), 2) * limitar(0.55 + forca(u, v) * 1.7)
      const delgado = Math.pow(limitar(1 - Math.abs(malha(a, b)) * 26), 2) * limitar(0.4 + forca(v, u) * 1.8)
      const nv = limitar(0.5 + base(b, a) * 1.3)
      const k = j * T + i
      for (let c = 0; c < 3; c++) {
        let x = F[c] + (C[c] - F[c]) * nv
        x += (D[c] - x) * delgado * 0.7
        x += (V[c] - x) * largo * 0.85
        cor[k * 3 + c] = Math.max(0, Math.min(255, x + (po(u, v) - 0.5) * 7))
      }
      brilho[k] = 0.2 + largo * 0.1 + (po(u, v) - 0.5) * 0.05
    }
  return { cor: await png(cor, T, T), rugosidade: await sharp(rugosidadeRGB(brilho), { raw: { width: T, height: T, channels: 3 } }).resize(512, 512).png().toBuffer() }
}
