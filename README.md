# Catálogo de móveis com configurador 3D

Vite, React, TypeScript, React Three Fiber 9, drei, Zustand e Tailwind.

## Rodar

Precisa do Node 22.18 ou mais novo.

```powershell
npm install
```

```powershell
npm run dev
```

Abra http://localhost:5173. Os seis GLBs de exemplo já vêm gerados. No celular, use o endereço *Network* que o comando
mostra, com o aparelho na mesma rede.

| Comando | Para quê |
| --- | --- |
| `npm run build` | Confere o catálogo e os tipos e gera `dist/`, que roda em qualquer hospedagem estática, inclusive em subpasta |
| `npm run preview` | Serve `dist/` localmente |
| `npm test` | Medidas, colisões em todo o curso, pivôs, contrato JSON e regras de movimento |
| `npm run gerar` | Refaz os seis móveis a partir de `medidas.json`. As texturas prontas ficam em cache, então só a primeira vez é lenta |
| `npm run capas` | Refaz as imagens do catálogo que mudaram. Usa o Chrome ou o Edge instalado |
| `npm run catalogo` | Confere os JSONs com os GLBs e refaz o índice |
| `npm run otimizar -- entrada.glb saida.glb` | Aplica Meshopt e KTX2 a um GLB externo sem deslocar pivôs |

## Os móveis de exemplo

| Móvel | O que ele exercita |
| --- | --- |
| Escrivaninha secretária | Tampo inclinado que desce sobre apoios automáticos, escaninhos, marchetaria, malhetes, dois compartimentos secretos |
| Aparador de esteira | 64 ripas e 2 montantes que dobram a curva e se escondem atrás do forro, prateleira curva, adega em X, tampo de pedra |
| Mesa extensível | Tampos que se afastam, folha borboleta que se desdobra e sobe, espiga passante com cunha |
| Guarda-roupas e cômoda | Portas de abrir e de correr, gavetas em corrediças |

## Teste de 1 minuto

1. **0:00** Abra o catálogo. Os móveis aparecem na mesma escala, do mais complexo ao mais simples. Escolha **Escrivaninha secretária**.
2. **0:05** Toque em **Segredo esquerdo**. Os apoios saem, o tampo desce sobre eles, e só depois a coluna revela o compartimento.
3. **0:15** Toque em **Tampo de escrever** para fechar. O compartimento recolhe antes do tampo.
4. **0:25** Arraste o móvel e use a roda ou a pinça. Abra **Câmera** para fazer o mesmo por botões. A câmera não atravessa o piso.
5. **0:32** Nas amostras, escolha **Nogueira** e depois **Petróleo**. Ligue **Medidas**, depois **Desmontar**, e leve a **Luz** até a noite.
   Em **Cabe na parede?**, digite 90: o site responde que não cabe.
6. **0:42** Abra o **Aparador de esteira** e toque em **Esteira direita**: as ripas fazem a curva e somem. Na **Mesa extensível**, toque em **Extensão**.
7. **0:55** Teste de erro: volte ao catálogo, renomeie `public/modelos/comoda.glb`, recarregue e abra a **Cômoda**. Aparecem o
   aviso, uma imagem do móvel e **Tentar de novo**. Desfaça o nome e toque no botão.

## Medidas

`medidas.json` aceita `mm`, `cm` ou `m` em `unidade`. Um valor `null` ou ausente usa a estimativa de `scripts/medidas.mjs` e
aparece como **estimativa** no site. Valor inválido interrompe a geração; chave desconhecida gera aviso.

**O arquivo atual está todo em `null`: as 54 medidas dos exemplos são estimativas.** Preencha e rode `npm run gerar`. Esse
comando sobrescreve os JSONs e GLBs dos seis exemplos, mas não toca em outros móveis.

A profundidade não inclui puxadores salientes. Folga lateral das corrediças (12,7 mm), chapa da caixa de gaveta (15 mm) e
posição de prateleiras e ferragens, malhetes, puxadores e detalhes internos são escolhas do gerador, também não fornecidas.

## Estrutura

```
medidas.json               medidas de entrada
public/moveis/*.json       um por móvel; index.json é gerado
public/modelos/*.glb       geometria Meshopt com texturas KTX2
public/materiais/*.glb     acabamentos, baixados quando escolhidos
scripts/                   gerador, compressão, conferência e testes
  geometria.mjs            chapas, contornos livres e peças torneadas
  moveis.mjs, marcenaria.mjs   os móveis paramétricos
  colisao.mjs              confere se uma peça atravessa outra ao se mover
src/dominio/               contrato JSON e regras de movimento, sem React
src/estado/                Zustand
src/tres/                  cena 3D, em arquivo separado do catálogo
src/paginas, componentes/  interface
docs/CONVERSAO.md          STEP, IFC e DWG até o GLB, com Blender
docs/NOVO-MOVEL.md         como cadastrar um móvel
```

## Materiais

Madeira, laca, metal, couro e pedra são gerados por `scripts/madeira.mjs`, sem fotos. Cada um tem relevo e brilho variável; a madeira tem também
a cor com anéis, fibras e poros. Uma repetição da madeira cobre 0,6 x 2,4 m. As lacas usam um só arquivo, tingido pelo campo `cor`; os couros também.

## Desempenho

- O catálogo não carrega Three.js. O 3D é baixado ao abrir um móvel (ou ao passar o mouse sobre ele).
- A cena só é redesenhada quando algo se move.
- Se a animação ficar abaixo de 30 quadros por segundo, as sombras saem e a resolução cai para 1x.
- Os decodificadores vêm do próprio site, sem CDN.
