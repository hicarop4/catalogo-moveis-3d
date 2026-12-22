/**
 * Contrato de dados de um móvel. É a única ligação entre um GLB e o site:
 * nenhum nome de móvel, porta ou gaveta aparece no código da interface.
 * Este arquivo também é importado pelos scripts Node (sem compilação).
 */

export type Vetor3 = [number, number, number]

export interface Movimento {
  /** Nome exato do nó no GLB, com a origem no eixo real de movimento. */
  no: string
  /** percorrer: cada filho do nó (as ripas de uma esteira) segue o trajeto e se inclina com ele. */
  movimento: 'girar' | 'deslizar' | 'percorrer'
  /** Direção do eixo no sistema local do nó. Em percorrer, eixo em torno do qual as ripas viram. */
  eixo: Vetor3
  /** Graus para girar; metros para deslizar e percorrer. */
  limites: { fechado: number; aberto: number }
  /** Pontos do caminho, em metros, no espaço do nó. Só para percorrer. */
  trajeto?: Vetor3[]
  /** Trecho do curso da peça, de 0 a 1, em que este movimento acontece. Padrão: o curso inteiro. */
  intervalo?: [number, number]
}

export interface Peca extends Movimento {
  nome: string
  /** Outros nós movidos pelo mesmo comando, cada um no seu trecho do curso. */
  acompanha?: Movimento[]
  /** Tempo aproximado do curso completo, em segundos. */
  duracao?: number
  /** Peças que precisam estar abertas antes desta se mover. */
  requer?: string[]
  /** Peças que se fecham quando esta abre (folhas de correr). */
  fecha_ao_abrir?: string[]
}

export type OpcaoAcabamento = {
  id: string
  nome: string
  grupo?: string
  /** Cor da amostra no botão e no desenho do catálogo. */
  amostra: string
  /** Miniatura opcional do acabamento (.webp). */
  amostra_imagem?: string
} & (
  | { tipo: 'original' }
  /** cor, opcional, tinge o acabamento (laca e metal em várias cores com um só arquivo). */
  | { tipo: 'glb'; arquivo: string; cor?: string }
  | { tipo: 'cor'; cor: string; rugosidade?: number; metal?: number }
)

export interface SlotMaterial {
  id: string
  nome: string
  /** Nomes dos materiais do GLB que este grupo controla. */
  alvos: string[]
  padrao: string
  opcoes: OpcaoAcabamento[]
}

export interface Medida {
  nome: string
  valor: number
  unidade: string
  origem: 'informada' | 'estimativa'
}

export interface ParteDesmontavel {
  no: string
  /** Metros que a parte se afasta do lugar na vista desmontada. */
  desloca: Vetor3
  rotulo?: string
}

export interface LimitesCamera {
  /** Graus à esquerda e à direita da frente do móvel. */
  azimute?: [number, number]
  /** Graus a partir do zênite. */
  polar?: [number, number]
  /** Vista inicial: [azimute, polar] em graus. */
  inicio?: [number, number]
  /** Metros que as peças abertas avançam à frente; o enquadramento reserva esse espaço. */
  alcance?: number
}

export interface Movel {
  id: string
  nome: string
  /** Palavra grande atrás do móvel; sem ela, usa o nome. */
  titulo_fundo?: string
  categoria: string
  /** Posição no catálogo: números menores vêm primeiro; sem número, vai para o fim. */
  ordem?: number
  descricao: string
  modelo: string
  dimensoes: { largura: number; altura: number; profundidade: number }
  medidas: Medida[]
  camera?: LimitesCamera
  pecas: Peca[]
  /** Sem esta lista, o botão Desmontar não aparece. */
  desmontagem?: ParteDesmontavel[]
  /** Peças que aparecem abertas na imagem do catálogo. */
  abertas_na_foto?: string[]
  materiais: SlotMaterial[]
}

export interface Retangulo {
  x: number
  y: number
  largura: number
  altura: number
  material: string
}

/** Entrada do índice, gerada por scripts/catalogo.mjs. */
export interface ItemCatalogo {
  id: string
  nome: string
  categoria: string
  descricao: string
  dimensoes: Movel['dimensoes']
  estimado: boolean
  bytes: number
  /** Imagem gerada por "npm run capas"; ausente se não existir ou estiver desatualizada. */
  capa?: string
  /** Vista frontal em metros, y a partir do piso. */
  elevacao: Retangulo[]
  cores: Record<string, string>
}

const ehObjeto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const ehTexto = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const ehNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const ehPositivo = (v: unknown): v is number => ehNumero(v) && v > 0
const ehCor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
const ehPar = (v: unknown) =>
  v === undefined || (Array.isArray(v) && v.length === 2 && v.every(ehNumero) && v[0] < v[1])
