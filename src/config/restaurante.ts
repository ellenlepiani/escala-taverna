// Regras da casa da Taverna Medieval.
// Este arquivo vale mais que qualquer padrão do sistema: para mudar uma regra
// de folga ou uma posição, mude aqui. Os nomes precisam ser iguais aos da tela Equipe.
//
// Dias da semana: 0 = domingo, 1 = segunda, 2 = terça, 3 = quarta,
// 4 = quinta, 5 = sexta, 6 = sábado.

export type Setor = "Salão" | "Bar" | "Cozinha";
// Setores da escala de revezamento (folgas, mapa de posições, escala da semana).
export const SETORES: Setor[] = ["Salão", "Bar", "Cozinha"];
// Todos os setores da empresa. O ADM (administrativo e jovens aprendizes) trabalha
// de segunda a sexta em horário comercial: entra no controle de férias e ausências,
// mas não na escala de folgas.
export const SETORES_TODOS = ["Salão", "Bar", "Cozinha", "ADM"] as const;
export const naEscalaDeRevezamento = (setor: string | null | undefined) => SETORES.includes(setor as Setor);
/** "no Salão", "no Bar", "na Cozinha" */
export const noSetor = (s: string) => (s === "Cozinha" ? "na Cozinha" : `no ${s}`);

export const CARGOS_POR_SETOR: Record<string, string[]> = {
  Salão: ["Recepcionista", "Atendente", "Líder de praça", "Atendente e recepcionista", "Maitre", "Caixa", "Gerente"],
  Bar: ["Chefe de bar", "Líder de bar", "Barman"],
  Cozinha: ["Chefe de cozinha", "Subchefe", "Cozinheiro líder", "Cozinheiro", "Cozinheira", "Auxiliar de cozinha"],
  ADM: [
    "Gerente Administrativo",
    "Coordenadora de RH",
    "Analista Administrativo",
    "Assistente Administrativa",
    "Estoquista",
    "Compradora",
    "Jovem Aprendiz",
  ],
};

const TER_A_DOM = [2, 3, 4, 5, 6, 0];
const SEX_A_DOM = [5, 6, 0];
const SAB_E_DOM = [6, 0];
const TER_A_QUI = [2, 3, 4];

type GrupoDeFolga = {
  // Pessoas pelo nome ou todas as pessoas de um cargo.
  nomes?: string[];
  cargo?: string;
  motivo: string;
};

