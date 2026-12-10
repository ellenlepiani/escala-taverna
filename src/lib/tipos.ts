// Tipos que espelham as tabelas do Supabase (veja supabase/schema.sql).

export type Funcionario = {
  id: string;
  nome: string;
  funcao: string;
  telefone: string | null;
  cpf: string | null;
  ativo: boolean;
  // Colunas novas (supabase/dados-taverna.sql). Podem faltar se o SQL ainda não rodou.
  setor?: string | null; // "Salão", "Bar" ou "Cozinha"
  sexo?: string | null; // "Homem" ou "Mulher"
  situacao?: string | null; // antigo: não é mais usado (veja Afastamento)
  situacao_ate?: string | null; // antigo: não é mais usado
  posicao_preferida?: string | null;
  data_admissao?: string | null; // "2024-03-15" (controle de férias)
  modelo_horario?: string | null; // id do modelo em src/config/horarios.ts
  // Preenchido pelo sistema ao carregar (tabela afastamentos), não é coluna.
  afastamentos?: Afastamento[];
};

export type TipoAfastamento = "ferias" | "licenca" | "ausencia";

export const ROTULO_AFASTAMENTO: Record<TipoAfastamento, string> = {
  ferias: "Férias",
  licenca: "Licença",
  ausencia: "Ausência",
};

export type Afastamento = {
  id: string;
  funcionario_id: string;
  tipo: TipoAfastamento;
  inicio: string; // primeiro dia fora "2027-01-05"
  fim: string; // último dia fora "2027-01-20"
  observacao: string | null; // ex.: Falta, Atestado
  criado_em?: string; // quando o período foi cadastrado (aviso de férias com 30 dias)
};

export type Folga = {
  id: string;
  funcionario_id: string;
  data: string; // "2026-12-08"
};

export type Turno = {
  id: string;
  nome: string;
  hora_inicio: string; // "11:00:00"
  hora_fim: string; // "15:30:00"
  ordem: number;
};

export type Escala = {
  id: string;
  data: string; // "2026-11-20"
  turno_id: string;
  funcionario_id: string;
};

export type Regra = {
  id: string;
  dia_semana: number | null; // 0 = domingo ... 6 = sábado; null = todos os dias
  turno_id: string;
  funcao: string;
  minimo: number;
};

export type Configuracao = {
  chave: string;
  valor: string;
};

export const FUNCOES_PADRAO = [
  "Salão",
  "Cozinha",
  "Caixa",
  "Bar",
  "Entregador",
  "Gerência",
];
