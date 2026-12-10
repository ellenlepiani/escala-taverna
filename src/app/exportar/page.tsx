"use client";

import { useEffect, useMemo, useState } from "react";
import { carregarFolgas, carregarFuncionarios } from "@/lib/dadosFolgas";
import { diaMes, hojeISO, somarDias } from "@/lib/datas";
import { baixarArquivo, montarExportacao, paraCSV, paraHTML } from "@/lib/exportacao";
import { semanaDe } from "@/lib/folgas";
import { variaveisConfiguradas } from "@/lib/supabase";
import type { Funcionario } from "@/lib/tipos";

const SEMANAS = 4; // semana atual + 3 próximas

const COR: Record<string, string> = {
  FOLGA: "bg-[var(--cor-principal)] text-white font-bold",
  Fechado: "bg-neutral-200 text-neutral-500",
  "FÉRIAS": "bg-emerald-100 text-emerald-800 font-bold",
  "LICENÇA": "bg-violet-100 text-violet-800 font-bold",
  "AUSÊNCIA": "bg-rose-100 text-rose-800 font-bold",
};

export default function Exportar() {
  const inicio = semanaDe(hojeISO());
  const fim = somarDias(inicio, SEMANAS * 7 - 1);
  const dias = useMemo(() => Array.from({ length: SEMANAS * 7 }, (_, i) => somarDias(inicio, i)), [inicio]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [folgas, setFolgas] = useState<Set<string>>(new Set());
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(() =>
    variaveisConfiguradas() ? null : "As variáveis do Supabase não foram configuradas. Veja a tela Início.",
  );

  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    let valido = true;
    Promise.all([carregarFuncionarios(), carregarFolgas(inicio, fim)])
      .then(([f, fo]) => {
        if (!valido) return;
        setFuncionarios(f);
        setFolgas(fo);
      })
      .catch((e: Error) => valido && setErro(e.message))
      .finally(() => valido && setCarregado(true));
    return () => {
      valido = false;
    };
  }, [inicio, fim]);

  const dados = useMemo(() => montarExportacao(funcionarios, folgas, dias), [funcionarios, folgas, dias]);
  const titulo = `Escala de folgas · Taverna Medieval · ${diaMes(inicio)} a ${diaMes(fim)}/${fim.slice(0, 4)}`;
  const arquivo = `escala-folgas-${inicio}-a-${fim}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold print:text-lg">Exportar escala</h1>
      <section className="cartao space-y-3 print:hidden">
        <p>
          Folgas da <b>semana atual e das próximas 3</b> ({diaMes(inicio)} a {diaMes(fim)}), de Salão, Bar e Cozinha. Guarde
          uma cópia no celular ou no computador: se o sistema ficar fora do ar, a escala continua à mão.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <button
            className="botao"
            disabled={!carregado}
            onClick={() => baixarArquivo(`${arquivo}.csv`, paraCSV(dados, titulo), "text/csv;charset=utf-8")}
          >
            Baixar planilha (Excel)
          </button>
          <button
            className="botao-secundario"
            disabled={!carregado}
            onClick={() => baixarArquivo(`${arquivo}.html`, paraHTML(dados, titulo), "text/html;charset=utf-8")}
          >
            Baixar página (abre sem internet)
          </button>
          <button className="botao-secundario" disabled={!carregado} onClick={() => window.print()}>
            Imprimir ou salvar PDF
          </button>
        </div>
        <p className="text-xs text-neutral-600">
          A planilha abre no Excel ou no Google Planilhas. A página abre em qualquer navegador, mesmo sem internet.
        </p>
      </section>

      {erro && <p className="cartao border-red-300 text-red-700">{erro}</p>}

      <p className="hidden text-sm print:block">{titulo}</p>
      <p className="text-sm text-neutral-600">
        <b>F</b> = folga · <b>–</b> = segunda (fechado) · em branco = trabalha · <b>FERIADO</b> = todos trabalham (em dobro).
      </p>

      {dados.setores.map((s) => (
        <section key={s.setor} className="cartao overflow-x-auto p-0 print:break-inside-avoid print:border-0 print:shadow-none">
          <table className="border-collapse text-xs print:text-[8px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-[1] min-w-[130px] bg-white p-2 text-left text-sm">{s.setor}</th>
                {dados.cabecalho.map((c, i) => (
                  <th
                    key={dados.dias[i]}
                    title={dados.feriados[i] ?? undefined}
                    className={`min-w-[34px] p-1 text-center ${dados.feriados[i] ? "bg-violet-100 text-violet-900" : ""}`}
                  >
                    {c.split(" ")[0]}
                    <span className="block font-normal">{c.split(" ")[1]}</span>
                    {dados.feriados[i] && <span className="block text-[9px] font-bold">FERIADO</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.linhas.map((l) => (
                <tr key={l.nome} className="border-t border-neutral-100">
                  <th className="sticky left-0 z-[1] bg-white p-1 text-left font-semibold">
                    {l.nome}
                    <span className="block text-[10px] font-normal text-neutral-600">{l.funcao}</span>
                  </th>
                  {l.celulas.map((c, i) => (
                    <td key={dados.dias[i]} className={`border border-neutral-100 p-1 text-center ${COR[c] ?? ""}`}>
                      {c === "Fechado" ? "–" : c === "FOLGA" ? "F" : c ? c.slice(0, 3) : ""}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
