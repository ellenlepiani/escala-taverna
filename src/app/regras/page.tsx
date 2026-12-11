"use client";

// Regras vigentes: montada a partir de src/config/restaurante.ts.
// Quando uma regra muda lá, esta tela muda junto.

import { useEffect, useState } from "react";
import { feriadosDoAno } from "@/config/feriados";
import {
  formatarMinutos,
  limiteSemanalEm,
  limitesDeJornada,
  minutosDoTurno,
  modelosDeHorario,
  totalDaSemanaExemplo,
} from "@/config/horarios";
import {
  apoioEmOutraFuncao,
  CARGOS_POR_SETOR,
  cozinha,
  extras,
  noSetor,
  papelSemPosicao,
  posicoes,
  regrasDeFolga,
  restricoesDePosicao,
  SETORES,
} from "@/config/restaurante";
import { carregarFuncionarios } from "@/lib/dadosFolgas";
import { DIAS_SEMANA, DIAS_SEMANA_CURTO, hojeISO } from "@/lib/datas";
import { mesmoNome } from "@/lib/folgas";
import { variaveisConfiguradas } from "@/lib/supabase";
import type { Funcionario } from "@/lib/tipos";

const ORDEM = [2, 3, 4, 5, 6, 0];

/** [2,3,4,5,6,0] -> "Ter a Dom"; [6,0] -> "Sáb e Dom"; [2,3] -> "Ter e Qua" */
function textoDias(dias: number[]) {
  const ord = ORDEM.filter((d) => dias.includes(d));
  if (ord.length === 0) return "—";
  const idx = ord.map((d) => ORDEM.indexOf(d));
  const continuo = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  if (ord.length === 1) return DIAS_SEMANA_CURTO[ord[0]];
  if (ord.length === 2) return `${DIAS_SEMANA_CURTO[ord[0]]} e ${DIAS_SEMANA_CURTO[ord[1]]}`;
  if (continuo) return `${DIAS_SEMANA_CURTO[ord[0]]} a ${DIAS_SEMANA_CURTO[ord[ord.length - 1]]}`;
  return ord.map((d) => DIAS_SEMANA_CURTO[d]).join(", ");
}

const dataBr = (iso: string) => iso.split("-").reverse().join("/");
/** "Chapa@Superior" -> "chapa (superior)" */
const habilidade = (h: string) => (h.includes("@") ? `${h.split("@")[0]} (${h.split("@")[1].toLowerCase()})` : h);

function Secao({ titulo, aberta, children }: { titulo: string; aberta?: boolean; children: React.ReactNode }) {
  return (
    <details className="cartao" open={aberta}>
      <summary className="cursor-pointer text-lg font-semibold">{titulo}</summary>
      <div className="mt-3 space-y-3 text-neutral-800">{children}</div>
    </details>
  );
}

