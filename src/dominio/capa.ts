import type { Movel } from './movel.ts'

/** Câmera das imagens do catálogo, em metros: um pouco à direita e acima, sem distorcer a frente. */
export const CAMERA_CAPA = { x: 2, y: 1.6, distancia: 6 }
export const PIXELS_POR_METRO = 450

/**
 * Área da imagem no plano da frente do móvel. A frente sai em escala exata, então
 * móveis diferentes podem ficar lado a lado na mesma escala.
 */
export function areaDaCapa({ largura, altura }: Movel['dimensoes']) {
  return { x0: -largura / 2 - 0.2, x1: largura / 2 + 0.6, y0: -0.07, y1: altura + 0.2 }
}
