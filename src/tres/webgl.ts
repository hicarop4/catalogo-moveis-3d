let suporte: boolean | null = null

/** Testa WebGL 2 uma vez, liberando o contexto em seguida (celulares têm poucos). */
export function temWebGL(): boolean {
  if (suporte) return true
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    suporte = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    suporte = false
  }
  return suporte
}
