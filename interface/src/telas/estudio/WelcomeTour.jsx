import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Crosshair,
  Film,
  Globe,
  HardDrive,
  Layers,
  MessageSquareText,
  Palette,
  Plug,
  SlidersHorizontal,
  Undo2,
} from "lucide-react";
import "../../estilo/welcome-tour.css";
import Wordmark from "./Wordmark.jsx";

const COPY = {
  en: {
    dialogName: "Welcome to FrameAnything",
    langGroup: "Interface language",
    skip: "Skip",
    back: "Back",
    next: "Next",
    getStarted: "Get started",
    connectAI: "Connect AI",
    stepsLabel: "Onboarding steps",
    stepAnnounce: (n, total, title) => `Step ${n} of ${total}: ${title}`,
    langAnnounce: "Language set to English",
    steps: [
      {
        id: "welcome",
        tab: "Welcome",
        eyebrow: "Local video studio",
        title: "Direct, edit, and export video on your machine.",
        desc: "FrameAnything combines AI chat, visual styles, a timeline editor, and local GPU rendering in one workspace. Pick your language above and walk through the essentials.",
        points: [
          {
            Icon: HardDrive,
            lead: "Local workspace",
            text: "Projects, linked media, and finished exports stay on this PC.",
          },
          {
            Icon: Plug,
            lead: "Bring your AI accounts",
            text: "Connect supported providers, or try local editing first without signing in.",
          },
          {
            Icon: Film,
            lead: "Real MP4 output",
            text: "Preview changes live and render verified H.264 files with Cinetic Studio.",
          },
        ],
      },
      {
        id: "providers",
        tab: "Connect AI",
        eyebrow: "Settings · Providers",
        title: "Connect the AI tools you already use.",
        desc: "Open Settings → Providers to sign in with supported accounts on this machine, plus optional voice or clip services. Switch models directly inside chat at any time.",
        points: [
          {
            Icon: MessageSquareText,
            lead: "Chat & scene editing",
            text: "Link Claude Code, Codex, Antigravity, and other supported local accounts.",
          },
          {
            Icon: AudioLines,
            lead: "Voice & clips (optional)",
            text: "Connect ElevenLabs for voice or Higgsfield for video clips, with cost shown before running.",
          },
          {
            Icon: SlidersHorizontal,
            lead: "Explicit control",
            text: "Choose Create, Plan, or Ask mode per message—nothing runs without your prompt.",
          },
        ],
      },
      {
        id: "chat-editor",
        tab: "Chat & Editor",
        eyebrow: "Chat & live editor",
        title: "Shape the cut in chat, refine every frame live.",
        desc: "Start with a brief, bring in local clips, or click any spot on the preview frame to direct a change. Compare proposals before applying, or switch to the full Editor.",
        points: [
          {
            Icon: Undo2,
            lead: "Reviewable drafts",
            text: "AI edits arrive as a previewable draft you can compare, apply, or undo cleanly.",
          },
          {
            Icon: Crosshair,
            lead: "Frame-accurate direction",
            text: "Pause the monitor and mark a region to place captions or guide a scene tweak.",
          },
          {
            Icon: SlidersHorizontal,
            lead: "3-track NLE timeline",
            text: "Adjust scene order, duration, framing, typography, and audio tracks in sync.",
          },
        ],
      },
      {
        id: "styles",
        tab: "Styles",
        eyebrow: "Styles & skills",
        title: "Change the look without rewriting your script.",
        desc: "Browse original motion packs and video recipes in Styles. Test colors and typography on existing scenes, or build a complete multi-scene cut with one-click undo.",
        points: [
          {
            Icon: Palette,
            lead: "Visual only vs. full recipe",
            text: "Preserve your scenes while swapping the look, or apply the entire scene plan.",
          },
          {
            Icon: Layers,
            lead: "Original motion packs",
            text: "Kinetic captions, transitions, and framing layouts built to stay fully editable.",
          },
          {
            Icon: BookOpen,
            lead: "Video skills in chat",
            text: "Open Skills to inspect direction guides and drop them straight into your prompt.",
          },
        ],
      },
      {
        id: "export",
        tab: "GPU Export",
        eyebrow: "Cinetic Studio · Local GPU",
        title: "Export real MP4s locally on your GPU.",
        desc: "Choose Record MP4 in the editor or chat to render finished H.264 files through Cinetic Studio. Queue multiple formats together with zero AI credits spent.",
        points: [
          {
            Icon: Film,
            lead: "Multi-format queue",
            text: "Export 9:16 (1080×1920), 4:5 (1080×1350), and 16:9 (1920×1080) from one project.",
          },
          {
            Icon: Cpu,
            lead: "Hardware-accelerated specs",
            text: "H.264 NVENC at 24, 30, or 60 fps, with stereo AAC 48 kHz audio targeted to −14 LUFS.",
          },
          {
            Icon: CheckCircle2,
            lead: "Verified output & cut map",
            text: "Cinetic checks frame counts and audio levels, and saves edit.json beside each MP4.",
          },
        ],
      },
    ],
    svg: {
      nav: ["Campaigns", "Editor", "Styles", "Voices"],
      aiPill: "AI",
      chat: "Chat",
      sceneReady: "Scene 01 · Ready",
      apply: "Apply",
      composerPlaceholder: "Describe the cut…",
      providersHeader: "Settings · Providers",
      localPc: "Local PC",
      groupChat: "AI CHAT & EDITING",
      chatEdit: "Chat & Edit",
      geminiChatEdit: "Gemini · Chat & Edit",
      ready: "Ready",
      session: "Session",
      connect: "Connect",
      optionalMedia: "Media (optional)",
      elevenVoice: "ElevenLabs · Voice",
      higgsClips: "Higgsfield · Clips",
      modelInChat: "Model selector in chat",
      modes: ["Create", "Plan", "Ask"],
      promptLine1: "Tighten opening to 2s",
      promptLine2: "and lift the caption.",
      trail1: "Scene 01 · 2.0s",
      trail2: "Caption lifted",
      draftReady: "Draft ready",
      safeZone: "Safe zone",
      compare: "Compare",
      regionTag: "Region 52% × 34%",
      preview: "Preview",
      styleTabs: ["All", "Motion", "Video"],
      skills: "Skills",
      active: "Active",
      style1: "Kinetic Editorial",
      style1Sub: "Motion · 9:16 & 4:5",
      style2: "Split Frame",
      style2Sub: "Recipe · 9:16",
      style3: "Studio Demo",
      style3Sub: "Motion · 16:9",
      scriptSaved: "Script preserved · Undo",
      visualOnly: "Visual only",
      applyRecipe: "Apply recipe",
      recordTitle: "Record MP4",
      localGpu: "Local GPU",
      fmt916: "Reels · Shorts",
      fmt45: "Feed",
      fmt169: "Widescreen",
      verifiedMp4: "Verified MP4 · Frames & audio checked",
      localZeroCredits: "Rendered on this PC · Zero AI credits",
    },
  },
  "pt-BR": {
    dialogName: "Boas-vindas ao FrameAnything",
    langGroup: "Idioma da interface",
    skip: "Pular",
    back: "Voltar",
    next: "Próximo",
    getStarted: "Começar",
    connectAI: "Conectar IA",
    stepsLabel: "Passos do tutorial",
    stepAnnounce: (n, total, title) => `Passo ${n} de ${total}: ${title}`,
    langAnnounce: "Idioma alterado para Português (Brasil)",
    steps: [
      {
        id: "welcome",
        tab: "Boas-vindas",
        eyebrow: "Estúdio local de vídeo",
        title: "Dirija, edite e exporte vídeos no seu computador.",
        desc: "O FrameAnything reúne conversa com IA, estilos visuais, editor de linha do tempo e gravação local por GPU na mesma bancada. Escolha seu idioma acima e veja o fluxo principal.",
        points: [
          {
            Icon: HardDrive,
            lead: "Bancada local",
            text: "Projetos, mídias vinculadas e arquivos finais ficam neste computador.",
          },
          {
            Icon: Plug,
            lead: "Use suas contas de IA",
            text: "Conecte provedores compatíveis, ou teste a edição local antes de fazer login.",
          },
          {
            Icon: Film,
            lead: "MP4 real",
            text: "Acompanhe os ajustes ao vivo e grave arquivos H.264 conferidos no Cinetic Studio.",
          },
        ],
      },
      {
        id: "providers",
        tab: "Conectar IA",
        eyebrow: "Configurações · Provedores",
        title: "Conecte as ferramentas de IA que você já usa.",
        desc: "Abra Configurações → Provedores para conectar suas contas compatíveis neste PC e, se quiser, serviços de voz ou clipes. Troque o modelo direto no chat a qualquer momento.",
        points: [
          {
            Icon: MessageSquareText,
            lead: "Chat e edição de cenas",
            text: "Vincule Claude Code, Codex, Antigravity e outras contas compatíveis neste PC.",
          },
          {
            Icon: AudioLines,
            lead: "Voz e clipes (opcional)",
            text: "Conecte ElevenLabs para voz ou Higgsfield para clipes, conferindo o custo antes de gerar.",
          },
          {
            Icon: SlidersHorizontal,
            lead: "Controle explícito",
            text: "Escolha o modo Criar, Planejar ou Perguntar. Nada roda sem o seu comando.",
          },
        ],
      },
      {
        id: "chat-editor",
        tab: "Chat e Editor",
        eyebrow: "Chat e editor ao vivo",
        title: "Crie pelo chat e ajuste cada cena ao vivo.",
        desc: "Comece com uma ideia, traga clipes locais ou marque um ponto no quadro para pedir um ajuste exato. Compare a proposta antes de aplicar ou abra o Editor completo.",
        points: [
          {
            Icon: Undo2,
            lead: "Rascunhos revisáveis",
            text: "Mudanças da IA chegam como proposta para comparar, aplicar ou desfazer.",
          },
          {
            Icon: Crosshair,
            lead: "Direção no ponto certo",
            text: "Pause a prévia e marque uma região para posicionar legendas ou ajustar a cena.",
          },
          {
            Icon: SlidersHorizontal,
            lead: "Linha do tempo em 3 faixas",
            text: "Ajuste ordem das cenas, duração, enquadramento, tipografia e áudio juntos.",
          },
        ],
      },
      {
        id: "styles",
        tab: "Estilos",
        eyebrow: "Estilos e skills",
        title: "Troque o visual sem perder o seu roteiro.",
        desc: "Explore pacotes de motion originais e receitas de vídeo em Estilos. Teste cores e tipografia mantendo suas cenas ou monte a receita completa, sempre podendo desfazer.",
        points: [
          {
            Icon: Palette,
            lead: "Só visual ou receita completa",
            text: "Mantenha suas cenas ao trocar cores e visual, ou aplique o plano inteiro de cenas.",
          },
          {
            Icon: Layers,
            lead: "Motion original",
            text: "Legendas cinéticas, transições e enquadramentos prontos e totalmente editáveis.",
          },
          {
            Icon: BookOpen,
            lead: "Skills de vídeo no chat",
            text: "Abra Skills para consultar guias de direção criativa e inserir no seu pedido.",
          },
        ],
      },
      {
        id: "export",
        tab: "Exportar MP4",
        eyebrow: "Cinetic Studio · GPU local",
        title: "Exporte MP4 reais na sua placa de vídeo.",
        desc: "Use Gravar MP4 no editor ou no chat para gerar arquivos H.264 finais no Cinetic Studio. Enfileire vários formatos juntos sem gastar créditos de IA.",
        points: [
          {
            Icon: Film,
            lead: "Vários formatos juntos",
            text: "Exporte 9:16 (1080×1920), 4:5 (1080×1350) e 16:9 (1920×1080) do mesmo projeto.",
          },
          {
            Icon: Cpu,
            lead: "Entrega acelerada por GPU",
            text: "H.264 NVENC a 24, 30 ou 60 fps, com áudio estéreo AAC 48 kHz a −14 LUFS.",
          },
          {
            Icon: CheckCircle2,
            lead: "Saída conferida e mapa de cortes",
            text: "O Cinetic confere quadros e áudio e salva o edit.json junto de cada MP4.",
          },
        ],
      },
    ],
    svg: {
      nav: ["Campanhas", "Editor", "Estilos", "Vozes"],
      aiPill: "IA",
      chat: "Conversa",
      sceneReady: "Cena 01 · Pronta",
      apply: "Aplicar",
      composerPlaceholder: "Descreva o corte…",
      providersHeader: "Configurações · Provedores",
      localPc: "Neste PC",
      groupChat: "CHAT E EDIÇÃO DE CENAS",
      chatEdit: "Chat e edição",
      geminiChatEdit: "Gemini · Chat e edição",
      ready: "Pronta",
      session: "Sessão",
      connect: "Conectar",
      optionalMedia: "Mídia (opcional)",
      elevenVoice: "ElevenLabs · Voz",
      higgsClips: "Higgsfield · Clipes",
      modelInChat: "Modelo no chat",
      modes: ["Criar", "Planejar", "Perguntar"],
      promptLine1: "Deixe a abertura em 2 s",
      promptLine2: "e suba a legenda.",
      trail1: "Cena 01 · 2,0 s",
      trail2: "Legenda ajustada",
      draftReady: "Rascunho pronto",
      safeZone: "Área segura",
      compare: "Comparar",
      regionTag: "Região 52% × 34%",
      preview: "Prévia",
      styleTabs: ["Todos", "Motion", "Vídeos"],
      skills: "Skills",
      active: "Em uso",
      style1: "Editorial Cinético",
      style1Sub: "Motion · 9:16 e 4:5",
      style2: "Tela Dividida",
      style2Sub: "Receita · 9:16",
      style3: "Demo de Estúdio",
      style3Sub: "Motion · 16:9",
      scriptSaved: "Roteiro salvo · Desfaça",
      visualOnly: "Só visual",
      applyRecipe: "Aplicar receita",
      recordTitle: "Gravar MP4",
      localGpu: "GPU local",
      fmt916: "Vertical",
      fmt45: "Feed",
      fmt169: "Horizontal",
      verifiedMp4: "MP4 conferido · Quadros e áudio ok",
      localZeroCredits: "Gravado neste PC · Sem créditos de IA",
    },
  },
};

