import { create } from 'zustand'
import type { ItemCatalogo } from '../dominio/movel.ts'
import { buscarJson } from './arquivos'

interface EstadoCatalogo {
  itens: ItemCatalogo[] | null
  erro: string | null
  carregar: () => Promise<void>
}

export const useCatalogo = create<EstadoCatalogo>((set) => ({
  itens: null,
  erro: null,
  carregar: async () => {
    set({ erro: null })
    try {
      const dado = await buscarJson('moveis/index.json')
      if (!Array.isArray(dado)) throw new Error('O índice do catálogo está em um formato inesperado.')
      set({ itens: dado as ItemCatalogo[] })
    } catch (e) {
      set({ erro: (e as Error).message })
    }
  },
}))
