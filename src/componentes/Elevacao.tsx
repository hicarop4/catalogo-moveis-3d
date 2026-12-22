import type { ItemCatalogo } from '../dominio/movel.ts'

/** Vista frontal desenhada a partir da geometria do GLB, na escala pedida pelo CSS. */
export function Elevacao({ item, className }: { item: ItemCatalogo; className?: string }) {
  const { largura, altura } = item.dimensoes
  return (
    <svg
      viewBox={`${-largura / 2} ${-altura} ${largura} ${altura}`}
      className={className}
      style={{ width: `calc(var(--metro) * ${largura})`, aspectRatio: `${largura} / ${altura}` }}
      overflow="visible"
      aria-hidden="true"
    >
      {item.elevacao.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={-r.y - r.altura}
          width={r.largura}
          height={r.altura}
          fill={item.cores[r.material] ?? '#999999'}
          stroke="#2a211c"
          strokeOpacity={0.55}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  )
}
