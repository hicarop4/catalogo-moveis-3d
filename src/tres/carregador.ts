import type { Material, Mesh, Object3D, Quaternion, Texture, Vector3, WebGLRenderer } from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { url } from '../estado/arquivos'

const SEM_RESPOSTA_MS = 20000
const MODELOS_EM_MEMORIA = 3

export class FalhaModelo extends Error {}

/** Um nó e a posição em que veio no arquivo. */
interface Repouso {
  objeto: Object3D
  posicao: Vector3
  rotacao: Quaternion
}

export interface ModeloPronto {
  raiz: Object3D
  nos: Map<string, Repouso & { filhos: Repouso[] }>
  malhas: { malha: Mesh; original: Material }[]
}

let gltfLoader: GLTFLoader | null = null

function obterLoader(gl: WebGLRenderer) {
  if (!gltfLoader) {
    const ktx2 = new KTX2Loader().setTranscoderPath(url('decoders/basis/')).setWorkerLimit(2).detectSupport(gl)
    const draco = new DRACOLoader().setDecoderPath(url('decoders/draco/')).setWorkerLimit(2)
    gltfLoader = new GLTFLoader().setKTX2Loader(ktx2).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
  }
  return gltfLoader
}

/** Baixa com progresso em bytes e desiste se a conexão parar de enviar dados. */
async function baixar(caminho: string, bytesPrevistos: number, aoProgredir: (p: number) => void) {
  const controle = new AbortController()
  let relogio = 0
  const armar = () => {
    clearTimeout(relogio)
    relogio = window.setTimeout(() => controle.abort(), SEM_RESPOSTA_MS)
  }
  try {
    armar()
    const resposta = await fetch(url(caminho), { signal: controle.signal })
    if (!resposta.ok) throw new FalhaModelo(`O arquivo do modelo não está disponível (erro ${resposta.status}).`)
    const total = Number(resposta.headers.get('content-length')) || bytesPrevistos
    const partes: Uint8Array<ArrayBuffer>[] = []
    let recebido = 0
    const leitor = resposta.body!.getReader()
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      armar()
      partes.push(value)
      recebido += value.length
      if (total) aoProgredir(Math.min(1, recebido / total))
    }
    const dados = await new Blob(partes).arrayBuffer()
    // "glTF" nos quatro primeiros bytes; um servidor de SPA devolveria HTML aqui.
    if (dados.byteLength < 20 || new DataView(dados).getUint32(0, true) !== 0x46546c67)
      throw new FalhaModelo('O arquivo do modelo não existe ou está corrompido.')
    return dados
  } catch (e) {
    if (e instanceof FalhaModelo) throw e
    throw new FalhaModelo(
      controle.signal.aborted
        ? 'O download do modelo parou de responder. Verifique sua conexão e tente de novo.'
        : 'Não foi possível baixar o modelo. Verifique sua conexão e tente de novo.',
    )
  } finally {
    clearTimeout(relogio)
  }
}

async function interpretar(gl: WebGLRenderer, dados: ArrayBuffer): Promise<GLTF> {
  let gltf: GLTF
  try {
    gltf = await obterLoader(gl).parseAsync(dados, '')
  } catch (e) {
    console.error(e)
    throw new FalhaModelo('O modelo foi baixado, mas não pôde ser lido. O arquivo pode estar corrompido.')
  }
  // GLTFLoader só registra no console quando uma textura falha; aqui a falha fica visível.
  const materiais = (gltf.parser.json.materials ?? []) as { pbrMetallicRoughness?: { baseColorTexture?: unknown } }[]
  await Promise.all(
    materiais.map(async (m, i) => {
      if (!m.pbrMetallicRoughness?.baseColorTexture) return
      const material = (await gltf.parser.getDependency('material', i)) as Material & { map?: unknown }
      if (!material.map) throw new FalhaModelo('As texturas do modelo não puderam ser lidas neste aparelho.')
    }),
  )
  return gltf
}

const texturas = (m: Material) => Object.values(m).filter((v): v is Texture => (v as Texture | null)?.isTexture === true)

const repouso = (objeto: Object3D): Repouso => ({ objeto, posicao: objeto.position.clone(), rotacao: objeto.quaternion.clone() })

function preparar(gltf: GLTF): ModeloPronto {
  const pronto: ModeloPronto = { raiz: gltf.scene, nos: new Map(), malhas: [] }
  gltf.scene.traverse((o) => {
    // GLTFLoader troca caracteres especiais no nome e guarda o original em userData.
    const nome = (o.userData.name as string | undefined) ?? o.name
    if (nome && !pronto.nos.has(nome))
      pronto.nos.set(nome, { ...repouso(o), filhos: o.children.map(repouso) })
    const malha = o as Mesh
    if (malha.isMesh) {
      malha.castShadow = malha.receiveShadow = true
      const original = malha.material as Material
      for (const t of texturas(original)) t.anisotropy = 8 // o veio continua nítido em ângulo rasante
      pronto.malhas.push({ malha, original })
    }
  })
  return pronto
}

interface Entrada {
  promessa: Promise<ModeloPronto>
  progresso: number
  ouvintes: Set<(p: number) => void>
}
const modelos = new Map<string, Entrada>()
const acabamentos = new Map<string, Promise<Material>>()

function descartar(modelo: ModeloPronto) {
  for (const { malha, original } of modelo.malhas) {
    malha.geometry.dispose()
    texturas(original).forEach((t) => t.dispose())
    original.dispose()
  }
}

/** Carrega um móvel uma única vez. Os três últimos ficam em memória; os mais antigos são liberados. */
export function carregarModelo(gl: WebGLRenderer, caminho: string, bytes: number, aoProgredir: (p: number) => void) {
  let entrada = modelos.get(caminho)
  if (entrada) modelos.delete(caminho)
  else {
    const nova: Entrada = { progresso: 0, ouvintes: new Set(), promessa: null! }
    nova.promessa = baixar(caminho, bytes, (p) => {
      nova.progresso = p
      nova.ouvintes.forEach((f) => f(p))
    })
      .then((dados) => interpretar(gl, dados))
      .then(preparar)
    nova.promessa.catch(() => modelos.get(caminho) === nova && modelos.delete(caminho))
    entrada = nova
  }
  modelos.set(caminho, entrada)
  while (modelos.size > MODELOS_EM_MEMORIA) {
    const [antigo, { promessa }] = modelos.entries().next().value!
    modelos.delete(antigo)
    promessa.then(descartar, () => {})
  }
  const { ouvintes, progresso, promessa } = entrada
  ouvintes.add(aoProgredir)
  aoProgredir(progresso)
  return { promessa, cancelar: () => void ouvintes.delete(aoProgredir) }
}

/** Baixa um acabamento (GLB com um único material) na primeira vez em que é escolhido. */
export function carregarAcabamento(gl: WebGLRenderer, caminho: string): Promise<Material> {
  const existente = acabamentos.get(caminho)
  if (existente) return existente
  const promessa = baixar(caminho, 0, () => {})
    .then((dados) => interpretar(gl, dados))
    .then((gltf) => {
      const malha = preparar(gltf).malhas[0]
      if (!malha) throw new FalhaModelo('O arquivo do acabamento está vazio.')
      return malha.original
    })
  acabamentos.set(caminho, promessa)
  promessa.catch(() => acabamentos.delete(caminho))
  return promessa
}
