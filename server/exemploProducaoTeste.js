// Fábrica de teste compartilhada pelas tarefas da produção por pedido. Dados
// descartáveis, sem arquivos nem endereços. Fora do pacote de distribuição.
export const pedidoOrbital = () => ({
  nome:"Noite Orbital", segundos:6, formatos:["9:16","4:5"], fps:30,
  direcao:{conceito:"Disco girando",publico:"Público da festa",arte:"Vinil",
    tipografia:"Sem serifa",camera:"Topo",ritmo:"Dois cortes",audio:"mudo",
    paleta:["#121212","#FF8428"],recursos:["arte"],hipoteses:[],creditos:0},
  cenas:[{desenho:"planeta",segundos:3,texto:"Noite Orbital",nota:"Abertura"},
         {desenho:"circulo",segundos:3,texto:"Hoje, 20h",nota:"Hora"}]
});