export const regrasDeFolga = {
  // Segunda: casa fechada, folga fixa de todos. Fora ela, 1 folga por semana (escala 5x2).
  diaFechado: 1,

  // A escala 5x2 (2ª folga na semana) é obrigatória a partir desta data (EC 141/2026).
  // Antes dela, a semana pode ter só a segunda (6x1 ainda era permitida).
  escala5x2APartirDe: "2026-12-16",

  // Fechamento de fim de ano (todo ano): a casa não abre nestes dias ("MM-DD").
  // Na semana em que caem, o dia fechado é a folga da semana (não há outra folga de terça
  // a sábado). A folga de domingo continua seguindo a regra dos domingos.
  fechamentoAnual: {
    datas: ["12-24", "12-25", "12-31", "01-01"],
    nomes: {
      "12-24": "Véspera de Natal",
      "12-25": "Natal",
      "12-31": "Véspera de Ano Novo",
      "01-01": "Ano Novo",
    } as Record<string, string>,
  },

  // Custo de folgar em cada dia: quanto menor, mais indicado (menos movimento).
  // Ordem da casa: quarta, terça, quinta, feriado, sexta, domingo e, por último, sábado.
  custoDoDia: { 3: 0, 2: 1, 4: 2, 5: 4, 0: 5, 6: 6 } as Record<number, number>,
  // Feriado: todos trabalham e recebem em dobro, então se evita folga no feriado.
  // Num feriado de terça a quinta, o custo sobe para este; num feriado de sexta a
  // domingo, vale o custo do próprio dia (que já é maior).
  custoFeriado: 3,

  // "Dobradinha" para os homens: pelo menos 1 folga na terça por mês (segunda + terça
  // seguidas), se der. Equilibra com as mulheres, que folgam um domingo a mais
  // (domingo + segunda seguidos).
  dobradinhaHomens: { dia: 2, porMes: 1 },

  // Domingos (lei: CLT art. 386, Lei 10.101/2000 art. 6º e Portaria MTE 2.041/2026).
  // Valem em sequência, emendando um mês no outro:
  // - homens: no máximo 2 domingos trabalhados seguidos (folga pelo menos a cada 3 semanas);
  // - mulheres: domingo sim, domingo não (trabalhou um, folga o seguinte; folgou, trabalha o seguinte).
  // Domingo de férias, licença ou ausência conta como descanso e zera a sequência
  // (na volta de férias: homem folga no 3º domingo, mulher no 2º).
  domingos: {
    valemAPartirDe: "2026-12-28", // escala de janeiro/2027 (dezembro seguiu a planilha do evento)
    historicoDesde: "2026-11-30", // antes disso o sistema não tem registro de folgas
    homensMaxTrabalhadosSeguidos: 2,
    mulheresDomingoSimDomingoNao: true,
  },

  // Ninguém destes grupos pode folgar no mesmo dia que outro do mesmo grupo.
  naoFolgamNoMesmoDia: [
    {
      nomes: ["Douglas David", "Marcelo Silva", "Jhonatan Costa"],
      motivo: "Os mais experientes do bar (inclui Douglas e Marcelo no domingo)",
    },
    { cargo: "Recepcionista", motivo: "As recepcionistas não folgam juntas" },
    {
      nomes: ["Geovane", "Fabíola Alves", "André Cristovam"],
      motivo: "Gerente, caixa e maitre não folgam juntos",
    },
    {
      // Quando o chefe de cozinha for contratado, coloque o nome dele nesta lista.
      nomes: ["André Cristovam", "Douglas David", "Geovane"],
      motivo: "Maitre, chefe de cozinha, chefe de bar e gerente não folgam juntos",
    },
    { nomes: ["Juliana de Sousa", "Ana Claudia"], motivo: "A Juliana nunca folga junto com a Dona Claudia" },
    { nomes: ["Douglas Martins", "Ana Claudia"], motivo: "Douglas Martins não folga junto com a Ana Claudia" },
    { nomes: ["Douglas Martins", "Victor Alexandre"], motivo: "Douglas Martins não folga junto com o Victor" },
    { nomes: ["Douglas Martins", "Roselia Araujo"], motivo: "Douglas Martins não folga junto com a Rosélia" },
    { nomes: ["Allan Castro", "Victor Alexandre"], motivo: "Allan não folga junto com o Victor" },
    { nomes: ["Beatriz dos Santos", "Camilla Tavares"], motivo: "Beatriz não folga junto com a Camilla" },
  ] as GrupoDeFolga[],

  // Ninguém destes grupos folga no mesmo domingo.
  naoFolgamNoMesmoDomingo: [
    {
      nomes: ["Douglas Martins", "Allan Castro", "Alex Alves", "Victor Alexandre"],
      motivo: "Quem pega chapa (Douglas, Allan, Alex e Victor) não folga no mesmo domingo",
    },
  ] as GrupoDeFolga[],

  // No máximo N pessoas do grupo de folga no mesmo dia (terça a sábado).
  limiteNoMesmoDia: [
    {
      nomes: ["Douglas Martins", "Allan Castro", "Alex Alves", "Victor Alexandre"],
      maximo: 2,
      motivo: "Na folga da semana, no máximo 2 dos que pegam chapa no mesmo dia",
    },
  ] as (GrupoDeFolga & { maximo: number })[],

  // Ninguém destes grupos folga no mesmo fim de semana (sexta a domingo da mesma semana).
  // (A regra antiga dos chapas foi trocada pelas duas regras acima.)
  naoFolgamNoMesmoFimDeSemana: [] as GrupoDeFolga[],
  diasDoFimDeSemana: [5, 6, 0],

  // Dias em que a pessoa nunca folga.
  diasProibidos: [
    { nome: "Marcelo Silva", dias: [2, 3], motivo: "Marcelo Silva (líder de bar) faz a produção na terça e na quarta" },
  ],

  // Dia preferido para a folga da semana (além do domingo do mês).
  diasPreferidos: [
    { nome: "Douglas Martins", dias: [5], motivo: "Douglas Martins folga preferencialmente na sexta" },
  ],

  // Terça de preferência para os homens: as mulheres só folgam na terça se não houver outro dia bom.
  tercaParaHomens: true,

  // Dias que a pessoa deve evitar, se der (o domingo do mês continua garantido).
  diasEvitar: [
    {
      nomes: ["Douglas David", "Marcelo Silva", "Jhonatan Costa"],
      dias: [5, 6],
      motivo: "Os mais experientes do bar evitam folgar na sexta e no sábado",
    },
  ],

  // Exceções combinadas (ex.: um evento). Só valem nas datas indicadas e só para
  // essas pessoas: a tela mostra "exceção combinada" em vez de erro. Fora dessas
  // datas, todas as regras acima continuam valendo normalmente.
  excecoes: [
    {
      datas: ["2026-12-13"],
      nomes: ["André Cristovam", "Fabíola Alves", "Douglas David"],
      motivo: "evento de dezembro (André folga junto com Fabíola e Douglas David)",
    },
    {
      datas: ["2026-12-13"],
      nomes: ["Allan Castro", "Victor Alexandre"],
      motivo: "evento de dezembro (Allan e Victor folgam juntos; Douglas Martins e Alex cobrem a chapa)",
    },
    {
      datas: ["2026-12-27"],
      nomes: ["Geovane", "Fabíola Alves"],
      motivo: "evento de dezembro (Geovane folga no dia 27, junto com a Fabíola)",
    },
  ] as { datas: string[]; nomes: string[]; motivo: string }[],
};