export default function Regras() {
  const [equipe, setEquipe] = useState<Funcionario[] | null>(null);

  useEffect(() => {
    if (!variaveisConfiguradas()) return;
    carregarFuncionarios()
      .then(setEquipe)
      .catch(() => setEquipe(null));
  }, []);

  // Nome com aviso quando não está na equipe (regra sem efeito).
  function Nome({ n }: { n: string }) {
    const existe = !equipe || equipe.some((f) => mesmoNome(f.nome, n));
    return (
      <span className={existe ? "font-semibold" : "font-semibold text-amber-700"}>
        {n}
        {!existe && " (não está na equipe)"}
      </span>
    );
  }
  const nomes = (lista: string[]) =>
    lista.map((n, i) => (
      <span key={n}>
        {i > 0 && (i === lista.length - 1 ? " e " : ", ")}
        <Nome n={n} />
      </span>
    ));

  const hoje = hojeISO();
  // Ordem de preferência para a folga, com o feriado no meio (custoFeriado).
  const ordemFolga: [string, number][] = [
    ...Object.entries(regrasDeFolga.custoDoDia).map(([d, c]) => [DIAS_SEMANA[Number(d)], c] as [string, number]),
    ["Feriado (de terça a quinta)", regrasDeFolga.custoFeriado] as [string, number],
  ].sort((a, b) => a[1] - b[1]);
  const anoAtual = Number(hojeISO().slice(0, 4));
  const feriados = [...feriadosDoAno(anoAtual), ...feriadosDoAno(anoAtual + 1)]
    .filter(([d]) => d >= hojeISO())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, 16);
  const preferidas = (equipe ?? []).filter((f) => f.posicao_preferida && f.ativo);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Regras vigentes</h1>
      <p className="text-neutral-700">
        Estas são as regras que o sistema usa para montar as folgas e o mapa de posições. Para criar ou mudar uma regra,
        peça ao Claude: cada mudança é testada com a equipe real antes de ser publicada.
      </p>

      <Secao titulo="Funcionamento e escala 5x2" aberta>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            A casa abre de <b>terça a domingo</b>. <b>{DIAS_SEMANA[regrasDeFolga.diaFechado]}</b> é fechada: folga fixa de todos.
          </li>
          <li>
            Escala <b>5x2</b>: cada pessoa tem <b>2 folgas por semana</b>, a segunda e mais uma.
          </li>
          <li>
            <b>Fechamento de fim de ano</b> (todo ano):{" "}
            {regrasDeFolga.fechamentoAnual.datas
              .map((md) => `${md.slice(3)}/${md.slice(0, 2)} (${regrasDeFolga.fechamentoAnual.nomes[md]})`)
              .join(", ")}
            . A casa não abre; na semana em que caem, o dia fechado é a folga da semana. A folga de domingo continua seguindo a
            regra dos domingos.
          </li>
          <li>
            O mês da escala é formado pelas semanas inteiras (segunda a domingo) que terminam no mês. Assim toda semana tem
            as 2 folgas completas.
          </li>
        </ul>
      </Secao>

      <Secao titulo="Em que dia cai a outra folga" aberta>
        <p>Da mais indicada para a menos indicada:</p>
        <ol className="list-decimal space-y-1 pl-5">
          {ordemFolga.map(([nome]) => (
            <li key={nome}>{nome}</li>
          ))}
        </ol>
        <p className="text-sm text-neutral-600">
          O sistema também espalha as folgas para não deixar o mesmo dia com gente demais de folga no mesmo setor.
        </p>
        <p>
          <b>Dobradinha dos homens</b>: pelo menos {regrasDeFolga.dobradinhaHomens.porMes} folga na{" "}
          {DIAS_SEMANA[regrasDeFolga.dobradinhaHomens.dia].toLowerCase()} por mês, se der (segunda e terça seguidas). Equilibra
          com as mulheres, que folgam um domingo a mais (domingo e segunda seguidos).
          {regrasDeFolga.tercaParaHomens && " A terça fica de preferência para os homens."}
        </p>
      </Secao>

      <Secao titulo="Feriados (cidade de São Paulo)">
        <p>
          <b>Todos trabalham no feriado e recebem em dobro</b> (CCT Restaurantes, Cl. 44ª e 45ª). Por isso o sistema evita dar
          folga em feriado. Feriado que cai na segunda não muda nada: a casa já está fechada.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {feriados.map(([d, nome]) => (
            <li key={d}>
              {dataBr(d)} ({DIAS_SEMANA_CURTO[new Date(d + "T12:00:00").getDay()]}) · {nome}
            </li>
          ))}
        </ul>
        <p className="text-xs text-neutral-600">Carnaval e Quarta-feira de Cinzas são ponto facultativo, não feriado.</p>
      </Secao>

      <Secao titulo="Domingos" aberta>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>Homens</b>: no máximo <b>{regrasDeFolga.domingos.homensMaxTrabalhadosSeguidos} domingos trabalhados seguidos</b>;
            o seguinte é folga (folga no domingo pelo menos a cada 3 semanas — Lei 10.101/2000 e Portaria MTE 2.041/2026).
          </li>
          <li>
            <b>Mulheres</b>: <b>domingo sim, domingo não</b>. Trabalhou um domingo, folga o seguinte; folgou, trabalha o
            seguinte (CLT art. 386).
          </li>
          <li>Vale em sequência, emendando um mês no outro (o sistema olha os domingos do mês anterior).</li>
          <li>
            Domingo de férias, licença ou ausência conta como descanso e zera a sequência. Na volta de férias: homem folga no
            3º domingo, mulher no 2º.
          </li>
          <li>
            Valem a partir da escala que começa em {dataBr(regrasDeFolga.domingos.valemAPartirDe)}. Dezembro/2026 seguiu a
            planilha combinada do evento.
          </li>
        </ul>
      </Secao>

      <Secao titulo="Quem não folga junto" aberta>
        <p className="font-semibold">Nunca no mesmo dia:</p>
        <ul className="list-disc space-y-2 pl-5">
          {regrasDeFolga.naoFolgamNoMesmoDia.map((g, i) => (
            <li key={i}>
              {g.cargo ? (
                <>
                  Todas as pessoas com cargo <b>{g.cargo}</b>
                </>
              ) : (
                nomes(g.nomes ?? [])
              )}
              <span className="block text-sm text-neutral-600">{g.motivo}</span>
            </li>
          ))}
        </ul>
        {regrasDeFolga.naoFolgamNoMesmoDomingo.length > 0 && (
          <>
            <p className="font-semibold">Nunca no mesmo domingo:</p>
            <ul className="list-disc space-y-2 pl-5">
              {regrasDeFolga.naoFolgamNoMesmoDomingo.map((g, i) => (
                <li key={i}>
                  {nomes(g.nomes ?? [])}
                  <span className="block text-sm text-neutral-600">{g.motivo}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {regrasDeFolga.limiteNoMesmoDia.length > 0 && (
          <>
            <p className="font-semibold">No máximo algumas pessoas no mesmo dia (terça a sábado):</p>
            <ul className="list-disc space-y-2 pl-5">
              {regrasDeFolga.limiteNoMesmoDia.map((g, i) => (
                <li key={i}>
                  No máximo {g.maximo} entre {nomes(g.nomes ?? [])}
                  <span className="block text-sm text-neutral-600">{g.motivo}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {regrasDeFolga.naoFolgamNoMesmoFimDeSemana.length > 0 && (
          <>
            <p className="font-semibold">Nunca no mesmo fim de semana (sexta a domingo):</p>
            <ul className="list-disc space-y-2 pl-5">
              {regrasDeFolga.naoFolgamNoMesmoFimDeSemana.map((g, i) => (
                <li key={i}>
                  {nomes(g.nomes ?? [])}
                  <span className="block text-sm text-neutral-600">{g.motivo}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Secao>

      <Secao titulo="Dias em que alguém não folga ou prefere folgar">
        <ul className="list-disc space-y-2 pl-5">
          {regrasDeFolga.diasProibidos.map((r, i) => (
            <li key={i}>
              <Nome n={r.nome} /> nunca folga {textoDias(r.dias)}.
              <span className="block text-sm text-neutral-600">{r.motivo}</span>
            </li>
          ))}
          {regrasDeFolga.diasPreferidos.map((r, i) => (
            <li key={`p${i}`}>
              <Nome n={r.nome} /> folga de preferência {textoDias(r.dias)} (além do domingo do mês).
              <span className="block text-sm text-neutral-600">{r.motivo}</span>
            </li>
          ))}
          {regrasDeFolga.diasEvitar.map((r, i) => (
            <li key={`e${i}`}>
              {nomes(r.nomes)} evitam folgar {textoDias(r.dias)}, se der.
              <span className="block text-sm text-neutral-600">{r.motivo}</span>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Exceções combinadas (eventos)">
        {regrasDeFolga.excecoes.length === 0 && <p>Nenhuma exceção cadastrada.</p>}
        <ul className="space-y-2">
          {regrasDeFolga.excecoes.map((e, i) => {
            const encerrada = e.datas.every((d) => d < hoje);
            return (
              <li key={i} className={`rounded-xl border p-3 ${encerrada ? "border-neutral-200 opacity-60" : "border-sky-300 bg-sky-50"}`}>
                <p className="text-xs font-semibold text-sky-800">{encerrada ? "Encerrada" : "Vigente"}</p>
                <p>
                  <b>{e.datas.map(dataBr).join(", ")}</b>: {nomes(e.nomes)}
                </p>
                <p className="text-sm text-neutral-600">{e.motivo}</p>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-neutral-600">
          Nessas datas, para essas pessoas, a tela de folgas mostra “exceção combinada” em vez de erro. Fora delas, as regras
          normais continuam valendo.
        </p>
      </Secao>

      <Secao titulo="Férias, licença e ausência">
        <ul className="list-disc space-y-1 pl-5">
          <li>Cada pessoa pode ter vários períodos, cadastrados com antecedência, sempre com primeiro e último dia.</li>
          <li>Nos dias fora, a pessoa sai da escala da semana, do mapa de posições e das folgas.</li>
          <li>
            <b>Férias e licença</b>: a semana com férias ou licença não exige a 2ª folga.
          </li>
          <li>
            <b>Ausência</b> (falta, atestado): as folgas não mudam. Se a folga cair num dia de ausência, aparece um aviso.
          </li>
        </ul>
      </Secao>

      {SETORES.map((setor) => {
        const lista = posicoes.filter((p) => p.setor === setor);
        return (
          <Secao key={setor} titulo={`Posições ${noSetor(setor)}`}>
            <p className="text-sm text-neutral-600">
              Na ordem de preenchimento: as primeiras recebem funcionários antes; as que sobram ficam com Extra.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-neutral-600">
                    <th className="p-1">Posição</th>
                    <th className="p-1">Dias</th>
                    <th className="p-1">Quem ocupa</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.map((p) => (
                    <tr key={p.nome} className="border-t border-neutral-100 align-top">
                      <td className="p-1 font-medium">{p.nome}</td>
                      <td className="p-1 whitespace-nowrap">{textoDias(p.dias)}</td>
                      <td className="p-1">
                        {p.cargos?.join(" → ") ?? `quem faz ${p.funcao?.toLowerCase()}`}
                        {p.reserva && (
                          <span className="block text-xs text-neutral-600">
                            Se faltar: {p.reserva.includes("*") ? "qualquer pessoa da operação que sobrar" : p.reserva.join(", ")}
                          </span>
                        )}
                        {p.podeFecharEm && (
                          <span className="block text-xs text-neutral-600">
                            Pode ficar fechado {textoDias(p.podeFecharEm)} se faltar gente
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm text-neutral-600">Cargos do setor: {CARGOS_POR_SETOR[setor].join(", ")}.</p>
          </Secao>
        );
      })}

      <Secao titulo="Cozinha: produção e habilidades">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Produção (manhã), de {textoDias(cozinha.diasDeProducao)}: {nomes(cozinha.producao)}.
          </li>
          <li>
            Na sexta, {nomes(cozinha.noiteNaSexta)} saem da produção e trabalham na operação da noite.
          </li>
          <li>
            Uma cozinha (térreo) de {textoDias(cozinha.diasUmaCozinha)}; duas cozinhas (térreo e superior) de{" "}
            {textoDias(cozinha.diasDuasCozinhas)}. Nos dias de duas cozinhas, vale a posição de fim de semana de cada um.
          </li>
          <li>Só entram numa posição para cobrir folga: {nomes(cozinha.somenteCobertura)}.</li>
        </ul>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-600">
                <th className="p-1">Pessoa</th>
                <th className="p-1">Ter a Qui</th>
                <th className="p-1">Sex a Dom</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(cozinha.habilidades).map(([n, h]) => (
                <tr key={n} className="border-t border-neutral-100 align-top">
                  <td className="p-1">
                    <Nome n={n} />
                  </td>
                  <td className="p-1">{h.semana.length ? h.semana.map(habilidade).join(" ou ") : "produção"}</td>
                  <td className="p-1">
                    {h.fimDeSemana.map(habilidade).join(" ou ")}
                    {h.domingo && <span className="block text-neutral-600">Domingo: {h.domingo.map(habilidade).join(" ou ")}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>

      <Secao titulo="Substituições e posições preferidas">
        <ul className="list-disc space-y-1 pl-5">
          <li>Na folga da caixa, o maitre vai para o caixa; o maitre é coberto pelo gerente, que não é substituído.</li>
          {apoioEmOutraFuncao.map((a, i) => (
            <li key={`a${i}`}>{a.motivo}.</li>
          ))}
          {restricoesDePosicao.map((r) => (
            <li key={r.nome}>
              <Nome n={r.nome} />: {r.motivo}.
            </li>
          ))}
          <li>No bar, o chefe e o líder de bar só entram nos bares para cobrir folgas; o Bar Superior pode fechar Ter e Qua.</li>
          {Object.entries(papelSemPosicao).map(([cargo, papel]) => (
            <li key={cargo}>
              {cargo} sem posição no dia: {papel.toLowerCase()}.
            </li>
          ))}
          {preferidas.map((f) => (
            <li key={f.id}>
              <b>{f.nome}</b> fica preferencialmente em <b>{f.posicao_preferida}</b>.
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Horários de trabalho e limites legais">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>
            Limite semanal: <b>44h até 15/12/2026</b>, <b>42h de 16/12/2026 a 15/12/2027</b> e <b>40h a partir de 16/12/2027</b>{" "}
            (Emenda Constitucional 141/2026). Hoje: {limiteSemanalEm(hojeISO())}h.
          </li>
          <li>
            Limite diário: <b>{limitesDeJornada.horasPorDia}h</b>. Dia acima de 8h só com acordo de compensação; sem acordo, o que
            passar é hora extra (guia do Ministério do Trabalho). A CCT de restaurantes não tem cláusula de compensação: o
            SINTHORESP recomenda termo aditivo ou acordo coletivo.
          </li>
          <li>Jovem aprendiz: até {limitesDeJornada.aprendizHorasPorDia}h por dia, sem hora extra nem compensação (CLT art. 432).</li>
          <li>Entre um dia de trabalho e outro: 11h de descanso, somadas às 24h de cada folga (CLT art. 66).</li>
        </ul>
        <div className="space-y-2">
          {modelosDeHorario.map((m) => {
            const total = totalDaSemanaExemplo(m);
            const limite = m.grupo === "Jovem aprendiz" ? null : 42 * 60;
            return (
              <details key={m.id} className="rounded-xl border border-neutral-200 p-2">
                <summary className="cursor-pointer text-sm font-semibold">
                  {m.nome} · semana-exemplo {formatarMinutos(total)}
                  {limite && total > limite && <span className="text-red-700"> · passa de 42h</span>}
                </summary>
                <table className="mt-2 w-full text-xs">
                  <tbody>
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const dia = m.dias[d];
                      const mins = typeof dia === "string" ? 0 : minutosDoTurno(dia);
                      const maxDia = m.grupo === "Jovem aprendiz" ? limitesDeJornada.aprendizHorasPorDia * 60 : limitesDeJornada.horasPorDia * 60;
                      return (
                        <tr key={d} className="border-t border-neutral-100">
                          <td className="p-1 font-medium">{DIAS_SEMANA[d]}</td>
                          <td className="p-1">
                            {typeof dia === "string"
                              ? dia === "curso"
                                ? "Curso"
                                : "Folga"
                              : `${dia.entrada}–${dia.saida} (intervalo ${dia.intervalo[0]}–${dia.intervalo[1]})${dia.assumido ? " · assumido" : ""}`}
                            {m.folgasDoExemplo?.includes(d) && typeof dia !== "string" ? " · folga na planilha" : ""}
                          </td>
                          <td className={`p-1 text-right ${mins > maxDia ? "font-bold text-red-700" : ""}`}>
                            {mins ? formatarMinutos(mins) : ""}
                            {mins > maxDia ? " > " + maxDia / 60 + "h" : ""}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {m.observacao && <p className="mt-1 text-xs text-neutral-600">{m.observacao}</p>}
                {m.aPartirDe && <p className="mt-1 text-xs text-neutral-600">Vale a partir de {dataBr(m.aPartirDe)}.</p>}
              </details>
            );
          })}
        </div>
      </Secao>

      <Secao titulo="Pontos legais resolvidos">
        <ul className="list-disc space-y-2 pl-5 text-sm">
          <li>
            <b>Domingos</b>: regras da lei aplicadas (veja “Domingos”). A CCT do SINTHORESP não trata do assunto, então vale a lei.
          </li>
          <li>
            <b>Descanso de 35h após a folga</b> (24h + 11h, Súmula 110 do TST): a produção da cozinha entra às 11h na terça.
            Quem sai à meia-noite de domingo descansa exatamente 35h.
          </li>
          <li>
            <b>Dias acima de 8h</b> (sábado e domingo): dependem de acordo de compensação. Hoje existe acordo individual (da escala
            6x1); o recomendado pelo SINTHORESP é termo aditivo à convenção ou acordo coletivo com o sindicato.
          </li>
        </ul>
      </Secao>

      <Secao titulo="Extras e contratação">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>Contratar</b>: posição com Extra em {extras.contratarAPartirDe} ou mais dias por semana.
          </li>
          <li>
            <b>Extra recorrente</b>: {extras.recorrenteAPartirDe} ou {extras.contratarAPartirDe - 1} dias por semana (vale um
            freelancer fixo).
          </li>
          <li>
            <b>Extra esporádico</b>: menos de {extras.recorrenteAPartirDe} dias por semana.
          </li>
          <li>
            Um dia da semana conta como “de Extra” numa posição quando precisou de Extra nesse dia em pelo menos{" "}
            {Math.round(extras.diaRecorrenteAPartirDe * 100)}% das semanas do mês.
          </li>
          <li>
            As sugestões de contratação juntam posições cujos dias se completam até 5 dias por semana. Funções que podem ser
            juntadas numa só pessoa:{" "}
            {extras.funcoesMistas.map((m) => `${m.funcoes.join(" + ")} (${m.cargo})`).join("; ")}.
          </li>
        </ul>
      </Secao>
    </div>
  );
}
