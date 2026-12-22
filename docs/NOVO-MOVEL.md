# Cadastrar um móvel

Nenhum código muda. São dois arquivos:

1. `public/modelos/<id>.glb`, já comprimido (veja [CONVERSAO.md](CONVERSAO.md)).
2. `public/moveis/<id>.json`, conforme abaixo.

Depois rode `npm run catalogo`, que confere tudo e refaz `index.json`. `npm run dev` e `npm run build` já o executam ao
iniciar. Por fim, rode `npm run capas`: a imagem do catálogo é feita a partir do GLB, com o
acabamento padrão. Sem ela, ou se o móvel mudar depois, o catálogo mostra um desenho frontal.

## Exemplo completo

```json
{
  "id": "gaveteiro",
  "nome": "Gaveteiro",
  "categoria": "Cômodas",
  "descricao": "Uma porta e uma gaveta.",
  "modelo": "modelos/gaveteiro.glb",
  "dimensoes": { "largura": 0.5, "altura": 0.7, "profundidade": 0.45 },
  "medidas": [
    { "nome": "Largura", "valor": 500, "unidade": "mm", "origem": "informada" },
    { "nome": "Espessura da chapa", "valor": 18, "unidade": "mm", "origem": "estimativa" }
  ],
  "camera": { "azimute": [-75, 75], "polar": [35, 90] },
  "pecas": [
    {
      "no": "porta_esq",
      "nome": "Porta",
      "movimento": "girar",
      "eixo": [0, 1, 0],
      "limites": { "fechado": 0, "aberto": -105 },
      "duracao": 1.1
    },
    {
      "no": "gaveta_01",
      "nome": "Gaveta",
      "movimento": "deslizar",
      "eixo": [0, 0, 1],
      "limites": { "fechado": 0, "aberto": 0.35 },
      "requer": ["porta_esq"]
    }
  ],
  "titulo_fundo": "Gaveteiro",
  "desmontagem": [
    { "no": "tampo", "desloca": [0, 0.25, 0], "rotulo": "Tampo, 18 mm" }
  ],
  "materiais": [
    {
      "id": "frentes",
      "nome": "Portas e gavetas",
      "alvos": ["mat_frente"],
      "padrao": "original",
      "opcoes": [
        { "id": "original", "nome": "Carvalho", "grupo": "Madeira", "amostra": "#c4a171", "tipo": "original" },
        { "id": "nogueira", "nome": "Nogueira", "grupo": "Madeira", "amostra": "#74503a", "tipo": "glb", "arquivo": "materiais/nogueira.glb" },
        { "id": "branco", "nome": "Branco", "grupo": "Laca", "amostra": "#eeeeea", "tipo": "cor", "cor": "#eeeeea", "rugosidade": 0.55 }
      ]
    }
  ]
}
```

## Campos que merecem atenção

| Campo | Regra |
| --- | --- |
| `id` | Igual ao nome do arquivo; letras minúsculas, números e hífen |
| `dimensoes` | Metros. Se largura ou altura diferirem do GLB em mais de 20 mm, o catálogo recusa |
| `pecas[].no` | Nome exato do nó no GLB, que deve aparecer uma única vez |
| `pecas[].eixo` | Direção local ao nó. Y é para cima, Z é para a frente, X é para a direita de quem olha |
| `pecas[].limites` | **Graus** para `girar`, **metros** para `deslizar` e `percorrer`. O sinal define o sentido |
| `pecas[].duracao` | Segundos, opcional (padrão 1) |
| `pecas[].requer` | Peças que precisam abrir antes, como a porta diante de uma gaveta interna |
| `pecas[].fecha_ao_abrir` | Peças que se fecham quando esta abre, como a outra folha de correr |
| `pecas[].acompanha` | Outros nós movidos pelo mesmo botão, veja abaixo. Opcional |
| `pecas[].intervalo` | Trecho do curso, de 0 a 1, em que o movimento acontece. Opcional |
| `ordem` | Posição no catálogo, do menor para o maior. Sem ela, o móvel vai para o fim |
| `camera.inicio` | Vista ao abrir: `[azimute, polar]` em graus. Opcional |
| `camera.alcance` | Metros que as peças abertas avançam à frente, para a câmera reservar espaço. Opcional |
| `abertas_na_foto` | Peças que aparecem abertas na imagem do catálogo. Opcional |
| `titulo_fundo` | Palavra grande atrás do móvel. Opcional; sem ela, aparece o nome |
| `desmontagem` | Metros que cada nó se afasta em **Desmontar**, no eixo do nó pai. Opcional; sem ela, o botão some |
| `materiais[].alvos` | Nomes dos materiais no GLB |
| `opcoes[].tipo` | `original` mantém o material do GLB; `glb` baixa um acabamento ao ser escolhido; `cor` é uma cor lisa |
| `opcoes[].cor` com `glb` | Tinge o acabamento, para várias cores com um só arquivo |
| `opcoes[].amostra_imagem` | Miniatura `.webp` do botão, opcional |
| `opcoes[].metal`, `rugosidade` | De 0 a 1, opcionais, só para `cor` |

Sentido do giro com `eixo` `[0, 1, 0]`: dobradiça à esquerda de quem olha usa valor **negativo**; à direita, **positivo**.

## Mecanismos

**Vários nós num só comando.** Use `acompanha`, e `intervalo` para pôr as etapas em sequência. Aqui os apoios saem na primeira
metade, e o tampo desce logo depois:

```json
{
  "no": "tampo", "nome": "Tampo", "movimento": "girar", "eixo": [1, 0, 0],
  "limites": { "fechado": 0, "aberto": 130 }, "intervalo": [0.3, 1], "duracao": 1.7,
  "acompanha": [
    { "no": "apoio_esq", "movimento": "deslizar", "eixo": [0, 0, 1], "limites": { "fechado": 0, "aberto": 0.29 }, "intervalo": [0, 0.5] }
  ]
}
```

Para um nó subir **e** girar, ponha um dentro do outro no GLB e mova cada um: o filho acompanha o pai.

**Esteira de ripas.** Use `percorrer`. O nó citado fica vazio, e cada ripa é um filho direto dele, com a origem no centro da ripa
e já na posição fechada. `trajeto` é a linha que elas seguem, em metros, no espaço do nó; `eixo` é aquele em torno do qual viram:

```json
{
  "no": "esteira", "nome": "Esteira", "movimento": "percorrer", "eixo": [0, 1, 0],
  "limites": { "fechado": 0, "aberto": 0.6 },
  "trajeto": [[0, 0, 0.22], [0.7, 0, 0.22], [0.8, 0, 0.12], [0.8, 0, -0.2]]
}
```

`npm run catalogo` recusa o móvel se uma ripa estiver a mais de 3 mm do trajeto ou se ele for curto para o curso. Curvas precisam
de vários pontos: um a cada 5 graus fica suave.

## Acabamento novo

Um acabamento é um GLB com um único material, por exemplo um plano com textura contínua exportado do Blender. Passe por
`npm run otimizar -- entrada.glb public/materiais/<nome>.glb` e cite o arquivo nas `opcoes`.
