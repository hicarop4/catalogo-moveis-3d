interface Props {
  titulo: string
  texto: string
  acao?: string
  aoAgir?: () => void
}

export function Aviso({ titulo, texto, acao, aoAgir }: Props) {
  return (
    <div role="alert" className="rounded-md bg-papel p-5 text-tinta">
      <h2 className="text-xl font-semibold text-erro">{titulo}</h2>
      <p className="mt-1 max-w-[55ch]">{texto}</p>
      {acao && (
        <button type="button" onClick={aoAgir} className="mt-4 min-h-11 rounded-md bg-tinta px-4 font-semibold text-papel">
          {acao}
        </button>
      )}
    </div>
  )
}
