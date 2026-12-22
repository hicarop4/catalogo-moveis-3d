import { useState } from 'react'
import { useConfigurador } from '../estado/configurador'

const seta = (giro: number) => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.25" style={{ rotate: `${giro}deg` }} aria-hidden="true">
    <path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" />
  </svg>
)
const sinal = (d: string) => (
  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden="true">
    <path d={d} />
  </svg>
)

type Modo = 'girar' | 'mover'
const DIRECOES = [
  { nome: 'para a esquerda', giro: -90, h: -1, v: 0 },
  { nome: 'para a direita', giro: 90, h: 1, v: 0 },
  { nome: 'para cima', giro: 0, h: 0, v: 1 },
  { nome: 'para baixo', giro: 180, h: 0, v: -1 },
]

export function ControlesCamera() {
  const camera = useConfigurador((s) => s.camera)
  const pronto = useConfigurador((s) => s.carga.fase === 'pronto')
  const [modo, setModo] = useState<Modo>('girar')
  const inativo = !camera || !pronto
  const botao = 'grid size-11 shrink-0 place-items-center rounded-md border border-current/40 hover:border-current disabled:opacity-40'

  return (
    <div role="group" aria-label="Câmera" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div role="group" aria-label="Função das setas" className="flex gap-5">
        {(['girar', 'mover'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={modo === m}
            onClick={() => setModo(m)}
            className="acao"
          >
            {m === 'girar' ? 'Girar' : 'Mover'}
          </button>
        ))}
      </div>
      <button type="button" disabled={inativo} onClick={() => camera?.centralizar()}
        className="min-h-11 rounded-md border border-current/40 px-4 font-medium hover:border-current disabled:opacity-40">
        Centralizar
      </button>
      <div className="flex gap-1">
        {DIRECOES.map((d) => {
          const rotulo = `${modo === 'girar' ? 'Girar' : 'Mover'} câmera ${d.nome}`
          return (
            <button key={d.nome} type="button" disabled={inativo} className={botao} aria-label={rotulo} title={rotulo}
              onClick={() => (modo === 'girar' ? camera?.girar(d.h, -d.v) : camera?.mover(d.h, d.v))}>
              {seta(d.giro)}
            </button>
          )
        })}
      </div>
      <div className="flex gap-1">
        <button type="button" disabled={inativo} className={botao} aria-label="Aproximar" title="Aproximar" onClick={() => camera?.aproximar(1)}>
          {sinal('M12 5v14M5 12h14')}
        </button>
        <button type="button" disabled={inativo} className={botao} aria-label="Afastar" title="Afastar" onClick={() => camera?.aproximar(-1)}>
          {sinal('M5 12h14')}
        </button>
      </div>
    </div>
  )
}
