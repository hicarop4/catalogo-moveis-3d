import { Html } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Box3, MathUtils, MeshStandardMaterial, Quaternion, Vector3, type Material, type Object3D } from 'three'
import type { Movel, Movimento, OpcaoAcabamento, Vetor3 } from '../dominio/movel.ts'
import { criarTrajeto, FECHADA, podeMover, suavizar, valorEm, type Posicoes } from '../dominio/movimento.ts'
import { useConfigurador } from '../estado/configurador'
import { carregarAcabamento, type ModeloPronto } from './carregador'

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const tintas = new Map<string, Material>()
function materialDeCor(o: Extract<OpcaoAcabamento, { tipo: 'cor' }>) {
  const chave = `${o.cor}|${o.rugosidade}|${o.metal}`
  let m = tintas.get(chave)
  if (!m) {
    m = new MeshStandardMaterial({ color: o.cor, roughness: o.rugosidade ?? 0.6, metalness: o.metal ?? 0 })
    tintas.set(chave, m)
  }
  return m
}

/** Mesmo acabamento em outra cor: compartilha as texturas, então não ocupa mais memória. */
function tingir(base: Material, arquivo: string, cor: string) {
  const chave = `${arquivo}|${cor}`
  let m = tintas.get(chave)
  if (!m) {
    m = base.clone()
    ;(m as MeshStandardMaterial).color.set(cor)
    tintas.set(chave, m)
  }
  return m
}

/** Liga um movimento do JSON ao nó do GLB. Devolve a função que o põe em determinado valor. */
function criarMotor(m: Movimento, modelo: ModeloPronto) {
  const no = modelo.nos.get(m.no)
  if (!no) {
    console.warn(`Nó "${m.no}" não encontrado no GLB.`)
    return null
  }
  const eixo = new Vector3(...m.eixo).normalize()
  const giro = new Quaternion()
  let mover: (valor: number) => void
  if (m.movimento === 'girar')
    mover = (valor) => void no.objeto.quaternion.copy(no.rotacao).multiply(giro.setFromAxisAngle(eixo, MathUtils.degToRad(valor)))
  else if (m.movimento === 'deslizar') {
    // O deslizamento acontece no espaço do pai; o eixo do JSON é local ao nó.
    const direcao = eixo.clone().applyQuaternion(no.rotacao)
    mover = (valor) => void no.objeto.position.addScaledVector(direcao, valor)
  } else {
    const trajeto = criarTrajeto(m.trajeto ?? [])
    const elos = no.filhos.map(({ objeto, posicao, rotacao }) => {
      const { s } = trajeto.projetar(posicao.toArray() as Vetor3)
      return { objeto, posicao, rotacao, s, origem: new Vector3(...trajeto.ponto(s)), direcao: new Vector3(...trajeto.direcao(s)) }
    })
    const [d, cruz] = [new Vector3(), new Vector3()]
    mover = (valor) => {
      for (const e of elos) {
        d.set(...trajeto.direcao(e.s + valor))
        const angulo = Math.atan2(cruz.crossVectors(e.direcao, d).dot(eixo), e.direcao.dot(d))
        e.objeto.quaternion.setFromAxisAngle(eixo, angulo).multiply(e.rotacao)
        e.objeto.position.set(...trajeto.ponto(e.s + valor)).sub(e.origem).add(e.posicao)
      }
    }
  }
  return { nome: m.no, no, aplicar: (p: number) => mover(valorEm(m, p)) }
}

interface Props {
  movel: Movel
  modelo: ModeloPronto
  /** Chamado quando o aparelho não sustenta a animação. */
  aoFicarLento: () => void
}

