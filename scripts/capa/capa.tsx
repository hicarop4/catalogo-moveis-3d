/** Página usada só por scripts/capas.mjs para fotografar um móvel. Não entra no site publicado. */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { NeutralToneMapping, type PerspectiveCamera } from 'three'
import { areaDaCapa, CAMERA_CAPA, PIXELS_POR_METRO } from '../../src/dominio/capa.ts'
import type { Movel } from '../../src/dominio/movel.ts'
import { buscarJson } from '../../src/estado/arquivos'
import { useConfigurador } from '../../src/estado/configurador'
import { carregarModelo, type ModeloPronto } from '../../src/tres/carregador'
import { Iluminacao } from '../../src/tres/Iluminacao'
import { Movel3D } from '../../src/tres/Movel3D'

declare global {
  interface Window { capa?: string; erroCapa?: string }
}
const falhar = (e: unknown) => { window.erroCapa = e instanceof Error ? e.message : String(e) }

function Estudio({ movel }: { movel: Movel }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const [modelo, setModelo] = useState<ModeloPronto | null>(null)
  const quadros = useRef(0)

  useEffect(() => {
    carregarModelo(gl, movel.modelo, 0, () => {}).promessa.then(setModelo, falhar)
  }, [gl, movel])

  useFrame(() => {
    // Projeção deslocada: a câmera olha reto, então a frente do móvel não deforma.
    const { x0, x1, y0, y1 } = areaDaCapa(movel.dimensoes)
    const { x, y, distancia } = CAMERA_CAPA
    const [perto, longe] = [1, 40]
    const k = perto / distancia
    camera.position.set(x, y, movel.dimensoes.profundidade / 2 + distancia)
    camera.rotation.set(0, 0, 0)
    camera.projectionMatrix.makePerspective((x0 - x) * k, (x1 - x) * k, (y1 - y) * k, (y0 - y) * k, perto, longe)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()

    const { baixandoAcabamento, avisoAcabamento } = useConfigurador.getState()
    if (avisoAcabamento) falhar(avisoAcabamento)
    if (modelo && !baixandoAcabamento && ++quadros.current === 30)
      requestAnimationFrame(() => { window.capa = gl.domElement.toDataURL('image/png') })
  })

  return (
    <>
      <Iluminacao dimensoes={movel.dimensoes} leve={false} contato={!!modelo} />
      {modelo && <Movel3D movel={movel} modelo={modelo} aoFicarLento={() => {}} />}
    </>
  )
}

try {
  const movel = (await buscarJson(`moveis/${new URLSearchParams(location.search).get('id')}.json`)) as Movel
  useConfigurador.getState().iniciar(movel)
  for (const no of movel.abertas_na_foto ?? []) {
    const { alvos, alternar } = useConfigurador.getState()
    if (!alvos[no]) alternar(no) // pode já ter aberto por exigência de outra
  }
  const { x0, x1, y0, y1 } = areaDaCapa(movel.dimensoes)
  createRoot(document.getElementById('root')!).render(
    <div style={{ width: Math.round((x1 - x0) * PIXELS_POR_METRO), height: Math.round((y1 - y0) * PIXELS_POR_METRO) }}>
      <Canvas shadows="percentage" dpr={2} camera={{ manual: true }} gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: NeutralToneMapping }}>
        <Estudio movel={movel} />
      </Canvas>
    </div>,
  )
} catch (e) {
  falhar(e)
}
