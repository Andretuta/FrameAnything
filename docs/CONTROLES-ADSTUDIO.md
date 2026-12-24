# Inventário dos controles do FrameAnything

O inventário cobre 634 declarações em 60 arquivos alcançáveis a partir da entrada do aplicativo. button 453, input 84, summary 19, textarea 13, select 39, a 26.

Cada linha aponta para o código. Uma declaração pode criar vários controles na tela. A existência de um evento não comprova a entrega final. Veja os fluxos testados e limitações no [mapa funcional](MAPA-ADSTUDIO.md).

O comando `npm run mapa` atualiza este arquivo. Foram encontrados 0 itens sem ação aparente. Vínculos por propriedade, formulário ou evento no pai exigem leitura do componente.

## App.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [29](../interface/src/App.jsx#L29) | button | {tr("Back to Campaigns")} | onClick | {() => ir(caminhoDe("campanhas"))} |
| [230](../interface/src/App.jsx#L230) | button | {tr("Dismiss notice")} | onClick | {() => setSkills(false)} |

## components/ui/ai-prompt-composer-with-model-selector.tsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [123](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L123) | button | {tr("One prompt")} | onClick | {()=>{onOnePrompt(!onePrompt);inputRef.current?.focus();}} |
| [130](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L130) | button | {tr("Restore automatic skill selection")} | onClick | {()=>{onRestoreSkills();inputRef.current?.focus();}} |
| [136](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L136) | button | {tr("Remove ") + skill.name} | onClick | {()=>{onRemoveSkill?.(skill.id);inputRef.current?.focus();}} |
| [146](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L146) | button | {tr("Remove brief request")} | onClick | {onBrief} |
| [148](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L148) | button | {tr("Dismiss error")} | onClick | {()=>setError("")} |
| [149](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L149) | input | "file" | onChange | {e=>{ void attach(Array.from(e.target.files ?? [])); e.target.value=""; }} |
| [154](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L154) | summary | {tr("Review text")} | details |  |
| [156](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L156) | button | {tr("Remove ") + item.nome} | onClick | {()=>{setFiles(files.filter((_,j)=>i!==j));setError("");inputRef.current?.focus();}} |
| [162](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L162) | textarea | {tr("Message the assistant")} | onChange | {e=>{setError("");setPrompt(e.target.value);}} |
| [176](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L176) | button | {name} | onClick | {()=>{ const value=prompt.slice(0,-1)+body; if(comAnexos(value, files, locale()).length&lt;=8000)setPr |
| [186](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L186) | button | {tr("Add context")} | popoverTarget | {id} |
| [189](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L189) | button | {onMedia ? tr("Attach text or media") : tr("Insert text file")} | onClick | {()=>select(()=>file.current?.click())} |
| [190](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L190) | button | {tr("Video skills")} | onClick | {()=>select(onSkill)} |
| [191](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L191) | button | {briefRequested ? tr("Cancel brief") : tr("Request an AI brief")} | onClick | {()=>select(onBrief)} |
| [195](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L195) | select | {tr("Chat mode")} | onKeyDown | {e=>{ if(e.key==="Escape" && CSS.supports("selector(:open)") && e.currentTarget.matches(":open")) e.st |
| [205](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L205) | button | {recording?tr("Stop dictation"):tr("Dictate message")} | onClick | {dictate} |
| [207](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L207) | button | {tr("Stop reply")} | onClick | {onStop} |
| [208](../interface/src/components/ui/ai-prompt-composer-with-model-selector.tsx#L208) | button | {tr("Send")} | formulário | {locked \|\| disabled} |

## components/ui/decision-inbox.tsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [70](../interface/src/components/ui/decision-inbox.tsx#L70) | button | {tr("Close questions")} | onClick | {onClose} |
| [80](../interface/src/components/ui/decision-inbox.tsx#L80) | button | {example && sample?.(example,active===i && visible)} {selected && &lt;Check size={16} aria-hidden="tru | onClick | {() => toggle(opt)} |
| [87](../interface/src/components/ui/decision-inbox.tsx#L87) | input | {options.length ? tr("Other answer") : tr("Your answer")} | onChange | {e => change({ selected: [], text: e.target.value })} |
| [95](../interface/src/components/ui/decision-inbox.tsx#L95) | button | {tr("Back")} | onClick | {() => setStep(step - 1)} |
| [97](../interface/src/components/ui/decision-inbox.tsx#L97) | button | {last ? sendLabel : filled ? tr("Continue") : tr("Skip")} | onClick | {advance} |

## components/ui/message-actions.tsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [23](../interface/src/components/ui/message-actions.tsx#L23) | button | {state === "copied" ? &lt;Check size={15}/> : &lt;Copy size={15}/>} {tr("Copy")} | onClick | {copy} |
| [24](../interface/src/components/ui/message-actions.tsx#L24) | button | {tr("Quote")} | onClick | {() => onQuote(text)} |

## telas/estudio/AdicionarProvedor.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [36](../interface/src/telas/estudio/AdicionarProvedor.jsx#L36) | button | Salvar sem conectar | onClick | {() => enviar(false)} |
| [42](../interface/src/telas/estudio/AdicionarProvedor.jsx#L42) | select | {tr("Provider")} | onChange | {e => { escolher(e.target.value); separar(undefined); renomear(null); usarDispositivo(false); }} |
| [53](../interface/src/telas/estudio/AdicionarProvedor.jsx#L53) | button | {tr("On this computer")} | onClick | {() => { separar(false); renomear(null); }} |
| [54](../interface/src/telas/estudio/AdicionarProvedor.jsx#L54) | button | {tr("Another account")} | onClick | {() => { separar(true); renomear(null); }} |
| [57](../interface/src/telas/estudio/AdicionarProvedor.jsx#L57) | input | {sugestao} | onChange | {e => renomear(e.target.value)} |
| [65](../interface/src/telas/estudio/AdicionarProvedor.jsx#L65) | input | "checkbox" | onChange | {e => usarDispositivo(e.target.checked)} |

## telas/estudio/AjustesStudio.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [27](../interface/src/telas/estudio/AjustesStudio.jsx#L27) | button | {tr("Quit FrameAnything")} | onClick | {() => { avisar(""); modal.current.showModal(); }} |
| [34](../interface/src/telas/estudio/AjustesStudio.jsx#L34) | button | {tr("Cancel")} | onClick | {()=>modal.current.close()} |
| [35](../interface/src/telas/estudio/AjustesStudio.jsx#L35) | button | {tr("Quit")} | onClick | {fechar} |
| [113](../interface/src/telas/estudio/AjustesStudio.jsx#L113) | button | {tr("Exports")} | onClick | {()=>abrirGravacao()} |
| [114](../interface/src/telas/estudio/AjustesStudio.jsx#L114) | button | {tr("Open campaigns")} | onClick | {() => navigateTransition(ir, caminhoDe("campanhas"))} |
| [149](../interface/src/telas/estudio/AjustesStudio.jsx#L149) | button | {tr("Default 40/20")} | onClick | {() => salvarMistura(40, 20)} |
| [163](../interface/src/telas/estudio/AjustesStudio.jsx#L163) | input | "range" | onChange | {e => { setFeedback(""); const next = Number(e.target.value); setRealPct(next); if (next + motionPct > |
| [184](../interface/src/telas/estudio/AjustesStudio.jsx#L184) | input | "range" | onChange | {e => { setFeedback(""); setMotionPct(Number(e.target.value)); }} |
| [199](../interface/src/telas/estudio/AjustesStudio.jsx#L199) | button | {salvando ? tr("Saving…") : tr("Save mix")} | onClick | {() => salvarMistura(realPct, motionPct)} |
| [215](../interface/src/telas/estudio/AjustesStudio.jsx#L215) | button | {tr("Use system setting")} | onClick | {() => mov.definir("sistema")} |
| [218](../interface/src/telas/estudio/AjustesStudio.jsx#L218) | button | {tr("Always on")} | onClick | {() => mov.definir("sempre")} |
| [221](../interface/src/telas/estudio/AjustesStudio.jsx#L221) | button | {tr("Reduce motion")} | onClick | {() => mov.definir("nunca")} |
| [228](../interface/src/telas/estudio/AjustesStudio.jsx#L228) | input | "checkbox" | onChange | {e=>{ try { configurarAviso(e.target.checked); definirSom(e.target.checked); erroSom(""); } catch { er |
| [256](../interface/src/telas/estudio/AjustesStudio.jsx#L256) | a | {tr("Language and updates")} | href | "#/configuracoes/aplicativo" |

## telas/estudio/AndamentoResposta.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [48](../interface/src/telas/estudio/AndamentoResposta.jsx#L48) | button | {tr("Stop request")} | onClick | {parar} |

## telas/estudio/AprendeuStudio.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [111](../interface/src/telas/estudio/AprendeuStudio.jsx#L111) | button | {tr("Close")} | onClick | {() => setFalha("")} |
| [119](../interface/src/telas/estudio/AprendeuStudio.jsx#L119) | button | {tr("Close")} | onClick | {() => setFeedback("")} |
| [135](../interface/src/telas/estudio/AprendeuStudio.jsx#L135) | input | {tr("For example, show the receipt within three seconds")} | onChange | {e => setNome(e.target.value)} |
| [146](../interface/src/telas/estudio/AprendeuStudio.jsx#L146) | select | {CATEGORIAS.filter(c => c !== "Todas").map(c => ( &lt;option key={c} value={c}>{studioLabel(c)}&lt;/op | onChange | {e => setCategoria(e.target.value)} |
| [156](../interface/src/telas/estudio/AprendeuStudio.jsx#L156) | textarea | {tr("Describe what the studio should always do or avoid in your cuts…")} | onChange | {e => setTexto(e.target.value)} |
| [169](../interface/src/telas/estudio/AprendeuStudio.jsx#L169) | button | + {p.nome} | onClick | {() => aplicarPreset(p)} |
| [174](../interface/src/telas/estudio/AprendeuStudio.jsx#L174) | button | {tr("Save rule")} | formulário | {ocupado \|\| !nome.trim() \|\| !texto.trim()} |
| [185](../interface/src/telas/estudio/AprendeuStudio.jsx#L185) | button | {studioLabel(c)} | onClick | {() => setFiltro(c)} |
| [221](../interface/src/telas/estudio/AprendeuStudio.jsx#L221) | button | {ativa ? tr("Pause") : tr("Enable")} | onClick | {() => alternarRegra(r.nome)} |
| [224](../interface/src/telas/estudio/AprendeuStudio.jsx#L224) | button | {tr("Remove rule {0}", r.nome)} | onClick | {() => setRemocao(r.nome)} |

## telas/estudio/BarraCampanha.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [22](../interface/src/telas/estudio/BarraCampanha.jsx#L22) | button | {tr("References and five levels")} | onClick | {referencias} |
| [24](../interface/src/telas/estudio/BarraCampanha.jsx#L24) | button | {tr("Contact sheet")} | onClick | {contato} |
| [26](../interface/src/telas/estudio/BarraCampanha.jsx#L26) | button | {tr("Simulate the queue without creating files")} | onClick | {simular} |
| [30](../interface/src/telas/estudio/BarraCampanha.jsx#L30) | button | {tr("Batch actions")} | onClick | {() => acoes.current.showModal()} |
| [33](../interface/src/telas/estudio/BarraCampanha.jsx#L33) | button | {ids.length?tr("Export MP4"):tr("Exports")} | onClick | {()=>abrirGravacao(ids)} |
| [40](../interface/src/telas/estudio/BarraCampanha.jsx#L40) | button | {tr("Close")} | onClick | {() => acoes.current.close()} |
| [45](../interface/src/telas/estudio/BarraCampanha.jsx#L45) | input | {tr("Campaign topic")} | onChange | {e => mudarTema(e.target.value)} |
| [47](../interface/src/telas/estudio/BarraCampanha.jsx#L47) | button | {tr("Generate 5 Andromeda angles")} | formulário | {!tema.trim() \|\| ocupado} |
| [51](../interface/src/telas/estudio/BarraCampanha.jsx#L51) | button | {tr("Add evidence to batch")} | onClick | {() => { acoes.current.close(); prova(); }} |
| [53](../interface/src/telas/estudio/BarraCampanha.jsx#L53) | button | {tr("Fix issues (")} {bloqueados} ) | onClick | {() => { acoes.current.close(); corrigir(); }} |
| [73](../interface/src/telas/estudio/BarraCampanha.jsx#L73) | button | {descricao} | onClick | {() => filtrar(id)} |
| [79](../interface/src/telas/estudio/BarraCampanha.jsx#L79) | input | {tr("Filter variations")} | onChange | {e => buscar(e.target.value)} |
| [82](../interface/src/telas/estudio/BarraCampanha.jsx#L82) | button | {tr("Grid")} | onClick | {() => exibir("grade")} |
| [84](../interface/src/telas/estudio/BarraCampanha.jsx#L84) | button | {tr("Table")} | onClick | {() => exibir("tabela")} |

## telas/estudio/BibliotecaSkills.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [36](../interface/src/telas/estudio/BibliotecaSkills.jsx#L36) | button | {tr("Try again")} | onClick | {() => { setResposta({}); tentar(n => n + 1); }} |
| [44](../interface/src/telas/estudio/BibliotecaSkills.jsx#L44) | select | {rotulo} | onChange | {e=>abrir(e.target.value)} |
| [67](../interface/src/telas/estudio/BibliotecaSkills.jsx#L67) | button | {d.integrado \|\| anexavel ? tr("Insert excerpt") : tr("Use in chat")} | onClick | {() => usar(tr("Use the following video skill as a reference. “") + d.nome + tr("” by ") + d.origem +  |
| [90](../interface/src/telas/estudio/BibliotecaSkills.jsx#L90) | button | {marcada ? &lt;Check size={16}/> : &lt;Paperclip size={16}/>} {tr("Attach to chat")} | onClick | {() => aoAnexar({id:d.id, nome:d.nome})} |
| [98](../interface/src/telas/estudio/BibliotecaSkills.jsx#L98) | a | {tr("View source on GitHub")} | href | {"https://github.com/" + d.github + "#license"} |
| [100](../interface/src/telas/estudio/BibliotecaSkills.jsx#L100) | button | {d.receitas === 1 ? tr("View linked style") : tr("View ") + d.receitas + tr(" linked styles")} | onClick | {() => verEstilos(d.nome)} |
| [105](../interface/src/telas/estudio/BibliotecaSkills.jsx#L105) | button | {tr("Instructions")} | onClick | {()=>setScript("")} |
| [116](../interface/src/telas/estudio/BibliotecaSkills.jsx#L116) | summary | {tr("Review the excerpt for chat ·")} {material.length} {tr("characters")} | details |  |
| [118](../interface/src/telas/estudio/BibliotecaSkills.jsx#L118) | select | {Array.from({ length: partes }, (_,i) => &lt;option key={i} value={i}>{i+1} {tr("of")} {partes} · {num | onChange | {e=>setParte(Number(e.target.value))} |
| [121](../interface/src/telas/estudio/BibliotecaSkills.jsx#L121) | button | {tr("Reset excerpt")} | onClick | {()=>setTrecho(null)} |
| [123](../interface/src/telas/estudio/BibliotecaSkills.jsx#L123) | textarea | {tr("Excerpt for chat")} | onChange | {e=>setTrecho(e.target.value)} |
| [136](../interface/src/telas/estudio/BibliotecaSkills.jsx#L136) | button | "button" | onClick | {() => mudar(c.id)} |
| [139](../interface/src/telas/estudio/BibliotecaSkills.jsx#L139) | select | {tr("Skill category")} | onChange | {e=>mudar(e.target.value)} |
| [184](../interface/src/telas/estudio/BibliotecaSkills.jsx#L184) | button | {tr("Back to list")} | onClick | {voltar} |
| [186](../interface/src/telas/estudio/BibliotecaSkills.jsx#L186) | button | {tr("Close library")} | onClick | {fechar} |
| [189](../interface/src/telas/estudio/BibliotecaSkills.jsx#L189) | input | {tr("Search skills")} | onChange | {e=>{setBusca(e.target.value);setOffset(0);}} |
| [191](../interface/src/telas/estudio/BibliotecaSkills.jsx#L191) | select | {tr("Filter skills")} | onChange | {e => {setUso(e.target.value);setOffset(0);}} |
| [201](../interface/src/telas/estudio/BibliotecaSkills.jsx#L201) | button | {tr("Let AI choose skills")} | onClick | {pesquisa.mudar} |
| [219](../interface/src/telas/estudio/BibliotecaSkills.jsx#L219) | button | {tr("Clear filters")} | onClick | {limpar} |
| [225](../interface/src/telas/estudio/BibliotecaSkills.jsx#L225) | button | {d.integrado && &lt;i aria-hidden="true" className="st-skill-marca">&lt;span/>&lt;span/>&lt;span/>&lt; | onClick | {e=>{anterior.current=e.currentTarget; setId(d.id);}} |
| [234](../interface/src/telas/estudio/BibliotecaSkills.jsx#L234) | button | {tr("Previous")} | onClick | {()=>paginar(offset-pagina)} |
| [236](../interface/src/telas/estudio/BibliotecaSkills.jsx#L236) | button | {tr("Next")} | onClick | {()=>paginar(offset+pagina)} |

## telas/estudio/CampaignEditorPage.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [138](../interface/src/telas/estudio/CampaignEditorPage.jsx#L138) | button | {tr("Back to Campaigns")} | onClick | {() => navigateTransition(ir, caminhoDe("campanhas"))} |
| [151](../interface/src/telas/estudio/CampaignEditorPage.jsx#L151) | button | {tr("Back to Campaigns")} | onClick | {() => ir(caminhoDe("campanhas"))} |
| [171](../interface/src/telas/estudio/CampaignEditorPage.jsx#L171) | button | {tr("Back to campaigns")} | onClick | {() => navigateTransition(ir, caminhoDe("campanhas"))} |
| [189](../interface/src/telas/estudio/CampaignEditorPage.jsx#L189) | select | {tr("Switch the variation open in the editor")} | onChange | {async e => { const proxima = e.target.value; if (await edicoes.enviar(variation.id)) navigateTransiti |
| [207](../interface/src/telas/estudio/CampaignEditorPage.jsx#L207) | button | {tr("Edit in chat")} | onClick | {async () => { if (await edicoes.enviar(variation.id)) editarNoChat(variation.id); }} |
| [211](../interface/src/telas/estudio/CampaignEditorPage.jsx#L211) | button | {tr("Choose style")} | onClick | {async () => { if (await edicoes.enviar(variation.id)) navigateTransition(ir, "/estilos?criativo=" + v |
| [215](../interface/src/telas/estudio/CampaignEditorPage.jsx#L215) | button | {tr("Fix issues")} | onClick | {handleAutoFix} |
| [221](../interface/src/telas/estudio/CampaignEditorPage.jsx#L221) | button | {!variation.qa?.canExport ? tr("Resolve issues before simulating the export") : tr("This won’t create  | onClick | {handleRenderSingle} |
| [231](../interface/src/telas/estudio/CampaignEditorPage.jsx#L231) | button | {tr("Export MP4")} | onClick | {async ()=>{ if (await edicoes.enviar(variation.id)) abrirGravacao(variation.id); }} |
| [238](../interface/src/telas/estudio/CampaignEditorPage.jsx#L238) | button | {tr("Try again")} | onClick | {loadState} |
| [242](../interface/src/telas/estudio/CampaignEditorPage.jsx#L242) | button | {tr("Retry now")} | onClick | {() => edicoes.enviar(variation.id)} |
| [255](../interface/src/telas/estudio/CampaignEditorPage.jsx#L255) | button | {tr("Close")} | onClick | {() => setRenderStage("")} |

## telas/estudio/CampaignsHome.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [44](../interface/src/telas/estudio/CampaignsHome.jsx#L44) | button | {(m ? tr("Change style for ") : tr("Choose style for ")) + v.code} | onClick | {() => navigateTransition(ir, "/estilos?criativo=" + encodeURIComponent(v.id))} |
| [243](../interface/src/telas/estudio/CampaignsHome.jsx#L243) | button | {tr("Try again")} | onClick | {loadState} |
| [265](../interface/src/telas/estudio/CampaignsHome.jsx#L265) | button | {tr("Try again")} | onClick | {loadState} |
| [292](../interface/src/telas/estudio/CampaignsHome.jsx#L292) | button | {tr("Close")} | onClick | {() => setRenderFeed("")} |
| [338](../interface/src/telas/estudio/CampaignsHome.jsx#L338) | button | {tr("Open ") + v.nome + tr(" in the editor")} | onClick | {() => navigateTransition(ir, "/ads/editor/" + v.id)} |
| [389](../interface/src/telas/estudio/CampaignsHome.jsx#L389) | summary | {tr("Cut details")} | details |  |
| [405](../interface/src/telas/estudio/CampaignsHome.jsx#L405) | button | {tr("Fix issues in {0}", v.code)} | onClick | {() => corrigir(v.id)} |
| [416](../interface/src/telas/estudio/CampaignsHome.jsx#L416) | button | {tr("Open {0} in Editor", v.code)} | onClick | {() => navigateTransition(ir, `/ads/editor/${v.id}`)} |
| [427](../interface/src/telas/estudio/CampaignsHome.jsx#L427) | button | {tr("Delete {0}", v.code)} | onClick | {() => confirmarExclusao(v)} |
| [527](../interface/src/telas/estudio/CampaignsHome.jsx#L527) | button | {tr("Fix issues in {0}", v.code)} | onClick | {() => corrigir(v.id)} |
| [537](../interface/src/telas/estudio/CampaignsHome.jsx#L537) | button | Editor | onClick | {() => navigateTransition(ir, `/ads/editor/${v.id}`)} |
| [545](../interface/src/telas/estudio/CampaignsHome.jsx#L545) | button | {tr("Delete {0}", v.code)} | onClick | {() => confirmarExclusao(v)} |
| [573](../interface/src/telas/estudio/CampaignsHome.jsx#L573) | button | {tr("Cancel")} | onClick | {() => exclusao.current.close()} |
| [574](../interface/src/telas/estudio/CampaignsHome.jsx#L574) | button | {tr("Delete cut")} | onClick | {remover} |
| [585](../interface/src/telas/estudio/CampaignsHome.jsx#L585) | button | {tr("Close contact sheet")} | onClick | {() => contactDialogRef.current?.close()} |
| [634](../interface/src/telas/estudio/CampaignsHome.jsx#L634) | button | {tr("Finish review")} | onClick | {() => contactDialogRef.current?.close()} |
| [647](../interface/src/telas/estudio/CampaignsHome.jsx#L647) | button | {tr("Close references")} | onClick | {() => refDialogRef.current?.close()} |
| [707](../interface/src/telas/estudio/CampaignsHome.jsx#L707) | button | {tr("Close evidence dialog")} | onClick | {() => proofDialogRef.current?.close()} |
| [714](../interface/src/telas/estudio/CampaignsHome.jsx#L714) | select | {state.proofRecordings.map(p => ( &lt;option key={p.id} value={p.id}> {p.nome} · {p.cobrirTelefones ?  | onChange | {e => setSelectedProofId(e.target.value)} |
| [727](../interface/src/telas/estudio/CampaignsHome.jsx#L727) | input | "checkbox" | onChange | {e => setMaskPhones(e.target.checked)} |
| [735](../interface/src/telas/estudio/CampaignsHome.jsx#L735) | button | {tr("Cancel")} | onClick | {() => proofDialogRef.current?.close()} |
| [736](../interface/src/telas/estudio/CampaignsHome.jsx#L736) | button | {tr("Apply to")} {variations.length} {tr("cuts")} | onClick | {handleApplyBulkProof} |

## telas/estudio/CentralGravacao.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [119](../interface/src/telas/estudio/CentralGravacao.jsx#L119) | button | {mensagens.length ? tr("Review export") : envio \|\| (atual.etapa==="concluido" ? tr("MP4 ready") : et | onClick | {()=>abrirGravacao(null,{fila:true,selecionado:atual?.trabalhoId})} |
| [124](../interface/src/telas/estudio/CentralGravacao.jsx#L124) | button | {tr("Dismiss export notification")} | onClick | {()=>dispensar(true)} |

## telas/estudio/ClipeHiggsfield.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [39](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L39) | a | {tr("Play")} | href | {i.url} |
| [41](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L41) | button | {consultando === i.id ? tr("Checking…") : tr("Check request")} | onClick | {() => atualizar(i.id)} |
| [125](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L125) | button | {tr("Keep my text")} | onClick | {() => setPendente(null)} |
| [126](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L126) | button | {tr("Use suggestion")} | onClick | {() => aplicar(pendente)} |
| [132](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L132) | textarea | {tr("Describe what appears, how the camera moves and how the scene ends.")} | onChange | {e => { setDescricao(e.target.value); setAviso(""); }} |
| [138](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L138) | select | {modelos.map(m => &lt;option key={m.id} value={m.id}>{studioLabel(m.nome)}&lt;/option>)} | onChange | {e => setEscolha({ modelo: e.target.value, formato, duracao })} |
| [145](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L145) | select | {modelo.formatos.map(f => &lt;option key={f}>{f}&lt;/option>)} | onChange | {e => setEscolha({ ...escolha, formato: e.target.value })} |
| [151](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L151) | select | {modelo.duracoes.map(d => &lt;option key={d} value={d}>{d} s&lt;/option>)} | onChange | {e => setEscolha({ ...escolha, duracao: Number(e.target.value) })} |
| [163](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L163) | button | {enviando ? tr("Please wait…") : tr("Check cost")} | onClick | {() => enviar(false)} |
| [182](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L182) | button | {tr("Back")} | onClick | {() => setCusto(null)} |
| [183](../interface/src/telas/estudio/ClipeHiggsfield.jsx#L183) | button | {enviando ? tr("Sending…") : tr("Generate for ") + valor(custo.creditos) + tr(" credits")} | onClick | {() => enviar(true)} |

## telas/estudio/ConexoesIA.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [36](../interface/src/telas/estudio/ConexoesIA.jsx#L36) | button | {tr("Try again")} | onClick | {()=>{carregar(null);repetir(t=>t+1);}} |
| [43](../interface/src/telas/estudio/ConexoesIA.jsx#L43) | summary | {tr("Show automatically added text")} | details |  |
| [65](../interface/src/telas/estudio/ConexoesIA.jsx#L65) | textarea | {tr("AI instructions")} | onChange | {e => escrever(e.target.value)} |
| [68](../interface/src/telas/estudio/ConexoesIA.jsx#L68) | button | {tr("Restore defaults")} | onClick | {() => gravar({ restaurarInstrucoes: true })} |
| [70](../interface/src/telas/estudio/ConexoesIA.jsx#L70) | button | {tr("Save instructions")} | onClick | {() => gravar({ instrucoes: texto })} |
| [96](../interface/src/telas/estudio/ConexoesIA.jsx#L96) | button | {tr("Back to studio")} | onClick | {voltar} |
| [103](../interface/src/telas/estudio/ConexoesIA.jsx#L103) | a | {nome} | href | {"#" + rota} |

## telas/estudio/ConfirmarRemocao.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [16](../interface/src/telas/estudio/ConfirmarRemocao.jsx#L16) | button | {tr("Cancel")} | onClick | {cancelar} |
| [17](../interface/src/telas/estudio/ConfirmarRemocao.jsx#L17) | button | {tr("Remove")} {tipo} | onClick | {confirmar} |

## telas/estudio/ContaMidia.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [79](../interface/src/telas/estudio/ContaMidia.jsx#L79) | button | {tr("Close dialog")} | onClick | {aoFechar} |
| [116](../interface/src/telas/estudio/ContaMidia.jsx#L116) | input | {tr("Paste the key here")} | onChange | {() => { if (erro) setErro(""); }} |
| [121](../interface/src/telas/estudio/ContaMidia.jsx#L121) | a | {tr("Get a key from ElevenLabs")} | href | "https://elevenlabs.io/app/developers/api-keys" |
| [129](../interface/src/telas/estudio/ContaMidia.jsx#L129) | button | {tr("Cancel")} | onClick | {fechar} |
| [130](../interface/src/telas/estudio/ContaMidia.jsx#L130) | button | {ocupado ? tr("Verifying…") : troca ? tr("Save new key") : tr("Connect")} | formulário | {ocupado} |
| [162](../interface/src/telas/estudio/ContaMidia.jsx#L162) | a | {tr("Manage ") + nome} | href | {"#" + caminhoDe("ias") + "?producao=" + servico} |
| [168](../interface/src/telas/estudio/ContaMidia.jsx#L168) | a | {tr("Open sign-in page")} | href | {link} |
| [169](../interface/src/telas/estudio/ContaMidia.jsx#L169) | button | {tr("Open sign-in page")} | onClick | {() => executar("conectar")} |
| [170](../interface/src/telas/estudio/ContaMidia.jsx#L170) | button | {tr("Cancel sign-in")} | onClick | {() => executar("cancelar")} |
| [172](../interface/src/telas/estudio/ContaMidia.jsx#L172) | button | {tr("Connect Higgsfield")} | onClick | {() => executar("conectar")} |
| [174](../interface/src/telas/estudio/ContaMidia.jsx#L174) | button | {conta.configurado ? tr("Change key") : tr("Connect ElevenLabs")} | onClick | {() => setChaveAberta(true)} |
| [178](../interface/src/telas/estudio/ContaMidia.jsx#L178) | button | {(conta?.verificado ? tr("Refresh ") : tr("Verify ")) + nome} | onClick | {() => conferir(true)} |
| [182](../interface/src/telas/estudio/ContaMidia.jsx#L182) | button | {tr("Disconnect ") + nome} | onClick | {() => setConfirmar(true)} |
| [185](../interface/src/telas/estudio/ContaMidia.jsx#L185) | a | {video ? tr("Open clips") : tr("Open voices")} | href | {"#" + caminhoDe(video ? "higgsfield" : "vozes")} |
| [199](../interface/src/telas/estudio/ContaMidia.jsx#L199) | button | {tr("Cancel")} | onClick | {() => setConfirmar(false)} |
| [200](../interface/src/telas/estudio/ContaMidia.jsx#L200) | button | {tr("Disconnect on this computer")} | onClick | {() => { setConfirmar(false); executar("desconectar"); }} |

## telas/estudio/ControlesIA.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [11](../interface/src/telas/estudio/ControlesIA.jsx#L11) | button | {tr("Try again")} | onClick | {repetir} |
| [12](../interface/src/telas/estudio/ControlesIA.jsx#L12) | button | {tr("Dismiss notice")} | onClick | {dispensar} |
| [33](../interface/src/telas/estudio/ControlesIA.jsx#L33) | button | {tr("Close")} | onClick | {fechar} |
| [37](../interface/src/telas/estudio/ControlesIA.jsx#L37) | button | {cancelar} | onClick | {fechar} |
| [39](../interface/src/telas/estudio/ControlesIA.jsx#L39) | button | {ocupado ? &lt;>&lt;LoaderCircle size={15} className="st-girar" />{tr("Please wait…")}&lt;/> : acao} | onClick | {confirmar} |
| [60](../interface/src/telas/estudio/ControlesIA.jsx#L60) | input | {programa.nome} | onChange | {e => definir({ nome: e.target.value })} |
| [66](../interface/src/telas/estudio/ControlesIA.jsx#L66) | button | {nome} | onClick | {() => definir({ cor })} |
| [74](../interface/src/telas/estudio/ControlesIA.jsx#L74) | input | {tr("App path")} | onChange | {e => definir({ binario: e.target.value })} |
| [82](../interface/src/telas/estudio/ControlesIA.jsx#L82) | input | "checkbox" | onChange | {e => definir({ uso: e.target.checked })} |

## telas/estudio/DialogosConta.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [22](../interface/src/telas/estudio/DialogosConta.jsx#L22) | a | Abrir login | href | {espera.url} |
| [58](../interface/src/telas/estudio/DialogosConta.jsx#L58) | input | "checkbox" | onChange | {e => usarDispositivo(e.target.checked)} |
| [62](../interface/src/telas/estudio/DialogosConta.jsx#L62) | input | "checkbox" | onChange | {e => definir(e.target.checked)} |
| [66](../interface/src/telas/estudio/DialogosConta.jsx#L66) | a | {tr("Installation instructions")} | href | {guias[perfil.tipo]} |

## telas/estudio/DirecaoCinetic.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [43](../interface/src/telas/estudio/DirecaoCinetic.jsx#L43) | button | {tr("See motion")} | onClick | {()=>tocar(performance.now())} |
| [45](../interface/src/telas/estudio/DirecaoCinetic.jsx#L45) | input | {tr("Inspect motion")} | onChange | {e=>{tocar(null);posicionar(e.target.valueAsNumber / 100);}} |
| [54](../interface/src/telas/estudio/DirecaoCinetic.jsx#L54) | select | Ver contexto | onChange | {e=>selecionar(movimentosCinetic.find(m=>m.guia===e.target.value))} |
| [84](../interface/src/telas/estudio/DirecaoCinetic.jsx#L84) | button | {rotulo} | onClick | {()=>escolher(n)} |
| [90](../interface/src/telas/estudio/DirecaoCinetic.jsx#L90) | button | {tr("Draft request")} | onClick | {preparar} |
| [92](../interface/src/telas/estudio/DirecaoCinetic.jsx#L92) | button | {tr("Export example")} | onClick | {()=>abrirGravacao(ID_EXEMPLO)} |
| [95](../interface/src/telas/estudio/DirecaoCinetic.jsx#L95) | a | {tr("Source on GitHub")} | href | {"https://github.com/Leonxlnx/cinetic/tree/" + item.revisao + "/skills/" + item.id} |

## telas/estudio/edicao/Camera3D.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [117](../interface/src/telas/estudio/edicao/Camera3D.jsx#L117) | button | {tr("Jump playhead to scene start (frame {0})", inicio)} | onClick | {() => irParaQuadro(inicio)} |
| [123](../interface/src/telas/estudio/edicao/Camera3D.jsx#L123) | button | {tr("Jump playhead to scene middle (frame {0})", meio)} | onClick | {() => irParaQuadro(meio)} |
| [129](../interface/src/telas/estudio/edicao/Camera3D.jsx#L129) | button | {tr("Jump playhead to scene last frame (frame {0})", ultimo)} | onClick | {() => irParaQuadro(ultimo)} |

## telas/estudio/edicao/Cena.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [14](../interface/src/telas/estudio/edicao/Cena.jsx#L14) | button | {studioLabel(nome)} | onClick | {()=>mudar({desenho:tipo})} |
| [65](../interface/src/telas/estudio/edicao/Cena.jsx#L65) | input | "text" | onChange | {e=>mudar({nome:e.target.value},"nome")} |
| [70](../interface/src/telas/estudio/edicao/Cena.jsx#L70) | textarea | {tr("Write a caption…")} | onChange | {e=>mudar({campo:"livre",texto:e.target.value},"texto")} |
| [78](../interface/src/telas/estudio/edicao/Cena.jsx#L78) | summary | {tr("Picture and sound")} | details |  |
| [103](../interface/src/telas/estudio/edicao/Cena.jsx#L103) | summary | {tr("Text and placement")} | details |  |
| [108](../interface/src/telas/estudio/edicao/Cena.jsx#L108) | button | {tr("Start at playhead")} | onClick | {()=>mudar({ legendaInicio:percentualLegenda(c,r.s.tempo-linha[i].de) })} |
| [114](../interface/src/telas/estudio/edicao/Cena.jsx#L114) | button | {tr("Original position")} | onClick | {()=>mudar({legendaX:undefined,legendaY:undefined})} |
| [116](../interface/src/telas/estudio/edicao/Cena.jsx#L116) | textarea | {c.dica \|\| tr("Lighting, camera or pacing for this scene…")} | onChange | {e=>mudar({nota:e.target.value},"nota")} |

## telas/estudio/edicao/Controles.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [7](../interface/src/telas/estudio/edicao/Controles.jsx#L7) | button | {titulo} | propriedades |  |
| [33](../interface/src/telas/estudio/edicao/Controles.jsx#L33) | select | {Object.entries(itens).map(([id,nome])=>&lt;option key={id} value={id}>{studioLabel(nome)}&lt;/option> | onChange | {e=>aoMudar(e.target.value)} |
| [54](../interface/src/telas/estudio/edicao/Controles.jsx#L54) | input | {rotulo+tr(" in seconds")} | onChange | {e=>{editar(e.target.value);falhar(false);}} |
| [68](../interface/src/telas/estudio/edicao/Controles.jsx#L68) | input | {rotulo} | onChange | {e=>aoMudar(+e.target.value)} |
| [78](../interface/src/telas/estudio/edicao/Controles.jsx#L78) | input | {nome} | onChange | {e=>{const arquivos = Array.from(e.target.files);e.target.value=""; if(arquivos.length) aoAbrir(arquiv |
| [80](../interface/src/telas/estudio/edicao/Controles.jsx#L80) | button | {arquivo ? tr("Change ") + nome.toLowerCase() + " · " + arquivo.nome : nome} | onClick | {()=>ref.current.click()} |

## telas/estudio/edicao/EscolherVideo.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [52](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L52) | input | {tr("Search videos and tools")} | onChange | {e=>buscar(e.target.value)} |
| [56](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L56) | button | {tr("New 2D animation")} | onClick | {()=>r.abrir("novo", lerPedido(pedido).metas)} |
| [63](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L63) | button | {tr("Retry")} | onClick | {()=>atualizar(t=>t+1)} |
| [65](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L65) | button | {v.aprovadaEm ? &lt;CheckCheck size={16} aria-label={tr("Approved")}/> : &lt;Film size={16}/>} | onClick | {()=>r.abrir(v.id,lerPedido(pedido).metas,v.versao)} |
| [71](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L71) | button | {tr("Video skills")} | onClick | {()=>{fechar();abrirSkills();}} |
| [72](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L72) | button | {nome} | onClick | {()=>{fechar();navegar(caminhoDe(id,id==="editor" && r.s && r.s.ficha.id!=="novo" ? r.s.ficha.id : und |
| [88](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L88) | button | {tr("Keep editing")} | onClick | {cancelar} |
| [89](../interface/src/telas/estudio/edicao/EscolherVideo.jsx#L89) | button | {tr("Discard draft")} | onClick | {()=>{cancelar();r.confirmacao.acao();}} |

## telas/estudio/edicao/EstilosDaMesa.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [30](../interface/src/telas/estudio/edicao/EstilosDaMesa.jsx#L30) | input | {tr("Search for a style")} | onChange | {e=>{buscar(e.target.value);tocar(null);}} |
| [33](../interface/src/telas/estudio/edicao/EstilosDaMesa.jsx#L33) | button | {c.titulo} · {c.itens.length} | onClick | {()=>{filtrar(grupo===c.id ? "" : c.id);tocar(null);}} |
| [44](../interface/src/telas/estudio/edicao/EstilosDaMesa.jsx#L44) | button | {tr("Try ")+studioLabel(e.nome)} | onClick | {()=>escolher(e)} |
| [50](../interface/src/telas/estudio/edicao/EstilosDaMesa.jsx#L50) | button | {tr("View example for ")+studioLabel(e.nome)} | onClick | {()=>tocar(e.id===amostra ? null : e.id)} |

## telas/estudio/edicao/MesaVideo.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [34](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L34) | button | "button" | onClick | {()=>restaurar(v)} |
| [54](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L54) | button | {tr("Save a copy")} | onClick | {()=>r.aplicar(false,true)} |
| [107](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L107) | input | {tr("Edit name")} | onChange | {e=>r.mudar({nome:e.target.value},"nome")} |
| [121](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L121) | button | {tr("Keep previous")} | onClick | {()=>{ const anterior = s.referencia && s.original ? s.original : {plano:ficha.plano,nome:ficha.nome,t |
| [128](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L128) | button | {textoCena(c,ficha.roteiro) ? tr("Move caption") : tr("Caption here")} | onClick | {legendar} |
| [130](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L130) | button | {tr("Ask AI")} | onClick | {r.conversa} |
| [136](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L136) | button | {studioLabel(nome)} {nome==="Vídeo" && divergencia && &lt;span aria-label={tr("Request mismatch")}> !& | onClick | {()=>abrir(nome)} |
| [151](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L151) | button | {comparar ? tr("View new version") : tr("Compare")} | onClick | {()=>r.set(a=>({...a,comparar:!a.comparar}))} |
| [154](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L154) | button | {tr("Review request")} | onClick | {()=>abrir("Vídeo")} |
| [157](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L157) | button | {tr("Back to proposal")} | onClick | {r.fechar} |
| [159](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L159) | button | {tr("Save separate edit")} | onClick | {()=>r.aplicar(false)} |
| [163](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L163) | button | {tr("Open in editor")} | onClick | {()=>{ r.fechar(); aoEditar(ficha.id); }} |
| [165](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L165) | button | {tr("Apply")} | onClick | {()=>r.aplicar(false)} |
| [167](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L167) | button | {divergencia ? tr("Review and adjust your request in the Video tab") : tr("Save and approve this versi | onClick | {()=>r.aplicar(true)} |
| [170](../interface/src/telas/estudio/edicao/MesaVideo.jsx#L170) | button | {divergencia ? tr("Review the request in the Video tab") : tr("Select formats and export with Cinetic" | onClick | {()=>precisaSalvar ? r.aplicar(false,false,gravar) : gravar(ficha)} |

## telas/estudio/edicao/Monitor.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [50](../interface/src/telas/estudio/edicao/Monitor.jsx#L50) | button | {tr("Position ") + alvo.x + tr("% by ") + alvo.y + tr("%. Move with the arrows and mark with Enter, or | onPointerDown | {e=>{ if (!e.isPrimary \|\| e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); in |
| [155](../interface/src/telas/estudio/edicao/Monitor.jsx#L155) | input | {tr("Compare before and after")} | onChange | {e=>dividir(+e.target.value)} |
| [167](../interface/src/telas/estudio/edicao/Monitor.jsx#L167) | button | {titulo} | onClick | {iniciar} |
| [170](../interface/src/telas/estudio/edicao/Monitor.jsx#L170) | button | {tr("Restart preview")} | onClick | {()=>buscar(0)} |
| [173](../interface/src/telas/estudio/edicao/Monitor.jsx#L173) | button | {tr("Listen to music and clips")} | onClick | {()=>{if(!ouvir)prepararSom();som(!ouvir);}} |
| [176](../interface/src/telas/estudio/edicao/Monitor.jsx#L176) | button | {tr("Mark an area")} | onClick | {()=>{if(tocando)buscar(t);marcar(!marcando);}} |
| [181](../interface/src/telas/estudio/edicao/Monitor.jsx#L181) | input | {tr("Chat preview time")} | onChange | {e=>buscar(+e.target.value)} |
| [185](../interface/src/telas/estudio/edicao/Monitor.jsx#L185) | button | {c.nome+" · "+formatarTempo(c.segundos)} | onClick | {()=>buscar(c.de)} |

## telas/estudio/edicao/ParametrosPedido.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [15](../interface/src/telas/estudio/edicao/ParametrosPedido.jsx#L15) | input | {tr("Requested duration in seconds")} | onChange | {e=>mudar(e.target.value)} |
| [22](../interface/src/telas/estudio/edicao/ParametrosPedido.jsx#L22) | button | {tr("Confirm duration")} | onClick | {()=>escolher(emSegundos(t))} |
| [23](../interface/src/telas/estudio/edicao/ParametrosPedido.jsx#L23) | button | {tr("Cancel duration change")} | onClick | {cancelar} |
| [48](../interface/src/telas/estudio/edicao/ParametrosPedido.jsx#L48) | button | {tr("Adjust the duration of ")+emSegundos(metas.segundos)} | onClick | {()=>editar(texto)} |
| [53](../interface/src/telas/estudio/edicao/ParametrosPedido.jsx#L53) | select | {nomes()[c.chave]+tr(" in this request")} | onChange | {e=>escolher(c,e.target.value)} |

## telas/estudio/edicao/Proposta.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [32](../interface/src/telas/estudio/edicao/Proposta.jsx#L32) | button | {aberta ? &lt;>&lt;X size={15}/>{tr("Close preview")}&lt;/> : &lt;>&lt;Play size={15}/>{tr("Play")}&lt | onClick | {()=>edicao.exibir(aberta ? null : id)} |
| [35](../interface/src/telas/estudio/edicao/Proposta.jsx#L35) | button | {p.nova ? &lt;>&lt;SlidersHorizontal size={15}/>{tr("Edit in chat")}&lt;/> : &lt;>&lt;Columns2 size={1 | onClick | {()=>edicao.proposta(mensagem)} |

## telas/estudio/edicao/Referencias.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [76](../interface/src/telas/estudio/edicao/Referencias.jsx#L76) | input | {tr("Visual references")} | onChange | {e=>{const arquivos=Array.from(e.target.files);e.target.value="";abrir(arquivos);}} |
| [78](../interface/src/telas/estudio/edicao/Referencias.jsx#L78) | button | {carregando ? tr("Analyzing ") + progresso + "%" : tr("Drop or choose references")} | onClick | {()=>ref.current.click()} |
| [93](../interface/src/telas/estudio/edicao/Referencias.jsx#L93) | input | "checkbox" | onChange | {e=>usarTexto(e.target.checked)} |
| [105](../interface/src/telas/estudio/edicao/Referencias.jsx#L105) | select | {duracao>0 && &lt;option value="cortes">{tr("Use an average of")} {emSegundos(duracao)} {tr("per scene | onChange | {e=>seguir(e.target.value)} |
| [113](../interface/src/telas/estudio/edicao/Referencias.jsx#L113) | input | {tr("Style name")} | onChange | {e=>nomear(e.target.value)} |
| [115](../interface/src/telas/estudio/edicao/Referencias.jsx#L115) | button | {tr("Save style")} | onClick | {salvar} |
| [121](../interface/src/telas/estudio/edicao/Referencias.jsx#L121) | button | "button" | onClick | {()=>{selecionar(v.id===selecao?.id ? null : v);seguir("atual");indicar(null);}} |
| [125](../interface/src/telas/estudio/edicao/Referencias.jsx#L125) | button | {tr("Cancel")} | onClick | {()=>indicar(null)} |
| [126](../interface/src/telas/estudio/edicao/Referencias.jsx#L126) | button | {tr("Remove")} | onClick | {()=>{ if(guardar(ler().filter(item=>item.id!==v.id))) { indicar(null);if(selecao?.id===v.id){selecion |
| [135](../interface/src/telas/estudio/edicao/Referencias.jsx#L135) | button | {carregando ? tr("Stop analysis") : tr("Close")} | onClick | {fechar} |
| [136](../interface/src/telas/estudio/edicao/Referencias.jsx#L136) | button | {tr("Use in draft")} | onClick | {aplicar} |

## telas/estudio/edicao/Video.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [21](../interface/src/telas/estudio/edicao/Video.jsx#L21) | button | {tr("Match request")} | onClick | {()=>corrigir(metas)} |
| [22](../interface/src/telas/estudio/edicao/Video.jsx#L22) | button | {tr("Keep my changes")} | onClick | {manter} |
| [45](../interface/src/telas/estudio/edicao/Video.jsx#L45) | button | {f} | onClick | {()=>ajustar({formato:f})} |
| [52](../interface/src/telas/estudio/edicao/Video.jsx#L52) | button | {fps} fps | onClick | {()=>alterarPlano({...plano,fps})} |

## telas/estudio/edicao/Visual.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [38](../interface/src/telas/estudio/edicao/Visual.jsx#L38) | button | {tr("Styles")} | onClick | {()=>abrir("catalogo")} |
| [39](../interface/src/telas/estudio/edicao/Visual.jsx#L39) | button | {tr("Visual DNA")} | onClick | {()=>abrir("referencias")} |
| [44](../interface/src/telas/estudio/edicao/Visual.jsx#L44) | input | {nome} | onChange | {e=>alterar({[k]:e.target.value},k)} |
| [55](../interface/src/telas/estudio/edicao/Visual.jsx#L55) | summary | {tr("Light and color")} | details |  |
| [59](../interface/src/telas/estudio/edicao/Visual.jsx#L59) | summary | {tr("Typography")} | details |  |
| [66](../interface/src/telas/estudio/edicao/Visual.jsx#L66) | button | {tr("Reset look")} | onClick | {()=>alterar(visualPadrao)} |

## telas/estudio/EnsaioCinetic.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [75](../interface/src/telas/estudio/EnsaioCinetic.jsx#L75) | button | {tr("Close rehearsal")} | onClick | {fechar} |
| [87](../interface/src/telas/estudio/EnsaioCinetic.jsx#L87) | button | {inicio ? tr("Pause rehearsal") : fim ? tr("Replay rehearsal") : tr("Play rehearsal")} | onClick | {reproduzir} |
| [92](../interface/src/telas/estudio/EnsaioCinetic.jsx#L92) | input | {tr("Rehearsal frame")} | onChange | {e=>buscar(e.target.valueAsNumber)} |
| [103](../interface/src/telas/estudio/EnsaioCinetic.jsx#L103) | button | "button" | onClick | {() => buscar(c.mapa.frame)} |
| [114](../interface/src/telas/estudio/EnsaioCinetic.jsx#L114) | button | {tr("Download cut map")} | onClick | {()=>baixar(cenas)} |
| [115](../interface/src/telas/estudio/EnsaioCinetic.jsx#L115) | button | {tr("Go to scene")} {indice+1} | onClick | {()=>{fechar();irParaCena(indice,destino);}} |
| [125](../interface/src/telas/estudio/EnsaioCinetic.jsx#L125) | button | {nome} | onClick | {() => { aoAbrir?.(); abrir(true); }} |

## telas/estudio/FolhaContato.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [16](../interface/src/telas/estudio/FolhaContato.jsx#L16) | button | {nome + (gancho ? " — " + gancho : "")} | onClick | {() => escolher(marcada ? null : quadro)} |
| [81](../interface/src/telas/estudio/FolhaContato.jsx#L81) | button | {tr("Previous options")} | onClick | {() => mover(faixa.current, inicio - visiveis)} |
| [84](../interface/src/telas/estudio/FolhaContato.jsx#L84) | button | {tr("Next options")} | onClick | {() => mover(faixa.current, inicio + visiveis)} |
| [88](../interface/src/telas/estudio/FolhaContato.jsx#L88) | button | {tr("Preview ") + f + tr(" without changing the edit")} | onClick | {() => setFormato(f)} |
| [112](../interface/src/telas/estudio/FolhaContato.jsx#L112) | button | {previa ? &lt;X size={14}/> : &lt;Play size={14}/>} {previa ? tr("Close preview") : tr("Play")} | onClick | {()=>edicao.exibir(previa ? null : chavePrevia)} |
| [114](../interface/src/telas/estudio/FolhaContato.jsx#L114) | button | {tr("Edit in chat")} | onClick | {()=>edicao.abrir(detalhe.id,metas,detalhe.versao)} |
| [116](../interface/src/telas/estudio/FolhaContato.jsx#L116) | button | {tr("Open in editor · ") + detalhe.id.toUpperCase()} | onClick | {() => navegar(caminhoDe("editor", detalhe.id))} |
| [120](../interface/src/telas/estudio/FolhaContato.jsx#L120) | button | {escolhida ? tr("Write request") : tr("Select in chat")} | onClick | {() => { escolher(detalhe); requestAnimationFrame(() => caixa.current?.focus()); }} |

## telas/estudio/Gravacoes.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [19](../interface/src/telas/estudio/Gravacoes.jsx#L19) | button | "button" | onClick | {()=>mudar(formatos.includes(f)?formatos.filter(v=>v!==f):[...formatos,f])} |
| [25](../interface/src/telas/estudio/Gravacoes.jsx#L25) | button | {!formatos.length && &lt;Check size={14}/>} {tr("Match each edit’s aspect ratio")} | onClick | {()=>mudar([])} |
| [37](../interface/src/telas/estudio/Gravacoes.jsx#L37) | input | "checkbox" | onChange | {e=>ajustar({todas:e.target.checked})} |
| [43](../interface/src/telas/estudio/Gravacoes.jsx#L43) | button | {modo===m && &lt;Check size={15} aria-hidden="true"/>} {m==="texto"?tr("All text"):tr("Phone numbers") | onClick | {()=>ajustar({modo:m})} |
| [47](../interface/src/telas/estudio/Gravacoes.jsx#L47) | input | "checkbox" | onChange | {e=>ajustar({faixa:e.target.checked?[0,15]:undefined})} |
| [52](../interface/src/telas/estudio/Gravacoes.jsx#L52) | input | "range" | onChange | {e=>{const a=+e.target.value; ajustar({faixa:[a,Math.max(a+1,Math.min(a+90,faixa[1]))]});}} |
| [54](../interface/src/telas/estudio/Gravacoes.jsx#L54) | input | "range" | onChange | {e=>{const b=+e.target.value; ajustar({faixa:[Math.min(b-1,Math.max(b-90,faixa[0])),b]});}} |
| [115](../interface/src/telas/estudio/Gravacoes.jsx#L115) | summary | {tr("See a real frame")} | details |  |
| [118](../interface/src/telas/estudio/Gravacoes.jsx#L118) | input | "range" | onChange | {e=>mover(Number(e.target.value))} |
| [121](../interface/src/telas/estudio/Gravacoes.jsx#L121) | button | {tr("Cancel")} | onClick | {()=>{espera.abort();esperar(null);}} |
| [122](../interface/src/telas/estudio/Gravacoes.jsx#L122) | button | {tr("Render this frame")} | onClick | {desenhar} |
| [195](../interface/src/telas/estudio/Gravacoes.jsx#L195) | button | {tr("Restore AI choices")} | onClick | {voltarTodasIA} |
| [198](../interface/src/telas/estudio/Gravacoes.jsx#L198) | button | {tem3D?tr("Switches 2D scenes to Cinetic. 3D scenes stay on RAEA."):undefined} | onClick | {limpar} |
| [226](../interface/src/telas/estudio/Gravacoes.jsx#L226) | a | {tr("Settings → Engines")} | href | "#/configuracoes/motores" |
| [266](../interface/src/telas/estudio/Gravacoes.jsx#L266) | select | {MOTORES_OPCIONAIS.map(id=>{ const ehEscolhaIA=a.escolha?.motor===id; const pronto=ehEscolhaIA ? !base | onChange | {e=>mudar(f.id,a.cena,e.target.value)} |
| [285](../interface/src/telas/estudio/Gravacoes.jsx#L285) | button | {tr("Restore AI choice")} | onClick | {()=>voltarIA(f.id,a.cena)} |
| [307](../interface/src/telas/estudio/Gravacoes.jsx#L307) | button | {tr("Settings")} | onClick | {abrirConfiguracoes} |
| [434](../interface/src/telas/estudio/Gravacoes.jsx#L434) | input | "checkbox" | onChange | {e=>selecionar(e.target.checked?[...ids,f.id]:ids.filter(id=>id!==f.id))} |
| [441](../interface/src/telas/estudio/Gravacoes.jsx#L441) | summary | {contar(f.avisos.length,tr("warning"),tr("warnings"))} {tr("to review")} | details |  |
| [449](../interface/src/telas/estudio/Gravacoes.jsx#L449) | button | {lista.length?tr("Clear selection"):tr("Select available")} | onClick | {()=>selecionar(lista.length?[]:disponiveis.map(f=>f.id))} |
| [454](../interface/src/telas/estudio/Gravacoes.jsx#L454) | summary | {contar(pendentes.length,tr("edit needs attention"),tr("edits need attention"))} | details |  |
| [460](../interface/src/telas/estudio/Gravacoes.jsx#L460) | button | {tr("Prepare example")} | onClick | {()=>abrirGravacao(ID_EXEMPLO)} |
| [469](../interface/src/telas/estudio/Gravacoes.jsx#L469) | button | {tr("Include audio")} | onClick | {()=>silenciar(!semSom)} |
| [477](../interface/src/telas/estudio/Gravacoes.jsx#L477) | input | "checkbox" | onChange | {e=>conferir(e.target.checked)} |
| [480](../interface/src/telas/estudio/Gravacoes.jsx#L480) | select | {discos.map(d=>&lt;option key={d.id} value={d.id}>{d.nome} · {d.livre&lt;1000?d.livre+" MB":redondo(d. | onChange | {e=>escolherDisco(e.target.value)} |
| [494](../interface/src/telas/estudio/Gravacoes.jsx#L494) | button | {tr("Close")} | onClick | {fechar} |
| [495](../interface/src/telas/estudio/Gravacoes.jsx#L495) | button | {envio \|\| (qtd>1?tr("Export ")+qtd+tr(" files"):tr("Export MP4"))} | onClick | {gravar} |
| [516](../interface/src/telas/estudio/Gravacoes.jsx#L516) | button | {r.formato} | onClick | {()=>{mudar(r);falhar(false);}} |
| [531](../interface/src/telas/estudio/Gravacoes.jsx#L531) | a | {tr("Download MP4 ·")} {redondo(escolha.bytes/1e6)} MB | href | {url+"?baixar=1"} |
| [533](../interface/src/telas/estudio/Gravacoes.jsx#L533) | a | {tr("Cut map")} | href | {linkSaida(j,"edit.json")+"?baixar=1"} |
| [568](../interface/src/telas/estudio/Gravacoes.jsx#L568) | button | {tr("Cancel export")} | onClick | {()=>cancelar(j.trabalhoId)} |
| [570](../interface/src/telas/estudio/Gravacoes.jsx#L570) | button | {tr("Resume upload")} | onClick | {()=>retomar(j)} |
| [571](../interface/src/telas/estudio/Gravacoes.jsx#L571) | button | {tr("Review and retry")} | onClick | {()=>abrirGravacao(j.id)} |
| [586](../interface/src/telas/estudio/Gravacoes.jsx#L586) | button | {!!resumoMotores.length && &lt;small className="st-grv-lista-motores st-mono">{resumoMotores.join(" ·  | onClick | {()=>mostrar(a=>({...a,selecionado:t.trabalhoId}))} |
| [598](../interface/src/telas/estudio/Gravacoes.jsx#L598) | button | {tr("Prepare example")} | onClick | {()=>abrirGravacao(ID_EXEMPLO)} |
| [643](../interface/src/telas/estudio/Gravacoes.jsx#L643) | button | {tr("Prepare")} | onClick | {()=>mostrar(a=>({...a,fila:false}))} |
| [645](../interface/src/telas/estudio/Gravacoes.jsx#L645) | button | {tr("Exports")} {estado.trabalhos.length?" · "+estado.trabalhos.length:""} | onClick | {()=>mostrar(a=>({...a,fila:true}))} |
| [647](../interface/src/telas/estudio/Gravacoes.jsx#L647) | button | {tr("Close exporter")} | onClick | {fechar} |
| [654](../interface/src/telas/estudio/Gravacoes.jsx#L654) | button | {tr("Check engine")} | onClick | {conferir} |
| [655](../interface/src/telas/estudio/Gravacoes.jsx#L655) | button | {tr("Close")} | onClick | {fechar} |

## telas/estudio/HiggsfieldStudio.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [52](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L52) | button | {tr("My account")} | onClick | {() => setEscolha("conta")} |
| [53](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L53) | button | {tr("Simulation")} | onClick | {() => setEscolha("exemplo")} |
| [134](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L134) | button | {tr("Try again")} | onClick | {loadState} |
| [157](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L157) | button | {hf.connected ? tr("Disable simulation") : tr("Enable simulation")} | onClick | {handleToggleConnect} |
| [171](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L171) | button | {tr("Close")} | onClick | {() => setStatusMsg("")} |
| [180](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L180) | button | "button" | onClick | {() => setMode(m.id)} |
| [210](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L210) | select | {tr("Higgsfield model")} | onChange | {e => setModel(e.target.value)} |
| [217](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L217) | select | {tr("Link to variation")} | onChange | {e => setTargetVariationId(e.target.value)} |
| [241](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L241) | input | "text" | onChange | {e => setFields(prev => ({ ...prev, [f.key]: e.target.value }))} |
| [255](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L255) | input | "range" | onChange | {e => setDurationSec(Number(e.target.value))} |
| [269](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L269) | textarea | "st-descricao-cena" | leitura |  |
| [270](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L270) | button | {tr("Send description to My account")} | onClick | {() => enviarDescricao(promptText)} |
| [279](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L279) | button | {tr("Simulate clip")} | onClick | {() => confirmDialogRef.current?.showModal()} |
| [329](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L329) | button | {tr("Cancel")} | onClick | {() => confirmDialogRef.current?.close()} |
| [348](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L348) | button | {tr("Cancel")} | onClick | {() => confirmDialogRef.current?.close()} |
| [349](../interface/src/telas/estudio/HiggsfieldStudio.jsx#L349) | button | {tr("Confirm simulation")} | onClick | {handleConfirmGenerate} |

## telas/estudio/HistoricoConversas.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [56](../interface/src/telas/estudio/HistoricoConversas.jsx#L56) | input | {tr("Chat title")} | formulário |  |
| [58](../interface/src/telas/estudio/HistoricoConversas.jsx#L58) | button | {tr("Save title")} | formulário | {bloqueado} |
| [59](../interface/src/telas/estudio/HistoricoConversas.jsx#L59) | button | {tr("Cancel renaming")} | onClick | {fechar} |
| [63](../interface/src/telas/estudio/HistoricoConversas.jsx#L63) | button | {nome} | onClick | {() => aoAbrir(item.id)} |
| [69](../interface/src/telas/estudio/HistoricoConversas.jsx#L69) | button | {tr("Options for ") + nome} | onClick | {() => exibir(modo ? "" : "opcoes")} |
| [74](../interface/src/telas/estudio/HistoricoConversas.jsx#L74) | button | {tr("Rename")} | onClick | {() => exibir("nome")} |
| [76](../interface/src/telas/estudio/HistoricoConversas.jsx#L76) | button | {item.fixada ? tr("Unpin") : tr("Pin")} | onClick | {async () => { if (await editar(item.id, { fixada: !item.fixada })) fechar(); }} |
| [128](../interface/src/telas/estudio/HistoricoConversas.jsx#L128) | button | {nomeFechar} | onClick | {fechar} |
| [132](../interface/src/telas/estudio/HistoricoConversas.jsx#L132) | button | {tr("New chat")} | onClick | {() => abrir(null)} |
| [137](../interface/src/telas/estudio/HistoricoConversas.jsx#L137) | input | {tr("Search chats")} | onChange | {e => buscar(e.target.value)} |
| [142](../interface/src/telas/estudio/HistoricoConversas.jsx#L142) | button | {tr("Clear search")} | onClick | {() => { buscar(""); busca.current.focus(); }} |

## telas/estudio/InspectorPanel.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [241](../interface/src/telas/estudio/InspectorPanel.jsx#L241) | button | {`${painelId}-${id}`} | onKeyDown | {e => { const destino = { ArrowRight: (indice + 1) % abas.length, ArrowLeft: (indice + abas.length - 1 |
| [303](../interface/src/telas/estudio/InspectorPanel.jsx#L303) | button | {tr("Fix automatically")} | onClick | {onAutoFix} |
| [317](../interface/src/telas/estudio/InspectorPanel.jsx#L317) | button | {tr("Close")} | onClick | {() => setStatusMsg("")} |
| [339](../interface/src/telas/estudio/InspectorPanel.jsx#L339) | select | {allowedFonts.find(f => f.id === (variation.typography?.fontFamily \|\| "Baloo 2"))?.note} | onChange | {e => update({ typography: { ...variation.typography, fontFamily: e.target.value } })} |
| [355](../interface/src/telas/estudio/InspectorPanel.jsx#L355) | select | Ver contexto | onChange | {e => update({ typography: { ...variation.typography, animation: e.target.value } })} |
| [373](../interface/src/telas/estudio/InspectorPanel.jsx#L373) | input | "range" | onChange | {e => update({ typography: { ...variation.typography, fontSize: Number(e.target.value) } })} |
| [389](../interface/src/telas/estudio/InspectorPanel.jsx#L389) | input | "range" | onChange | {e => update({ typography: { ...variation.typography, strokeWidth: Number(e.target.value) } })} |
| [410](../interface/src/telas/estudio/InspectorPanel.jsx#L410) | button | {c.label} | onClick | {() => update({ typography: { ...variation.typography, color: c.hex } })} |
| [432](../interface/src/telas/estudio/InspectorPanel.jsx#L432) | button | {g.label} | onClick | {() => update({ typography: { ...variation.typography, glow: g.id } })} |
| [449](../interface/src/telas/estudio/InspectorPanel.jsx#L449) | input | "checkbox" | onChange | {e => update({ typography: { ...variation.typography, tiktokBox: e.target.checked } })} |
| [467](../interface/src/telas/estudio/InspectorPanel.jsx#L467) | select | {TEMPLATES.map(t => ( &lt;option key={t.id} value={t.id}> {tr("Level")} {t.nivel} · {studioLabel(t.nom | onChange | {e => { const tpl = TEMPLATES.find(t => t.id === e.target.value); const nextAllowed = allowedFontsForT |
| [493](../interface/src/telas/estudio/InspectorPanel.jsx#L493) | select | Ver contexto | onChange | {e => update({ awareness: e.target.value })} |
| [507](../interface/src/telas/estudio/InspectorPanel.jsx#L507) | select | Ver contexto | onChange | {e => update({ framework: e.target.value })} |
| [541](../interface/src/telas/estudio/InspectorPanel.jsx#L541) | input | "text" | onChange | {e => update({ [f.key]: e.target.value })} |
| [559](../interface/src/telas/estudio/InspectorPanel.jsx#L559) | input | "range" | onChange | {e => update({ layout: { ...variation.layout, topoLegendaY: Number(e.target.value) } })} |
| [575](../interface/src/telas/estudio/InspectorPanel.jsx#L575) | input | "range" | onChange | {e => update({ layout: { ...variation.layout, barraTopY: Number(e.target.value) } })} |
| [588](../interface/src/telas/estudio/InspectorPanel.jsx#L588) | input | "checkbox" | onChange | {e => update({ layout: { ...variation.layout, fadeFromBlack: e.target.checked } })} |
| [604](../interface/src/telas/estudio/InspectorPanel.jsx#L604) | button | {p === "Todos" ? tr("All") : p} | onClick | {() => setPrefixFilter(p)} |
| [617](../interface/src/telas/estudio/InspectorPanel.jsx#L617) | input | "file" | onChange | {handleClipUpload} |
| [624](../interface/src/telas/estudio/InspectorPanel.jsx#L624) | button | "button" | onClick | {() => update({ clipId: c.id, selfAiDisclosure: c.prefixo === "H" ? true : variation.selfAiDisclosure, |
| [655](../interface/src/telas/estudio/InspectorPanel.jsx#L655) | input | "range" | onChange | {e => update({ hookStartFrom: Number(e.target.value) })} |
| [671](../interface/src/telas/estudio/InspectorPanel.jsx#L671) | input | "range" | onChange | {e => update({ cutSec: Number(e.target.value) })} |
| [684](../interface/src/telas/estudio/InspectorPanel.jsx#L684) | select | Ver contexto | onChange | {e => update({ transition: e.target.value })} |
| [699](../interface/src/telas/estudio/InspectorPanel.jsx#L699) | select | {!variation.proofId && &lt;option value="">{tr("No recording selected")}&lt;/option>} {proofRecordings | onChange | {e => update({ proofId: e.target.value })} |
| [717](../interface/src/telas/estudio/InspectorPanel.jsx#L717) | button | {activeProof?.cobrirTelefones ? tr("Turn off simulated mask") : tr("Simulate mask")} | onClick | {handleToggleOcr} |
| [741](../interface/src/telas/estudio/InspectorPanel.jsx#L741) | button | {m.label} | onClick | {() => update({ voice: { ...variation.voice, mode: m.id }, selfAiDisclosure: m.id === "elevenlabs" ? t |
| [762](../interface/src/telas/estudio/InspectorPanel.jsx#L762) | input | "checkbox" | onChange | {e => update({ voice: { ...variation.voice, deepFilterNet: e.target.checked } })} |
| [770](../interface/src/telas/estudio/InspectorPanel.jsx#L770) | input | "checkbox" | onChange | {e => update({ voice: { ...variation.voice, ultimaTomada: e.target.checked } })} |
| [778](../interface/src/telas/estudio/InspectorPanel.jsx#L778) | input | "checkbox" | onChange | {e => update({ voice: { ...variation.voice, whisperAlign: e.target.checked } })} |
| [791](../interface/src/telas/estudio/InspectorPanel.jsx#L791) | input | "file" | onChange | {handleAudioFile} |
| [804](../interface/src/telas/estudio/InspectorPanel.jsx#L804) | select | {variation.voice.voiceId && !ELEVEN_VOICES().some(v => v.id === variation.voice.voiceId) && &lt;option | onChange | {e => update({ voice: { ...variation.voice, voiceId: e.target.value, name: ELEVEN_VOICES().find(v => v |
| [823](../interface/src/telas/estudio/InspectorPanel.jsx#L823) | input | "range" | onChange | {e => update({ voice: { ...variation.voice, stability: Number(e.target.value) } })} |
| [838](../interface/src/telas/estudio/InspectorPanel.jsx#L838) | input | "range" | onChange | {e => update({ voice: { ...variation.voice, style: Number(e.target.value) } })} |
| [854](../interface/src/telas/estudio/InspectorPanel.jsx#L854) | select | {audioTracks.map(t => ( &lt;option key={t.id} value={t.id}> {t.nome} ({t.bpm} BPM · {t.origem}) &lt;/o | onChange | {e => update({ audio: { ...variation.audio, trackId: e.target.value } })} |
| [871](../interface/src/telas/estudio/InspectorPanel.jsx#L871) | button | {tr("Simulate beat")} | onClick | {handleDetectDrop} |
| [876](../interface/src/telas/estudio/InspectorPanel.jsx#L876) | input | "checkbox" | onChange | {e => update({ audio: { ...variation.audio, musicOnlyOnDrop: e.target.checked } })} |
| [917](../interface/src/telas/estudio/InspectorPanel.jsx#L917) | button | {tr("Organic (Reels / TikTok)")} | onClick | {() => update({ destination: "organico", ctaStyle: "link_pill", ctaText: "🔗 LINK NA BIO", }) } |
| [930](../interface/src/telas/estudio/InspectorPanel.jsx#L930) | button | {tr("Meta / TikTok Ads (paid)")} | onClick | {() => update({ destination: "meta_ads", ctaStyle: "barra_branca", ctaText: "toca aqui embaixo 👇", }) |
| [952](../interface/src/telas/estudio/InspectorPanel.jsx#L952) | input | "checkbox" | onChange | {e => update({ selfAiDisclosure: e.target.checked })} |
| [996](../interface/src/telas/estudio/InspectorPanel.jsx#L996) | button | {tr("Copy {0}", item.label)} | onClick | {() => handleCopy(item.key, item.value)} |

## telas/estudio/Language.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [12](../interface/src/telas/estudio/Language.jsx#L12) | button | {label} | onClick | {() => { setLocale(code); onSelect?.(); }} |
| [27](../interface/src/telas/estudio/Language.jsx#L27) | button | {tr("Language") + " · " + (current === "en" ? "EN · English" : "PT · Português (Brasil)")} | popoverTarget | {id} |
| [50](../interface/src/telas/estudio/Language.jsx#L50) | button | {tr("Replay tour")} | onClick | {replayTour} |

## telas/estudio/MontagemStudio.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [38](../interface/src/telas/estudio/MontagemStudio.jsx#L38) | select | {Object.entries(opcoes).map(([id, texto]) => &lt;option key={id} value={id}>{studioLabel(texto)}&lt;/o | onChange | {e => mudar(e.target.value)} |
| [47](../interface/src/telas/estudio/MontagemStudio.jsx#L47) | input | "number" | onChange | {e => { setTexto(e.target.value); const n = e.target.valueAsNumber; if (n >= min && n &lt;= max) mudar |
| [73](../interface/src/telas/estudio/MontagemStudio.jsx#L73) | input | {tr("Choose ") + nome.toLowerCase()} | onChange | {e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) enviar(file); }} |
| [79](../interface/src/telas/estudio/MontagemStudio.jsx#L79) | button | {arquivo?.nome \|\| tr("Choose or drag a file here")} | onClick | {() => input.current.click()} |
| [82](../interface/src/telas/estudio/MontagemStudio.jsx#L82) | button | {tr("Detach ") + nome.toLowerCase()} | onClick | {() => escolher(null)} |
| [84](../interface/src/telas/estudio/MontagemStudio.jsx#L84) | select | {tr("Reuse ") + nome.toLowerCase()} | onChange | {e => escolher(anteriores.find(a => a.id === e.target.value))} |
| [159](../interface/src/telas/estudio/MontagemStudio.jsx#L159) | button | {tr("Example")} | onClick | {abrirExemplo} |
| [160](../interface/src/telas/estudio/MontagemStudio.jsx#L160) | button | {tr("Change")} | onClick | {trocarEstilo} |
| [161](../interface/src/telas/estudio/MontagemStudio.jsx#L161) | button | {tr("Restore previous edit")} | onClick | {desfazer} |
| [168](../interface/src/telas/estudio/MontagemStudio.jsx#L168) | button | {tr("Scene")} | onClick | {adicionar} |
| [174](../interface/src/telas/estudio/MontagemStudio.jsx#L174) | input | Ver contexto | onChange | {e => editar({ nome: e.target.value })} |
| [178](../interface/src/telas/estudio/MontagemStudio.jsx#L178) | button | {tr("Move scene earlier")} | onClick | {() => mudarPosicao(-1)} |
| [180](../interface/src/telas/estudio/MontagemStudio.jsx#L180) | button | {tr("Move scene later")} | onClick | {() => mudarPosicao(1)} |
| [182](../interface/src/telas/estudio/MontagemStudio.jsx#L182) | button | {tr("Remove scene")} | onClick | {() => setRemover(c.id)} |
| [187](../interface/src/telas/estudio/MontagemStudio.jsx#L187) | button | {tr("Cancel")} | onClick | {() => setRemover(null)} |
| [188](../interface/src/telas/estudio/MontagemStudio.jsx#L188) | button | {tr("Confirm removal")} | onClick | {() => { trocar(m.cenas.filter(s => s.id !== c.id), Math.min(indice, linha.length - 2)); setRemover(nu |
| [217](../interface/src/telas/estudio/MontagemStudio.jsx#L217) | button | {tr("Use in scenes missing a file for")} {studioLabel(FONTES_CENA[c.fonte]).toLowerCase()} | onClick | {() => trocar(preencherComMidia(m.cenas, indice))} |
| [229](../interface/src/telas/estudio/MontagemStudio.jsx#L229) | textarea | Ver contexto | onChange | {e => editar({ campo: "livre", texto: e.target.value })} |
| [234](../interface/src/telas/estudio/MontagemStudio.jsx#L234) | button | {tr("Use sample invitation")} | onClick | {() => editar({ texto: tr("Tap Learn More,\\njoin the group for free"), campo: "livre", })} |
| [240](../interface/src/telas/estudio/MontagemStudio.jsx#L240) | summary | {tr("Framing and clip start")} | details |  |
| [251](../interface/src/telas/estudio/MontagemStudio.jsx#L251) | summary | {tr("Scene audio and direction")} | details |  |
| [258](../interface/src/telas/estudio/MontagemStudio.jsx#L258) | textarea | {tr("Describe the action, camera, narration or media source.")} | onChange | {e => editar({ nota: e.target.value })} |
| [265](../interface/src/telas/estudio/MontagemStudio.jsx#L265) | summary | {tr("Direction and edit plan")} | details |  |
| [268](../interface/src/telas/estudio/MontagemStudio.jsx#L268) | button | {tr("Download plan as JSON")} | onClick | {() => baixarPlano(v)} |

## telas/estudio/MotionEstilosStudio.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [81](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L81) | button | {item.video ? tr("View example for ") + studioLabel(item.nome) + " · " + tempo(item.duracao) : tr("Exa | onClick | {() => abrir(item, !!item.video)} |
| [96](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L96) | button | {tr("Favorite ") + studioLabel(item.nome)} | onClick | {() => marcar(item.id)} |
| [120](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L120) | button | {tr("Recipe for ") + studioLabel(item.nome)} | onClick | {() => abrir(item, false)} |
| [123](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L123) | button | {tr("Look only · ") + studioLabel(item.nome)} | onClick | {() => usarVisual(item)} |
| [128](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L128) | button | {(escolhido ? tr("Edit ") : tr("Apply ")) + studioLabel(item.nome)} | onClick | {() => aplicar(item)} |
| [166](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L166) | button | {tr("View all")} {quantidade} | onClick | {verTodos} |
| [168](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L168) | button | {tr("Previous packs")} | onClick | {() => avancar(-1)} |
| [169](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L169) | button | {tr("Next packs")} | onClick | {() => avancar(1)} |
| [179](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L179) | button | {studioLabel(c) \|\| tr("All categories")} | onClick | {() => escolher(c)} |
| [189](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L189) | button | {item.capa && !semCapa ? &lt;span className="st-novo-capa"> &lt;CapaReceita src={item.capa} aoFalhar={ | onClick | {() => abrir(item, nome)} |
| [410](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L410) | select | {destino.nome} | onChange | {e => { setAlvo(e.target.value); setAviso(""); ir(endereco(colecao, e.target.value)); }} |
| [416](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L416) | button | Editor | onClick | {editor} |
| [422](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L422) | button | {studioLabel(c)} | onClick | {() => escolher(c)} |
| [424](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L424) | button | {tr("Favorites only")} | onClick | {() => setSoFavoritos(v => !v)} |
| [431](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L431) | input | {tr("Search styles")} | onChange | {e => setBusca(e.target.value)} |
| [434](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L434) | button | {tr("Video skills")} | onClick | {() => { parar(); abrirSkills(); }} |
| [436](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L436) | button | {tr("References")} | onClick | {() => { parar(); setDialogo({ referencias: true }); }} |
| [440](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L440) | button | {tr("Refresh library")} | onClick | {recarregar} |
| [446](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L446) | button | {studioLabel(nome)} | onClick | {() => setFamilia(id)} |
| [450](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L450) | button | {tr("Dismiss notice")} | onClick | {() => setAviso("")} |
| [453](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L453) | button | {studioLabel(a) \|\| tr("All categories")} | onClick | {() => setArea(a)} |
| [458](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L458) | button | {tr("Refresh")} | onClick | {recarregar} |
| [479](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L479) | button | {tr("View all")} {novos.length} | onClick | {() => escolher("Novos")} |
| [496](../interface/src/telas/estudio/MotionEstilosStudio.jsx#L496) | button | {tr("Show all")} | onClick | {limpar} |

## telas/estudio/MotoresOpcionais.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [87](../interface/src/telas/estudio/MotoresOpcionais.jsx#L87) | button | {tr("Try again")} | onClick | {() => repetir(t => t + 1)} |
| [109](../interface/src/telas/estudio/MotoresOpcionais.jsx#L109) | button | {tr("Cancel")} | onClick | {() => confirmar(null)} |
| [110](../interface/src/telas/estudio/MotoresOpcionais.jsx#L110) | button | {voltar ? tr("Switch version") : tr("Download and verify")} | onClick | {() => executar(m.id, pendente.acao)} |
| [113](../interface/src/telas/estudio/MotoresOpcionais.jsx#L113) | button | {tr("Verify installation")} | onClick | {() => executar(m.id, "verificar")} |
| [115](../interface/src/telas/estudio/MotoresOpcionais.jsx#L115) | button | {tr("Restore {0}", m.anterior)} | onClick | {() => confirmar({ id: m.id, acao: "voltar" })} |
| [117](../interface/src/telas/estudio/MotoresOpcionais.jsx#L117) | button | {m.retomavel ? tr("Resume download") : atualizacao ? tr("Update to {0}", m.versao) : tr("Install and v | onClick | {() => confirmar({ id: m.id, acao: "instalar" })} |

## telas/estudio/NarracaoElevenLabs.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [67](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L67) | a | {tr("Download previous audio before replacing it")} | href | {anterior.url} |
| [70](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L70) | select | {vozes.map(v => &lt;option key={v.id} value={v.id}>{v.name}&lt;/option>)} | onChange | {e => setVoz(e.target.value)} |
| [77](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L77) | select | {!modelos?.length && &lt;option value="">{modelos \|\| erro ? tr("No models available") : tr("Loading  | onChange | {e => setModelo(e.target.value)} |
| [86](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L86) | textarea | {tr("Write the words as you want them spoken.")} | onChange | {e => setTexto(e.target.value)} |
| [92](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L92) | button | {tr("Try again")} | onClick | {() => setTentativa(n => n + 1)} |
| [95](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L95) | button | {resultado ? tr("Close") : revisao ? tr("Back") : tr("Cancel")} | onClick | {() => revisao && !resultado ? setRevisao(null) : aoFechar()} |
| [97](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L97) | a | {tr("Download MP3")} | href | {resultado.url} |
| [98](../interface/src/telas/estudio/NarracaoElevenLabs.jsx#L98) | button | {ocupado ? (revisao ? tr("Generating audio…") : tr("Checking files…")) : revisao ? tr("Generate with c | onClick | {enviar} |

## telas/estudio/OraculoAds.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [210](../interface/src/telas/estudio/OraculoAds.jsx#L210) | button | {tr("Generate 5 angles")} | onClick | {transformarEmLote} |
| [225](../interface/src/telas/estudio/OraculoAds.jsx#L225) | button | {tr("Close")} | onClick | {() => setFalha("")} |
| [233](../interface/src/telas/estudio/OraculoAds.jsx#L233) | button | {tr("Close")} | onClick | {() => setFeedback("")} |
| [256](../interface/src/telas/estudio/OraculoAds.jsx#L256) | button | {c.name} | onClick | {() => setAtivoId(c.id)} |
| [271](../interface/src/telas/estudio/OraculoAds.jsx#L271) | button | {tr("Remove reference {0}", c.name)} | onClick | {() => setRemocao(c)} |
| [291](../interface/src/telas/estudio/OraculoAds.jsx#L291) | input | {tr("For example, Meta Ads · Supplements")} | onChange | {e => setNovoNome(e.target.value)} |
| [298](../interface/src/telas/estudio/OraculoAds.jsx#L298) | select | {tr("Reference platform")} | onChange | {e => setNovaPlataforma(e.target.value)} |
| [309](../interface/src/telas/estudio/OraculoAds.jsx#L309) | input | {tr("Main niche (optional)")} | onChange | {e => setNovoNicho(e.target.value)} |
| [316](../interface/src/telas/estudio/OraculoAds.jsx#L316) | button | {tr("Save reference")} | formulário | {!novoNome.trim() \|\| busy} |
| [334](../interface/src/telas/estudio/OraculoAds.jsx#L334) | button | {tr("Save brief")} | onClick | {persistirBriefing} |
| [343](../interface/src/telas/estudio/OraculoAds.jsx#L343) | input | "text" | onChange | {e => salvarBriefing({ niche: e.target.value })} |
| [352](../interface/src/telas/estudio/OraculoAds.jsx#L352) | input | "text" | onChange | {e => salvarBriefing({ audience: e.target.value })} |
| [361](../interface/src/telas/estudio/OraculoAds.jsx#L361) | textarea | Ver contexto | onChange | {e => salvarBriefing({ tone: e.target.value })} |
| [369](../interface/src/telas/estudio/OraculoAds.jsx#L369) | textarea | Ver contexto | onChange | {e => salvarBriefing({ guidelines: e.target.value })} |
| [383](../interface/src/telas/estudio/OraculoAds.jsx#L383) | input | {tr("For example, compare prices in 2s")} | onChange | {e => setNotaTitulo(e.target.value)} |
| [392](../interface/src/telas/estudio/OraculoAds.jsx#L392) | input | {tr("Note summary")} | onChange | {e => setNotaTexto(e.target.value)} |
| [400](../interface/src/telas/estudio/OraculoAds.jsx#L400) | button | {tr("Add note")} | formulário | {!notaTitulo.trim() \|\| busy} |

## telas/estudio/PainelConversa.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [45](../interface/src/telas/estudio/PainelConversa.jsx#L45) | button | {tr("Open")} {id.toUpperCase()} | onClick | {() => navegar(caminhoDe("editor", id))} |
| [68](../interface/src/telas/estudio/PainelConversa.jsx#L68) | button | {v.nome + " · " + studioLabel(v.licenca)} | onClick | {() => abrirSkills({ id:v.id, nome:v.nome })} |
| [80](../interface/src/telas/estudio/PainelConversa.jsx#L80) | button | {tr("Review request")} | onClick | {() => citar(anterior.texto)} |
| [84](../interface/src/telas/estudio/PainelConversa.jsx#L84) | button | {tr("Open Settings")} | onClick | {abrirIas} |
| [123](../interface/src/telas/estudio/PainelConversa.jsx#L123) | button | {carregando ? tr("Loading…") : tr("Show earlier messages")} | onClick | {mostrar} |
| [132](../interface/src/telas/estudio/PainelConversa.jsx#L132) | button | {tr("Explore video styles")} | onClick | {() => navegar("/estilos")} |
| [141](../interface/src/telas/estudio/PainelConversa.jsx#L141) | button | {exemplo} | onClick | {() => anexar(exemplo)} |
| [146](../interface/src/telas/estudio/PainelConversa.jsx#L146) | button | Ver contexto | onClick | {abrirSkills} |
| [168](../interface/src/telas/estudio/PainelConversa.jsx#L168) | button | {rotuloDesfazer} | onClick | {() => executar(() => desfazerResposta(conversaId))} |
| [338](../interface/src/telas/estudio/PainelConversa.jsx#L338) | button | {tr("Open chat history")} | onClick | {() => historico(true)} |
| [344](../interface/src/telas/estudio/PainelConversa.jsx#L344) | button | {selecionada ? tr("Set up accounts · ")+contaAtual : tr("Set up accounts")} | onClick | {abrirIas} |
| [354](../interface/src/telas/estudio/PainelConversa.jsx#L354) | button | {tr("Edit video")} | onClick | {()=>r.listar(true)} |
| [357](../interface/src/telas/estudio/PainelConversa.jsx#L357) | button | {tr("Video skills")} | onClick | {abrirSkills} |
| [358](../interface/src/telas/estudio/PainelConversa.jsx#L358) | button | {tr("Expand chat")} | onClick | {() => navegar("/")} |
| [360](../interface/src/telas/estudio/PainelConversa.jsx#L360) | button | {tr("New chat")} | onClick | {() => trocar(null)} |
| [364](../interface/src/telas/estudio/PainelConversa.jsx#L364) | button | {tr("Close chat")} | onClick | {fechar} |
| [370](../interface/src/telas/estudio/PainelConversa.jsx#L370) | button | {tr("Video edit")} | onClick | {()=>r.alternar("mesa")} |
| [371](../interface/src/telas/estudio/PainelConversa.jsx#L371) | button | {tr("Chat")} {decisao ? " · 1" : ""} | onClick | {r.conversa} |
| [386](../interface/src/telas/estudio/PainelConversa.jsx#L386) | button | {t} | onClick | {()=>anexar(t)} |
| [415](../interface/src/telas/estudio/PainelConversa.jsx#L415) | button | {tr("Approve")} | onClick | {() => executar(() => responderPedido(p.id, true, conversaId))} |
| [417](../interface/src/telas/estudio/PainelConversa.jsx#L417) | button | {tr("Decline")} | onClick | {() => executar(() => responderPedido(p.id, false, conversaId))} |
| [422](../interface/src/telas/estudio/PainelConversa.jsx#L422) | button | {questao.escolha.perguntas ? tr("Resume brief") : tr("Answer question")} | onClick | {() => setIgnorada(null)} |
| [429](../interface/src/telas/estudio/PainelConversa.jsx#L429) | button | {tr("Dismiss notice")} | onClick | {()=>r.falhar("")} |
| [433](../interface/src/telas/estudio/PainelConversa.jsx#L433) | button | {tr("Reconnect")} | onClick | {reconectar} |
| [435](../interface/src/telas/estudio/PainelConversa.jsx#L435) | button | {tr("Manage accounts")} | onClick | {abrirIas} |
| [452](../interface/src/telas/estudio/PainelConversa.jsx#L452) | button | {r.s.ponto?tr("Remove region from request"):tr("Close chat editor")} | onClick | {()=>r.s.ponto ? r.posicionar(r.s.tempo) : r.fechar()} |
| [458](../interface/src/telas/estudio/PainelConversa.jsx#L458) | button | {tr("Deselect ") + codigo} | onClick | {() => { setOpcao(null); caixa.current?.focus(); }} |

## telas/estudio/PainelProvedores.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [30](../interface/src/telas/estudio/PainelProvedores.jsx#L30) | select | Ver contexto | onChange | {e => salvar({ claude: { acesso: e.target.value } })} |
| [36](../interface/src/telas/estudio/PainelProvedores.jsx#L36) | button | {tr("Switch account")} | onClick | {() => abrir("trocar", perfil)} |
| [37](../interface/src/telas/estudio/PainelProvedores.jsx#L37) | button | {tr("Another account")} | onClick | {() => abrir("nova", perfil)} |
| [39](../interface/src/telas/estudio/PainelProvedores.jsx#L39) | button | {ativo ? tr("Pause in chat") : tr("Resume in chat")} | onClick | {() => editar(id, { ativo: !ativo })} |
| [43](../interface/src/telas/estudio/PainelProvedores.jsx#L43) | button | {tr("Verify account")} | onClick | {() => atualizar(id)} |
| [45](../interface/src/telas/estudio/PainelProvedores.jsx#L45) | button | {podeAtualizar ? tr("Update app") : tr("View installation")} | onClick | {() => abrir("programa", perfil)} |
| [48](../interface/src/telas/estudio/PainelProvedores.jsx#L48) | button | {tr("Remove profile")} | onClick | {() => abrir("remover", perfil)} |
| [57](../interface/src/telas/estudio/PainelProvedores.jsx#L57) | button | {tr("Restore defaults")} | onClick | {() => mudar(camposDoPerfil({ nome: programa.nome }))} |
| [59](../interface/src/telas/estudio/PainelProvedores.jsx#L59) | button | {tr("Save profile")} | formulário | {bloqueado \|\| !campos.nome.trim() \|\| !Object.keys(mudancas).length} |
| [85](../interface/src/telas/estudio/PainelProvedores.jsx#L85) | button | {tr("Profile for ") + nome} | onClick | {alternar} |
| [92](../interface/src/telas/estudio/PainelProvedores.jsx#L92) | button | {acao + " " + nome} | onClick | {executar} |
| [96](../interface/src/telas/estudio/PainelProvedores.jsx#L96) | button | {tr("Details for ") + nome} | onClick | {alternar} |
| [130](../interface/src/telas/estudio/PainelProvedores.jsx#L130) | button | {tr("chat")} | onClick | {abrirChat} |
| [133](../interface/src/telas/estudio/PainelProvedores.jsx#L133) | button | {verificando ? tr("Verifying…") : tr("Check connections")} | onClick | {conferir} |
| [135](../interface/src/telas/estudio/PainelProvedores.jsx#L135) | button | {tr("Add account")} | onClick | {() => abrir("nova")} |

## telas/estudio/PalcoMontagem.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [257](../interface/src/telas/estudio/PalcoMontagem.jsx#L257) | button | {tr("Safe area")} | onClick | {() => mostrarSegura(s => !s)} |
| [271](../interface/src/telas/estudio/PalcoMontagem.jsx#L271) | button | {tocando ? tr("Pause preview") : tr("Play preview")} | onClick | {() => { if (instante >= fim) irPara(0); tocar(!tocando); }} |
| [276](../interface/src/telas/estudio/PalcoMontagem.jsx#L276) | button | {tr("Return to start")} | onClick | {() => irPara(0)} |
| [277](../interface/src/telas/estudio/PalcoMontagem.jsx#L277) | button | {tr("Listen to edit")} | onClick | {() => {if (!ouvir) prepararSom(); setOuvir(a => !a);}} |
| [294](../interface/src/telas/estudio/PalcoMontagem.jsx#L294) | button | {tr("Go to ") + c.nome} | onClick | {() => irPara(c.de)} |
| [327](../interface/src/telas/estudio/PalcoMontagem.jsx#L327) | input | {tr("Ad timeline")} | onChange | {e => irPara(Number(e.target.value))} |

## telas/estudio/PreviewPlayer.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [375](../interface/src/telas/estudio/PreviewPlayer.jsx#L375) | button | {tr("Use illustration in sketch")} | onClick | {() => setIlustrar(a => !a)} |
| [381](../interface/src/telas/estudio/PreviewPlayer.jsx#L381) | button | {tr("Replay caption animation")} | onClick | {() => setAnimNonce(n => n + 1)} |
| [390](../interface/src/telas/estudio/PreviewPlayer.jsx#L390) | button | {tr("4:5 safe area")} | onClick | {() => setShowSafeZone(s => !s)} |
| [501](../interface/src/telas/estudio/PreviewPlayer.jsx#L501) | button | {playing ? tr("Pause preview") : tr("Play preview")} | onClick | {() => setPlaying(p => !p)} |
| [510](../interface/src/telas/estudio/PreviewPlayer.jsx#L510) | button | {tr("Restart at frame 0")} | onClick | {() => { setPlaying(false); setTimeSec(0); setAnimNonce(n => n + 1); }} |
| [605](../interface/src/telas/estudio/PreviewPlayer.jsx#L605) | input | {tr("Ad timeline")} | onChange | {e => setTimeSec(Number(e.target.value))} |

## telas/estudio/PrimeiroVideo.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [6](../interface/src/telas/estudio/PrimeiroVideo.jsx#L6) | button | {tr("Create in chat")} | onClick | {()=>ir(caminhoDe("conversa"))} |
| [20](../interface/src/telas/estudio/PrimeiroVideo.jsx#L20) | button | {tr("Explore styles")} | onClick | {()=>ir(caminhoDe("estilos"))} |

## telas/estudio/ProducaoChat.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [116](../interface/src/telas/estudio/ProducaoChat.jsx#L116) | button | {tr("Try again")} | onClick | {() => tentar(n => n + 1)} |
| [125](../interface/src/telas/estudio/ProducaoChat.jsx#L125) | button | {f} | onClick | {() => selecionar(f)} |
| [145](../interface/src/telas/estudio/ProducaoChat.jsx#L145) | summary | {tr("Creative direction")} | details |  |
| [183](../interface/src/telas/estudio/ProducaoChat.jsx#L183) | button | {tr("Cancel")} | onClick | {()=>{ confirmar(null); requestAnimationFrame(()=>descartar.current?.focus()); }} |
| [187](../interface/src/telas/estudio/ProducaoChat.jsx#L187) | button | {resumo.anterior ? tr("Discard changes") : tr("End draft")} | onClick | {()=>aoDescartar(comando)} |
| [190](../interface/src/telas/estudio/ProducaoChat.jsx#L190) | button | {aberta ? &lt;>&lt;X size={15}/>{tr("Close preview")}&lt;/> : &lt;>&lt;Play size={15}/>{tr("Play")}&lt | onClick | {()=>abrir(v=>!v)} |
| [193](../interface/src/telas/estudio/ProducaoChat.jsx#L193) | button | {tr("Back to proposal")} | onClick | {aoVoltar} |
| [195](../interface/src/telas/estudio/ProducaoChat.jsx#L195) | button | {tr("Save separate edit")} | onClick | {aoSalvarEdicao} |
| [198](../interface/src/telas/estudio/ProducaoChat.jsx#L198) | button | {resumo.anterior ? &lt;>&lt;Columns2 size={16}/>{tr("Compare proposal")}&lt;/> : &lt;>&lt;SlidersHoriz | onClick | {()=>aoComparar(atual)} |
| [201](../interface/src/telas/estudio/ProducaoChat.jsx#L201) | button | {resumo.anterior ? tr("Discard changes") : tr("Discard draft")} | onClick | {()=>resumo.anterior && fase !== "interrompida" ? aoDescartar(comando) : confirmar(chave)} |
| [205](../interface/src/telas/estudio/ProducaoChat.jsx#L205) | button | {tr("Save a copy")} | onClick | {salvar} |
| [208](../interface/src/telas/estudio/ProducaoChat.jsx#L208) | button | {enviaMensagem ? tr("Resume and send message") : tr("Resume draft")} | onClick | {aoRetomar} |
| [210](../interface/src/telas/estudio/ProducaoChat.jsx#L210) | button | {tr("Prepare MP4")} | onClick | {()=>aoGravar(salva.id, {formatos:atual.formatos, semSom:mudo, revisaoEdicao:salva.versao})} |

## telas/estudio/ReceitaEstilo.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [23](../interface/src/telas/estudio/ReceitaEstilo.jsx#L23) | button | {tr("Close")} | onClick | {fechar} |
| [36](../interface/src/telas/estudio/ReceitaEstilo.jsx#L36) | summary | {tr("Original motion recipe")} | details |  |
| [47](../interface/src/telas/estudio/ReceitaEstilo.jsx#L47) | summary | {tr("Source and skills")} | details |  |
| [52](../interface/src/telas/estudio/ReceitaEstilo.jsx#L52) | button | {s.nome} {s.id ? "" : tr(" · Search")} | onClick | {() => abrirSkills(s)} |
| [111](../interface/src/telas/estudio/ReceitaEstilo.jsx#L111) | button | 9:16 | onClick | {() => trocarFormato(false)} |
| [112](../interface/src/telas/estudio/ReceitaEstilo.jsx#L112) | button | 4:5 | onClick | {() => trocarFormato(true)} |
| [117](../interface/src/telas/estudio/ReceitaEstilo.jsx#L117) | button | {tr("Retry")} | onClick | {() => setTentativa(t => t + 1)} |
| [123](../interface/src/telas/estudio/ReceitaEstilo.jsx#L123) | button | {tr("Draft a chat request without sending")} | onClick | {() => conversar(escolha, destino)} |
| [126](../interface/src/telas/estudio/ReceitaEstilo.jsx#L126) | button | {tr("Keep your scenes and apply the pack with its accent color")} | onClick | {() => usarVisual(item)} |
| [129](../interface/src/telas/estudio/ReceitaEstilo.jsx#L129) | button | {destino.receitaId === item.id ? tr("Edit ") : tr("Apply to ")} {destino.code} | onClick | {() => aplicar(escolha)} |
| [153](../interface/src/telas/estudio/ReceitaEstilo.jsx#L153) | a | {tr("Open the author’s guide")} | href | {item.guia} |
| [159](../interface/src/telas/estudio/ReceitaEstilo.jsx#L159) | button | {tr("Use in chat")} | onClick | {() => usar(texto)} |
| [194](../interface/src/telas/estudio/ReceitaEstilo.jsx#L194) | input | {tr("Search references")} | onChange | {e => { setBusca(e.target.value); setPagina(1); }} |
| [197](../interface/src/telas/estudio/ReceitaEstilo.jsx#L197) | select | {tr("Reference type")} | onChange | {e => { setTipo(e.target.value); setPagina(1); }} |
| [203](../interface/src/telas/estudio/ReceitaEstilo.jsx#L203) | button | {tr("Try again")} | onClick | {() => setTentativa(t => t + 1)} |
| [209](../interface/src/telas/estudio/ReceitaEstilo.jsx#L209) | a | {r.repo} | href | {"https://github.com/" + r.repo} |
| [214](../interface/src/telas/estudio/ReceitaEstilo.jsx#L214) | button | {tr("Previous page")} | onClick | {() => setPagina(p => p - 1)} |
| [217](../interface/src/telas/estudio/ReceitaEstilo.jsx#L217) | button | {tr("Next page")} | onClick | {() => setPagina(p => p + 1)} |

## telas/estudio/RevisaoVisual.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [382](../interface/src/telas/estudio/RevisaoVisual.jsx#L382) | button | {tr("Stop")} | onClick | {pararOuFechar} |
| [393](../interface/src/telas/estudio/RevisaoVisual.jsx#L393) | button | {tr("Close visual review")} | onClick | {pararOuFechar} |
| [416](../interface/src/telas/estudio/RevisaoVisual.jsx#L416) | select | {tr("Scene for visual review")} | onChange | {e => trocarCena(e.target.value)} |
| [428](../interface/src/telas/estudio/RevisaoVisual.jsx#L428) | button | {tr("Prepare frames")} | onClick | {() => preparar()} |
| [482](../interface/src/telas/estudio/RevisaoVisual.jsx#L482) | button | {segunda ? tr("Send adjusted frames for a second review") : tr("Send frames and review")} | onClick | {() => analisar(segunda)} |
| [491](../interface/src/telas/estudio/RevisaoVisual.jsx#L491) | button | {tr("Cancel")} | onClick | {segunda ? () => setEtapa("analisado") : pararOuFechar} |
| [533](../interface/src/telas/estudio/RevisaoVisual.jsx#L533) | button | {tr("Previous frame")} | onClick | {() => setIndiceQuadro(i => Math.max(0, i - 1))} |
| [543](../interface/src/telas/estudio/RevisaoVisual.jsx#L543) | button | # {p.quadro} | onClick | {() => setIndiceQuadro(i)} |
| [553](../interface/src/telas/estudio/RevisaoVisual.jsx#L553) | button | {tr("Next frame")} | onClick | {() => setIndiceQuadro(i => Math.min(pares.length - 1, i + 1))} |
| [596](../interface/src/telas/estudio/RevisaoVisual.jsx#L596) | button | {tr("Accept proposal")} | onClick | {aceitar} |
| [605](../interface/src/telas/estudio/RevisaoVisual.jsx#L605) | button | {tr("Keep previous")} | onClick | {pararOuFechar} |
| [614](../interface/src/telas/estudio/RevisaoVisual.jsx#L614) | button | {tr("Review adjustment")} | onClick | {() => setEtapa("conferir")} |
| [631](../interface/src/telas/estudio/RevisaoVisual.jsx#L631) | button | {tr("Try again")} | onClick | {tentarNovamente} |

## telas/estudio/SeletorModelo.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [117](../interface/src/telas/estudio/SeletorModelo.jsx#L117) | input | {n.detalhe ? n.rotulo + " · " + n.detalhe : n.rotulo} | onChange | {() => ajustar("esforco", n.valor)} |
| [125](../interface/src/telas/estudio/SeletorModelo.jsx#L125) | input | "checkbox" | onChange | {e => ajustar("velocidade", e.target.checked ? "fast" : undefined)} |
| [131](../interface/src/telas/estudio/SeletorModelo.jsx#L131) | button | {tr("Edit campaign")} | onClick | {() => ajustar("permissao", undefined)} |
| [132](../interface/src/telas/estudio/SeletorModelo.jsx#L132) | button | {tr("Read only")} | onClick | {() => ajustar("permissao", "leitura")} |
| [210](../interface/src/telas/estudio/SeletorModelo.jsx#L210) | button | {tr("Choose model, current ") + resumo} | popoverTarget | "st-lista-modelos" |
| [229](../interface/src/telas/estudio/SeletorModelo.jsx#L229) | input | {rotulo} | onChange | {() => filtrar(id, false)} |
| [235](../interface/src/telas/estudio/SeletorModelo.jsx#L235) | button | {tr("Providers")} | onClick | {() => { fechar(); abrirIas(); }} |
| [237](../interface/src/telas/estudio/SeletorModelo.jsx#L237) | button | {tr("Add account")} | onClick | {() => { fechar(); adicionar(); }} |
| [243](../interface/src/telas/estudio/SeletorModelo.jsx#L243) | input | {tr("Search models")} | onChange | {e => { setBusca(e.target.value); destacar(0); }} |
| [251](../interface/src/telas/estudio/SeletorModelo.jsx#L251) | button | {tr("Try again")} | onClick | {() => { campo.current.focus({ preventScroll: true }); destacar(0); controle.recarregar(); }} |
| [258](../interface/src/telas/estudio/SeletorModelo.jsx#L258) | button | {!escolha && &lt;Check size={15} />} | onClick | {() => selecionar(null)} |
| [270](../interface/src/telas/estudio/SeletorModelo.jsx#L270) | button | {item.conta.nome + " · " + item.nome} | onClick | {() => selecionar(item)} |
| [279](../interface/src/telas/estudio/SeletorModelo.jsx#L279) | button | {(marcado ? tr("Remove from favorites ") : tr("Favorite ")) + item.nome + tr(" in ") + item.conta.nome | onClick | {() => favoritar(item)} |
| [299](../interface/src/telas/estudio/SeletorModelo.jsx#L299) | button | {tr("Done")} | onClick | {fechar} |

## telas/estudio/StudioTopBar.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [70](../interface/src/telas/estudio/StudioTopBar.jsx#L70) | a | {tr("FrameAnything · Home chat")} | href | {`#${caminhoDe("conversa")}`} |
| [88](../interface/src/telas/estudio/StudioTopBar.jsx#L88) | a | {active && ( &lt;motion.span layoutId="studio-nav-pill" className="studio-nav-bg" transition={{ type:  | href | {`#${caminhoDe(id)}`} |
| [117](../interface/src/telas/estudio/StudioTopBar.jsx#L117) | button | {activeTool ? activeTool.label + tr(" · studio tools") : tr("Studio · open tools")} | popoverTarget | "studio-tools-popover" |
| [128](../interface/src/telas/estudio/StudioTopBar.jsx#L128) | a | {tr("Settings")} | href | {`#${caminhoDe("ias")}`} |
| [133](../interface/src/telas/estudio/StudioTopBar.jsx#L133) | button | {aberto ? tr("Close AI chat") : tr("Open AI chat")} | onClick | {alternar} |
| [140](../interface/src/telas/estudio/StudioTopBar.jsx#L140) | button | "button" | onClick | {()=>{menuRef.current?.hidePopover();abrirGravacao();}} |
| [148](../interface/src/telas/estudio/StudioTopBar.jsx#L148) | a | Ver contexto | href | {`#${caminhoDe(id)}`} |

## telas/estudio/TrilhaConversa.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [35](../interface/src/telas/estudio/TrilhaConversa.jsx#L35) | button | Cinetic Studio | onClick | {()=>abrirSkills({id:t.skillId,nome:t.skillId})} |
| [71](../interface/src/telas/estudio/TrilhaConversa.jsx#L71) | button | {r.nome + " · " + r.licenca} | onClick | {() => abrirSkills?.({ id: r.id, nome: r.nome })} |
| [135](../interface/src/telas/estudio/TrilhaConversa.jsx#L135) | a | {tr("Open")} {id.toUpperCase()} | href | {"#" + caminhoDe("editor", id)} |

## telas/estudio/UpdatePanel.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [113](../interface/src/telas/estudio/UpdatePanel.jsx#L113) | button | {tr("Cancel")} | onClick | {onClose} |
| [114](../interface/src/telas/estudio/UpdatePanel.jsx#L114) | button | {tr("Update and restart")} | onClick | {install} |
| [165](../interface/src/telas/estudio/UpdatePanel.jsx#L165) | input | {tr("Signed update file")} | onChange | {e => { const file = e.target.files[0]; e.target.value = ""; if (file) check(file); }} |
| [167](../interface/src/telas/estudio/UpdatePanel.jsx#L167) | button | {tr("Open update file")} | onClick | {() => input.current.click()} |
| [171](../interface/src/telas/estudio/UpdatePanel.jsx#L171) | button | {tr("Check for updates")} | onClick | {() => check()} |
| [176](../interface/src/telas/estudio/UpdatePanel.jsx#L176) | a | {tr("Read release notes")} | href | {notesUrl} |
| [179](../interface/src/telas/estudio/UpdatePanel.jsx#L179) | a | {tr("View releases on GitHub")} | href | "https://github.com/Andretuta/FrameAnything/releases" |
| [183](../interface/src/telas/estudio/UpdatePanel.jsx#L183) | button | {tr("Try again")} | onClick | {() => setRetry(n => n + 1)} |
| [209](../interface/src/telas/estudio/UpdatePanel.jsx#L209) | button | {tr("Review update")} | onClick | {() => setConfirm(true)} |

## telas/estudio/UsoProvedores.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [42](../interface/src/telas/estudio/UsoProvedores.jsx#L42) | button | {tr("Check ") + fonte.nome} | onClick | {consultar} |
| [44](../interface/src/telas/estudio/UsoProvedores.jsx#L44) | button | {tr("Delete ") + fonte.nome} | onClick | {remover} |
| [67](../interface/src/telas/estudio/UsoProvedores.jsx#L67) | summary | {tr("External usage reports")} {fontes.length > 0 && &lt;span className="st-mono">{fontes.length}&lt;/ | details |  |
| [70](../interface/src/telas/estudio/UsoProvedores.jsx#L70) | button | {tr("Add report")} | onClick | {() => { setErro(""); definir({ nome: "", url: "" }); }} |
| [76](../interface/src/telas/estudio/UsoProvedores.jsx#L76) | input | Ver contexto | onChange | {e => definir({ ...novo, nome: e.target.value })} |
| [79](../interface/src/telas/estudio/UsoProvedores.jsx#L79) | input | "url" | onChange | {e => definir({ ...novo, url: e.target.value })} |

## telas/estudio/ValorDoSeletor.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [5](../interface/src/telas/estudio/ValorDoSeletor.jsx#L5) | button | "button" | valor nativo do seletor |  |

## telas/estudio/VozesStudio.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [176](../interface/src/telas/estudio/VozesStudio.jsx#L176) | button | {tr("Try again")} | onClick | {() => { if (loadError) loadState(); if (erro) setTentativa(t => t + 1); }} |
| [200](../interface/src/telas/estudio/VozesStudio.jsx#L200) | select | {tr("Cut to link this voice to")} | onChange | {e => { setTargetId(e.target.value); setFeedback(""); }} |
| [207](../interface/src/telas/estudio/VozesStudio.jsx#L207) | button | Editor | onClick | {() => navigateTransition(ir, `/ads/editor/${targetId}`)} |
| [210](../interface/src/telas/estudio/VozesStudio.jsx#L210) | button | {tr("Open campaigns")} | onClick | {() => navigateTransition(ir, caminhoDe("campanhas"))} |
| [215](../interface/src/telas/estudio/VozesStudio.jsx#L215) | button | {tr("Create voice-over")} | onClick | {() => abrirNarracao({})} |
| [222](../interface/src/telas/estudio/VozesStudio.jsx#L222) | button | {tr("Dismiss")} | onClick | {() => setSugestao(null)} |
| [223](../interface/src/telas/estudio/VozesStudio.jsx#L223) | button | {tr("Review suggestion")} | onClick | {() => abrirNarracao(sugestao)} |
| [231](../interface/src/telas/estudio/VozesStudio.jsx#L231) | a | {tr("Download MP3")} | href | {audio.url} |
| [242](../interface/src/telas/estudio/VozesStudio.jsx#L242) | button | {nome} {total != null && &lt;small className="st-mono">{total}&lt;/small>} | onClick | {() => setFiltro(id)} |
| [247](../interface/src/telas/estudio/VozesStudio.jsx#L247) | input | {tr("Search voices")} | onChange | {e => setBusca(e.target.value)} |
| [255](../interface/src/telas/estudio/VozesStudio.jsx#L255) | button | {tr("Close")} | onClick | {() => setFeedback("")} |
| [264](../interface/src/telas/estudio/VozesStudio.jsx#L264) | button | {(isPlaying ? tr("Stop ") : tr("Listen to ")) + v.name} | onClick | {() => ouvirAmostra(v)} |
| [273](../interface/src/telas/estudio/VozesStudio.jsx#L273) | button | {tr("Narrate with ") + v.name} | onClick | {() => abrirNarracao({ voz: v.id })} |
| [277](../interface/src/telas/estudio/VozesStudio.jsx#L277) | button | {isFav ? tr("Remove {0} from favorites", v.name) : tr("Favorite {0}", v.name)} | onClick | {() => toggleFavorito(v.id)} |
| [282](../interface/src/telas/estudio/VozesStudio.jsx#L282) | button | {emUso ? tr("Apply again") : tr("Use voice for this cut")} | onClick | {() => aplicarVoz(v)} |
| [289](../interface/src/telas/estudio/VozesStudio.jsx#L289) | button | {tr("Show all voices")} | onClick | {() => { setBusca(""); setFiltro("todas"); }} |
| [293](../interface/src/telas/estudio/VozesStudio.jsx#L293) | summary | {tr("Narration defaults")} | details |  |

## telas/estudio/WelcomeTour.jsx

| Origem | Elemento | Nome ou sinal | Vínculo | Trecho |
|---|---|---|---|---|
| [1033](../interface/src/telas/estudio/WelcomeTour.jsx#L1033) | button | English | onClick | {() => handleLocaleSelect("en")} |
| [1043](../interface/src/telas/estudio/WelcomeTour.jsx#L1043) | button | "Português (Brasil)" | onClick | {() => handleLocaleSelect("pt-BR")} |
| [1057](../interface/src/telas/estudio/WelcomeTour.jsx#L1057) | button | {copy.skip} | onClick | {() => endTour("skip")} |
| [1118](../interface/src/telas/estudio/WelcomeTour.jsx#L1118) | button | {`${index + 1}. ${item.tab}`} | onClick | {() => goToStep(index)} |
| [1139](../interface/src/telas/estudio/WelcomeTour.jsx#L1139) | button | "button" | onClick | {() => goToStep(step - 1, { fromBack: true })} |
| [1151](../interface/src/telas/estudio/WelcomeTour.jsx#L1151) | button | "button" | onClick | {() => endTour("providers")} |
| [1162](../interface/src/telas/estudio/WelcomeTour.jsx#L1162) | button | {isLast ? &lt;ArrowRight size={15} aria-hidden="true" /> : &lt;ChevronRight size={15} aria-hidden="tru | onClick | {() => (isLast ? endTour("finish") : goToStep(step + 1))} |
