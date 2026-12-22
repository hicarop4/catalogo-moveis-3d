import { Html, Line } from '@react-three/drei'
import type { Movel, Vetor3 } from '../dominio/movel.ts'
import { useConfigurador } from '../estado/configurador'

const cm = (m: number) => `${Math.round(m * 1000) / 10} cm`.replace('.', ',')

function Cota({ de, ate, ponta, texto, cor }: { de: Vetor3; ate: Vetor3; ponta: Vetor3; texto: string; cor: string }) {
  const soma = (p: Vetor3, s: number) => p.map((v, i) => v + ponta[i] * s) as Vetor3
  const meio = de.map((v, i) => (v + ate[i]) / 2) as Vetor3
  return (
    <>
      <Line points={[de, ate]} color={cor} lineWidth={1.5} />
      {[de, ate].map((p, i) => (
        <Line key={i} points={[soma(p, -1), soma(p, 1)]} color={cor} lineWidth={1.5} />
      ))}
      <Html position={meio} center zIndexRange={[5, 0]} className="rotulo">
        {texto}
      </Html>
    </>
  )
}

/** Largura, altura e profundidade desenhadas em volta do móvel. */
export function Cotas({ dimensoes: { largura: L, altura: A, profundidade: P } }: { dimensoes: Movel['dimensoes'] }) {
  const ativa = useConfigurador((s) => s.vista === 'medidas')
  const cor = useConfigurador((s) => (s.luz > 0.5 ? '#f7f3ec' : '#2a211c'))
  if (!ativa) return null
  const [x, z] = [L / 2, P / 2]
  return (
    <>
      <Cota de={[-x, A + 0.09, z]} ate={[x, A + 0.09, z]} ponta={[0, 0.035, 0]} texto={cm(L)} cor={cor} />
      <Cota de={[-x - 0.11, 0, z]} ate={[-x - 0.11, A, z]} ponta={[0.035, 0, 0]} texto={cm(A)} cor={cor} />
      <Cota de={[x + 0.14, 0.005, -z]} ate={[x + 0.14, 0.005, z]} ponta={[0.035, 0, 0]} texto={cm(P)} cor={cor} />
    </>
  )
}

/** Limites da parede informada pela pessoa, na mesma escala do móvel. */
export function Parede({ dimensoes: { largura, altura, profundidade } }: { dimensoes: Movel['dimensoes'] }) {
  const ativa = useConfigurador((s) => s.vista === 'parede')
  const parede = useConfigurador((s) => s.parede) / 100
  const noite = useConfigurador((s) => s.luz > 0.5)
  if (!ativa || !(parede > 0)) return null
  const cor = parede < largura ? (noite ? '#ff9d8f' : '#a3281f') : noite ? '#f7f3ec' : '#2f4a3c'
  return [-1, 1].map((s) => (
    <mesh key={s} position={[(s * parede) / 2, altura * 0.54, -profundidade / 2]}>
      <boxGeometry args={[0.012, altura * 1.08, 0.012]} />
      <meshBasicMaterial color={cor} toneMapped={false} />
    </mesh>
  ))
}
