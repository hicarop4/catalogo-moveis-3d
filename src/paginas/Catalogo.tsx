import { useState } from 'react'
import { Retrato } from '../componentes/Retrato'
import type { ItemCatalogo } from '../dominio/movel.ts'
import { formatarDimensoes } from '../dominio/formato'

export function Catalogo({ itens }: { itens: ItemCatalogo[] }) {
  const [categoria, setCategoria] = useState<string | null>(null)
  const categorias = [...new Set(itens.map((i) => i.categoria))]
  const visiveis = categoria ? itens.filter((i) => i.categoria === categoria) : itens

  return (
    <div className="flex min-h-svh flex-col bg-parede">
      <header className="px-5 pt-8 pb-4 sm:px-10 sm:pt-10">
        <h1 className="text-5xl leading-[0.95] font-bold tracking-tight sm:text-7xl">Catálogo de móveis</h1>
        <p className="mt-4 max-w-[52ch] text-lg">
          Todos aparecem na mesma escala. Escolha um para abrir portas e gavetas e trocar os acabamentos em 3D.
        </p>
        {categorias.length > 1 && (
          <div role="group" aria-label="Filtrar por categoria" className="mt-6 flex flex-wrap gap-2">
            {[null, ...categorias].map((c) => (
              <button
                key={c ?? 'todos'}
                type="button"
                aria-pressed={categoria === c}
                onClick={() => setCategoria(c)}
                className="min-h-11 rounded-full border-2 border-tinta px-4 font-medium aria-pressed:bg-tinta aria-pressed:text-papel"
              >
                {c ?? 'Todos'}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex flex-1 flex-col justify-end">
        {itens.length === 0 && (
          <p className="px-5 pb-20 sm:px-10">Nenhum móvel cadastrado. Coloque o JSON em public/moveis e o GLB em public/modelos.</p>
        )}
        <ul className="parede flex flex-wrap items-stretch">
          {visiveis.map((item) => (
            <li key={item.id} className="flex grow">
              <a
                href={`#/movel/${item.id}`}
                onPointerEnter={() => void import('../tres/Visualizador')}
                className="flex grow flex-col text-center -outline-offset-4"
              >
                <span className="vao flex grow items-end justify-center px-5 pt-8 pb-4 sm:px-8">
                  <Retrato item={item} />
                </span>
                <span className="block bg-papel px-4 pt-4 pb-7">
                  <span className="block text-xl font-semibold underline decoration-2 underline-offset-4">{item.nome}</span>
                  <span className="mt-1 block text-suave">{formatarDimensoes(item.dimensoes)}</span>
                  {item.estimado && <span className="block text-sm text-suave">Inclui medidas estimadas</span>}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
