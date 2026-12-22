# Converter STEP, IFC e DWG para o GLB do site

O navegador só recebe GLB. A conversão acontece antes, no computador de quem cadastra o móvel:

```
STEP / IFC / DWG  ->  malha  ->  Blender (escala, nós, pivôs, materiais)  ->  GLB bruto  ->  npm run otimizar  ->  site
```

Trabalhe numa pasta fora de `public/`. Nela entram só os arquivos finais.

> Estas etapas não foram executadas neste projeto, porque nenhum arquivo STEP, IFC ou DWG foi fornecido e o Blender
> não estava instalado. Os nomes de menu podem variar um pouco entre versões. A etapa 3 (`npm run otimizar`) é testada.

## 1. Do CAD para a malha

### STEP (.step, .stp)

STEP descreve superfícies matemáticas; é preciso triangular. No **FreeCAD** (gratuito):

1. *Arquivo > Abrir* e escolha o STEP. Confira na árvore se cada chapa ou conjunto é um objeto separado.
2. Renomeie os objetos já aqui (`porta_esq`, `gaveta_01`). É mais fácil do que depois.
3. Na bancada *Mesh*, use *Malhas > Criar malha a partir de forma*. Para móveis, use desvio de superfície de **0,2 mm** e
   desvio angular de **15 graus**. Valores menores multiplicam os triângulos sem ganho visível.
4. Exporte cada malha em **OBJ** ou exporte o conjunto em **glTF** (*Arquivo > Exportar*), que mantém nomes e hierarquia.

### IFC (.ifc)

- **No Blender**: instale a extensão **Bonsai** (antes chamada BlenderBIM) e abra o IFC por *File > Open IFC Project*.
- **Por comando**: o **IfcConvert**, do IfcOpenShell, gera GLB direto:

```powershell
IfcConvert movel.ifc movel-bruto.glb --use-element-names
```

IFC costuma trazer o prédio junto. Apague o que não for o móvel. É comum a porta e o puxador virem unidos à estrutura;
nesse caso, separe no Blender (etapa 2.3).

### DWG (.dwg)

O DWG precisa conter **sólidos 3D**. Uma planta 2D não tem volume para converter: use-a só como medida e modele o móvel.

- **Com AutoCAD**: `EXPORT` para STEP ou FBX, e siga daqui.
- **Sem AutoCAD**: converta DWG para DXF com o **ODA File Converter** e abra o DXF no FreeCAD. Sólidos ACIS embutidos podem
  não abrir. Se isso acontecer, peça STEP a quem fez o arquivo.

## 2. Ajuste no Blender

### 2.1 Escala e orientação

1. *Scene Properties > Units*: *Metric*, *Unit Scale* 1, comprimento em metros.
2. Importe e meça (tecla `N`, campo *Dimensions*). Um guarda-roupa de 2100 mm deve mostrar **2,1 m**.
   Se mostrar 2100 m, escale por 0,001 (`S`, `0.001`, `Enter`).
3. A frente do móvel aponta para **-Y** no Blender. O exportador a transforma em +Z, que é a frente no site.
4. Centralize em X e Y e apoie a base em Z = 0.
5. Selecione tudo e use `Ctrl+A > All Transforms`. Faça isso **antes** de definir os pivôs, pois a operação os zera.

### 2.2 Limpeza

- *Edit Mode > M > By Distance* com 0,0001 m remove vértices duplicados.
- *Mesh > Normals > Recalculate Outside* (`Shift+N`) corrige faces invertidas.
- Apague parafusos, cavilhas, furações e ferragens que não aparecem.
- Modificador *Bevel* de 0,8 mm e 1 segmento nas quinas visíveis: é o que faz a chapa parecer real na luz.
- Meta por móvel: até **60 mil triângulos** e até **50 objetos**. Reduza com *Decimate > Planar*.

### 2.3 Um nó por peça móvel

