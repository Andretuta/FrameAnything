// Dois sons originais, sintetizados na própria aba. O contexto só nasce
// de uma ação da pessoa. A prévia e o aviso da fila são opt-ins independentes.
const chave = "estudio.som.fila";
let contexto;
export function avisoAtivo() {
  try { return localStorage.getItem(chave) === "sim"; } catch { return false; }
}
export function prepararSom() {
  try {
    if (!contexto || contexto.state === "closed") contexto = new AudioContext();
    if (contexto.state !== "running") contexto.resume().catch(()=>{});
  } catch { /* A prévia continua disponível em navegadores sem Web Audio. */ }
}
function nota(hz, fim, segundos, nivel, atraso=0) {
  if(!contexto || contexto.state==="closed" || nivel<=0) return;
  const t=contexto.currentTime + atraso;
  const oscilador=contexto.createOscillator();
  const ganho=contexto.createGain();
  oscilador.frequency.setValueAtTime(hz,t);
  oscilador.frequency.exponentialRampToValueAtTime(fim,t+segundos);
  ganho.gain.setValueAtTime(0,t);
  ganho.gain.linearRampToValueAtTime(nivel,t+.008);
  ganho.gain.exponentialRampToValueAtTime(.00003,t+segundos);
  oscilador.connect(ganho).connect(contexto.destination);
  oscilador.start(t);
  oscilador.stop(t+segundos+.01);
  oscilador.onended=()=>{ oscilador.disconnect(); ganho.disconnect(); };
}
export function somDeEntrada(intensidade) {
  nota(430,110,.14,.0012*intensidade);
}
export function tocarAviso() {
  if(!avisoAtivo())return;
  nota(587,587,.21,.058);
  nota(880,880,.28,.045,.09);
}
export function configurarAviso(ativo) {
  localStorage.setItem(chave,ativo ? "sim" : "nao");
  if(ativo){prepararSom();tocarAviso();}
}
