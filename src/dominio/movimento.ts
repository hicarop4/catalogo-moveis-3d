import type { Movimento, Peca, Vetor3 } from './movel.ts'

/** Regras de abertura, sem React nem Three.js, para poderem ser testadas. */

export type Alvos = Record<string, boolean>
export type Posicoes = Record<string, number>

export const ABERTA = 0.98
export const FECHADA = 0.02

const dependentes = (pecas: Peca[], no: string) => pecas.filter((p) => p.requer?.includes(no))
const conflitos = (pecas: Peca[], no: string) =>
  pecas.filter(
    (p) => p.no !== no && (p.fecha_ao_abrir?.includes(no) || pecas.find((q) => q.no === no)?.fecha_ao_abrir?.includes(p.no)),
  )

export function abrir(pecas: Peca[], alvos: Alvos, no: string): Alvos {
  let novo: Alvos = { ...alvos, [no]: true }
  for (const outra of conflitos(pecas, no)) novo = fechar(pecas, novo, outra.no)
  for (const r of pecas.find((p) => p.no === no)?.requer ?? []) if (!novo[r]) novo = abrir(pecas, novo, r)
  return novo
}

export function fechar(pecas: Peca[], alvos: Alvos, no: string): Alvos {
  let novo: Alvos = { ...alvos, [no]: false }
  for (const d of dependentes(pecas, no)) if (novo[d.no]) novo = fechar(pecas, novo, d.no)
  return novo
}

/** Abre tudo o que cabe aberto ao mesmo tempo. */
export function abrirTudo(pecas: Peca[]): Alvos {
  let alvos: Alvos = {}
  for (const p of pecas) {
    const exigidas = [p.no, ...(p.requer ?? [])]
    const bloqueada = exigidas.some((no) => conflitos(pecas, no).some((c) => alvos[c.no]))
    if (!bloqueada) alvos = abrir(pecas, alvos, p.no)
  }
  return alvos
}

/** A peça espera quando outra ainda está no caminho dela. */
export function podeMover(pecas: Peca[], posicoes: Posicoes, peca: Peca, abrindo: boolean): boolean {
  const pos = (no: string) => posicoes[no] ?? 0
  if (!abrindo) return dependentes(pecas, peca.no).every((d) => pos(d.no) <= FECHADA)
  const exigidasProntas = (peca.requer ?? []).every(
    (r) => pos(r) >= ABERTA && conflitos(pecas, r).every((c) => pos(c.no) <= FECHADA),
  )
  const caminhoLivre = conflitos(pecas, peca.no).every((c) =>
    dependentes(pecas, c.no).every((d) => pos(d.no) <= FECHADA),
  )
  return exigidasProntas && caminhoLivre
}

/** Valor (graus ou metros) de um movimento quando a peça está no ponto p do curso, de 0 a 1. */
export function valorEm({ limites, intervalo }: Pick<Movimento, 'limites' | 'intervalo'>, p: number): number {
  let t = p
  if (intervalo) {
    const [a, b] = intervalo
    const x = Math.min(1, Math.max(0, (p - a) / (b - a)))
    t = x * x * (3 - 2 * x) // cada etapa começa e termina suave
  }
  return limites.fechado + (limites.aberto - limites.fechado) * t
}

export interface Trajeto {
  comprimento: number
  /** Ponto a s metros do início. */
  ponto: (s: number) => Vetor3
  /** Direção do caminho em s, média num trecho curto para a curva não dar trancos. */
  direcao: (s: number) => Vetor3
  /** Distância percorrida até o ponto do caminho mais próximo de p, e o quanto p está fora dele. */
  projetar: (p: Vetor3) => { s: number; desvio: number }
}

export function criarTrajeto(pontos: Vetor3[]): Trajeto {
  const acumulado = [0]
  for (let i = 1; i < pontos.length; i++)
    acumulado.push(acumulado[i - 1] + Math.hypot(...pontos[i].map((v, k) => v - pontos[i - 1][k])))
  const comprimento = acumulado[acumulado.length - 1]
  const ponto = (s: number): Vetor3 => {
    const alvo = Math.min(comprimento, Math.max(0, s))
    let i = 1
    while (i < pontos.length - 1 && acumulado[i] < alvo) i++
    const t = (alvo - acumulado[i - 1]) / (acumulado[i] - acumulado[i - 1] || 1)
    return pontos[i].map((v, k) => pontos[i - 1][k] + (v - pontos[i - 1][k]) * t) as Vetor3
  }
  const direcao = (s: number): Vetor3 => {
    const h = 0.01
    const c = Math.min(comprimento - h, Math.max(h, s))
    const [a, b] = [ponto(c - h), ponto(c + h)]
    const d = b.map((v, k) => v - a[k])
    const m = Math.hypot(...d) || 1
    return d.map((v) => v / m) as Vetor3
  }
  const projetar = (p: Vetor3) => {
    let melhor = { s: 0, desvio: Infinity }
    for (let i = 1; i < pontos.length; i++) {
      const [a, b] = [pontos[i - 1], pontos[i]]
      const lado = b.map((v, k) => v - a[k])
      const l2 = lado.reduce((x, v) => x + v * v, 0)
      const t = l2 ? Math.min(1, Math.max(0, lado.reduce((x, v, k) => x + v * (p[k] - a[k]), 0) / l2)) : 0
      const desvio = Math.hypot(...lado.map((v, k) => a[k] + v * t - p[k]))
      if (desvio < melhor.desvio) melhor = { s: acumulado[i - 1] + Math.sqrt(l2) * t, desvio }
    }
    return melhor
  }
  return { comprimento, ponto, direcao, projetar }
}

/** Aproximação com aceleração e freada suaves (mola criticamente amortecida). */
export function suavizar(atual: number, alvo: number, velocidade: number, duracao: number, dt: number) {
  const omega = 5 / duracao
  const x = omega * dt
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const delta = atual - alvo
  const temp = (velocidade + omega * delta) * dt
  let valor = alvo + (delta + temp) * exp
  let v = (velocidade - omega * temp) * exp
  if (Math.abs(valor - alvo) < 0.001 && Math.abs(v) < 0.02) {
    valor = alvo
    v = 0
  }
  return { valor, velocidade: v }
}
