import { ageInMonths } from "./onboarding";

export type AgeBand = {
  id: string;
  label: string;
  range: string;
  description: string;
  milestones: { area: string; items: string[] }[];
};

export const AGE_BANDS: AgeBand[] = [
  {
    id: "0-2",
    label: "Antes dos 2 anos",
    range: "0 a 24 meses",
    description:
      "Mundo sensorial e afetivo. O foco é presença, nomear as coisas do cotidiano e criar memória com histórias curtas.",
    milestones: [
      {
        area: "Linguagem",
        items: [
          "Apontar e nomear partes do corpo",
          "Imitar sons e gestos simples",
          "Falar as primeiras palavras soltas",
        ],
      },
      {
        area: "Atenção e brincadeira",
        items: [
          "Folhear livros grossos com ajuda",
          "Brincar de esconder-e-achar",
          "Reconhecer rostos e vozes familiares",
        ],
      },
    ],
  },
  {
    id: "2-3",
    label: "2 a 3 anos",
    range: "24 a 36 meses",
    description:
      "Explosão de linguagem e imaginação. Ainda não é idade de cobrar leitura — e sim de plantar vocabulário, ritmo e prazer pelos livros.",
    milestones: [
      {
        area: "Linguagem",
        items: [
          "Dizer o próprio nome",
          "Formar frases de 2 a 3 palavras",
          "Acompanhar histórias curtas (3 a 5 minutos)",
        ],
      },
      {
        area: "Cognição e motor",
        items: [
          "Reconhecer cores primárias",
          "Empilhar e encaixar objetos",
          "Segurar lápis grosso em punho fechado",
        ],
      },
    ],
  },
  {
    id: "3-4",
    label: "3 a 4 anos",
    range: "36 a 48 meses",
    description:
      "Começo do contato com letras e números, sem pressa. O importante é associar símbolos a coisas do dia a dia de forma lúdica.",
    milestones: [
      {
        area: "Linguagem e leitura",
        items: [
          "Reconhecer o próprio nome escrito",
          "Cantar o alfabeto",
          "Ouvir histórias de 5 a 10 minutos",
        ],
      },
      {
        area: "Números e formas",
        items: [
          "Contar até 10 oralmente",
          "Reconhecer círculo, quadrado e triângulo",
          "Comparar tamanhos (maior, menor, igual)",
        ],
      },
      {
        area: "Motor e expressão",
        items: [
          "Rabiscar com intenção e nomear o desenho",
          "Cortar com tesoura sem ponta",
        ],
      },
    ],
  },
  {
    id: "4-5",
    label: "4 a 5 anos",
    range: "48 a 60 meses",
    description:
      "Porta de entrada da pré-alfabetização. Aqui entra a consciência fonológica — ouvir que 'pato' começa igual a 'panela' é mais importante que decorar letras.",
    milestones: [
      {
        area: "Linguagem e leitura",
        items: [
          "Reconhecer a maioria das letras maiúsculas",
          "Associar sons iniciais a palavras (p-pato, b-bola)",
          "Recontar uma história com começo, meio e fim",
        ],
      },
      {
        area: "Números e lógica",
        items: [
          "Contar objetos até 20",
          "Identificar quantidades até 5 sem contar",
          "Ordenar por tamanho ou cor",
        ],
      },
      {
        area: "Motor fino",
        items: [
          "Segurar o lápis com pinça (três dedos)",
          "Escrever o próprio nome",
          "Copiar formas simples",
        ],
      },
    ],
  },
  {
    id: "5-6",
    label: "5 a 6 anos",
    range: "60 a 72 meses",
    description:
      "Alfabetização em construção. Muitas crianças já leem sílabas simples, mas o ritmo é individual — fluência vem com prazer, não com pressão.",
    milestones: [
      {
        area: "Linguagem e leitura",
        items: [
          "Reconhecer todas as letras e seus sons",
          "Ler sílabas simples (CV) e palavras curtas",
          "Escrever o próprio nome e palavras familiares",
        ],
      },
      {
        area: "Números e lógica",
        items: [
          "Contar até 100 oralmente",
          "Somar e subtrair com objetos até 10",
          "Reconhecer padrões simples (AABB, ABAB)",
        ],
      },
      {
        area: "Autonomia",
        items: [
          "Sequenciar uma história com figuras",
          "Pintar respeitando contornos",
          "Seguir instruções de 2 a 3 passos",
        ],
      },
    ],
  },
  {
    id: "6+",
    label: "6 anos ou mais",
    range: "72 meses em diante",
    description:
      "Leitura virando ferramenta. O foco sai de decifrar letras e passa a ser compreender o que se leu.",
    milestones: [
      {
        area: "Linguagem e leitura",
        items: [
          "Ler textos curtos com fluência crescente",
          "Responder perguntas sobre uma história",
          "Escrever frases e listas simples",
        ],
      },
      {
        area: "Números",
        items: [
          "Somar e subtrair até 20 de cabeça",
          "Reconhecer números até 100",
          "Resolver problemas simples com objetos",
        ],
      },
    ],
  },
];

export function bandForAge(birthDate: string): AgeBand {
  const months = ageInMonths(birthDate);
  if (months < 24) return AGE_BANDS[0];
  if (months < 36) return AGE_BANDS[1];
  if (months < 48) return AGE_BANDS[2];
  if (months < 60) return AGE_BANDS[3];
  if (months < 72) return AGE_BANDS[4];
  return AGE_BANDS[5];
}

export const LEVEL_LABELS: Record<string, string> = {
  explorando: "Explorando",
  nome: "Reconhece o próprio nome escrito",
  letras: "Reconhece algumas letras",
  palavras: "Já lê palavras simples",
  "prefiro-nao-dizer": "Nível não informado",
};

export function levelLabel(id: string): string {
  return LEVEL_LABELS[id] ?? "Nível não informado";
}