const ehLocal = (v: unknown, extensao: string) =>
  ehTexto(v) && v.endsWith(extensao) && !/^([a-z]+:|\/)|\.\./i.test(v)

/** Devolve a lista de problemas. Lista vazia significa JSON válido. */
export function validarMovel(dado: unknown): string[] {
  const erros: string[] = []
  const exigir = (ok: boolean, mensagem: string) => {
    if (!ok) erros.push(mensagem)
  }
  if (!ehObjeto(dado)) return ['O arquivo não contém um objeto JSON.']

  exigir(ehTexto(dado.id) && /^[a-z0-9-]+$/.test(dado.id), 'id: use só letras minúsculas, números e hífen.')
  for (const campo of ['nome', 'categoria', 'descricao']) exigir(ehTexto(dado[campo]), `${campo}: texto obrigatório.`)
  exigir(ehLocal(dado.modelo, '.glb'), 'modelo: caminho relativo de um arquivo .glb.')

  const dim = dado.dimensoes
  exigir(
    ehObjeto(dim) && ['largura', 'altura', 'profundidade'].every((k) => ehPositivo(dim[k])),
    'dimensoes: largura, altura e profundidade em metros, maiores que zero.',
  )

  if (!Array.isArray(dado.medidas)) erros.push('medidas: lista obrigatória (pode ser vazia).')
  else
    dado.medidas.forEach((m, i) =>
      exigir(
        ehObjeto(m) && ehTexto(m.nome) && ehNumero(m.valor) && typeof m.unidade === 'string' &&
          (m.origem === 'informada' || m.origem === 'estimativa'),
        `medidas[${i}]: exige nome, valor, unidade e origem ("informada" ou "estimativa").`,
      ),
    )

  if (dado.camera !== undefined)
    exigir(
      ehObjeto(dado.camera) && ehPar(dado.camera.azimute) && ehPar(dado.camera.polar) &&
        (dado.camera.inicio === undefined || (Array.isArray(dado.camera.inicio) && dado.camera.inicio.length === 2 && dado.camera.inicio.every(ehNumero))) &&
        (dado.camera.alcance === undefined || ehPositivo(dado.camera.alcance)),
      'camera: azimute e polar são pares [mínimo, máximo] em graus; inicio é [azimute, polar]; alcance é um número em metros.',
    )

  exigir(dado.ordem === undefined || ehNumero(dado.ordem), 'ordem: deve ser um número.')
  exigir(dado.titulo_fundo === undefined || ehTexto(dado.titulo_fundo), 'titulo_fundo: deve ser um texto.')
  if (dado.desmontagem !== undefined)
    exigir(
      Array.isArray(dado.desmontagem) &&
        dado.desmontagem.every(
          (d) => ehObjeto(d) && ehTexto(d.no) && Array.isArray(d.desloca) && d.desloca.length === 3 && d.desloca.every(ehNumero) &&
            (d.rotulo === undefined || ehTexto(d.rotulo)),
        ),
      'desmontagem: cada item exige no, desloca [x, y, z] em metros e rotulo opcional.',
    )

  if (!Array.isArray(dado.pecas)) erros.push('pecas: lista obrigatória (pode ser vazia).')
  else {
    const pecas = dado.pecas.filter(ehObjeto)
    exigir(pecas.length === dado.pecas.length, 'pecas: cada item deve ser um objeto.')
    const nos = new Set(pecas.map((p) => p.no))
    const movidos = pecas.flatMap((p) => [p, ...(Array.isArray(p.acompanha) ? p.acompanha.filter(ehObjeto) : [])]).map((m) => m.no)
    exigir(new Set(movidos).size === movidos.length, 'pecas: há nomes de nó repetidos.')
    if (dado.abertas_na_foto !== undefined)
      exigir(
        Array.isArray(dado.abertas_na_foto) && dado.abertas_na_foto.every((no) => nos.has(no)),
        'abertas_na_foto: cita uma peça que não existe.',
      )
    for (const p of pecas) {
      const onde = `pecas "${String(p.no)}"`
      exigir(ehTexto(p.no) && ehTexto(p.nome), `${onde}: no e nome são obrigatórios.`)
      erros.push(...problemasDoMovimento(p, onde))
      if (p.acompanha !== undefined) {
        exigir(Array.isArray(p.acompanha) && p.acompanha.every(ehObjeto), `${onde}: acompanha deve ser uma lista de movimentos.`)
        for (const a of Array.isArray(p.acompanha) ? p.acompanha.filter(ehObjeto) : []) {
          exigir(ehTexto(a.no), `${onde}: cada item de acompanha exige no.`)
          erros.push(...problemasDoMovimento(a, `${onde}, acompanha "${String(a.no)}"`))
        }
      }
      exigir(p.duracao === undefined || ehPositivo(p.duracao), `${onde}: duracao deve ser maior que zero.`)
      for (const campo of ['requer', 'fecha_ao_abrir']) {
        const refs = p[campo]
        if (refs === undefined) continue
        exigir(
          Array.isArray(refs) && refs.every((r) => nos.has(r) && r !== p.no),
          `${onde}: ${campo} cita uma peça que não existe.`,
        )
      }
    }
    exigir(!temCiclo(pecas), 'pecas: "requer" forma um ciclo.')
  }

  if (!Array.isArray(dado.materiais)) erros.push('materiais: lista obrigatória (pode ser vazia).')
  else
    dado.materiais.forEach((s, i) => {
      if (!ehObjeto(s)) return void erros.push(`materiais[${i}]: deve ser um objeto.`)
      const onde = `materiais "${String(s.id)}"`
      exigir(ehTexto(s.id) && ehTexto(s.nome), `${onde}: id e nome são obrigatórios.`)
      exigir(Array.isArray(s.alvos) && s.alvos.length > 0 && s.alvos.every(ehTexto), `${onde}: alvos lista materiais do GLB.`)
      const opcoes = Array.isArray(s.opcoes) ? s.opcoes.filter(ehObjeto) : []
      exigir(opcoes.length > 0, `${onde}: informe ao menos uma opção.`)
      exigir(opcoes.some((o) => o.id === s.padrao), `${onde}: padrao não está entre as opções.`)
      exigir(new Set(opcoes.map((o) => o.id)).size === opcoes.length, `${onde}: há opções com id repetido.`)
      for (const o of opcoes) {
        const item = `${onde}, opção "${String(o.id)}"`
        exigir(ehTexto(o.id) && ehTexto(o.nome) && ehCor(o.amostra), `${item}: exige id, nome e amostra (#rrggbb).`)
        if (o.amostra_imagem !== undefined) exigir(ehLocal(o.amostra_imagem, '.webp'), `${item}: amostra_imagem deve ser um .webp relativo.`)
        if (o.tipo === 'glb') exigir(ehLocal(o.arquivo, '.glb') && (o.cor === undefined || ehCor(o.cor)), `${item}: arquivo deve ser um .glb relativo e cor, se houver, #rrggbb.`)
        else if (o.tipo === 'cor') exigir(ehCor(o.cor), `${item}: cor deve ser #rrggbb.`)
        else exigir(o.tipo === 'original', `${item}: tipo deve ser "original", "glb" ou "cor".`)
      }
    })

  return erros
}

