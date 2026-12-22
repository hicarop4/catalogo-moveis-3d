import { useState } from 'react'
import type { Movel } from '../dominio/movel.ts'
import { formatarMedida } from '../dominio/formato'
import { url } from '../estado/arquivos'
import { useConfigurador } from '../estado/configurador'
import { ControlesCamera } from './ControlesCamera'

const usePronto = () => useConfigurador((s) => s.carga.fase === 'pronto')

export function PainelPecas({ movel }: { movel: Movel }) {
  const alvos = useConfigurador((s) => s.alvos)
  const alternar = useConfigurador((s) => s.alternar)
  const pronto = usePronto()
  if (movel.pecas.length === 0) return null
  return (
    <ul aria-label="Abrir e fechar peças" className="flex flex-wrap gap-2">
      {movel.pecas.map((p) => {
        const aberta = !!alvos[p.no]
        return (
          <li key={p.no}>
            <button
              type="button"
              disabled={!pronto}
              onClick={() => alternar(p.no)}
              aria-label={`${aberta ? 'Fechar' : 'Abrir'} ${p.nome}`}
              className={`min-h-11 rounded-full border border-current px-4 font-medium disabled:opacity-45 ${
                aberta ? 'bg-[color:var(--texto)]' : 'bg-[color:var(--fundo)]/70 hover:bg-[color:var(--fundo)]'
              }`}
            >
              <span className={aberta ? 'text-[color:var(--fundo)]' : ''}>{p.nome}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function PainelAcabamentos({ movel }: { movel: Movel }) {
  const [aba, setAba] = useState(movel.materiais[0]?.id)
  const escolhidos = useConfigurador((s) => s.acabamentos)
  const escolher = useConfigurador((s) => s.escolher)
  const baixando = useConfigurador((s) => s.baixandoAcabamento)
  const aviso = useConfigurador((s) => s.avisoAcabamento)
  const pronto = usePronto()
  const slot = movel.materiais.find((s) => s.id === aba)
  if (!slot) return null
  const atual = slot.opcoes.find((o) => o.id === escolhidos[slot.id])

  return (
    <section aria-label="Cor e material" className="lg:w-44">
      <div role="group" aria-label="Parte do móvel" className="flex flex-wrap gap-x-5 lg:flex-col lg:items-end lg:gap-x-0">
        {movel.materiais.map((s) => (
          <button key={s.id} type="button" aria-pressed={s.id === aba} onClick={() => setAba(s.id)} className="acao">
            {s.nome}
          </button>
        ))}
      </div>
      <fieldset disabled={!pronto} className="mt-3 disabled:opacity-45 lg:text-right">
        <legend className="sr-only">Acabamento: {slot.nome}</legend>
        <div className="flex flex-wrap gap-3 lg:ml-auto lg:w-[6.75rem]">
          {slot.opcoes.map((o) => (
            <label key={o.id} title={o.nome} className="amostra relative block size-12 rounded-full">
              <input
                type="radio"
                name={slot.id}
                value={o.id}
                checked={o === atual}
                onChange={() => escolher(slot.id, o.id)}
                aria-label={o.grupo ? `${o.nome}, ${o.grupo}` : o.nome}
                className="peer sr-only"
              />
              <span
                className="block size-full rounded-full border border-current/25 bg-cover peer-checked:outline-2 peer-checked:outline-offset-3 peer-checked:outline-current"
                style={{ backgroundColor: o.amostra, backgroundImage: o.amostra_imagem && `url("${url(o.amostra_imagem)}")` }}
              />
            </label>
          ))}
        </div>
        <p role="status" className="mt-3 font-medium">{baixando === slot.id ? 'Carregando…' : atual?.nome}</p>
      </fieldset>
      {aviso && <p role="alert" className="mt-2 rounded-sm bg-papel p-2 text-sm font-medium text-erro">{aviso}</p>}
    </section>
  )
}

export function Acoes({ movel }: { movel: Movel }) {
  const vista = useConfigurador((s) => s.vista)
  const verVista = useConfigurador((s) => s.verVista)
  const moverTudo = useConfigurador((s) => s.moverTudo)
  const algoAberto = useConfigurador((s) => Object.values(s.alvos).some(Boolean))
  const luz = useConfigurador((s) => s.luz)
  const definir = useConfigurador((s) => s.definir)
  const [camera, setCamera] = useState(false)
  const pronto = usePronto()

  return (
    <div className="flex flex-col gap-3 lg:items-end">
      {camera && <ControlesCamera />}
      <div role="group" aria-label="Explorar o móvel" className="flex flex-wrap items-center gap-x-6 gap-y-1 lg:justify-end">
        {movel.pecas.length > 0 && (
          <button type="button" className="acao" disabled={!pronto} onClick={() => moverTudo(!algoAberto)}>
            {algoAberto ? 'Fechar tudo' : 'Abrir tudo'}
          </button>
        )}
        <button type="button" className="acao" disabled={!pronto} aria-pressed={vista === 'medidas'} onClick={() => verVista('medidas')}>
          Medidas
        </button>
        <button type="button" className="acao" disabled={!pronto} aria-pressed={vista === 'parede'} onClick={() => verVista('parede')}>
          Cabe na parede?
        </button>
        {!!movel.desmontagem?.length && (
          <button type="button" className="acao" disabled={!pronto} aria-pressed={vista === 'desmontado'} onClick={() => verVista('desmontado')}>
            {vista === 'desmontado' ? 'Montar' : 'Desmontar'}
          </button>
        )}
        <button type="button" className="acao" aria-expanded={camera} onClick={() => setCamera(!camera)}>Câmera</button>
        <label className="flex items-center gap-3 font-medium">
          Luz
          <input
            type="range" min={0} max={1} step={0.01} value={luz}
            aria-label="Luz, da manhã à noite"
            aria-valuetext={luz < 0.35 ? 'Manhã' : luz < 0.65 ? 'Fim de tarde' : 'Noite'}
            onChange={(e) => definir({ luz: Number(e.target.value) })}
            className="luz"
          />
        </label>
      </div>
    </div>
  )
}

/** Pergunta e resposta sobre o espaço da pessoa, no alto do palco. */
export function PerguntaParede({ movel }: { movel: Movel }) {
  const ativa = useConfigurador((s) => s.vista === 'parede')
  const parede = useConfigurador((s) => s.parede)
  const definir = useConfigurador((s) => s.definir)
  if (!ativa) return null
  const sobra = Math.round((parede - movel.dimensoes.largura * 100) * 10) / 10
  const cm = `${Math.abs(sobra).toLocaleString('pt-BR')} cm`
  const estimada = movel.medidas.some((m) => m.nome === 'Largura' && m.origem === 'estimativa')
  return (
    <div className="absolute inset-x-0 top-4 z-10 px-4 text-center lg:top-10">
      <label className="text-xl font-semibold lg:text-3xl">
        Minha parede tem{' '}
        <input
          type="number" inputMode="numeric" min={30} max={1000} value={parede || ''}
          onChange={(e) => definir({ parede: Math.min(1000, Math.max(0, Number(e.target.value))) })}
          className="w-[4.5ch] [appearance:textfield] border-b-2 border-current bg-transparent text-center [&::-webkit-inner-spin-button]:appearance-none"
        />{' '}
        cm
      </label>
      <p role="status" className="mt-1 lg:text-lg">
        {!parede ? 'Digite a largura da sua parede.' : sobra < 0 ? `Não cabe. Faltam ${cm}.` : sobra === 0 ? 'Cabe exato, sem folga.' : `Cabe. Sobram ${cm}.`}
        {estimada && !!parede && ' A largura do móvel é estimada.'}
      </p>
    </div>
  )
}

export function PainelMedidas({ movel }: { movel: Movel }) {
  if (movel.medidas.length === 0) return null
  const estimadas = movel.medidas.filter((m) => m.origem === 'estimativa').length
  return (
    <section aria-labelledby="t-medidas">
      <h2 id="t-medidas" className="text-2xl font-semibold">Medidas</h2>
      {estimadas > 0 && (
        <p className="mt-2">
          {estimadas === movel.medidas.length ? 'Todas as medidas são estimativas.' : 'As medidas marcadas são estimativas.'} Confirme antes de
          comprar ou fabricar.
        </p>
      )}
      <dl className="mt-3">
        {movel.medidas.map((m) => (
          <div key={m.nome} className="flex items-baseline gap-3 border-t border-linha py-2">
            <dt className="grow">{m.nome}</dt>
            <dd className="text-right">
              {m.origem === 'estimativa' && <span className="mr-3 text-sm text-suave">estimativa</span>}
              <span className="font-semibold tabular-nums">{formatarMedida(m.valor, m.unidade)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
