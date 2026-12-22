import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import type { ItemCatalogo, Movel } from '../dominio/movel.ts'
import { useConfigurador } from '../estado/configurador'
import { temWebGL } from '../tres/webgl'
import { Aviso } from './Aviso'
import { Retrato } from './Retrato'

const Visualizador = lazy(() => import('../tres/Visualizador'))

class Protecao extends Component<{ children: ReactNode; reserva: ReactNode }, { falhou: boolean }> {
  state = { falhou: false }
  static getDerivedStateFromError() {
    return { falhou: true }
  }
  componentDidCatch(erro: unknown) {
    console.error(erro)
  }
  render() {
    return this.state.falhou ? this.props.reserva : this.props.children
  }
}

/** Sem 3D, a pessoa ainda vê uma imagem do móvel. */
function VistaPlana({ item, children }: { item: ItemCatalogo; children: ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center gap-4 overflow-auto p-4 lg:pb-36">
      <div className="mt-auto w-full max-w-lg">{children}</div>
      <div className="[--metro:min(16vw,7svh)] lg:[--metro:min(12vw,16svh)]">
        <Retrato item={item} />
      </div>
    </div>
  )
}

function Progresso() {
  const carga = useConfigurador((s) => s.carga)
  if (carga.fase !== 'baixando' && carga.fase !== 'preparando') return null
  const pct = carga.fase === 'baixando' ? Math.round(carga.progresso * 100) : 100
  const texto = carga.fase === 'baixando' ? `Baixando modelo: ${pct}%` : 'Preparando modelo…'
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-[color:var(--texto)]">
      <div className="w-full max-w-64">
        <p id="texto-progresso" className="mb-2 text-center font-medium">{texto}</p>
        <div
          role="progressbar"
          aria-labelledby="texto-progresso"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-2 overflow-hidden rounded-full bg-[color:var(--texto)]/20"
        >
          <div className="h-full bg-[color:var(--texto)] transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  )
}

export function Palco({ item, movel }: { item: ItemCatalogo; movel: Movel | null }) {
  const carga = useConfigurador((s) => s.carga)
  const definir = useConfigurador((s) => s.definir)
  const [tentativa, setTentativa] = useState(0)
  const tentar = () => {
    definir({ carga: { fase: 'baixando', progresso: 0 } })
    setTentativa((t) => t + 1)
  }

  if (!temWebGL())
    return (
      <VistaPlana item={item}>
        <Aviso
          titulo="Este navegador não mostra 3D"
          texto="O WebGL 2 está desligado ou não é compatível. Atualize o navegador ou ative a aceleração de hardware."
          acao="Verificar de novo"
          aoAgir={tentar}
        />
      </VistaPlana>
    )
  if (carga.fase === 'erro')
    return (
      <VistaPlana item={item}>
        <Aviso titulo={carga.titulo} texto={carga.texto} acao="Tentar de novo" aoAgir={tentar} />
      </VistaPlana>
    )
  return (
    <div role="img" aria-label={`${item.nome} em 3D. Use os botões da página para mover a câmera, abrir peças e trocar acabamentos.`} className="absolute inset-0">
      <Protecao
        reserva={
          <VistaPlana item={item}>
            <Aviso
              titulo="A visualização 3D não abriu"
              texto="O navegador não conseguiu iniciar o 3D. Recarregue a página; se continuar, feche outras abas ou atualize o navegador."
              acao="Recarregar página"
              aoAgir={() => location.reload()}
            />
          </VistaPlana>
        }
      >
        <Suspense>{movel && <Visualizador key={tentativa} movel={movel} bytes={item.bytes} />}</Suspense>
      </Protecao>
      <Progresso />
    </div>
  )
}
