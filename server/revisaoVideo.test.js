import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { duracao, montagemValida } from "../interface/src/studio/montagem.js";
import { ajustarDuracao, conferirPedido, lerPedido, metasDoTurno, novaCena, pontoValido } from "../interface/src/studio/revisao.js";

const plano = (...tempos) => ({ versao: 1, instancia: randomUUID(), receitaId: "livre", nome: "Livro",
  formato: "9:16", fps: 30, direcao: "", revisao: "", skills: [], cenas: tempos.map(segundos => novaCena({ segundos })) });

test("redistribui centésimos sem perder cenas, exceder limites ou mexer nos originais", () => {
  const m = plano(3, 5, 2);
  assert.deepEqual(ajustarDuracao(m, 5).cenas.map(c => c.segundos), [1.5, 2.5, 1]);
  assert.equal(duracao(m.cenas), 10);
  for (const tempos of [[.5, 179, 4], [1, 4, 12, 1], Array(30).fill(3), [.5], [.5, 179, 179, 1, .5]]) {
    const original = plano(...tempos);
    for (const t of [.5 * tempos.length, .5 * tempos.length + .01, 24.74, 180 * tempos.length - .01, 180 * tempos.length]) {
      const novo = ajustarDuracao(original, t);
      assert.ok(montagemValida(novo));
      assert.equal(duracao(novo.cenas), t);
      assert.deepEqual(novo.cenas.map(c => c.id), original.cenas.map(c => c.id));
    }
  }
  for (const t of [null, undefined, -1, 0, 1, 2.457, "5", 541]) assert.throws(() => ajustarDuracao(m, t));
});
test("distingue duração do vídeo, instante, citações, anexos e duração de cena", () => {
  assert.deepEqual(lerPedido("quero um video em 2D algo de 5 segundos de teste").metas, { segundos: 5, tecnica: "2D" });
  const pedido = "Em 4:5, com 5,25 s.";
  const { campos, metas } = lerPedido(pedido);
  assert.deepEqual(metas, { segundos: 5.25, formato: "4:5" });
  for (const c of campos) assert.equal(pedido.slice(c.de, c.ate), c.texto);
  assert.deepEqual(lerPedido("faça em 9:16 por 10s\n\nReferência de texto (“a.txt”)\n4 segundos").metas, { formato: "9:16", segundos: 10 });
  for (const s of ["aos 3,2 s", "entre 3s e 6s", "troque a cena 2 para 3s", "em 5s faça o corte", "> vídeo de 5s\nAjuste a cor", "clipe de 3s ou 6s", "remova os 5s finais"]) {
    assert.equal(lerPedido(s).metas.segundos, undefined, s);
  }
  assert.deepEqual(lerPedido("Pode ser 9:16 ou 4:5").metas, {});
  assert.equal(lerPedido("Faça um vídeo de 5 segundos com a legenda aos 3,2 s").metas.segundos,5);
  const r = conferirPedido({ segundos:5, formato:"9:16", tecnica:"2D" }, plano(4,4));
  assert.deepEqual(r.map(c=>c.ok), [false,true,false]);
});
test("metas de conversa antiga vêm apenas da mensagem correspondente, sem alterar o histórico", () => {
  const antiga = Object.freeze({ quem:"ia", texto:"Fiz um corte de 14s", turnoId:"u1" });
  const pedido = Object.freeze({ quem:"voce", texto:"quero um video em 2D algo de 5 segundos de teste\nFormato — Reels · 9:16", turnoId:"u1" });
  assert.deepEqual(metasDoTurno(antiga, pedido), { segundos:5, formato:"9:16", tecnica:"2D" });
  assert.equal(metasDoTurno(antiga, { ...pedido, turnoId:"u2" }), undefined);
  assert.equal(metasDoTurno(antiga, { ...pedido, respostaA:"pergunta" }), undefined);
  assert.equal(metasDoTurno(antiga, undefined), undefined);
  assert.deepEqual(metasDoTurno({ ...antiga, metas:{segundos:8} }, pedido), { segundos:8 });
});
test("a marcação é vinculada ao tempo da cena e aos limites da prévia", () => {
  const m = plano(1.5, 3.5);
  const foco = { cenaId:m.cenas[1].id, tempo:3.2, x:30, y:55, largura:20, altura:12 };
  assert.ok(pontoValido(foco, m));
  for (const patch of [{tempo:0}, {tempo:5.01}, {x:2}, {y:122}, {cenaId:"c4"}, {largura:-3}, {altura:"12"}, {extra:true}]) {
    assert.ok(!pontoValido({...foco, ...patch}, m));
  }
});
test("o contrato antigo continua válido e rejeita desenho, mídia, som ou ajustes fora do domínio", () => {
  const m = plano(5);
  assert.ok(montagemValida(m));
  const novos = { ...m, trilha: { id:randomUUID(), tipo:"audio", nome:"som.mp3" }, volumeTrilha:60,
    visual:{ contraste:105, saturacao:92, movimento:80, vinheta:12, tinta:"#fbac43", fundo:"#102030" } };
  assert.ok(montagemValida(novos));
  for(const patch of [{visual:{contraste:400}}, {volumeTrilha:101}, {trilha:{...novos.trilha,nome:"../file"}}]) {
    assert.ok(!montagemValida({...novos,...patch}));
  }
  for(const patch of [{desenho:"script"}, {legendaY:101}, {legendaX:-1}, {traco:100}, {arquivo:novos.trilha}]) {
    assert.ok(!montagemValida({...m,cenas:[{...m.cenas[0],...patch}]}));
  }
});