function BrandMark({ className }) {
  return (
    <svg className={className} viewBox="0 0 36 34" fill="#ff963e" aria-hidden="true" focusable="false">
      <path d="M8.6 4.6A3.8 3.8 0 0 1 12.2 2h21.1a1.3 1.3 0 0 1 1.2 1.9L32 9.2a3.1 3.1 0 0 1-2.8 1.8H7z" />
      <path d="M6 14h18.4a1.3 1.3 0 0 1 1.1 2l-3 5.1a3.6 3.6 0 0 1-3.1 1.8h-6.8L10 30a3.1 3.1 0 0 1-3 2H1.8a1.35 1.35 0 0 1-1.3-1.8z" />
    </svg>
  );
}

function WorkbenchIllustration({ s, uid }) {
  const frameGrad = `${uid}-wb-frame`;
  return (
    <svg className="st-wt-svg" viewBox="0 0 440 310" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={frameGrad} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#263345" />
          <stop offset="100%" stopColor="#12161e" />
        </linearGradient>
      </defs>

      {/* Studio Shell */}
      <rect x="14" y="14" width="412" height="282" rx="14" fill="#181a1f" stroke="#393c46" />
      <line x1="15" y1="50" x2="425" y2="50" stroke="#2c2f37" />

      {/* Topbar: Brand Mark + Nav + AI Toggle */}
      <g transform="translate(26 24) scale(0.46)">
        <path d="M8.6 4.6A3.8 3.8 0 0 1 12.2 2h21.1a1.3 1.3 0 0 1 1.2 1.9L32 9.2a3.1 3.1 0 0 1-2.8 1.8H7z" fill="#ff963e" />
        <path d="M6 14h18.4a1.3 1.3 0 0 1 1.1 2l-3 5.1a3.6 3.6 0 0 1-3.1 1.8h-6.8L10 30a3.1 3.1 0 0 1-3 2H1.8a1.35 1.35 0 0 1-1.3-1.8z" fill="#ff963e" />
      </g>
      <text x="108" y="35" textAnchor="middle" fill="#9ea3b2" fontSize="8.5" fontWeight="600">{s.nav[0]}</text>
      <text x="166" y="35" textAnchor="middle" fill="#f5f6f8" fontSize="8.5" fontWeight="700">{s.nav[1]}</text>
      <rect x="151" y="47" width="30" height="3" rx="1.5" fill="#f59e42" />
      <text x="216" y="35" textAnchor="middle" fill="#9ea3b2" fontSize="8.5" fontWeight="600">{s.nav[2]}</text>
      <text x="262" y="35" textAnchor="middle" fill="#9ea3b2" fontSize="8.5" fontWeight="600">{s.nav[3]}</text>

      <rect x="378" y="23" width="34" height="19" rx="6" fill="#3a2e22" stroke="#f59e42" strokeOpacity="0.45" />
      <text x="395" y="35.5" textAnchor="middle" fill="#ffbe76" fontSize="8.5" fontWeight="700">{s.aiPill}</text>

      {/* Left: Stage + 3-Track Timeline */}
      <rect x="26" y="61" width="242" height="154" rx="10" fill="#101216" stroke="#292c34" />
      {/* 9:16 Preview Canvas */}
      <rect x="108" y="69" width="78" height="138" rx="8" fill={`url(#${frameGrad})`} stroke="#4d5260" />
      {/* Abstract studio visual inside 9:16 frame */}
      <circle cx="157" cy="108" r="18" fill="#f59e42" fillOpacity="0.18" />
      <circle cx="157" cy="108" r="10" fill="#f59e42" fillOpacity="0.82" />
      <path d="M109 154 Q138 134 185 152 L185 206 L109 206 Z" fill="#18202c" />
      <path d="M109 170 Q144 156 185 168" stroke="#6d819c" strokeOpacity="0.45" strokeWidth="1" />
      {/* Safe-frame corners */}
      <path d="M116 81 V76 H121 M178 81 V76 H173 M116 194 V199 H121 M178 194 V199 H173" stroke="#f59e42" strokeOpacity="0.7" strokeWidth="1.2" strokeLinecap="round" />
      {/* Kinetic caption bars */}
      <rect x="120" y="168" width="54" height="12" rx="3" fill="#f5f6f8" />
      <rect x="126" y="172.5" width="42" height="3" rx="1.5" fill="#181a1f" />
      <rect x="129" y="185" width="36" height="4" rx="2" fill="#f59e42" />

      {/* 3-Track NLE Timeline */}
      <rect x="26" y="223" width="242" height="61" rx="9" fill="#13151a" stroke="#2d3039" />
      <text x="36" y="238" className="st-wt-svg-mono" fill="#8f94a3" fontSize="7.5" fontWeight="700">V1</text>
      <rect x="52" y="229" width="66" height="12" rx="3" fill="#374c66" />
      <rect x="121" y="229" width="56" height="12" rx="3" fill="#2d3b4d" />
      <rect x="180" y="229" width="78" height="12" rx="3" fill="#374c66" />

      <text x="36" y="255" className="st-wt-svg-mono" fill="#8f94a3" fontSize="7.5" fontWeight="700">T1</text>
      <rect x="52" y="246" width="96" height="12" rx="3" fill="#5b4632" />
      <rect x="152" y="246" width="92" height="12" rx="3" fill="#4d3d2e" />

      <text x="36" y="272" className="st-wt-svg-mono" fill="#8f94a3" fontSize="7.5" fontWeight="700">A1</text>
      <rect x="52" y="263" width="206" height="12" rx="3" fill="#3b2c1d" />
      <path
        d="M58 269 L66 266 L73 271 L81 265 L89 272 L97 267 L105 270 L114 265 L122 271 L131 266 L139 272 L149 266 L158 271 L167 265 L176 270 L185 266 L195 271 L205 266 L215 271 L226 266 L237 270 L248 267"
        stroke="#f59e42"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.82"
      />

      {/* Playhead */}
      <polygon points="145,223 153,223 149,229" fill="#f59e42" />
      <line x1="149" y1="227" x2="149" y2="283" stroke="#f59e42" strokeWidth="1.6" />

      {/* Right: Docked AI Chat Rail */}
      <line x1="280" y1="51" x2="280" y2="295" stroke="#2c2f37" />
      <circle cx="294" cy="69" r="3.5" fill="#4ec985" className="st-wt-svg-pulse" />
      <text x="304" y="72" fill="#f5f6f8" fontSize="9.5" fontWeight="700">{s.chat}</text>

      {/* User bubble */}
      <rect x="290" y="84" width="124" height="32" rx="9" fill="#292c34" />
      <rect x="300" y="94" width="84" height="4" rx="2" fill="#c7cbd6" />
      <rect x="300" y="103" width="58" height="4" rx="2" fill="#898e9d" />

      {/* AI response + proposal */}
      <rect x="290" y="126" width="124" height="72" rx="10" fill="#1e2128" stroke="#363a45" />
      <circle cx="301" cy="140" r="3" fill="#f59e42" />
      <text x="309" y="143" fill="#f5f6f8" fontSize="8.2" fontWeight="650">{s.sceneReady}</text>
      <rect x="300" y="153" width="98" height="3.5" rx="1.75" fill="#7d8291" />
      <rect x="300" y="162" width="76" height="3.5" rx="1.75" fill="#636877" />
      <rect x="352" y="174" width="52" height="16" rx="5" fill="#f59e42" />
      <text x="378" y="185" textAnchor="middle" fill="#1c1206" fontSize="8" fontWeight="750">{s.apply}</text>

      {/* Chat Composer */}
      <rect x="290" y="222" width="124" height="62" rx="12" fill="#23262e" stroke="#4c505c" />
      <text x="301" y="241" fill="#9ea3b2" fontSize="8.2">{s.composerPlaceholder}</text>
      <rect x="300" y="261" width="48" height="14" rx="5" fill="#17191e" stroke="#353944" />
      <circle cx="308" cy="268" r="2.5" fill="#4ec985" />
      <rect x="314" y="266.5" width="26" height="3" rx="1.5" fill="#a2a7b6" />
      <circle cx="397" cy="268" r="9" fill="#f59e42" />
      <path d="M394 268 H400 M397.5 265 L400.5 268 L397.5 271" stroke="#1c1206" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ProvidersIllustration({ s }) {
  return (
    <svg className="st-wt-svg" viewBox="0 0 440 310" fill="none" aria-hidden="true" focusable="false">
      {/* Main Settings Surface */}
      <rect x="18" y="14" width="404" height="282" rx="14" fill="#181a1f" stroke="#393c46" />
      <text x="34" y="38" fill="#f5f6f8" fontSize="10.8" fontWeight="750">{s.providersHeader}</text>
      <rect x="338" y="24" width="68" height="20" rx="6" fill="#13151a" stroke="#323540" />
      <text x="372" y="37" textAnchor="middle" className="st-wt-svg-mono" fill="#a7acb9" fontSize="8.2">{s.localPc}</text>
      <line x1="19" y1="53" x2="421" y2="53" stroke="#2c2f37" />

      {/* AI Providers Group */}
      <rect x="32" y="62" width="376" height="130" rx="11" fill="#1e2128" stroke="#323641" />
      <text x="46" y="79" className="st-wt-svg-mono" fill="#9297a6" fontSize="7.6" fontWeight="700" letterSpacing="0.06em">{s.groupChat}</text>

      {/* Row 1: Claude Code (Connected) */}
      <rect x="40" y="87" width="360" height="31" rx="8" fill="#2c2620" stroke="#f59e42" strokeOpacity="0.45" />
      <rect x="49" y="92.5" width="20" height="20" rx="5" fill="#211b17" />
      {/* Starburst glyph */}
      <g stroke="#e0805c" strokeWidth="1.5" strokeLinecap="round">
        <line x1="59" y1="97" x2="59" y2="108" />
        <line x1="53.5" y1="102.5" x2="64.5" y2="102.5" />
        <line x1="55" y1="98.5" x2="63" y2="106.5" />
        <line x1="63" y1="98.5" x2="55" y2="106.5" />
      </g>
      <text x="78" y="101" fill="#f5f6f8" fontSize="9.2" fontWeight="700">Claude Code</text>
      <text x="78" y="112" fill="#a5aab8" fontSize="7.6">{s.chatEdit}</text>
      <circle cx="268" cy="102.5" r="3" fill="#4ec985" className="st-wt-svg-pulse" />
      <text x="276" y="105.5" fill="#63d997" fontSize="8.3" fontWeight="650">{s.ready}</text>
      <rect x="330" y="93" width="62" height="19" rx="6" fill="#1b1d23" stroke="#3c404b" />
      <text x="361" y="105.5" textAnchor="middle" fill="#c7cbd6" fontSize="8" fontWeight="600">{s.session}</text>

      {/* Row 2: Codex */}
      <rect x="40" y="122" width="360" height="29" rx="7" fill="#181a20" />
      <rect x="49" y="126.5" width="20" height="20" rx="5" fill="#252831" />
      <polygon points="59,130 64.5,133.2 64.5,139.8 59,143 53.5,139.8 53.5,133.2" stroke="#dce0ea" strokeWidth="1.35" />
      <circle cx="59" cy="136.5" r="2" fill="#dce0ea" />
      <text x="78" y="135" fill="#f5f6f8" fontSize="9.2" fontWeight="700">Codex</text>
      <text x="78" y="145.5" fill="#9ea3b2" fontSize="7.6">{s.chatEdit}</text>
      <rect x="330" y="127" width="62" height="19" rx="6" fill="#f59e42" />
      <text x="361" y="139.5" textAnchor="middle" fill="#1c1206" fontSize="8" fontWeight="750">{s.connect}</text>

      {/* Row 3: Antigravity */}
      <rect x="40" y="155" width="360" height="29" rx="7" fill="#181a20" />
      <rect x="49" y="159.5" width="20" height="20" rx="5" fill="#222733" />
      <path d="M54 174 L59 163 L64 174 M56 171 H62" stroke="#9ec5ff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="78" y="168" fill="#f5f6f8" fontSize="9.2" fontWeight="700">Antigravity</text>
      <text x="78" y="178.5" fill="#9ea3b2" fontSize="7.6">{s.geminiChatEdit}</text>
      <rect x="330" y="160" width="62" height="19" rx="6" fill="#272a33" stroke="#3c404b" />
      <text x="361" y="172.5" textAnchor="middle" fill="#e1e4ec" fontSize="8" fontWeight="600">{s.connect}</text>

      {/* Optional Media Services */}
      <rect x="32" y="199" width="376" height="36" rx="10" fill="#1b1d24" stroke="#2f323c" />
      <text x="45" y="220" fill="#a2a7b6" fontSize="8.3" fontWeight="600">{s.optionalMedia}</text>

      <rect x="174" y="206" width="110" height="22" rx="6" fill="#14161b" stroke="#323540" />
      <path d="M184 217 V214 M187.5 220 V211 M191 218.5 V212.5" stroke="#f59e42" strokeWidth="1.35" strokeLinecap="round" />
      <text x="198" y="220" fill="#d8dce6" fontSize="8" fontWeight="600">{s.elevenVoice}</text>

      <rect x="290" y="206" width="110" height="22" rx="6" fill="#14161b" stroke="#323540" />
      <rect x="299" y="213" width="9" height="8" rx="1.5" stroke="#f59e42" strokeWidth="1.25" />
      <text x="314" y="220" fill="#d8dce6" fontSize="8" fontWeight="600">{s.higgsClips}</text>

      {/* Flow Line */}
      <line x1="220" y1="235" x2="220" y2="248" stroke="#f59e42" strokeWidth="1.4" strokeDasharray="2 2" />

      {/* Bottom: Model & Mode Switcher inside Chat */}
      <rect x="32" y="248" width="376" height="36" rx="10" fill="#22252d" stroke="#f59e42" strokeOpacity="0.55" />
      <circle cx="47" cy="266" r="3.5" fill="#4ec985" />
      <text x="57" y="269" fill="#f5f6f8" fontSize="8.8" fontWeight="650">{s.modelInChat}</text>

      <rect x="224" y="255" width="54" height="22" rx="6" fill="#f59e42" />
      <text x="251" y="269" textAnchor="middle" fill="#1c1206" fontSize="8.2" fontWeight="750">{s.modes[0]}</text>
      <rect x="282" y="255" width="58" height="22" rx="6" fill="#17191f" stroke="#363a45" />
      <text x="311" y="269" textAnchor="middle" fill="#b7bcc9" fontSize="8.2" fontWeight="600">{s.modes[1]}</text>
      <rect x="344" y="255" width="56" height="22" rx="6" fill="#17191f" stroke="#363a45" />
      <text x="372" y="269" textAnchor="middle" fill="#b7bcc9" fontSize="8.2" fontWeight="600">{s.modes[2]}</text>
    </svg>
  );
}

function ChatEditorIllustration({ s, uid }) {
  const monitorGrad = `${uid}-ce-mon`;
  return (
    <svg className="st-wt-svg" viewBox="0 0 440 310" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={monitorGrad} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#253447" />
          <stop offset="100%" stopColor="#10141c" />
        </linearGradient>
      </defs>

      {/* Left Card: Chat + Proposal */}
      <rect x="16" y="16" width="196" height="278" rx="13" fill="#1a1c22" stroke="#383b45" />
      <text x="30" y="38" fill="#f5f6f8" fontSize="10" fontWeight="750">{s.chat}</text>
      <rect x="150" y="25" width="48" height="18" rx="6" fill="#3a2e22" stroke="#f59e42" strokeOpacity="0.5" />
      <text x="174" y="37" textAnchor="middle" fill="#ffbe76" fontSize="8" fontWeight="700">{s.modes[0]}</text>
      <line x1="17" y1="50" x2="211" y2="50" stroke="#2c2f37" />

      {/* User message */}
      <rect x="28" y="60" width="172" height="44" rx="10" fill="#2a2d36" />
      <text x="39" y="78" fill="#f5f6f8" fontSize="8.5" fontWeight="600">{s.promptLine1}</text>
      <text x="39" y="92" fill="#d0d4df" fontSize="8.5" fontWeight="600">{s.promptLine2}</text>

      {/* AI Action Trail */}
      <line x1="36" y1="122" x2="36" y2="140" stroke="#3b3f4a" strokeWidth="1.2" />
      <circle cx="36" cy="119" r="3.5" fill="#4ec985" />
      <text x="46" y="122" fill="#b7bcc9" fontSize="8.2" fontWeight="600">{s.trail1}</text>
      <circle cx="36" cy="141" r="3.5" fill="#4ec985" />
      <text x="46" y="144" fill="#b7bcc9" fontSize="8.2" fontWeight="600">{s.trail2}</text>

      {/* Proposal Card */}
      <rect x="28" y="158" width="172" height="72" rx="10" fill="#21242c" stroke="#f59e42" strokeOpacity="0.55" />
      <circle cx="39" cy="173" r="3" fill="#f59e42" />
      <text x="47" y="176" fill="#f5f6f8" fontSize="8.8" fontWeight="700">{s.draftReady}</text>
      <rect x="38" y="185" width="34" height="14" rx="4" fill="#16181d" />
      <text x="55" y="194.5" textAnchor="middle" className="st-wt-svg-mono" fill="#ffbe76" fontSize="7.4">2.0s</text>
      <rect x="76" y="185" width="32" height="14" rx="4" fill="#16181d" />
      <text x="92" y="194.5" textAnchor="middle" className="st-wt-svg-mono" fill="#c4c8d4" fontSize="7.4">9:16</text>
      <rect x="112" y="185" width="76" height="14" rx="4" fill="#16181d" />
      <text x="150" y="194.5" textAnchor="middle" fill="#63d997" fontSize="7.3" fontWeight="600">{s.safeZone}</text>

      <rect x="38" y="205" width="74" height="18" rx="6" fill="#2b2e37" stroke="#424652" />
      <text x="75" y="216.5" textAnchor="middle" fill="#e1e4ec" fontSize="8" fontWeight="650">{s.compare}</text>
      <rect x="118" y="205" width="72" height="18" rx="6" fill="#f59e42" />
      <text x="154" y="216.5" textAnchor="middle" fill="#1c1206" fontSize="8" fontWeight="750">{s.apply}</text>

      {/* Target Chip */}
      <rect x="28" y="242" width="172" height="38" rx="10" fill="#15171c" stroke="#31343f" />
      <circle cx="42" cy="261" r="5" stroke="#f59e42" strokeWidth="1.2" />
      <line x1="42" y1="254" x2="42" y2="268" stroke="#f59e42" strokeWidth="1.1" />
      <line x1="35" y1="261" x2="49" y2="261" stroke="#f59e42" strokeWidth="1.1" />
      <text x="55" y="264" className="st-wt-svg-mono" fill="#dce0ea" fontSize="8.3">{s.regionTag}</text>

      {/* Sync Arrow */}
      <path d="M214 154 H226 M222 150 L226.5 154 L222 158" stroke="#f59e42" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

      {/* Right Card: Live Monitor + Timeline */}
      <rect x="228" y="16" width="196" height="278" rx="13" fill="#1a1c22" stroke="#383b45" />
      <text x="242" y="38" fill="#f5f6f8" fontSize="10" fontWeight="750">{s.preview}</text>
      <text x="410" y="38" textAnchor="end" className="st-wt-svg-mono" fill="#ffbe76" fontSize="8.8" fontWeight="650">00:01.4</text>
      <line x1="229" y1="50" x2="423" y2="50" stroke="#2c2f37" />

      {/* Monitor Well */}
      <rect x="240" y="59" width="172" height="146" rx="9" fill="#0f1115" stroke="#292c34" />
      <rect x="285" y="66" width="82" height="132" rx="8" fill={`url(#${monitorGrad})`} stroke="#4c5160" />
      {/* Safe-zone rectangle */}
      <rect x="293" y="82" width="66" height="96" rx="3" stroke="#4ec985" strokeOpacity="0.5" strokeDasharray="3 2" />
      {/* Abstract studio visual */}
      <path d="M286 156 Q318 134 366 150 L366 197 L286 197 Z" fill="#17202d" />
      {/* Lifted caption pill */}
      <rect x="298" y="99" width="56" height="15" rx="4" fill="#f5f6f8" />
      <rect x="305" y="105" width="42" height="3.5" rx="1.75" fill="#181a1f" />
      {/* Amber Crosshair Target Pin */}
      <circle cx="326" cy="106" r="14" stroke="#f59e42" strokeOpacity="0.45" strokeWidth="1.2" className="st-wt-svg-pulse" />
      <circle cx="326" cy="106" r="4" fill="#f59e42" />
      <line x1="326" y1="88" x2="326" y2="95" stroke="#f59e42" strokeWidth="1.3" strokeLinecap="round" />
      <line x1="326" y1="117" x2="326" y2="124" stroke="#f59e42" strokeWidth="1.3" strokeLinecap="round" />
      <line x1="308" y1="106" x2="315" y2="106" stroke="#f59e42" strokeWidth="1.3" strokeLinecap="round" />
      <line x1="337" y1="106" x2="344" y2="106" stroke="#f59e42" strokeWidth="1.3" strokeLinecap="round" />

      {/* 3-Track Timeline */}
      <rect x="240" y="213" width="172" height="69" rx="9" fill="#13151a" stroke="#2d3039" />
      <text x="249" y="230" className="st-wt-svg-mono" fill="#8f94a3" fontSize="7.4" fontWeight="700">V1</text>
      <rect x="265" y="221" width="50" height="13" rx="3" fill="#3a506b" />
      <rect x="318" y="221" width="42" height="13" rx="3" fill="#2d3c4f" />
      <rect x="363" y="221" width="40" height="13" rx="3" fill="#3a506b" />

      <text x="249" y="249" className="st-wt-svg-mono" fill="#8f94a3" fontSize="7.4" fontWeight="700">T1</text>
      <rect x="265" y="240" width="70" height="13" rx="3" fill="#634b33" stroke="#f59e42" strokeOpacity="0.85" />
      <rect x="339" y="240" width="64" height="13" rx="3" fill="#4f3e2e" />

      <text x="249" y="268" className="st-wt-svg-mono" fill="#8f94a3" fontSize="7.4" fontWeight="700">A1</text>
      <rect x="265" y="259" width="138" height="13" rx="3" fill="#3b2c1d" />
      <path
        d="M271 266 L278 262 L285 269 L292 263 L299 268 L307 262 L315 269 L323 263 L331 268 L339 262 L347 269 L355 263 L363 268 L372 263 L381 268 L390 264 L397 267"
        stroke="#f59e42"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.85"
      />

      {/* Playhead */}
      <polygon points="309,213 317,213 313,219" fill="#f59e42" />
      <line x1="313" y1="217" x2="313" y2="281" stroke="#f59e42" strokeWidth="1.6" />
    </svg>
  );
}

function StylesIllustration({ s }) {
  return (
    <svg className="st-wt-svg" viewBox="0 0 440 310" fill="none" aria-hidden="true" focusable="false">
      <rect x="16" y="14" width="408" height="282" rx="14" fill="#181a1f" stroke="#393c46" />

      {/* Top Filter Toolbar */}
      <rect x="28" y="24" width="48" height="22" rx="7" fill="#14161b" />
      <text x="52" y="38" textAnchor="middle" fill="#9ea3b2" fontSize="8.4" fontWeight="600">{s.styleTabs[0]}</text>
      <rect x="80" y="24" width="60" height="22" rx="7" fill="#3a2e22" stroke="#f59e42" strokeOpacity="0.55" />
      <text x="110" y="38" textAnchor="middle" fill="#ffbe76" fontSize="8.4" fontWeight="700">{s.styleTabs[1]}</text>
      <rect x="144" y="24" width="54" height="22" rx="7" fill="#14161b" />
      <text x="171" y="38" textAnchor="middle" fill="#9ea3b2" fontSize="8.4" fontWeight="600">{s.styleTabs[2]}</text>

      <rect x="342" y="24" width="68" height="22" rx="7" fill="#23262f" stroke="#3b3f4b" />
      <path d="M354 31 H360 A2 2 0 0 1 362 33 V39 H354 Z M362 33 A2 2 0 0 1 364 31 H368 V39 H362" stroke="#f59e42" strokeWidth="1.15" strokeLinejoin="round" />
      <text x="389" y="38" textAnchor="middle" fill="#e5e7ef" fontSize="8.4" fontWeight="650">{s.skills}</text>
      <line x1="17" y1="56" x2="423" y2="56" stroke="#2c2f37" />

      {/* Card 1: Selected Motion Pack */}
      <rect x="28" y="67" width="120" height="162" rx="11" fill="#21242c" stroke="#f59e42" strokeWidth="1.5" />
      <rect x="34" y="73" width="108" height="96" rx="8" fill="#141820" />
      {/* Kinetic diagonal ribbons */}
      <polygon points="48,73 68,73 50,169 34,169" fill="#f59e42" fillOpacity="0.22" />
      <polygon points="72,73 92,73 74,169 54,169" fill="#f59e42" fillOpacity="0.44" />
      <text x="88" y="132" textAnchor="middle" fill="#f5f6f8" fontSize="25" fontWeight="800" letterSpacing="-0.05em">Aa</text>
      <rect x="40" y="79" width="46" height="16" rx="5" fill="#f59e42" />
      <text x="63" y="90" textAnchor="middle" fill="#1c1206" fontSize="7.6" fontWeight="750">{s.active}</text>
      {/* Swatches */}
      <circle cx="42" cy="182" r="5" fill="#f59e42" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="51" cy="182" r="5" fill="#f2ede4" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="60" cy="182" r="5" fill="#2c3e55" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="69" cy="182" r="5" fill="#17191f" stroke="#454a57" strokeWidth="1.2" />
      <text x="36" y="203" fill="#f5f6f8" fontSize="8.8" fontWeight="700">{s.style1}</text>
      <text x="36" y="216" fill="#a2a7b6" fontSize="7.6">{s.style1Sub}</text>

      {/* Card 2: Split Frame Recipe */}
      <rect x="160" y="67" width="120" height="162" rx="11" fill="#1d2027" stroke="#333742" />
      <rect x="166" y="73" width="108" height="96" rx="8" fill="#151923" />
      <rect x="166" y="73" width="108" height="46" rx="8" fill="#1e2a3b" />
      <circle cx="220" cy="96" r="13" stroke="#9ec5ff" strokeWidth="1.5" strokeOpacity="0.8" />
      <line x1="166" y1="121" x2="274" y2="121" stroke="#0d0f13" strokeWidth="2.5" />
      <rect x="184" y="137" width="72" height="12" rx="3" fill="#e7c89b" fillOpacity="0.9" />
      <rect x="172" y="150" width="32" height="13" rx="4" fill="#0b0d11" fillOpacity="0.85" />
      <text x="188" y="159.5" textAnchor="middle" className="st-wt-svg-mono" fill="#e5e7ef" fontSize="7.4">0:06</text>
      <circle cx="174" cy="182" r="5" fill="#7ca7d6" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="183" cy="182" r="5" fill="#e7c89b" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="192" cy="182" r="5" fill="#2c374b" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="201" cy="182" r="5" fill="#14171f" stroke="#454a57" strokeWidth="1.2" />
      <text x="168" y="203" fill="#f5f6f8" fontSize="8.8" fontWeight="700">{s.style2}</text>
      <text x="168" y="216" fill="#a2a7b6" fontSize="7.6">{s.style2Sub}</text>

      {/* Card 3: Widescreen Studio Demo */}
      <rect x="292" y="67" width="120" height="162" rx="11" fill="#1d2027" stroke="#333742" />
      <rect x="298" y="73" width="108" height="96" rx="8" fill="#15151c" />
      <rect x="307" y="92" width="90" height="54" rx="5" fill="#242330" stroke="#47455a" />
      <rect x="316" y="103" width="36" height="32" rx="4" fill="#3a374c" />
      <rect x="358" y="106" width="30" height="5" rx="2.5" fill="#e8a87c" />
      <rect x="358" y="116" width="24" height="4" rx="2" fill="#9ea3b2" />
      <rect x="358" y="125" width="20" height="4" rx="2" fill="#737887" />
      <rect x="373" y="79" width="27" height="13" rx="4" fill="#0b0d11" fillOpacity="0.85" />
      <text x="386.5" y="88.5" textAnchor="middle" className="st-wt-svg-mono" fill="#d8dce6" fontSize="7.2">16:9</text>
      <circle cx="306" cy="182" r="5" fill="#e8a87c" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="315" cy="182" r="5" fill="#d8d6cf" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="324" cy="182" r="5" fill="#383546" stroke="#181a1f" strokeWidth="1.2" />
      <circle cx="333" cy="182" r="5" fill="#18171e" stroke="#454a57" strokeWidth="1.2" />
      <text x="300" y="203" fill="#f5f6f8" fontSize="8.8" fontWeight="700">{s.style3}</text>
      <text x="300" y="216" fill="#a2a7b6" fontSize="7.6">{s.style3Sub}</text>

      {/* Bottom Action Bar: Visual Only vs Apply Recipe */}
      <rect x="28" y="241" width="384" height="42" rx="10" fill="#1e2128" stroke="#323641" />
      <text x="41" y="265" fill="#a2a7b6" fontSize="8.2" fontWeight="600">{s.scriptSaved}</text>

      <rect x="216" y="250" width="84" height="24" rx="7" fill="#282b34" stroke="#454957" />
      <text x="258" y="265" textAnchor="middle" fill="#eceef4" fontSize="8.2" fontWeight="650">{s.visualOnly}</text>

      <rect x="308" y="250" width="94" height="24" rx="7" fill="#f59e42" />
      <text x="355" y="265" textAnchor="middle" fill="#1c1206" fontSize="8.2" fontWeight="750">{s.applyRecipe}</text>
    </svg>
  );
}

function GpuExportIllustration({ s }) {
  return (
    <svg className="st-wt-svg" viewBox="0 0 440 310" fill="none" aria-hidden="true" focusable="false">
      {/* Cinetic Recorder Frame */}
      <rect x="18" y="14" width="404" height="282" rx="14" fill="#181a1f" stroke="#393c46" />
      <text x="34" y="31" className="st-wt-svg-mono" fill="#f59e42" fontSize="7.6" fontWeight="700" letterSpacing="0.06em">CINETIC STUDIO</text>
      <text x="34" y="45" fill="#f5f6f8" fontSize="11.2" fontWeight="750">{s.recordTitle}</text>

      <rect x="322" y="24" width="84" height="22" rx="7" fill="#13221a" stroke="#4ec985" strokeOpacity="0.45" />
      <circle cx="335" cy="35" r="3" fill="#4ec985" className="st-wt-svg-pulse" />
      <text x="344" y="38" fill="#7be3a8" fontSize="8.3" fontWeight="650">{s.localGpu}</text>
      <line x1="19" y1="56" x2="421" y2="56" stroke="#2c2f37" />

      {/* 3 Aspect Format Cards */}
      {/* 9:16 (Selected) */}
      <rect x="32" y="67" width="118" height="72" rx="10" fill="#29231d" stroke="#f59e42" strokeWidth="1.4" />
      <rect x="44" y="84" width="16" height="28" rx="3" stroke="#f59e42" strokeWidth="1.6" />
      <text x="69" y="95" fill="#f5f6f8" fontSize="10" fontWeight="750">9:16</text>
      <text x="69" y="108" className="st-wt-svg-mono" fill="#c4c8d4" fontSize="7.8">1080×1920</text>
      <text x="69" y="121" fill="#ffbe76" fontSize="7.5" fontWeight="600">{s.fmt916}</text>
      <circle cx="137" cy="80" r="6.5" fill="#f59e42" />
      <path d="M134 80 L136.2 82.2 L140.2 78" stroke="#1c1206" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />

      {/* 4:5 (Selected) */}
      <rect x="161" y="67" width="118" height="72" rx="10" fill="#29231d" stroke="#f59e42" strokeWidth="1.4" />
      <rect x="172" y="86" width="20" height="25" rx="3" stroke="#f59e42" strokeWidth="1.6" />
      <text x="200" y="95" fill="#f5f6f8" fontSize="10" fontWeight="750">4:5</text>
      <text x="200" y="108" className="st-wt-svg-mono" fill="#c4c8d4" fontSize="7.8">1080×1350</text>
      <text x="200" y="121" fill="#ffbe76" fontSize="7.5" fontWeight="600">{s.fmt45}</text>
      <circle cx="266" cy="80" r="6.5" fill="#f59e42" />
      <path d="M263 80 L265.2 82.2 L269.2 78" stroke="#1c1206" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />

      {/* 16:9 */}
      <rect x="290" y="67" width="118" height="72" rx="10" fill="#1e2128" stroke="#353844" />
      <rect x="301" y="91" width="26" height="16" rx="3" stroke="#9ea3b2" strokeWidth="1.5" />
      <text x="335" y="95" fill="#f5f6f8" fontSize="10" fontWeight="750">16:9</text>
      <text x="335" y="108" className="st-wt-svg-mono" fill="#a2a7b6" fontSize="7.8">1920×1080</text>
      <text x="335" y="121" fill="#9ea3b2" fontSize="7.5" fontWeight="600">{s.fmt169}</text>

      {/* Hardware Pipeline Panel */}
      <rect x="32" y="151" width="376" height="76" rx="11" fill="#1e2128" stroke="#333742" />
      <text x="46" y="172" className="st-wt-svg-mono" fill="#f5f6f8" fontSize="8.6" fontWeight="700">H.264 NVENC · 24 / 30 / 60 fps</text>
      <text x="394" y="172" textAnchor="end" className="st-wt-svg-mono" fill="#ffbe76" fontSize="8.4" fontWeight="650">AAC 48 kHz · −14 LUFS</text>

      {/* Progress Track */}
      <rect x="46" y="185" width="348" height="7" rx="3.5" fill="#2c303a" />
      <rect x="46" y="185" width="348" height="7" rx="3.5" fill="#f59e42" />

      {/* Verification Row */}
      <circle cx="52" cy="210" r="6" fill="#162d21" stroke="#4ec985" strokeWidth="1.2" />
      <path d="M49.5 210 L51.3 211.8 L54.8 208.2" stroke="#4ec985" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="64" y="213" fill="#dce0ea" fontSize="8.4" fontWeight="600">{s.verifiedMp4}</text>
      <rect x="344" y="201" width="50" height="17" rx="5" fill="#14161b" stroke="#323540" />
      <text x="369" y="212.5" textAnchor="middle" className="st-wt-svg-mono" fill="#b4b9c7" fontSize="7.6">edit.json</text>

      {/* Local Privacy / Zero Credits Strip */}
      <rect x="32" y="239" width="376" height="42" rx="10" fill="#14161b" stroke="#2c2f38" />
      <rect x="46" y="253" width="16" height="14" rx="3" stroke="#9ea3b2" strokeWidth="1.3" />
      <line x1="46" y1="262" x2="62" y2="262" stroke="#9ea3b2" strokeWidth="1.2" />
      <circle cx="58" cy="264.5" r="1" fill="#4ec985" />
      <text x="71" y="263" fill="#b7bcc9" fontSize="8.6" fontWeight="600">{s.localZeroCredits}</text>

      <rect x="348" y="249" width="48" height="22" rx="6" fill="#f59e42" />
      <text x="372" y="263.5" textAnchor="middle" className="st-wt-svg-mono" fill="#1c1206" fontSize="8.8" fontWeight="800">MP4</text>
    </svg>
  );
}

const SCENES = [
  WorkbenchIllustration,
  ProvidersIllustration,
  ChatEditorIllustration,
  StylesIllustration,
  GpuExportIllustration,
];

export default function WelcomeTour({ locale = "en", onLocaleChange, onEnd }) {
  const lang = locale === "pt-BR" ? "pt-BR" : "en";
  const copy = COPY[lang];
  const steps = copy.steps;
  const totalSteps = steps.length;
  const lastIndex = totalSteps - 1;

  const [step, setStep] = useState(0);
  const [dir, setDir] = useState("next");
  const [announcement, setAnnouncement] = useState("");

  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const primaryRef = useRef(null);
  const tabRefs = useRef([]);
  const langRefs = useRef([]);
  const backdropDownRef = useRef(false);
  const touchStartRef = useRef(null);

  const uid = useId();
  const dialogTitleId = `${uid}-dialog-title`;
  const descId = `${uid}-desc`;
  const panelId = `${uid}-panel`;
  const tabId = index => `${uid}-tab-${index}`;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    if (!dialog.open) dialog.showModal();
    dialog.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus({ preventScroll: true });
      }
    };
  }, []);

  const endTour = useCallback(reason => {
    onEnd?.(reason);
  }, [onEnd]);

  const goToStep = useCallback((nextIndex, options = {}) => {
    const clamped = Math.max(0, Math.min(lastIndex, nextIndex));
    if (clamped === step) return;
    setDir(clamped > step ? "next" : "back");
    setStep(clamped);
    setAnnouncement(copy.stepAnnounce(clamped + 1, totalSteps, steps[clamped].title));
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (options.focusTab) {
      requestAnimationFrame(() => tabRefs.current[clamped]?.focus({ preventScroll: true }));
    } else if (options.fromBack && clamped === 0) {
      requestAnimationFrame(() => primaryRef.current?.focus({ preventScroll: true }));
    }
  }, [copy, lastIndex, step, steps, totalSteps]);

  const handleLocaleSelect = nextLocale => {
    if (nextLocale === lang) return;
    onLocaleChange?.(nextLocale);
    setAnnouncement(COPY[nextLocale].langAnnounce);
  };

  const handleLangKeyDown = (e, index) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const nextIdx = index === 0 ? 1 : 0;
    handleLocaleSelect(nextIdx === 0 ? "en" : "pt-BR");
    langRefs.current[nextIdx]?.focus({ preventScroll: true });
  };

  const handleDialogKeyDown = e => {
    e.stopPropagation();
    if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest('[role="tablist"], .st-wt-lang')) return;
    }
    if (e.key === "ArrowRight" && step < lastIndex) {
      e.preventDefault();
      goToStep(step + 1);
    } else if (e.key === "ArrowLeft" && step > 0) {
      e.preventDefault();
      goToStep(step - 1);
    }
  };

  const handleTabKeyDown = (e, index) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goToStep((index + 1) % totalSteps, { focusTab: true });
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goToStep((index - 1 + totalSteps) % totalSteps, { focusTab: true });
    } else if (e.key === "Home") {
      e.preventDefault();
      goToStep(0, { focusTab: true });
    } else if (e.key === "End") {
      e.preventDefault();
      goToStep(lastIndex, { focusTab: true });
    }
  };

  const isOutsideDialog = (dialog, clientX, clientY) => {
    if (clientX === 0 && clientY === 0) return false;
    const rect = dialog.getBoundingClientRect();
    return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
  };

  const handlePointerDown = e => {
    const dialog = dialogRef.current;
    backdropDownRef.current = Boolean(
      dialog && e.target === dialog && isOutsideDialog(dialog, e.clientX, e.clientY),
    );
  };

  const handleDialogClick = e => {
    const dialog = dialogRef.current;
    const shouldClose = Boolean(
      backdropDownRef.current && dialog && e.target === dialog && isOutsideDialog(dialog, e.clientX, e.clientY),
    );
    backdropDownRef.current = false;
    if (shouldClose) endTour("skip");
  };

  const handleTouchStart = e => {
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = e => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0 && step < lastIndex) goToStep(step + 1);
    else if (dx > 0 && step > 0) goToStep(step - 1);
  };

  const current = steps[step];
  const Scene = SCENES[step];
  const isFirst = step === 0;
  const isLast = step === lastIndex;
  const stepCounter = `${String(step + 1).padStart(2, "0")} / ${String(totalSteps).padStart(2, "0")}`;

  return (
    <dialog
      ref={dialogRef}
      tabIndex={-1}
      lang={lang}
      className="st-dialog e-welcome-tour st-wt"
      aria-labelledby={dialogTitleId}
      aria-describedby={descId}
      onCancel={e => {
        e.preventDefault();
        endTour("skip");
      }}
      onKeyDown={handleDialogKeyDown}
      onPointerDown={handlePointerDown}
      onClick={handleDialogClick}
    >
      <span id={dialogTitleId} className="st-wt-sr">{copy.dialogName}</span>
      <header className="st-wt-head">
        <div className="st-wt-brand">
          <span className="st-wt-brand-left">
            <BrandMark className="st-wt-mark" />
            <Wordmark className="st-wt-brand-name" />
          </span>
          <span className="st-wt-counter" aria-hidden="true">{stepCounter}</span>
        </div>

        <div className="st-wt-head-controls">
          <div className="st-wt-lang-wrap" data-highlight={isFirst}>
            <Globe size={15} className="st-wt-lang-ico" aria-hidden="true" />
            <div className="st-segmented st-wt-lang" role="group" aria-label={copy.langGroup}>
              <button
                ref={el => { langRefs.current[0] = el; }}
                type="button"
                lang="en"
                aria-pressed={lang === "en"}
                onClick={() => handleLocaleSelect("en")}
                onKeyDown={e => handleLangKeyDown(e, 0)}
              >
                English
              </button>
              <button
                ref={el => { langRefs.current[1] = el; }}
                type="button"
                lang="pt-BR"
                aria-label="Português (Brasil)"
                aria-pressed={lang === "pt-BR"}
                onClick={() => handleLocaleSelect("pt-BR")}
                onKeyDown={e => handleLangKeyDown(e, 1)}
              >
                Português
              </button>
            </div>
          </div>

          <button
            type="button"
            className="st-btn st-btn-sm st-btn-ghost st-wt-skip"
            onClick={() => endTour("skip")}
          >
            {copy.skip}
          </button>
        </div>
      </header>

      <div
        ref={bodyRef}
        className="st-wt-body"
        tabIndex={0}
        role="region"
        aria-label={current.title}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          key={current.id}
          id={panelId}
          role="tabpanel"
          aria-labelledby={tabId(step)}
          className="st-wt-slide"
          data-dir={dir}
        >
          <div className="st-wt-stage">
            <Scene s={copy.svg} uid={uid} />
          </div>

          <div className="st-wt-copy">
            <span className="st-wt-eyebrow">
              <span className="st-wt-eyebrow-dot" aria-hidden="true" />
              {current.eyebrow}
            </span>
            <h2 className="st-wt-heading">
              {current.title}
            </h2>
            <p id={descId} className="st-wt-desc">
              {current.desc}
            </p>
            <ul className="st-wt-points">
              {current.points.map(({ Icon, lead, text }) => (
                <li className="st-wt-point" key={lead}>
                  <span className="st-wt-point-ico" aria-hidden="true">
                    <Icon size={15} />
                  </span>
                  <span className="st-wt-point-text">
                    <strong>{lead}</strong> — {text}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <footer className="st-wt-foot">
        <div className="st-wt-steps" role="tablist" aria-label={copy.stepsLabel}>
          {steps.map((item, index) => (
            <button
              key={item.id}
              ref={el => { tabRefs.current[index] = el; }}
              id={tabId(index)}
              type="button"
              role="tab"
              aria-selected={index === step}
              aria-controls={panelId}
              aria-label={`${index + 1}. ${item.tab}`}
              tabIndex={index === step ? 0 : -1}
              className="st-wt-step-btn"
              data-done={index < step}
              onClick={() => goToStep(index)}
              onKeyDown={e => handleTabKeyDown(e, index)}
            >
              <span className="st-wt-step-pill" aria-hidden="true" />
            </button>
          ))}
        </div>

        <div className="st-wt-actions" data-final={isLast}>
          <button
            key="back"
            type="button"
            className="st-btn st-wt-back"
            disabled={isFirst}
            onClick={() => goToStep(step - 1, { fromBack: true })}
          >
            <ChevronLeft size={15} aria-hidden="true" />
            <span>{copy.back}</span>
          </button>

          {isLast && (
            <button
              key="providers"
              type="button"
              className="st-btn st-wt-providers"
              onClick={() => endTour("providers")}
            >
              <Plug size={15} aria-hidden="true" />
              <span>{copy.connectAI}</span>
            </button>
          )}

          <button
            key="primary"
            ref={primaryRef}
            type="button"
            className="st-btn st-btn-primary st-wt-primary"
            onClick={() => (isLast ? endTour("finish") : goToStep(step + 1))}
          >
            <span>{isLast ? copy.getStarted : copy.next}</span>
            {isLast ? <ArrowRight size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
          </button>
        </div>
      </footer>

      <span className="st-wt-sr" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </dialog>
  );
}
