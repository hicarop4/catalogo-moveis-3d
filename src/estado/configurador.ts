import { create } from 'zustand'
import type { Movel } from '../dominio/movel.ts'
import { abrir, abrirTudo, fechar, type Alvos } from '../dominio/movimento.ts'

export type Carga =
  | { fase: 'baixando'; progresso: number }
  | { fase: 'preparando' }
  | { fase: 'pronto' }
  | { fase: 'erro'; titulo: string; texto: string }

/** Recursos que mudam a cena inteira; só um fica ativo por vez. */
export type Vista = 'livre' | 'medidas' | 'parede' | 'desmontado'

/** Comandos que os botões da página enviam para a câmera da cena. */
export interface ComandosCamera {
  girar: (horizontal: number, vertical: number) => void
  mover: (horizontal: number, vertical: number) => void
  aproximar: (sentido: 1 | -1) => void
  centralizar: () => void
}

interface EstadoConfigurador {
  movel: Movel | null
  /** true = aberta. A posição em cada quadro vive na cena, fora do React. */
  alvos: Alvos
  acabamentos: Record<string, string>
  /** Grupo cujo acabamento está sendo baixado. */
  baixandoAcabamento: string | null
  avisoAcabamento: string | null
  carga: Carga
  camera: ComandosCamera | null
  vista: Vista
  /** Largura da parede da pessoa, em centímetros. */
  parede: number
  /** 0 = manhã, 1 = noite. */
  luz: number
  interagiu: boolean
  /** Câmera aproximada: os botões sobre o palco ganham fundo para continuar legíveis. */
  perto: boolean
  verVista: (vista: Vista) => void
  iniciar: (movel: Movel) => void
  alternar: (no: string) => void
  moverTudo: (abertas: boolean) => void
  escolher: (slot: string, opcao: string) => void
  definir: (parte: Partial<Pick<EstadoConfigurador, 'baixandoAcabamento' | 'avisoAcabamento' | 'carga' | 'camera' | 'parede' | 'luz' | 'perto'>>) => void
}

const remontar = (vista: Vista): Vista => (vista === 'desmontado' ? 'livre' : vista)
const inicio: Carga = { fase: 'baixando', progresso: 0 }

export const useConfigurador = create<EstadoConfigurador>((set) => ({
  movel: null,
  alvos: {},
  acabamentos: {},
  baixandoAcabamento: null,
  avisoAcabamento: null,
  carga: inicio,
  camera: null,
  vista: 'livre',
  parede: 0,
  luz: 0,
  interagiu: false,
  perto: false,
  verVista: (vista) =>
    set((s) => {
      const nova = s.vista === vista ? 'livre' : vista
      // Para desmontar, tudo fecha antes.
      return { vista: nova, alvos: nova === 'desmontado' ? {} : s.alvos }
    }),
  iniciar: (movel) =>
    set({
      movel,
      alvos: {},
      acabamentos: Object.fromEntries(movel.materiais.map((s) => [s.id, s.padrao])),
      baixandoAcabamento: null,
      avisoAcabamento: null,
      carga: inicio,
      vista: 'livre',
      parede: Math.ceil((movel.dimensoes.largura * 100 + 40) / 10) * 10,
      interagiu: false,
      perto: false,
    }),
  alternar: (no) =>
    set(({ movel, alvos, vista }) =>
      movel
        ? { alvos: (alvos[no] ? fechar : abrir)(movel.pecas, alvos, no), interagiu: true, vista: remontar(vista) }
        : {},
    ),
  moverTudo: (abertas) => 
    set(({ movel, vista }) => ({
      alvos: abertas && movel ? abrirTudo(movel.pecas) : {},
      interagiu: true,
      vista: remontar(vista),
    })),
  escolher: (slot, opcao) =>
    set((s) => ({ acabamentos: { ...s.acabamentos, [slot]: opcao }, avisoAcabamento: null })),
  definir: (parte) => set(parte),
}))
