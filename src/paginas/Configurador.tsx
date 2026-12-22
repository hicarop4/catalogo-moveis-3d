import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { Aviso } from '../componentes/Aviso'
import { Palco } from '../componentes/Palco'
import { Acoes, PainelAcabamentos, PainelMedidas, PainelPecas, PerguntaParede } from '../componentes/Paineis'
import { validarMovel, type ItemCatalogo, type Movel } from '../dominio/movel.ts'
import { buscarJson } from '../estado/arquivos'
import { useConfigurador } from '../estado/configurador'

export function Configurador({ item }: { item: ItemCatalogo }) {
  const atual = useConfigurador((s) => s.movel)
  const movel: Movel | null = atual?.id === item.id ? atual : null
  const [erro, setErro] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setErro(null)
    try {
      const dado = await buscarJson(`moveis/${item.id}.json`)
      const problemas = validarMovel(dado)
      if (problemas.length) {
        console.error(problemas.join('\n'))
        throw new Error(`Os dados deste móvel têm um problema: ${problemas[0]}`)
      }
      useConfigurador.getState().iniciar(dado as Movel)
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [item.id])
  useEffect(() => void carregar(), [carregar])

  const luz = useConfigurador((s) => s.luz)
  const perto = useConfigurador((s) => s.perto)
  const vista = useConfigurador((s) => s.vista)
  const dica = useConfigurador((s) => !s.interagiu && s.vista === 'livre' && s.carga.fase === 'pronto' && !!s.movel?.pecas.length)
  // Transição curta no meio do curso, para o texto nunca ficar sobre um tom médio.
  const t = Math.min(1, Math.max(0, (luz - 0.3) / 0.4))
  const noite = t * t * (3 - 2 * t)
  const titulo = movel?.titulo_fundo ?? item.nome

  return (
    <>
      <header className="flex h-14 items-center gap-5 px-4 lg:px-8">
        <a href="#/" className="flex min-h-11 items-center font-medium underline underline-offset-4">Catálogo</a>
        <h1 className="text-xl leading-tight font-semibold">{item.nome}</h1>
      </header>

      {erro ? (
        <main className="mx-auto w-full max-w-xl p-4 pt-12">
          <Aviso titulo="Este móvel não abriu" texto={erro} acao="Tentar de novo" aoAgir={() => void carregar()} />
        </main>
      ) : (
        <main className="configurador" data-noite={luz > 0.5} data-perto={perto} style={{ '--noite': `${noite * 100}%`, '--letras': titulo.length } as CSSProperties}>
          <div className="lg:relative lg:h-[calc(100svh-3.5rem)] lg:min-h-[38rem]">
            {/* No celular o palco fica preso no topo, para ver o efeito de cada escolha. */}
            <div className="palco sticky top-0 z-10 h-[52svh] min-h-64 overflow-hidden lg:absolute lg:inset-0 lg:h-auto">
              {movel && vista !== 'parede' && vista !== 'medidas' && (
                <p aria-hidden="true" className="titulo-fundo absolute inset-x-0 top-3 text-center font-bold tracking-tight whitespace-nowrap select-none lg:top-6">
                  {titulo}
                </p>
              )}
              <Palco item={item} movel={movel} />
              {movel && <PerguntaParede movel={movel} />}
            </div>
            {movel ? (
              <div className="space-y-6 px-4 py-5 lg:contents">
                <div className="sobre-palco lg:absolute lg:bottom-6 lg:left-8 lg:z-10 lg:max-w-[24rem]">{dica && <p className="mb-2">Toque no móvel ou escolha uma peça</p>}<PainelPecas movel={movel} /></div>
                <div className="sobre-palco lg:absolute lg:right-8 lg:bottom-5 lg:z-10 lg:max-w-[calc(100%-30rem)]"><Acoes movel={movel} /></div>
                <div className="sobre-palco lg:absolute lg:top-6 lg:right-8 lg:z-10"><PainelAcabamentos movel={movel} /></div>
              </div>
            ) : (
              <p role="status" className="p-4">Carregando opções…</p>
            )}
          </div>
          <div className="relative z-10 grid gap-8 bg-papel px-4 py-10 lg:grid-cols-[1fr_1.2fr] lg:gap-16 lg:px-8 lg:py-16">
            <p className="max-w-[24ch] text-3xl leading-tight font-semibold tracking-tight lg:text-4xl">{item.descricao}</p>
            {movel && <PainelMedidas movel={movel} />}
          </div>
        </main>
      )}
    </>
  )
}
