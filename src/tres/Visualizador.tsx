import { Canvas, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useState } from 'react'
import { NeutralToneMapping } from 'three'
import type { Movel } from '../dominio/movel.ts'
import { useConfigurador } from '../estado/configurador'
import { Cotas, Parede } from './Cotas'
import { Camera } from './Camera'
import { carregarModelo, type ModeloPronto } from './carregador'
import { Iluminacao } from './Iluminacao'
import { Movel3D } from './Movel3D'


function useModelo(movel: Movel, bytes: number) {
  const gl = useThree((s) => s.gl)
  const [modelo, setModelo] = useState<ModeloPronto | null>(null)
  useEffect(() => {
    let vigente = true
    const { definir } = useConfigurador.getState()
    const { promessa, cancelar } = carregarModelo(gl, movel.modelo, bytes, (p) =>
      definir({ carga: p < 1 ? { fase: 'baixando', progresso: p } : { fase: 'preparando' } }),
    )
    promessa.then(
      (m) => {
        if (!vigente) return
        setModelo(m)
        definir({ carga: { fase: 'pronto' } })
      },
      (e: Error) => vigente && definir({ carga: { fase: 'erro', titulo: 'O modelo 3D não carregou', texto: e.message } }),
    )
    return () => {
      vigente = false
      cancelar()
    }
  }, [gl, movel, bytes])
  return modelo
}

function PerdaDeContexto() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const aoPerder = (e: Event) => {
      e.preventDefault()
      useConfigurador.getState().definir({
        carga: {
          fase: 'erro',
          titulo: 'A visualização 3D foi interrompida',
          texto: 'O aparelho liberou a memória de vídeo. Feche outras abas ou aplicativos e tente de novo.',
        },
      })
    }
    gl.domElement.addEventListener('webglcontextlost', aoPerder)
    return () => gl.domElement.removeEventListener('webglcontextlost', aoPerder)
  }, [gl])
  return null
}

function Cena({ movel, bytes }: { movel: Movel; bytes: number }) {
  const modelo = useModelo(movel, bytes)
  const setDpr = useThree((s) => s.setDpr)
  const [leve, setLeve] = useState(false)
  const aoFicarLento = useCallback(() => {
    setLeve(true)
    setDpr(1)
  }, [setDpr])

  return (
    <>
      <PerdaDeContexto />
      <Camera movel={movel} />
      <Iluminacao dimensoes={movel.dimensoes} leve={leve} contato={!!modelo} />
      <Cotas dimensoes={movel.dimensoes} />
      <Parede dimensoes={movel.dimensoes} />
      {modelo && <Movel3D movel={movel} modelo={modelo} aoFicarLento={aoFicarLento} />}
    </>
  )
}

export default function Visualizador({ movel, bytes }: { movel: Movel; bytes: number }) {
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.75]}
      shadows="percentage"
      camera={{ fov: 30, near: 0.05, far: 80 }}
      gl={{ antialias: true, toneMapping: NeutralToneMapping }}
      style={{ touchAction: 'none' }}
      aria-hidden="true"
    >
      <Cena movel={movel} bytes={bytes} />
    </Canvas>
  )
}
