import { useEffect, useSyncExternalStore } from 'react'
import { useCatalogo } from './estado/catalogo'
import { Aviso } from './componentes/Aviso'
import { Catalogo } from './paginas/Catalogo'
import { Configurador } from './paginas/Configurador'

const assinar = (fn: () => void) => {
  addEventListener('hashchange', fn)
  return () => removeEventListener('hashchange', fn)
}
const rota = () => /^#\/movel\/([a-z0-9-]+)$/.exec(location.hash)?.[1] ?? null

export function App() {
  const id = useSyncExternalStore(assinar, rota)
  const { itens, erro, carregar } = useCatalogo()

  useEffect(() => void carregar(), [carregar])
  useEffect(() => void scrollTo(0, 0), [id])

  const item = itens?.find((i) => i.id === id)
  useEffect(() => {
    document.title = item ? `${item.nome} | Catálogo de móveis` : 'Catálogo de móveis'
  }, [item])

  if (erro)
    return (
      <main className="mx-auto max-w-xl p-6 pt-24">
        <Aviso titulo="O catálogo não carregou" texto={erro} acao="Tentar de novo" aoAgir={() => void carregar()} />
      </main>
    )
  if (!itens) return <p role="status" className="p-6 pt-24 text-center">Carregando catálogo…</p>
  if (id && !item)
    return (
      <main className="mx-auto max-w-xl p-6 pt-24">
        <Aviso titulo="Móvel não encontrado" texto="Este endereço não corresponde a nenhum móvel do catálogo." acao="Ver catálogo" aoAgir={() => { location.hash = '#/' }} />
      </main>
    )
  return item ? <Configurador key={item.id} item={item} /> : <Catalogo itens={itens} />
}
