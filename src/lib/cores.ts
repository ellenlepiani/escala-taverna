// Uma cor por pessoa, para os cards das telas de folgas e de posições.
import type { Funcionario } from "@/lib/tipos";

const PALETA = [
  { fundo: "#FDE2E1", forte: "#E5534B" },
  { fundo: "#FFEACC", forte: "#E8871E" },
  { fundo: "#FFF4C2", forte: "#C9A400" },
  { fundo: "#E3F5D6", forte: "#4E9F3D" },
  { fundo: "#D5F2EC", forte: "#1F9E89" },
  { fundo: "#D9ECFB", forte: "#2F7FC1" },
  { fundo: "#E3E1FB", forte: "#6457C9" },
  { fundo: "#F5DEF6", forte: "#B04DB5" },
  { fundo: "#FBE0EC", forte: "#D2477F" },
  { fundo: "#E8E1D6", forte: "#8A6D3B" },
  { fundo: "#DDF0F7", forte: "#2A93B5" },
  { fundo: "#EDF5C9", forte: "#7E9A1F" },
  { fundo: "#F0E1D9", forte: "#B4613A" },
  { fundo: "#E2E6EA", forte: "#5B6B7A" },
];

/** Cor fixa de cada pessoa: segue a ordem alfabética dentro do setor. */
export function coresPorPessoa(funcionarios: Funcionario[]) {
  const mapa = new Map<string, { fundo: string; forte: string }>();
  const porSetor = new Map<string, Funcionario[]>();
  for (const f of funcionarios) {
    const s = f.setor ?? "";
    porSetor.set(s, [...(porSetor.get(s) ?? []), f]);
  }
  for (const lista of porSetor.values()) {
    lista
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .forEach((f, i) => mapa.set(f.id, PALETA[i % PALETA.length]));
  }
  return mapa;
}
