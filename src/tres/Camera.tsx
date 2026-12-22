import { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Box3, MathUtils, Vector3, type PerspectiveCamera } from 'three'
import type { Movel } from '../dominio/movel.ts'
import { useConfigurador, type Vista } from '../estado/configurador'

const { degToRad, clamp } = MathUtils

export function Camera({ movel }: { movel: Movel }) {
  const ref = useRef<CameraControls>(null)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const proporcao = useThree((s) => s.size.width / s.size.height)
  // Em tela larga os botões ficam sobre o palco, então o móvel precisa de mais respiro.
  const sobreposto = useThree((s) => s.size.width >= 1000)
  const vista = useConfigurador((s) => s.vista)
  const parede = useConfigurador((s) => (s.vista === 'parede' ? s.parede / 100 : 0))
  const enquadrada = useRef<{ vista: Vista; parede: number; proporcao: number } | null>(null)

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const { largura: L, altura: A, profundidade: P } = movel.dimensoes
    const [az0, az1] = movel.camera?.azimute ?? [-75, 75]
    const [po0, po1] = movel.camera?.polar ?? [35, 90]
    const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches
    const tan = Math.tan(degToRad(camera.fov / 2))
    /** Distância para caber uma área de l x a, deixando livre a faixa do título e a dos botões. */
    const paraCaber = (l: number, a: number) => Math.max((a * (sobreposto ? 1.56 : 1.3)) / 2 / tan, (l * (sobreposto ? 1.4 : 1.12)) / 2 / (tan * proporcao)) + P / 2

    const [azInicio, poInicio] = movel.camera?.inicio ?? [24, 82]
    const base = paraCaber(L + (P + (movel.camera?.alcance ?? 0)) * 0.5, A)
    const quadros: Record<Vista, { distancia: number; azimute: number; polar: number }> = {
      livre: { distancia: base, azimute: azInicio, polar: poInicio },
      medidas: { distancia: paraCaber(L + P * 0.5 + 0.5, A * 1.06), azimute: 24, polar: 78 },
      parede: { distancia: paraCaber(Math.max(L, parede) * 1.04, A * 1.3), azimute: 0, polar: 87 },
      desmontado: { distancia: paraCaber(L + P * 0.5 + 1.1, A + 0.35), azimute: 38, polar: 72 },
    }
    c.minAzimuthAngle = degToRad(az0)
    c.maxAzimuthAngle = degToRad(az1)
    c.minPolarAngle = degToRad(po0)
    c.maxPolarAngle = degToRad(po1)
    c.minDistance = Math.max(0.7, P * 1.2)
    c.maxDistance = Math.max(base * 1.6, quadros[vista].distancia)
    // O ponto observado não sai do volume do móvel, então ele nunca some da tela.
    c.setBoundary(new Box3(new Vector3(-L / 2, Math.min(0.15, A / 4), 0), new Vector3(L / 2, A * 1.1, P / 2)))

    const enquadrar = (animar: boolean) => {
      const q = quadros[vista]
      const alvo = new Vector3(0, A / 2 + q.distancia * tan * (sobreposto ? -0.05 : 0.03), 0)
      const p = new Vector3()
        .setFromSphericalCoords(q.distancia, degToRad(clamp(q.polar, po0, po1)), degToRad(clamp(q.azimute, az0, az1)))
        .add(alvo)
      void c.setLookAt(p.x, p.y, p.z, alvo.x, alvo.y, alvo.z, animar)
    }
    const aoMudar = () => {
      const perto = c.distance < base * 0.86
      if (perto !== useConfigurador.getState().perto) useConfigurador.getState().definir({ perto })
    }
    c.addEventListener('update', aoMudar)
    const antes = enquadrada.current
    if (!antes || antes.vista !== vista || antes.parede !== parede || Math.abs(antes.proporcao - proporcao) > 0.15) {
      enquadrar(!!antes && suave)
      enquadrada.current = { vista, parede, proporcao }
    }
    useConfigurador.getState().definir({
      camera: {
        girar: (h, v) => void c.rotate(degToRad(h * 20), degToRad(v * 12), suave),
        mover: (h, v) => void c.truck(h * L * 0.15, v * A * -0.15, suave),
        aproximar: (s) => void c.dollyTo(clamp(c.distance * (s > 0 ? 0.78 : 1.28), c.minDistance, c.maxDistance), suave),
        centralizar: () => enquadrar(suave),
      },
    })
    return () => {
      c.removeEventListener('update', aoMudar)
      useConfigurador.getState().definir({ camera: null })
    }
  }, [movel, camera, proporcao, sobreposto, vista, parede])

  return <CameraControls ref={ref} makeDefault smoothTime={0.25} draggingSmoothTime={0.08} />
}
