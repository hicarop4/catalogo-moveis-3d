/** Uso: npm run otimizar -- entrada.glb public/modelos/saida.glb [texturaMaxima] */
import { statSync } from 'node:fs'
import { resolve } from 'node:path'
import { comprimir, criarIO } from './glb.mjs'

const [entrada, saida, maximo = '1024'] = process.argv.slice(2)
if (!entrada || !saida || resolve(entrada) === resolve(saida)) {
  console.error('Uso: npm run otimizar -- entrada.glb public/modelos/saida.glb [texturaMaxima]\nEntrada e saída devem ser arquivos diferentes.')
  process.exit(1)
}
if (![256, 512, 1024, 2048].includes(Number(maximo))) {
  console.error('texturaMaxima deve ser 256, 512, 1024 ou 2048.')
  process.exit(1)
}
const io = await criarIO()
const doc = await io.read(entrada)
await comprimir(doc, { texturaMaxima: Number(maximo) })
await io.write(saida, doc)
const kb = (p) => `${(statSync(p).size / 1024).toFixed(0)} KB`
console.log(`${entrada} (${kb(entrada)}) -> ${saida} (${kb(saida)})`)
console.log('Nós com nome:', doc.getRoot().listNodes().map((n) => n.getName()).filter((n) => n && !n.endsWith('__malha')).join(', '))
console.log('Materiais:', doc.getRoot().listMaterials().map((m) => m.getName()).join(', '))
