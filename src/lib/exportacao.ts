// Exportação das folgas (semana atual + próximas semanas) para usar fora do sistema:
// planilha CSV (abre no Excel) e página HTML que funciona sem internet.

import { feriadoEm } from "@/config/feriados";
import { naEscalaDeRevezamento, SETORES } from "@/config/restaurante";
import { DIAS_SEMANA_CURTO, diaMes, paraData } from "@/lib/datas";
import { afastamentoEm, eDiaFechado } from "@/lib/folgas";
import { ROTULO_AFASTAMENTO, type Funcionario } from "@/lib/tipos";

export type LinhaExportada = { nome: string; funcao: string; celulas: string[] };
export type Exportacao = {
  dias: string[];
  cabecalho: string[]; // "Ter 08/12"
  feriados: (string | null)[];
  setores: { setor: string; linhas: LinhaExportada[] }[];
};

/** Texto da célula: "" = trabalha, "FOLGA", "FÉRIAS", "LICENÇA", "AUSÊNCIA", "Fechado" (segunda). */
function celula(f: Funcionario, data: string, folgas: Set<string>): string {
  if (eDiaFechado(data)) return "Fechado";
  const fora = afastamentoEm(f, data);
  if (fora) return ROTULO_AFASTAMENTO[fora.tipo].toUpperCase();
  return folgas.has(`${f.id}|${data}`) ? "FOLGA" : "";
}

export function montarExportacao(funcionarios: Funcionario[], folgas: Set<string>, dias: string[]): Exportacao {
  return {
    dias,
    cabecalho: dias.map((d) => `${DIAS_SEMANA_CURTO[paraData(d).getDay()]} ${diaMes(d)}`),
    feriados: dias.map((d) => feriadoEm(d)),
    setores: SETORES.map((setor) => ({
      setor,
      linhas: funcionarios
        .filter((f) => f.ativo && f.setor === setor && naEscalaDeRevezamento(f.setor))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        .map((f) => ({ nome: f.nome, funcao: f.funcao, celulas: dias.map((d) => celula(f, d, folgas)) })),
    })),
  };
}

/** CSV com ";" e BOM, que o Excel em português abre direto. */
export function paraCSV(e: Exportacao, titulo: string): string {
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const linhas: string[][] = [[titulo], []];
  for (const s of e.setores) {
    linhas.push([s.setor, "Cargo", ...e.cabecalho.map((c, i) => (e.feriados[i] ? `${c} (feriado: ${e.feriados[i]})` : c))]);
    for (const l of s.linhas) linhas.push([l.nome, l.funcao, ...l.celulas.map((c) => c || "trabalha")]);
    linhas.push([]);
  }
  linhas.push(["Legenda: FOLGA = folga da semana; Fechado = segunda (folga fixa de todos); trabalha = dia de trabalho."]);
  return "﻿" + linhas.map((l) => l.map(esc).join(";")).join("\r\n");
}

/** Página HTML independente (abre no celular sem internet). */
export function paraHTML(e: Exportacao, titulo: string): string {
  const h = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const cor: Record<string, string> = {
    FOLGA: "background:#1f3a5f;color:#fff;font-weight:700",
    Fechado: "background:#e5e5e5;color:#777",
    "FÉRIAS": "background:#d1fae5;color:#065f46;font-weight:700",
    "LICENÇA": "background:#ede9fe;color:#5b21b6;font-weight:700",
    "AUSÊNCIA": "background:#ffe4e6;color:#9f1239;font-weight:700",
  };
  const tabelas = e.setores
    .map(
      (s) => `<h2>${h(s.setor)}</h2><div class="rolar"><table><thead><tr><th class="nome">${h(s.setor)}</th>${e.cabecalho
        .map((c, i) => `<th${e.feriados[i] ? ' class="fer" title="' + h(e.feriados[i]!) + '"' : ""}>${h(c).replace(" ", "<br>")}${e.feriados[i] ? "<br><small>FERIADO</small>" : ""}</th>`)
        .join("")}</tr></thead><tbody>${s.linhas
        .map(
          (l) =>
            `<tr><th class="nome">${h(l.nome)}<br><small>${h(l.funcao)}</small></th>${l.celulas
              .map((c) => `<td style="${cor[c] ?? ""}">${c === "Fechado" ? "–" : h(c === "FOLGA" ? "F" : c)}</td>`)
              .join("")}</tr>`,
        )
        .join("")}</tbody></table></div>`,
    )
    .join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(titulo)}</title><style>
body{font-family:system-ui,sans-serif;margin:12px;color:#1a1a1a;background:#fff}
h1{font-size:18px}h2{font-size:16px;margin:18px 0 6px}
.rolar{overflow-x:auto}table{border-collapse:collapse;font-size:12px}
th,td{border:1px solid #ddd;padding:4px;text-align:center;min-width:34px}
th.nome{position:sticky;left:0;background:#fff;text-align:left;min-width:130px}
th.fer{background:#ede9fe}small{font-weight:400;color:#555}
@media print{@page{size:A4 landscape;margin:8mm}table{font-size:9px}}
</style></head><body><h1>${h(titulo)}</h1>
<p>F = folga · – = segunda (fechado) · em branco = trabalha · FERIADO = todos trabalham (pagamento em dobro).</p>
${tabelas}</body></html>`;
}

export function baixarArquivo(nome: string, conteudo: string, tipo: string) {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
