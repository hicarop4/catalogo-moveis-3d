import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Color, MathUtils } from 'three'
import type { Movel } from '../dominio/movel.ts'
import { useConfigurador } from '../estado/configurador'

interface Props {
  dimensoes: Movel['dimensoes']
  /** Sem sombras, para aparelhos lentos. */
  leve: boolean
  contato: boolean
}

/** Luz, reflexos e sombras; o configurador e as imagens do catálogo usam os mesmos. */
export function Iluminacao({ dimensoes: { largura: L, altura: A, profundidade: P }, leve, contato }: Props) {
  // Folga para o móvel desmontado e as portas abertas também projetarem sombra.
  const alcance = Math.max(L, A) / 2 + 1.2
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} receiveShadow visible={!leve}>
        <planeGeometry args={[16, 16]} />
        <shadowMaterial opacity={0.13} color="#3a2a1c" />
      </mesh>
      {/* Sombra de contato: dá peso ao móvel sem parede atrás. */}
      {!leve && contato && (
        <ContactShadows position={[0, 0.002, 0]} scale={Math.max(L, P) * 2.4} far={0.7} blur={2.6} opacity={0.62} resolution={256} color="#2a1c10" />
      )}
      <Luz altura={A} profundidade={P} alcance={alcance} sombra={!leve} />
      {/* Reflexos gerados na hora, sem baixar imagem HDR. */}
      <Environment resolution={128} frames={1}>
        <color attach="background" args={['#b5afa6']} />
        <Lightformer intensity={3} position={[0, 4, 3]} rotation-x={Math.PI / 2} scale={[8, 5, 1]} />
        <Lightformer intensity={2} position={[-5, 1.5, 2]} rotation-y={Math.PI / 2} scale={[4, 4, 1]} />
        <Lightformer intensity={1.2} position={[5, 1.5, 3]} rotation-y={-Math.PI / 2} scale={[3, 4, 1]} />
      </Environment>
    </>
  )
}

const MANHA = new Color('#fff7ec')
const NOITE = new Color('#ffb981')

/** Sol da manhã à esquerda; à noite, uma luz quente e baixa à direita. */
function Luz({ altura, profundidade, alcance, sombra }: { altura: number; profundidade: number; alcance: number; sombra: boolean }) {
  const luz = useConfigurador((s) => s.luz)
  const scene = useThree((s) => s.scene)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    scene.environmentIntensity = MathUtils.lerp(0.85, 0.42, luz)
    invalidate()
  }, [scene, luz, invalidate])
  return (
    <directionalLight
      position={[MathUtils.lerp(-2.4, 2.2, luz), altura + MathUtils.lerp(2.6, 1.6, luz), profundidade / 2 + 3]}
      color={MANHA.clone().lerp(NOITE, luz)}
      intensity={MathUtils.lerp(1.9, 2.3, luz)}
      castShadow={sombra}
      shadow-mapSize={[1024, 1024]}
      shadow-radius={11}
      shadow-normalBias={0.012}
      shadow-bias={-0.0004}
      shadow-camera-left={-alcance}
      shadow-camera-right={alcance}
      shadow-camera-top={alcance}
      shadow-camera-bottom={-alcance}
      shadow-camera-near={0.1}
      shadow-camera-far={altura + 9}
    />
  )
}
