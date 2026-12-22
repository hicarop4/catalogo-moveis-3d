import { useState } from 'react'
import { areaDaCapa } from '../dominio/capa.ts'
import type { ItemCatalogo } from '../dominio/movel.ts'
import { url } from '../estado/arquivos'
import { Elevacao } from './Elevacao'

/**
 * Imagem do móvel na escala --metro. A caixa tem o tamanho real da frente; sombra e lateral
 * transbordam, para o piso ficar alinhado entre móveis. Sem imagem, entra o desenho frontal.
 */
export function Retrato({ item }: { item: ItemCatalogo }) {
  const [falhou, setFalhou] = useState(false)
  if (!item.capa || falhou) return <span className="retrato block"><Elevacao item={item} /></span>
  const { largura, altura } = item.dimensoes
  const { x0, x1, y0, y1 } = areaDaCapa(item.dimensoes)
  const m = (v: number) => `calc(var(--metro) * ${v})`
  return (
    <span className="retrato relative block" style={{ width: m(largura), height: m(altura) }}>
      <img
        src={url(item.capa)}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFalhou(true)}
        className="pointer-events-none absolute max-w-none"
        style={{ left: m(x0 + largura / 2), bottom: m(y0), width: m(x1 - x0), height: m(y1 - y0) }}
      />
    </span>
  )
}
