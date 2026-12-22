import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { ktx2 } from 'ktx2-encoder/gltf-transform'
import draco3d from 'draco3dgltf'
import sharp from 'sharp'

export async function criarIO() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
    'draco3d.decoder': await draco3d.createDecoderModule(),
  })
}

/**
 * A quantização grava escala e posição no nó que contém a malha, o que tira o pivô
 * do lugar. Passar cada malha para um nó filho mantém o nó nomeado intacto.
 */
export function protegerPivos(doc) {
  for (const no of doc.getRoot().listNodes()) {
    const malha = no.getMesh()
    if (!malha || !no.getName() || no.getSkin()) continue
    no.setMesh(null).addChild(doc.createNode(`${no.getName()}__malha`).setMesh(malha))
  }
}

/** Redimensiona para potência de dois, exigência de KTX2 com repetição em todos os aparelhos. */
async function ajustarTexturas(doc, maximo) {
  for (const tex of doc.getRoot().listTextures()) {
    if (tex.getMimeType() === 'image/ktx2') continue
    const imagem = sharp(tex.getImage())
    const { width, height } = await imagem.metadata()
    const pot = (n) => Math.min(maximo, Math.max(4, 2 ** Math.round(Math.log2(n))))
    const saida = await imagem.resize(pot(width), pot(height), { fit: 'fill' }).png().toBuffer()
    tex.setImage(new Uint8Array(saida)).setMimeType('image/png')
  }
}

const decodificar = async (buffer) => {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Uint8Array(data) }
}

/** Comprime geometria com Meshopt e texturas com KTX2. */
export async function comprimir(doc, { texturaMaxima = 1024 } = {}) {
  doc.setLogger(new Logger(Logger.Verbosity.ERROR))
  protegerPivos(doc)
  await doc.transform(dedup({ keepUniqueNames: true }), prune({ keepAttributes: true, keepLeaves: true }), weld())
  await ajustarTexturas(doc, texturaMaxima)
  const comum = { generateMipmap: true, imageDecoder: decodificar }
  const log = console.log
  console.log = () => {} // o codificador Basis escreve centenas de linhas
  // ETC1S gera arquivos bem menores que UASTC; no relevo, a qualidade sobe para preservar os poros.
  await doc.transform(
    ktx2({ ...comum, slots: /^(baseColor|emissive)/, isUASTC: false, qualityLevel: 170, compressionLevel: 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true }),
    ktx2({ ...comum, slots: /^normal/, isUASTC: false, qualityLevel: 235, compressionLevel: 2, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false }),
    ktx2({ ...comum, isUASTC: false, qualityLevel: 150, compressionLevel: 2, isPerceptual: false, isSetKTX2SRGBTransferFunc: false }),
  ).finally(() => { console.log = log })
  // Cobre também texturas que já chegaram em KTX2.
  if (doc.getRoot().listTextures().length) doc.createExtension(KHRTextureBasisu).setRequired(true)
  const pendente = doc.getRoot().listTextures().find((t) => t.getMimeType() !== 'image/ktx2')
  if (pendente) throw new Error(`A textura "${pendente.getName()}" não foi convertida para KTX2.`)
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
}
