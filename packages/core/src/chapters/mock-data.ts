import type { Theme } from "./types";

type StageTemplate = {
  title: string;
  description: string;
  durationMinutes: number;
};

/**
 * Conteúdo hardcoded por tema e faixa etária. Substituído depois pelo Retriever
 * real (RAG com "A Mente Bem Treinada" e outras fontes).
 *
 * Bandas cobertas: 3-4, 4-5, 5-6. Faixas menores/maiores caem em fallback.
 */
type ThemeStages = Record<string, StageTemplate[]>;

export const MOCK_STAGES: Record<Theme, ThemeStages> = {
  portugues: {
    "3-4": [
      {
        title: "Sons que me cercam",
        description:
          "Fechem os olhos por 2 minutos e listem todos os sons que ouviram — pássaro, carro, vento. Desperta a escuta atenta.",
        durationMinutes: 10,
      },
      {
        title: "Meu nome virou desenho",
        description:
          "Escreva o nome da criança em letras grandes numa folha e peça pra ela colorir cada letra de uma cor.",
        durationMinutes: 15,
      },
      {
        title: "Rimas de bolso",
        description:
          "Caçar palavras que rimam enquanto caminham pela casa: pato/gato, caneca/boneca.",
        durationMinutes: 10,
      },
      {
        title: "Alfabeto cantado",
        description:
          "Cantem juntos a música do alfabeto. Apontar cada letra num cartaz ajuda a ligar som com forma.",
        durationMinutes: 10,
      },
      {
        title: "Quem mora aqui?",
        description:
          "Escolham um livro ilustrado e a criança 'lê' pelas figuras, inventando o que acontece.",
        durationMinutes: 15,
      },
      {
        title: "Minha primeira letra",
        description:
          "Identificar e desenhar a letra inicial do próprio nome em vários tamanhos e texturas.",
        durationMinutes: 15,
      },
    ],
    "4-5": [
      {
        title: "O som que começa",
        description:
          "Joguinho oral: o adulto fala uma palavra e a criança adivinha só pelo som inicial — 'p... pato!'.",
        durationMinutes: 10,
      },
      {
        title: "Letras no mundo",
        description:
          "Caça ao tesouro de letras em embalagens, placas, livros. Fotografar ou listar o que achou.",
        durationMinutes: 15,
      },
      {
        title: "Meu nome, minhas letras",
        description:
          "Recortar letras de revistas e montar o próprio nome como colagem.",
        durationMinutes: 20,
      },
      {
        title: "Rimas em jogo",
        description:
          "Bingo caseiro com figuras que rimam. Quem completa a cartela com 3 pares ganha.",
        durationMinutes: 20,
      },
      {
        title: "Mesma letra, sons diferentes",
        description:
          "Mostrar que C de 'casa' e C de 'cebola' soam diferente — brincar descobrindo outras na despensa.",
        durationMinutes: 15,
      },
      {
        title: "Palavras que já conheço",
        description:
          "Escrever em cartões 10 palavras conhecidas (mamãe, pão, água) e virar jogo da memória.",
        durationMinutes: 20,
      },
    ],
    "5-6": [
      {
        title: "Todas as letras, calma",
        description:
          "Cartaz de alfabeto completo. Por 5 dias, uma letra por dia: som, palavra, desenho.",
        durationMinutes: 15,
      },
      {
        title: "Juntando sílabas",
        description:
          "Dois cartões: BA, TO. Juntos formam 'BATO'. Brincar de combinar sílabas CV pra formar palavras.",
        durationMinutes: 20,
      },
      {
        title: "Primeiras palavrinhas",
        description:
          "Ler em voz alta 5 palavras simples (bolo, mala, casa). Celebrar cada acerto sem pressa.",
        durationMinutes: 15,
      },
      {
        title: "Escrevendo meu nome",
        description:
          "Praticar escrita do nome em 3 suportes diferentes: papel, areia, giz no chão.",
        durationMinutes: 20,
      },
      {
        title: "Lendo rótulos",
        description:
          "No mercado ou na cozinha, tentar ler embalagens. Arroz, leite, achocolatado — palavras do dia a dia.",
        durationMinutes: 15,
      },
      {
        title: "A primeira frase",
        description:
          "Montar uma frase curta juntos: 'O gato é lindo'. Escrever e ilustrar.",
        durationMinutes: 20,
      },
      {
        title: "Meu livrinho",
        description:
          "Dobrar folhas formando um livreto de 4 páginas. A criança escreve 1 palavra por página e ilustra.",
        durationMinutes: 30,
      },
    ],
  },
  matematica: {
    "3-4": [
      {
        title: "Contando dedos",
        description:
          "Contar dedos da mão, dedos do pé, botões da camisa. O corpo como primeira régua.",
        durationMinutes: 10,
      },
      {
        title: "Um, dois, três... brincando",
        description:
          "Esconder 3 objetos e a criança acha. Contar juntos conforme encontra.",
        durationMinutes: 15,
      },
      {
        title: "Maior, menor, igual",
        description:
          "Comparar 3 objetos da casa: qual o maior? e o menor? Enfileirar do menor para o maior.",
        durationMinutes: 15,
      },
      {
        title: "Formas no prato",
        description:
          "Identificar círculo (moeda), quadrado (azulejo), triângulo (fatia). Caçar formas na cozinha.",
        durationMinutes: 15,
      },
      {
        title: "Separar por cor",
        description:
          "Legos, botões ou tampinhas: separar em grupos por cor. Contar quantos em cada grupo.",
        durationMinutes: 15,
      },
      {
        title: "Rotina contada",
        description:
          "Narrar o dia com números: 2 escovadas, 3 mordidas do pão, 4 passos até a porta.",
        durationMinutes: 10,
      },
    ],
    "4-5": [
      {
        title: "Até 10 com confiança",
        description:
          "Contar 10 objetos do dia a dia, depois ao contrário: 10, 9, 8... Preparar pra ideia de subtração.",
        durationMinutes: 15,
      },
      {
        title: "Quantos sem contar",
        description:
          "Mostrar dedos rapidamente e a criança fala quantos sem contar (subitização). Começa com 1-3, avança.",
        durationMinutes: 10,
      },
      {
        title: "Formas em tudo",
        description:
          "Passeio de 15 minutos caçando 5 formas diferentes no ambiente. Desenhar o que encontrou.",
        durationMinutes: 20,
      },
      {
        title: "Organizando por tamanho",
        description:
          "Enfileirar 5 brinquedos do menor pro maior. Depois misturar e fazer de novo, ao contrário.",
        durationMinutes: 15,
      },
      {
        title: "Mais um, menos um",
        description:
          "Com 5 uvas no prato: 'se eu comer uma, quantas sobram?'. Matemática com coisas reais.",
        durationMinutes: 15,
      },
      {
        title: "Medindo com o corpo",
        description:
          "Medir a mesa em palmos, o sofá em passos. Comparar quantos de cada.",
        durationMinutes: 20,
      },
    ],
    "5-6": [
      {
        title: "Números até 20",
        description:
          "Cartaz dos números de 1 a 20. Apontar e dizer em ordem, depois ao contrário.",
        durationMinutes: 15,
      },
      {
        title: "Somando com objetos",
        description:
          "2 maçãs + 3 maçãs = 5. Fazer contas de 1 dígito usando coisas de verdade.",
        durationMinutes: 20,
      },
      {
        title: "Tirando para ver o que sobra",
        description:
          "Começar com 7, tirar 2 — contar o que resta. Entender subtração na prática.",
        durationMinutes: 20,
      },
      {
        title: "Padrões que se repetem",
        description:
          "Sequência com objetos: vermelho-azul-vermelho-azul. A criança continua o padrão.",
        durationMinutes: 15,
      },
      {
        title: "Medindo a casa",
        description:
          "Régua ou fita métrica: medir 5 objetos e registrar. Comparar depois qual o mais longo.",
        durationMinutes: 25,
      },
      {
        title: "Dividindo igualmente",
        description:
          "6 biscoitos entre 3 pessoas — quantos pra cada? Introdução concreta à divisão.",
        durationMinutes: 15,
      },
      {
        title: "Calendário do mês",
        description:
          "Imprimir ou desenhar calendário. Marcar dias da semana, contar quantos dias faltam pro fim de semana.",
        durationMinutes: 20,
      },
    ],
  },
  mundo: {
    "3-4": [
      {
        title: "Animais que conheço",
        description:
          "Listar e imitar 5 animais. Falar onde cada um mora (fazenda, floresta, casa).",
        durationMinutes: 15,
      },
      {
        title: "Dia e noite",
        description:
          "Desenhar duas cenas: o que acontece de dia e o que acontece de noite. Falar sobre o sol e a lua.",
        durationMinutes: 20,
      },
      {
        title: "Quente e frio",
        description:
          "Tocar em coisas quentes e frias na casa (com cuidado) e classificar.",
        durationMinutes: 15,
      },
      {
        title: "Do que a planta precisa",
        description:
          "Plantar feijão no algodão. Observar por 1 semana. Desenhar a mudança a cada 2 dias.",
        durationMinutes: 15,
      },
      {
        title: "Cores da natureza",
        description:
          "Passeio curto coletando folhas e pétalas. Classificar por cor quando voltar.",
        durationMinutes: 20,
      },
      {
        title: "Sons dos bichos",
        description:
          "Vídeo ou áudio de 5 animais. Adivinhar qual é só pelo som. Imitar depois.",
        durationMinutes: 15,
      },
    ],
    "4-5": [
      {
        title: "Onde os bichos moram",
        description:
          "Cada animal com seu habitat: peixe no mar, pássaro no ninho, urso na caverna. Montar cards.",
        durationMinutes: 20,
      },
      {
        title: "As estações",
        description:
          "Conversar sobre as 4 estações e o que muda. Desenhar a árvore em cada uma.",
        durationMinutes: 20,
      },
      {
        title: "Água, terra e ar",
        description:
          "Classificar animais por onde vivem. Alguns moram em mais de um — por quê?",
        durationMinutes: 15,
      },
      {
        title: "Plantando juntos",
        description:
          "Plantar hortelã, manjericão ou tomate num potinho. Regar todo dia e medir crescimento.",
        durationMinutes: 20,
      },
      {
        title: "Mapa da minha rua",
        description:
          "Desenhar um mapa simples da rua: casa, árvore, padaria, escola.",
        durationMinutes: 25,
      },
      {
        title: "O que o sol faz",
        description:
          "Observar sombra em 3 momentos do dia (manhã, meio-dia, tarde). Marcar no chão.",
        durationMinutes: 15,
      },
    ],
    "5-6": [
      {
        title: "Mapa do mundo em brincadeira",
        description:
          "Globo ou mapa grande. Achar onde mora, onde fica o mar, qual continente é esse?",
        durationMinutes: 20,
      },
      {
        title: "Ciclo da água",
        description:
          "Explicar e desenhar: evapora, forma nuvem, chove, volta pro rio. Experimento com potinho no sol.",
        durationMinutes: 25,
      },
      {
        title: "Corpo humano em desenho",
        description:
          "Contornar o corpo da criança numa folha grande. Nomear partes: coração, pulmão, cérebro.",
        durationMinutes: 25,
      },
      {
        title: "Por que chove",
        description:
          "Ver nuvens pela janela, falar sobre tipos. Conversar sobre por que chove mais em algumas estações.",
        durationMinutes: 15,
      },
      {
        title: "Animais e seus filhotes",
        description:
          "Pareamento: qual filhote é de qual animal? Discutir mamíferos, aves, peixes.",
        durationMinutes: 20,
      },
      {
        title: "A Lua e o Sol",
        description:
          "Observar a lua por 3 noites diferentes. Desenhar o formato. Descobrir fases.",
        durationMinutes: 15,
      },
      {
        title: "De onde vem a comida",
        description:
          "Rastrear 3 alimentos do prato até a origem: o leite veio da vaca, o pão do trigo.",
        durationMinutes: 25,
      },
    ],
  },
  arte: {
    "3-4": [
      {
        title: "Cores primárias",
        description:
          "Brincar com 3 potinhos de tinta (vermelho, azul, amarelo). Pintar só com elas, sem misturar ainda.",
        durationMinutes: 20,
      },
      {
        title: "Riscar e contar",
        description:
          "Desenho livre em folha grande. Depois, a criança conta a história do desenho.",
        durationMinutes: 20,
      },
      {
        title: "Música com ritmo",
        description:
          "Fazer instrumentos com panela, colher, lata. Bater no ritmo de uma música favorita.",
        durationMinutes: 15,
      },
      {
        title: "Colagem do que tem",
        description:
          "Recortar papel, tecido, barbante. Montar uma colagem livre. Nomear o que virou.",
        durationMinutes: 25,
      },
      {
        title: "Desenho do dia",
        description:
          "Uma página por dia, 5 dias. No fim, virar um livrinho de desenhos da semana.",
        durationMinutes: 15,
      },
      {
        title: "Inventei essa história",
        description:
          "A criança inventa uma história com 3 personagens. O adulto escreve enquanto ela conta.",
        durationMinutes: 20,
      },
    ],
    "4-5": [
      {
        title: "Misturando cores",
        description:
          "Agora sim: azul + amarelo = verde. Descobrir cores secundárias com tinta guache.",
        durationMinutes: 25,
      },
      {
        title: "Retrato da família",
        description:
          "Desenhar cada pessoa da casa. Reparar tamanho, cor de cabelo, detalhes.",
        durationMinutes: 25,
      },
      {
        title: "Dança com letra",
        description:
          "Escolher uma música com letra clara. Dançar inventando um gesto pra cada palavra-chave.",
        durationMinutes: 15,
      },
      {
        title: "Teatro de sofá",
        description:
          "Encenar uma história conhecida (Chapeuzinho, por exemplo) com fantoches ou bichos de pelúcia.",
        durationMinutes: 25,
      },
      {
        title: "Colagem temática",
        description:
          "Tema do dia: 'comida', 'animais', 'céu'. Recortar de revistas tudo que cabe no tema.",
        durationMinutes: 25,
      },
      {
        title: "Recontando histórias",
        description:
          "Escolher um livro favorito. Fechar e recontar com as próprias palavras, na ordem.",
        durationMinutes: 15,
      },
    ],
    "5-6": [
      {
        title: "Pincéis e tintas",
        description:
          "Apresentar diferentes pincéis. Pintar o mesmo objeto com 3 pincéis — ver o que muda.",
        durationMinutes: 30,
      },
      {
        title: "Autorretrato detalhado",
        description:
          "Diante do espelho, desenhar a si mesmo. Reparar em sobrancelhas, boca, orelhas.",
        durationMinutes: 30,
      },
      {
        title: "Compositor do dia",
        description:
          "Criar uma música curtinha de 4 versos sobre algo que aconteceu hoje. Cantar juntos.",
        durationMinutes: 20,
      },
      {
        title: "Quadrinhos em casa",
        description:
          "Dobrar folha em 4 quadros. Contar uma história curta em 4 cenas, com balões de fala.",
        durationMinutes: 30,
      },
      {
        title: "Dramatização com figurino",
        description:
          "Montar figurino com lençóis e objetos da casa. Encenar 5 minutos de uma história inventada.",
        durationMinutes: 30,
      },
      {
        title: "Meu primeiro zine",
        description:
          "Mini-revista de 8 páginas com desenhos, listas, uma piada. Grampear e 'publicar' na geladeira.",
        durationMinutes: 40,
      },
      {
        title: "Museu em casa",
        description:
          "Expor todas as obras da semana num cantinho. Fazer plaquinhas com nome e data. Visita guiada.",
        durationMinutes: 20,
      },
    ],
  },
};

export function stagesFor(theme: Theme, bandId: string): StageTemplate[] {
  const themeStages = MOCK_STAGES[theme];
  if (themeStages[bandId]) return themeStages[bandId];
  if (bandId === "0-2" || bandId === "2-3") return themeStages["3-4"];
  if (bandId === "6+") return themeStages["5-6"];
  return themeStages["3-4"];
}