function problemasDoMovimento(m: Record<string, unknown>, onde: string): string[] {
  const erros: string[] = []
  const exigir = (ok: boolean, mensagem: string) => void (ok || erros.push(`${onde}: ${mensagem}`))
  const ehVetor = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every(ehNumero)
  exigir(m.movimento === 'girar' || m.movimento === 'deslizar' || m.movimento === 'percorrer', 'movimento deve ser "girar", "deslizar" ou "percorrer".')
  exigir(ehVetor(m.eixo) && Math.hypot(...m.eixo) > 0, 'eixo deve ter três números, não todos zero.')
  exigir(
    ehObjeto(m.limites) && ehNumero(m.limites.fechado) && ehNumero(m.limites.aberto) && m.limites.fechado !== m.limites.aberto,
    'limites exige "fechado" e "aberto" com valores diferentes.',
  )
  if (m.movimento === 'percorrer')
    exigir(Array.isArray(m.trajeto) && m.trajeto.length > 1 && m.trajeto.every(ehVetor), 'percorrer exige trajeto com ao menos dois pontos [x, y, z].')
  exigir(
    m.intervalo === undefined || (ehPar(m.intervalo) && (m.intervalo as number[])[0] >= 0 && (m.intervalo as number[])[1] <= 1),
    'intervalo é um par [início, fim] entre 0 e 1.',
  )
  return erros
}

function temCiclo(pecas: Record<string, unknown>[]): boolean {
  const requer = new Map(pecas.map((p) => [p.no, Array.isArray(p.requer) ? p.requer : []]))
  const visita = (no: unknown, caminho: Set<unknown>): boolean => {
    if (caminho.has(no)) return true
    const proximo = new Set(caminho).add(no)
    return (requer.get(no) ?? []).some((r) => visita(r, proximo))
  }
  return pecas.some((p) => visita(p.no, new Set()))
}
