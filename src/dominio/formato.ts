import type { Movel } from './movel.ts'

const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export const formatarMedida = (valor: number, unidade: string) =>
  numero.format(valor) + (unidade === '°' || unidade === '' ? unidade : ` ${unidade}`)

export const formatarDimensoes = ({ largura, altura, profundidade }: Movel['dimensoes']) =>
  `${[largura, altura, profundidade].map((m) => numero.format(m * 100)).join(' × ')} cm`
