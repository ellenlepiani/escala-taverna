"use client";

// Regras vigentes: montada a partir de src/config/restaurante.ts.
// Quando uma regra muda lá, esta tela muda junto.

import { useEffect, useState } from "react";
import {
  CARGOS_POR_SETOR,
  cozinha,
  extras,
  noSetor,
  papelSemPosicao,
  posicoes,
  regrasDeFolga,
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
  const ordemFolga = Object.entries(regrasDeFolga.custoDoDia).sort((a, b) => a[1] - b[1]);
  const niveis = [...new Set(ordemFolga.map(([, c]) => c))];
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
            O mês da escala é formado pelas semanas inteiras (segunda a domingo) que terminam no mês. Assim toda semana tem
            as 2 folgas completas.
          </li>
        </ul>
      </Secao>

      <Secao titulo="Em que dia cai a outra folga" aberta>
        <p>Do dia de menor movimento (mais indicado para folga) ao de maior movimento:</p>
        <ol className="list-decimal space-y-1 pl-5">
          {niveis.map((c) => (
            <li key={c}>
              {ordemFolga
                .filter(([, x]) => x === c)
                .map(([d]) => DIAS_SEMANA[Number(d)])
                .join(" e ")}
            </li>
          ))}
        </ol>
        <p className="text-sm text-neutral-600">
          O sistema também espalha as folgas para não deixar o mesmo dia com gente demais de folga no mesmo setor.
        </p>
      </Secao>

      <Secao titulo="Domingos" aberta>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>Mulheres</b>: folgam <b>{regrasDeFolga.domingosMulher} domingos</b> por mês, intercalados (nunca dois seguidos).
          </li>
          <li>
            <b>Homens</b>: folgam pelo menos <b>{regrasDeFolga.domingosHomemMinimo} domingo</b> por mês.
          </li>
          <li>
            <b>Volta de férias</b>: trabalha os <b>{regrasDeFolga.domingosAposFerias.domingosTrabalhados} primeiros domingos</b>{" "}
            depois da volta e folga no <b>{regrasDeFolga.domingosAposFerias.domingosTrabalhados + 1}º</b>, no mesmo mês ou no
            próximo. Depois disso, a regra normal volta a valer.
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
        <p className="font-semibold">Nunca no mesmo fim de semana (sexta a domingo):</p>
        <ul className="list-disc space-y-2 pl-5">
          {regrasDeFolga.naoFolgamNoMesmoFimDeSemana.map((g, i) => (
            <li key={i}>
              {nomes(g.nomes ?? [])}
              <span className="block text-sm text-neutral-600">{g.motivo}</span>
            </li>
          ))}
        </ul>
      </Secao>

      <Secao titulo="Dias em que alguém não folga">
        <ul className="list-disc space-y-2 pl-5">
          {regrasDeFolga.diasProibidos.map((r, i) => (
            <li key={i}>
              <Nome n={r.nome} /> nunca folga {textoDias(r.dias)}.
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
                  <td className="p-1">{h.semana.length ? h.semana.join(" ou ") : "produção"}</td>
                  <td className="p-1">{h.fimDeSemana.join(" ou ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Secao>

      <Secao titulo="Substituições e posições preferidas">
        <ul className="list-disc space-y-1 pl-5">
          <li>Na folga da caixa, o maitre vai para o caixa; o maitre é coberto pelo gerente, que não é substituído.</li>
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
