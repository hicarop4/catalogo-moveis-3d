export const url = (caminho: string) => import.meta.env.BASE_URL + caminho

/** Busca JSON e traduz as falhas comuns. Servidores de SPA devolvem HTML para arquivo inexistente. */
export async function buscarJson(caminho: string): Promise<unknown> {
  let resposta: Response
  try {
    resposta = await fetch(url(caminho))
  } catch {
    throw new Error('Não houve resposta do servidor. Verifique sua conexão e tente de novo.')
  }
  if (!resposta.ok) throw new Error(`O arquivo ${caminho} não está disponível (erro ${resposta.status}).`)
  try {
    return await resposta.json()
  } catch {
    throw new Error(`O arquivo ${caminho} não existe ou não é um JSON válido.`)
  }
}
