"use client";

import { useEffect, useState } from "react";
import { supabase, variaveisConfiguradas } from "@/lib/supabase";
import type { Escala, Funcionario, Turno } from "@/lib/tipos";
import {
  DIAS_SEMANA,
  DIAS_SEMANA_CURTO,
  diaMes,
  diasDaSemana,
  hojeISO,
  horaCurta,
  inicioDaSemana,
  paraData,
  somarDias,
} from "@/lib/datas";

type Celula = { data: string; turno: Turno };

const SEM_VARIAVEIS = "As variáveis do Supabase não foram configuradas. Veja a tela Início.";

export default function EscalaDaSemana() {
  const [segunda, setSegunda] = useState(() => inicioDaSemana(hojeISO()));
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [escalas, setEscalas] = useState<Escala[]>([]);
  const [semanaCarregada, setSemanaCarregada] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(() =>
    variaveisConfiguradas() ? null : SEM_VARIAVEIS,
  );
  const [aberta, setAberta] = useState<Celula | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null); // funcionário sendo salvo

  const dias = diasDaSemana(segunda);
  const domingo = dias[6];
  const hoje = hojeISO();
  const carregando = variaveisConfiguradas() && semanaCarregada !== segunda;

  // Turnos e funcionários: carregados uma vez.
  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    const db = supabase();
    Promise.all([
      db.from("turnos").select("id, nome, hora_inicio, hora_fim, ordem").order("ordem"),
      db.from("funcionarios").select("id, nome, funcao, telefone, cpf, ativo").order("nome"),
    ]).then(([t, f]) => {
      if (t.error || f.error) {
        setErro(`Não foi possível carregar: ${(t.error ?? f.error)?.message}`);
        return;
      }
      setTurnos(t.data ?? []);
      setFuncionarios(f.data ?? []);
    });
  }, []);

  // Escala da semana: recarrega ao trocar de semana.
  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    let valido = true;
    supabase()
      .from("escalas")
      .select("id, data, turno_id, funcionario_id")
      .gte("data", segunda)
      .lte("data", somarDias(segunda, 6))
      .then(({ data, error }) => {
        if (!valido) return;
        if (error) setErro(`Não foi possível carregar a escala: ${error.message}`);
        else setEscalas(data ?? []);
        setSemanaCarregada(segunda);
      });
    return () => {
      valido = false;
    };
  }, [segunda]);

  const porId = new Map(funcionarios.map((f) => [f.id, f]));

  function escaladosEm(data: string, turnoId: string): Escala[] {
    return escalas.filter((e) => e.data === data && e.turno_id === turnoId);
  }

  async function alternar(celula: Celula, funcionario: Funcionario) {
    const existente = escalas.find(
      (e) =>
        e.data === celula.data &&
        e.turno_id === celula.turno.id &&
        e.funcionario_id === funcionario.id,
    );
    setOcupado(funcionario.id);
    const db = supabase().from("escalas");
    if (existente) {
      const { error } = await db.delete().eq("id", existente.id);
      if (error) setErro(`Não foi possível remover: ${error.message}`);
      else setEscalas((atual) => atual.filter((e) => e.id !== existente.id));
    } else {
      const { data, error } = await db
        .insert({ data: celula.data, turno_id: celula.turno.id, funcionario_id: funcionario.id })
        .select("id, data, turno_id, funcionario_id")
        .single();
      if (error) setErro(`Não foi possível salvar: ${error.message}`);
      else if (data) setEscalas((atual) => [...atual, data]);
    }
    setOcupado(null);
  }

  // Funcionários do painel: ativos, mais inativos que já estejam escalados na célula.
  function opcoesDoPainel(celula: Celula): [string, Funcionario[]][] {
    const escaladosIds = new Set(
      escaladosEm(celula.data, celula.turno.id).map((e) => e.funcionario_id),
    );
    // O ADM (segunda a sexta) não entra na escala de turnos.
    const lista = funcionarios.filter((f) => (f.ativo || escaladosIds.has(f.id)) && f.setor !== "ADM");
    const grupos = new Map<string, Funcionario[]>();
    for (const f of lista) grupos.set(f.funcao, [...(grupos.get(f.funcao) ?? []), f]);
    return Array.from(grupos.entries()).sort(([a], [b]) => a.localeCompare(b, "pt-BR"));
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Escala da semana</h1>

      <div className="cartao space-y-3">
        <p className="text-center text-lg font-semibold">
          {diaMes(segunda)} a {diaMes(domingo)}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button className="botao-secundario px-2" onClick={() => setSegunda(somarDias(segunda, -7))}>
            ◀ Anterior
          </button>
          <button
            className="botao-secundario px-2"
            onClick={() => setSegunda(inicioDaSemana(hoje))}
            disabled={segunda === inicioDaSemana(hoje)}
          >
            Esta semana
          </button>
          <button className="botao-secundario px-2" onClick={() => setSegunda(somarDias(segunda, 7))}>
            Próxima ▶
          </button>
        </div>
      </div>

      {erro && (
        <p className="cartao border-red-300 text-red-700" onClick={() => setErro(null)}>
          {erro}
        </p>
      )}

      <p className="text-sm text-neutral-600">
        Toque num dia para escolher quem trabalha. Arraste a grade para o lado para ver todos os dias.
      </p>

      <div className={`cartao overflow-x-auto p-0 ${carregando ? "opacity-60" : ""}`}>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky left-0 z-[1] bg-white p-2 text-left">Turno</th>
              {dias.map((d) => (
                <th
                  key={d}
                  className={`min-w-[96px] p-2 text-center ${d === hoje ? "bg-amber-100" : ""}`}
                >
                  <span className="block">{DIAS_SEMANA_CURTO[paraData(d).getDay()]}</span>
                  <span className="block font-normal text-neutral-600">{diaMes(d)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {turnos.map((t) => (
              <tr key={t.id} className="border-t border-neutral-200">
                <th className="sticky left-0 z-[1] bg-white p-2 text-left align-top">
                  <span className="block">{t.nome}</span>
                  <span className="block text-xs font-normal text-neutral-600">
                    {horaCurta(t.hora_inicio)}–{horaCurta(t.hora_fim)}
                  </span>
                </th>
                {dias.map((d) => {
                  const lista = escaladosEm(d, t.id);
                  return (
                    <td key={d} className="p-1 align-top">
                      <button
                        className={`flex min-h-[88px] w-full flex-col items-start gap-0.5 rounded-lg border p-2 text-left active:bg-neutral-100 ${
                          d === hoje ? "border-amber-300 bg-amber-50" : "border-neutral-200"
                        }`}
                        onClick={() => setAberta({ data: d, turno: t })}
                      >
                        {lista.length === 0 ? (
                          <span className="text-neutral-400">+ escolher</span>
                        ) : (
                          lista.map((e) => (
                            <span key={e.id} className="leading-tight">
                              {porId.get(e.funcionario_id)?.nome.split(" ")[0] ?? "?"}
                            </span>
                          ))
                        )}
                        {lista.length > 0 && (
                          <span className="mt-auto text-xs text-neutral-500">
                            {lista.length} {lista.length === 1 ? "pessoa" : "pessoas"}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {aberta && (
        <div
          className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 sm:items-center"
          onClick={() => setAberta(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-lg sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-xl font-bold">
              {aberta.turno.nome} · {DIAS_SEMANA[paraData(aberta.data).getDay()]} {diaMes(aberta.data)}
            </h2>
            <p className="mb-3 text-sm text-neutral-600">Marque quem trabalha. Salva na hora.</p>

            <div className="space-y-4">
              {opcoesDoPainel(aberta).map(([funcao, lista]) => (
                <section key={funcao}>
                  <h3 className="mb-1 font-semibold text-neutral-700">{funcao}</h3>
                  <ul className="space-y-2">
                    {lista.map((f) => {
                      const marcado = escalas.some(
                        (e) =>
                          e.data === aberta.data &&
                          e.turno_id === aberta.turno.id &&
                          e.funcionario_id === f.id,
                      );
                      return (
                        <li key={f.id}>
                          <label
                            className={`flex min-h-[52px] items-center gap-3 rounded-xl border px-4 py-2 text-base ${
                              marcado ? "border-neutral-500 bg-neutral-100 font-semibold" : "border-neutral-300"
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="h-6 w-6"
                              checked={marcado}
                              disabled={ocupado !== null}
                              onChange={() => alternar(aberta, f)}
                            />
                            <span>
                              {f.nome}
                              {!f.ativo && " (desativado)"}
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>

            <button className="botao mt-4 w-full" onClick={() => setAberta(null)}>
              Pronto
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