// ---------------------------------------------------------------------------
// Posições de cada setor, na ordem de preenchimento: as primeiras recebem
// funcionários antes; as que sobram ficam com Extra.
// ---------------------------------------------------------------------------
export type Posicao = {
  setor: Setor;
  nome: string;
  dias: number[];
  // Salão e Bar: cargos que podem ocupar, em ordem de preferência.
  cargos?: string[];
  // Cozinha: função da posição (casa com as habilidades de cada pessoa).
  funcao?: string;
  cozinha?: "Térreo" | "Superior";
  // Se faltar gente para preencher, quem mais pode cobrir (cargos, ou "*" para qualquer um).
  reserva?: string[];
  // Dias em que a posição pode ficar fechada em vez de chamar Extra.
  podeFecharEm?: number[];
};

// "Atendente e recepcionista" = função mista: cobre atendimento e recepção.
// "Atendente líder" é o nome antigo de "Líder de praça" (fica para não quebrar nada).
const ATENDIMENTO = ["Atendente", "Líder de praça", "Atendente líder", "Atendente e recepcionista"];
const RECEPCAO = ["Recepcionista", "Atendente e recepcionista"];
const BARMAN = ["Barman", "Chefe de bar", "Líder de bar"];

export const posicoes: Posicao[] = [
  // ----- Salão -----
  { setor: "Salão", nome: "Caixa", dias: TER_A_DOM, cargos: ["Caixa", "Maitre"] },
  { setor: "Salão", nome: "Maitre", dias: SEX_A_DOM, cargos: ["Maitre", "Gerente"] },
  { setor: "Salão", nome: "Recepção - A", dias: TER_A_DOM, cargos: RECEPCAO },
  { setor: "Salão", nome: "Recepção - B", dias: TER_A_DOM, cargos: RECEPCAO },
  { setor: "Salão", nome: "Recepção - C", dias: SEX_A_DOM, cargos: RECEPCAO },
  { setor: "Salão", nome: "Praça 20", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Praça 30 e 40 - A", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Praça 50 - A", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Boqueta Térreo - A", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Boqueta Térreo - B", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Masmorra - A", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Masmorra - B", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Masmorra - C", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Mercado - A", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Bruxa", dias: TER_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Praça 30 e 40 - B", dias: SEX_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Praça 50 - B", dias: SEX_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Mercado - B", dias: SEX_A_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Praça 10", dias: SAB_E_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Boqueta Bebida", dias: SAB_E_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Masmorra - D", dias: SAB_E_DOM, cargos: ATENDIMENTO },
  { setor: "Salão", nome: "Reposição", dias: SAB_E_DOM, cargos: ATENDIMENTO },

  // ----- Bar -----
  { setor: "Bar", nome: "Produção", dias: [2, 3], cargos: ["Líder de bar"] },
  { setor: "Bar", nome: "Bar Térreo - A", dias: TER_A_DOM, cargos: BARMAN },
  { setor: "Bar", nome: "Bar Térreo - B", dias: TER_A_DOM, cargos: BARMAN },
  { setor: "Bar", nome: "Bar Masmorra - A", dias: TER_A_DOM, cargos: BARMAN },
  { setor: "Bar", nome: "Bar Masmorra - B", dias: TER_A_DOM, cargos: BARMAN },
  { setor: "Bar", nome: "Bar Superior", dias: TER_A_DOM, cargos: BARMAN, podeFecharEm: [2, 3] },

  // ----- Cozinha (terça a quinta: só o térreo; sexta a domingo: térreo e superior) -----
  { setor: "Cozinha", nome: "Térreo · Chapa", dias: TER_A_DOM, funcao: "Chapa", cozinha: "Térreo" },
  { setor: "Cozinha", nome: "Térreo · Montagem 1", dias: TER_A_DOM, funcao: "Montagem", cozinha: "Térreo" },
  { setor: "Cozinha", nome: "Térreo · Montagem 2", dias: TER_A_DOM, funcao: "Montagem", cozinha: "Térreo" },
  { setor: "Cozinha", nome: "Térreo · Fritadeira 1", dias: TER_A_DOM, funcao: "Fritadeira", cozinha: "Térreo" },
  { setor: "Cozinha", nome: "Térreo · Sobremesa", dias: TER_A_DOM, funcao: "Sobremesa", cozinha: "Térreo" },
  { setor: "Cozinha", nome: "Superior · Chapa", dias: SEX_A_DOM, funcao: "Chapa", cozinha: "Superior" },
  { setor: "Cozinha", nome: "Superior · Montagem", dias: SEX_A_DOM, funcao: "Montagem", cozinha: "Superior" },
  { setor: "Cozinha", nome: "Superior · Fritadeira", dias: SEX_A_DOM, funcao: "Fritadeira", cozinha: "Superior" },
  { setor: "Cozinha", nome: "Térreo · Fritadeira 2", dias: SEX_A_DOM, funcao: "Fritadeira", cozinha: "Térreo" },
  { setor: "Cozinha", nome: "Térreo · Apoio", dias: TER_A_DOM, funcao: "Apoio", cozinha: "Térreo", reserva: ["*"] },
  { setor: "Cozinha", nome: "Térreo · Pia", dias: TER_A_DOM, funcao: "Pia", cozinha: "Térreo", reserva: ["Auxiliar de cozinha"] },
  { setor: "Cozinha", nome: "Superior · Pia", dias: SEX_A_DOM, funcao: "Pia", cozinha: "Superior", reserva: ["Auxiliar de cozinha"] },
];

// ---------------------------------------------------------------------------
// Cozinha: produção (manhã) e habilidades de cada pessoa na operação.
// ---------------------------------------------------------------------------
export const cozinha = {
  // Quem faz produção de manhã, de terça a sexta.
  producao: ["Douglas Martins", "Juliana de Sousa", "Bruno Chiarini", "Beatriz dos Santos", "Roselia Araujo", "Camilla Tavares"],
  diasDeProducao: [2, 3, 4, 5],
  // Na sexta, estes saem da produção e trabalham na operação da noite.
  noiteNaSexta: ["Juliana de Sousa"],
  // Dias com as duas cozinhas abertas (vale a posição de fim de semana de cada um).
  diasDuasCozinhas: SEX_A_DOM,
  diasUmaCozinha: TER_A_QUI,
  // Posições que cada um pode ocupar, na ordem de preferência.
  // "Chapa@Térreo" = só a chapa da cozinha do térreo. "domingo" substitui o fim de semana no domingo.
  habilidades: {
    "Douglas Martins": { semana: [], fimDeSemana: ["Chapa"] },
    "Juliana de Sousa": { semana: [], fimDeSemana: ["Montagem"] },
    "Camilla Tavares": { semana: [], fimDeSemana: ["Fritadeira"] },
    "Bruno Chiarini": { semana: [], fimDeSemana: ["Fritadeira"] },
    "Beatriz dos Santos": { semana: [], fimDeSemana: ["Fritadeira", "Sobremesa"] },
    "Roselia Araujo": { semana: [], fimDeSemana: ["Apoio"] },
    "Ana Claudia": { semana: ["Montagem"], fimDeSemana: ["Montagem"] },
    "Allan Castro": { semana: ["Chapa"], fimDeSemana: ["Chapa@Térreo"] },
    "Victor Alexandre": { semana: ["Fritadeira", "Montagem"], fimDeSemana: ["Chapa@Superior", "Montagem"] },
    "Felipe Ramos": { semana: ["Sobremesa", "Fritadeira"], fimDeSemana: ["Sobremesa", "Fritadeira"] },
    "Alex Alves": {
      semana: ["Fritadeira", "Sobremesa"],
      fimDeSemana: ["Fritadeira"],
      domingo: ["Fritadeira", "Chapa@Superior"],
    },
  } as Record<string, { semana: string[]; fimDeSemana: string[]; domingo?: string[] }>,
  // Só entra numa posição para cobrir a folga de alguém (fica por último na fila).
  somenteCobertura: ["Douglas Martins"],
};

// Quem sobra sem posição aparece com este papel.
export const papelSemPosicao: Record<string, string> = {
  Gerente: "Gerente (supervisão)",
  Maitre: "Maitre (supervisão)",
  "Chefe de bar": "Apoio geral e produção",
  "Líder de bar": "Apoio geral e produção",
  "Cozinheiro líder": "Apoio geral (pode cobrir chapa)",
};

// Quem pode ocupar posições de outra função em certos dias, para evitar Extra.
// Ex.: o maitre pega praça de terça a quinta, desde que o gerente esteja na casa
// (o gerente cobre o maitre). No dia de folga do gerente, o maitre fica no posto dele.
export const apoioEmOutraFuncao: {
  cargo: string;
  cargosDaPosicao: string[]; // posições que aceitam estes cargos
  dias: number[];
  exigePresente?: string; // cargo que precisa estar trabalhando no dia
  motivo: string;
}[] = [
  {
    cargo: "Maitre",
    cargosDaPosicao: ["Atendente"],
    dias: TER_A_QUI,
    exigePresente: "Gerente",
    motivo: "O maitre pode pegar praça de terça a quinta, menos no dia de folga do gerente operacional",
  },
];

// Posições por pessoa (ex.: gestantes). Com "obrigatoria: false", é preferência:
// a pessoa vai primeiro para estas posições e só ocupa outra se não houver alternativa.
export const restricoesDePosicao: { nome: string; posicoes: string[]; obrigatoria: boolean; motivo: string }[] = [
  {
    nome: "Bruna Melo",
    posicoes: ["Praça 20", "Bruxa", "Reposição"],
    obrigatoria: false,
    motivo: "Gestante (previsão de parto em março): prioritariamente Praça 20, Bruxa ou Reposição de talheres",
  },
  {
    nome: "Bianca Santos",
    posicoes: ["Praça 20", "Bruxa", "Reposição"],
    obrigatoria: false,
    motivo: "Gestante (previsão de parto em março): prioritariamente Praça 20, Bruxa ou Reposição de talheres",
  },
];

// ---------------------------------------------------------------------------
// Extras: quando vale contratar em vez de chamar freelancer.
// Conta, em média por semana, quantos dias a posição precisou de Extra.
// ---------------------------------------------------------------------------
export const extras = {
  contratarAPartirDe: 4, // 4 ou mais dias por semana: vale contratar alguém fixo
  recorrenteAPartirDe: 2, // 2 ou 3 dias por semana (ex.: todo fim de semana): freelancer fixo
  // Abaixo disso: Extra esporádico.

  // Um dia da semana conta como "de Extra" numa posição se precisou de Extra
  // nesse dia em pelo menos metade das semanas do mês.
  diaRecorrenteAPartirDe: 0.5,

  // Funções que uma mesma pessoa pode juntar para virar uma contratação
  // (ex.: atendimento de terça a quinta + recepção de sexta a domingo).
  funcoesMistas: [{ funcoes: ["Atendente", "Recepcionista"], cargo: "Atendente e recepcionista" }],
  // Na cozinha, a família de cada posição para contratar.
  familiaCozinha: { Pia: "Auxiliar de cozinha", Apoio: "Auxiliar de cozinha" } as Record<string, string>,
  familiaCozinhaPadrao: "Cozinheiro",
};

// ---------------------------------------------------------------------------
// Folgas combinadas (planilha da casa). Sempre entram na escala, inclusive no
// "Gerar do zero": o gerador monta o resto em volta delas.
// ---------------------------------------------------------------------------
export const folgasCombinadas: Record<string, string[]> = {
  // Planilha de domingos de dezembro/2026 (evento)
  "2026-12-06": [
    "Bianca Santos", "Kawanny Batista", "Carlos Sandes",
    "Beatriz dos Santos", "Juliana de Sousa", "Felipe Ramos",
  ],
  "2026-12-13": [
    "Anderson Martins", "Bruna Melo",
    "Ana Claudia", "Roselia Araujo", "Allan Castro", "Camilla Tavares", "Victor Alexandre",
    "Douglas David", "Kaique Medina",
    "André Cristovam", "Fabíola Alves",
  ],
  "2026-12-20": [
    "Bianca Santos", "Kawanny Batista", "Hernane Sobrinho", "Marcelo Trevenzoli",
    "Beatriz dos Santos", "Juliana de Sousa", "Douglas Martins",
    "Leonardo Alves", "Marcelo Silva",
  ],
  "2026-12-27": [
    "Bruna Melo", "Daniel Félix", "Guilherme Aguiar",
    "Ana Claudia", "Roselia Araujo", "Alex Alves", "Bruno Chiarini", "Camilla Tavares",
    "Carlos Eduardo", "Jhonatan Costa", "Pedro Melo",
    "Fabíola Alves", "Geovane",
  ],
};