- A porta e o puxador dela formam **um** objeto: selecione ambos e `Ctrl+J`.
- Se a porta veio colada à estrutura: *Edit Mode*, cursor sobre a porta, `L`, depois `P > Selection`.
- Junte o que é fixo em poucos objetos, como `tampo`, `lateral_esq` e `fundo`. Separados, eles permitem o botão **Desmontar**.
- Dê nomes simples, sem acento, espaço ou ponto: `porta_esq`, `porta_dir`, `gaveta_01`. O Blender cria `porta.001` ao duplicar;
  renomeie. O nome do **objeto** é o que vale, não o da malha.

### 2.4 Pivô no eixo real

O pivô é a origem do objeto (o ponto laranja). Para cada peça:

| Peça | Onde fica a origem |
| --- | --- |
| Porta de abrir | Na aresta vertical das dobradiças: quina externa, na face de trás da porta |
| Porta basculante | Na aresta horizontal das dobradiças |
| Gaveta | Na linha das corrediças, no centro da largura |
| Porta de correr | Sobre o trilho, no centro da folha |

1. *Edit Mode*: selecione a aresta ou os vértices do eixo.
2. `Shift+S > Cursor to Selected`.
3. *Object Mode*: *Object > Set Origin > Origin to 3D Cursor*.
4. **Teste**: `R`, `Z`, `90` numa porta. Ela deve girar pela dobradiça. Desfaça com `Ctrl+Z`.

A dobradiça de caneco real descreve uma curva pequena, não um giro puro. O eixo fixo na quina é uma aproximação, com
diferença de poucos milímetros.

### 2.5 Materiais e UV

- Crie um material por grupo que o cliente pode trocar: `mat_corpo`, `mat_frente`, `mat_metal`. Esses nomes vão no JSON.
- Use só *Principled BSDF* com *Base Color*, *Roughness*, *Metallic* e *Normal*. Outros nós não são exportados.
- *UV > Cube Project* com *Cube Size* 1, depois gire as ilhas para o veio correr na **vertical** do UV. As texturas de
  acabamento do projeto cobrem 0,6 m na largura e 2,4 m no sentido do veio: depois da projeção, escale as ilhas para 1,667 na horizontal e 0,417 na
  vertical.
- Todos os acabamentos usam o mesmo UV. Sem UV, a madeira aparece como cor lisa ou esticada.

### 2.6 Exportar

*File > Export > glTF 2.0*:

- *Format*: **glTF Binary (.glb)**
- *Transform*: **+Y Up** ligado
- *Mesh*: *Apply Modifiers*, *UVs* e *Normals* ligados
- *Material > Images*: **Automatic** (PNG ou JPEG; a conversão para KTX2 vem depois)
- *Compression* e *Animation*: **desligados**

## 3. Comprimir

```powershell
npm run otimizar -- C:\trabalho\gaveteiro-bruto.glb public/modelos/gaveteiro.glb
```

O comando aplica Meshopt e KTX2, limita as texturas a 1024 px (um terceiro argumento aceita 256, 512, 1024 ou 2048) e lista
os nós e materiais encontrados. Copie esses nomes para o JSON.

**Não use `gltf-transform optimize` direto.** A quantização dele altera a posição e a escala dos nós e tira os pivôs do lugar.
O script do projeto move cada malha para um nó filho antes de comprimir, e assim preserva os pivôs.

O site também lê GLB com Draco, desde que as texturas estejam em KTX2.

## 4. Cadastrar e conferir

Siga [NOVO-MOVEL.md](NOVO-MOVEL.md). `npm run catalogo` confere escala, nomes, compressão e texturas, e aponta o que corrigir.

## Problemas comuns

| Sintoma | Causa provável |
| --- | --- |
| Móvel gigante ou invisível | Milímetros lidos como metros. Refaça 2.1 |
| Porta gira pelo meio | Origem não foi para a dobradiça, ou *All Transforms* foi aplicado depois. Refaça 2.4 |
| Porta abre para dentro | Troque o sinal de `limites.aberto` no JSON |
| Gaveta desliza na direção errada | O eixo do JSON é local ao nó. Aplique a rotação do objeto no Blender |
| Faces pretas ou vazadas | Normais invertidas. `Shift+N` |
| Veio atravessado | Gire a ilha de UV em 90 graus |
