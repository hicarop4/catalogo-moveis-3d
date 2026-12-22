import { readFileSync } from 'node:fs'

/** Estimativas em milímetros (ângulos em graus, quantidades sem unidade). */
export const ESTIMATIVAS = {
  escrivaninha: {
    largura: 950, altura: 1080, profundidade: 500, profundidade_topo: 230, altura_escrita: 750, espessura_chapa: 20,
    espessura_fundo: 8, altura_pes: 160, folga: 2,
  },
  aparador_esteira: {
    largura: 1800, altura: 800, profundidade: 480, raio_curva: 130, largura_ripa: 29, espessura_tampo: 20, espessura_chapa: 20,
    altura_pes: 170, folga: 3, gavetas: 4,
  },
  mesa_extensivel: {
    largura: 1600, altura: 760, profundidade: 950, extensao: 500, espessura_tampo: 28, espessura_folha: 22,
  },
  guarda_roupa_abrir: {
    largura: 1000, altura: 2100, profundidade: 580, espessura_chapa: 18, espessura_fundo: 6,
    altura_rodape: 80, folga: 3, abertura_graus: 105, gavetas: 2, altura_gaveta: 180,
  },
  guarda_roupa_correr: {
    largura: 1800, altura: 2200, profundidade: 650, espessura_chapa: 18, espessura_fundo: 6,
    altura_rodape: 80, folga: 3, transpasse: 50, gavetas: 3, altura_gaveta: 180,
  },
  comoda: {
    largura: 1200, altura: 850, profundidade: 450, espessura_chapa: 18, espessura_fundo: 6,
    altura_pes: 120, folga: 3, colunas: 2, linhas: 3,
  },
}

const ROTULOS = {
  largura: 'Largura', altura: 'Altura', profundidade: 'Profundidade', espessura_chapa: 'Espessura da chapa',
  espessura_fundo: 'Espessura do fundo', altura_rodape: 'Altura do rodapé', altura_pes: 'Altura dos pés',
  folga: 'Folga entre frentes', abertura_graus: 'Abertura das portas', transpasse: 'Transpasse das portas',
  profundidade_topo: 'Profundidade do topo', altura_escrita: 'Altura de escrita', raio_curva: 'Raio da curva', largura_ripa: 'Largura da ripa',
  espessura_tampo: 'Espessura do tampo', espessura_folha: 'Espessura da folha', extensao: 'Extensão ao abrir',
  gavetas: 'Gavetas', altura_gaveta: 'Altura da gaveta', colunas: 'Colunas de gavetas', linhas: 'Linhas de gavetas',
}
const CONTAGENS = new Set(['gavetas', 'colunas', 'linhas'])
const FATORES = { mm: 1, cm: 10, m: 1000 }

/**
 * Junta medidas.json com as estimativas. O que faltar é marcado; o que estiver
 * errado ou não for reconhecido gera erro ou aviso, nunca é trocado em silêncio.
 */
export function resolverMedidas(dado) {
  const fator = FATORES[dado.unidade ?? 'mm']
  if (!fator) throw new Error(`medidas.json: unidade "${dado.unidade}" inválida. Use mm, cm ou m.`)
  const avisos = []
  for (const chave of Object.keys(dado))
    if (chave !== 'unidade' && !ESTIMATIVAS[chave]) avisos.push(`"${chave}" não é um móvel conhecido e foi ignorado`)

  const moveis = {}
  for (const [movel, estimativas] of Object.entries(ESTIMATIVAS)) {
    const informadas = dado[movel] ?? {}
    for (const chave of Object.keys(informadas))
      if (!(chave in estimativas)) avisos.push(`"${movel}.${chave}" não é uma medida conhecida e foi ignorada`)

    const valores = {}
    const lista = []
    for (const [chave, estimativa] of Object.entries(estimativas)) {
      const bruto = informadas[chave]
      const falta = bruto === undefined || bruto === null
      if (!falta && !(typeof bruto === 'number' && Number.isFinite(bruto) && bruto > 0))
        throw new Error(`medidas.json: ${movel}.${chave} deve ser um número maior que zero.`)
      const contagem = CONTAGENS.has(chave)
      const angulo = chave === 'abertura_graus'
      if (!falta && contagem && !Number.isInteger(bruto))
        throw new Error(`medidas.json: ${movel}.${chave} deve ser um número inteiro.`)
      const valor = falta ? estimativa : contagem || angulo ? bruto : bruto * fator
      valores[chave] = contagem || angulo ? valor : valor / 1000
      lista.push({
        nome: ROTULOS[chave],
        valor: Math.round(valor * 10) / 10,
        unidade: contagem ? '' : angulo ? '°' : 'mm',
        origem: falta ? 'estimativa' : 'informada',
      })
    }
    moveis[movel] = { valores, lista }
  }
  return { moveis, avisos }
}

export function lerMedidas(caminho) {
  let texto
  try {
    texto = readFileSync(caminho, 'utf8')
  } catch {
    return { ...resolverMedidas({}), avisos: ['medidas.json não encontrado: todas as medidas são estimativas'] }
  }
  return resolverMedidas(JSON.parse(texto.replace(/^\uFEFF/, '')))
}
