// PANDORA (versão gratuita) - Copyright (C) 2026 Suavi
// SPDX-License-Identifier: LicenseRef-PANDORA-Gratuito
import { separarDescricao } from "./comum.js";

// embaixo da Descrição extra: o que o motor de voz não entende (ou repete um grupo já escolhido) fica de fora; antes derrubava a
// geração inteira. className vem da tela: cada CSS de tela só vale dentro dela (aviso-voz em Vozes, vb-alerta na Biblioteca)
export default function ForaDoMotor({ v, className }) {
  const { usa, fora } = separarDescricao(v);
  if (!fora.length) return null;
  return (
    <p className={className} role="status" data-fn="vz_descricao_so_o_que_o_motor_entende">
      Fica de fora: {fora.join(", ")}. O motor de voz só entende as opções dos atributos (gênero, idade, tom, estilo e sotaque),
      uma de cada.{usa ? "" : " Sem nenhuma delas a voz não é gerada: escolha pelos atributos."}
    </p>
  );
}