export function Movel3D({ movel, modelo, aoFicarLento }: Props) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const posicoes = useRef<Posicoes>({})
  const velocidades = useRef<Posicoes>({})
  /** 0 = montado, 1 = desmontado. */
  const afastamento = useRef({ valor: 0, velocidade: 0 })
  const ritmo = useRef({ quadros: 0, soma: 0, ativo: false })

  const pecas = useMemo(
    () =>
      movel.pecas.flatMap((peca) => {
        const motores = [peca, ...(peca.acompanha ?? [])].flatMap((m) => criarMotor(m, modelo) ?? [])
        return motores.length ? [{ peca, motores }] : []
      }),
    [movel, modelo],
  )

  const partes = useMemo(
    () =>
      (movel.desmontagem ?? []).flatMap((d) => {
        const no = modelo.nos.get(d.no)
        return no ? [{ ...d, no: no, nome: d.no, vetor: new Vector3(...d.desloca) }] : []
      }),
    [movel, modelo],
  )
  const deslocamentos = useMemo(() => new Map(partes.map((p) => [p.nome, p.vetor])), [partes])

  const aplicar = useCallback(
    ({ motores }: (typeof pecas)[number], p: number) => {
      for (const { nome, no, aplicar } of motores) {
        no.objeto.position.copy(no.posicao)
        aplicar(p)
        const d = deslocamentos.get(nome)
        if (d) no.objeto.position.addScaledVector(d, afastamento.current.valor)
      }
    },
    [deslocamentos],
  )

  const espalhar = useMemo(() => {
    const moveis = new Set(pecas.flatMap((p) => p.motores.map((m) => m.nome)))
    return () => {
      for (const p of partes)
        if (!moveis.has(p.nome)) p.no.objeto.position.copy(p.no.posicao).addScaledVector(p.vetor, afastamento.current.valor)
      pecas.forEach((p) => aplicar(p, posicoes.current[p.peca.no] ?? 0))
    }
  }, [partes, pecas, aplicar])

  // O modelo fica em memória entre visitas: volta ao estado fechado ao entrar.
  useEffect(() => {
    posicoes.current = {}
    velocidades.current = {}
    afastamento.current = { valor: 0, velocidade: 0 }
    espalhar()
    invalidate()
  }, [espalhar, invalidate])

  const alvos = useConfigurador((s) => s.alvos)
  const desmontado = useConfigurador((s) => s.vista === 'desmontado')
  useEffect(() => void invalidate(), [alvos, desmontado, invalidate])

  useFrame((_, delta) => {
    // Após uma pausa o delta inclui o tempo parado; em aparelho lento ele é real e mantém a duração.
    const dt = ritmo.current.ativo ? Math.min(delta, 0.12) : 1 / 60
    const direto = semMovimento()
    let movendo = false

    // Desmonta só com tudo fechado; peças só abrem com tudo montado.
    const a = afastamento.current
    const alvoAfastamento = desmontado ? 1 : 0
    const fechado = pecas.every(({ peca }) => (posicoes.current[peca.no] ?? 0) <= FECHADA)
    if (a.valor !== alvoAfastamento && (!desmontado || fechado)) {
      afastamento.current = direto
        ? { valor: alvoAfastamento, velocidade: 0 }
        : suavizar(a.valor, alvoAfastamento, a.velocidade, 1.2, dt)
      espalhar()
      movendo = true
    }
    const montado = afastamento.current.valor <= FECHADA

    for (const item of pecas) {
      const { no, duracao = 1 } = item.peca
      const alvo = alvos[no] ? 1 : 0
      const atual = posicoes.current[no] ?? 0
      if (atual === alvo) continue
      if ((alvo > atual && !montado) || !podeMover(movel.pecas, posicoes.current, item.peca, alvo > atual)) {
        velocidades.current[no] = 0
        continue
      }
      movendo = true
      const r = direto ? { valor: alvo, velocidade: 0 } : suavizar(atual, alvo, velocidades.current[no] ?? 0, duracao, dt)
      posicoes.current[no] = MathUtils.clamp(r.valor, 0, 1)
      velocidades.current[no] = r.velocidade
      aplicar(item, posicoes.current[no])
    }
    // Só desenha enquanto algo se move; parado, a GPU descansa.
    if (movendo) invalidate()

    const t = ritmo.current
    if (movendo && t.ativo && delta < 0.5) {
      t.quadros++
      t.soma += delta
      if (t.quadros === 24) {
        if (t.soma / 24 > 1 / 30) aoFicarLento()
        t.quadros = t.soma = 0
      }
    }
    t.ativo = movendo // o primeiro quadro após uma pausa traz um delta sem sentido
  })

  const acabamentos = useConfigurador((s) => s.acabamentos)
  const aplicados = useRef<Record<string, string>>({})
  useEffect(() => {
    let vigente = true
    const { definir, escolher } = useConfigurador.getState()
    for (const slot of movel.materiais) {
      const opcao = slot.opcoes.find((o) => o.id === acabamentos[slot.id])
      if (!opcao) continue
      const vestir = (material: Material | null) => {
        for (const { malha, original } of modelo.malhas)
          if (slot.alvos.includes(original.name)) malha.material = material ?? original
        aplicados.current[slot.id] = opcao.id
        invalidate()
      }
      if (opcao.tipo === 'original') vestir(null)
      else if (opcao.tipo === 'cor') vestir(materialDeCor(opcao))
      else if (aplicados.current[slot.id] !== opcao.id) {
        definir({ baixandoAcabamento: slot.id })
        carregarAcabamento(gl, opcao.arquivo)
          .then((m) => vigente && vestir(opcao.cor ? tingir(m, opcao.arquivo, opcao.cor) : m))
          .catch(() => {
            if (!vigente) return
            escolher(slot.id, aplicados.current[slot.id] ?? slot.padrao)
            definir({ avisoAcabamento: `O acabamento ${opcao.nome} não carregou. Mantivemos o anterior; toque nele para tentar de novo.` })
          })
          .finally(() => vigente && definir({ baixandoAcabamento: null }))
      }
    }
    return () => {
      vigente = false
      definir({ baixandoAcabamento: null })
    }
  }, [acabamentos, movel, modelo, gl, invalidate])

  const nomes = useMemo(() => new Map(pecas.flatMap((p) => p.motores.map((m) => [m.no.objeto, p.peca.no]))), [pecas])
  const aoClicar = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return // foi um arraste de câmera
    e.stopPropagation()
    let o: Object3D | null = e.object
    while (o && !nomes.has(o)) o = o.parent
    if (o) useConfigurador.getState().alternar(nomes.get(o)!)
  }

  // Centro de cada parte com rótulo, já na posição desmontada.
  const rotulos = useMemo(
    () =>
      partes.flatMap((p) => {
        if (!p.rotulo) return []
        const caixa = new Box3().setFromObject(p.no.objeto)
        const atual = p.no.objeto.position.clone().sub(p.no.posicao)
        const c = caixa.getCenter(new Vector3()).sub(atual).add(p.vetor)
        return [{ texto: p.rotulo, ponto: c }]
      }),
    [partes],
  )

  return (
    <>
      <primitive object={modelo.raiz} onClick={aoClicar} />
      {desmontado &&
        rotulos.map((r) => (
          <Html key={r.texto} position={r.ponto} center zIndexRange={[5, 0]} className="rotulo rotulo-escuro">
            {r.texto}
          </Html>
        ))}
    </>
  )
}
