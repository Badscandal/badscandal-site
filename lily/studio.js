function stageName(){return T(['Follow an example','Adapt a request','Write the brief','Diagnose a problem','Lead the work'],['Siga um exemplo','Adapte um pedido','Escreva a direção','Investigue um problema','Lidere o trabalho'])[depth()]}
function directions(){
 const basics=T([
 ['Open an app','Hold Command (⌘) next to the space bar and tap Space. Release both, type the app name and press Return. If it is missing, click the blue face in the Dock → Go → Applications. The Dock is the row of icons along the edge of the screen.'],
 ['Get back here','If you opened a website, click the course tab at the top. To switch apps, hold Command and tap Tab until you see your browser, then release. Click the page to bring its menus to the top of the Mac screen.'],
 ['Show your own Claude','Open Claude on your Mac and leave it beside the course. Click outside Viewer. Press Shift + Command + 4, release, then drag around just the confusing label. In Finder → Go → Desktop, drag the saved image into Claude’s message box. Wait for the thumbnail. Ask “Which window am I in? Tell me one click and what I should see.” Never include logins, codes, names or private work.'],
 ['Ask an agent','An agent can use tools to do part of a job. Open Try it, edit a request and click Copy. Click ChatGPT or Claude. Use your own Claude when stuck. For the Farm edit, stay in the existing VIDEO CREATOR chat. Click the message box, press ⌘ V, read it and press Return. Send follow-ups in that same chat. Only use practice examples.'],
 ['Find a download','Click the blue Finder face. At the top of the screen choose Go → Downloads. Click a file once and press Space to preview. Double-click to open. If missing, check the arrow in your browser toolbar.'],
 ['Recover and save','Cancel an unexpected prompt with Esc. Use Edit → Undo for a change in a practice document. Notes above saves in this browser. Export notebook gives you readable text. Save progress makes a backup for Import progress. Keep both in Documents → Lilian Studio.']
 ],[
 ['Abra um aplicativo','Segure Command (⌘) ao lado da barra de espaço e toque na barra. Solte, digite o nome do app e aperte Return. Se não aparecer, clique no rosto azul no Dock → Ir → Aplicativos. O Dock é a barra de ícones na borda da tela.'],
 ['Volte pra cá','Se abriu um site, clique na aba do curso no alto. Pra trocar de aplicativo, segure Command e aperte Tab até chegar ao navegador. Solte. Clique na janela pra ver os menus no alto da tela do Mac.'],
 ['Mostre ao seu Claude','Abra o Claude no seu Mac ao lado do curso. Clique fora do Viewer. Aperte Shift + Command + 4, solte e arraste só sobre o botão que gerou dúvida. No Finder → Ir → Mesa, arraste a captura para a caixa de mensagem do Claude. Espere a miniatura. Pergunte “Em qual janela estou? Me diga um clique e o que deve aparecer.” Deixe de fora logins, códigos, nomes e trabalhos privados.'],
 ['Peça ajuda à IA','Um agente usa ferramentas pra fazer parte do trabalho. Abra Pratique, adapte um pedido e clique em Copiar. Clique em ChatGPT ou Claude. Tire dúvidas no seu Claude. Na edição da Farm, continue na conversa VIDEO CREATOR que já existe. Clique na mensagem, aperte ⌘ V, leia e aperte Return. Continue na mesma conversa. Use só exemplos de treino.'],
 ['Ache um download','Clique no rosto azul do Finder. No alto, escolha Ir → Downloads. Clique uma vez no arquivo e aperte espaço pra espiar. Dois cliques abrem. Se não achar, confira a seta na barra do navegador.'],
 ['Desfaça e salve','Use Esc pra cancelar uma janela inesperada. Use Editar → Desfazer no documento de treino. Notas salva neste navegador. Exportar caderno gera um texto pra ler. Salvar progresso cria uma cópia pra Importar progresso. Guarde os dois em Documentos → Lilian Studio.']
 ])
 return '<details class="exp mac"><summary>'+T('Where do I click on my Mac?','Onde clico no Mac?')+ic('down')+'</summary>'+basics.map(([a,b])=>'<p><b>'+a+'</b><br>'+b+'</p>').join('')+'</details>'
}
function field(key,label,rows=2){
 return '<label class="write">'+esc(label)+'<textarea data-field="'+key+'" rows="'+rows+'" maxlength="2500">'+esc(state[key])+'</textarea></label>'
}
function challenge(){
 let saved=lessons.slice(0,page).map((x,i)=>data[x.id]?.idea?.trim()?'<p><b>'+num(i)+' · '+x[lang].title+'</b><br>'+esc(data[x.id].idea)+'</p>':'').join('')
 return '<section class="panel challenge"><div class="mini">'+stageName()+'</div><h2>'+l.mission+'</h2><p>'+l.problem+'</p>'+field('idea',l.idea)+(saved?'<details class="exp" '+(id==='final'?'open':'')+'><summary>'+T('My earlier ideas','Minhas ideias anteriores')+ic('down')+'</summary>'+saved+'</details>':'')+'<button class="pill dark" data-a="tab" data-v="1">'+T('Start the challenge','Começar o desafio')+ic('next')+'</button></section>'
}
function practice(){
 const independent=page>=12, sample=page<4, key='draft'+lang
 const sampleFields=[l.prompt,l.revise,l.check].map((s,i)=>'<div class="request"><div class="mini">'+['01','02','03'][i]+' · '+T(['Ask','Revise','Check'],['Peça','Ajuste','Confira'])[i]+'</div><p>'+esc(s)+'</p>'+(page<16?'<button class="quiet" data-use="'+i+'">'+T('Use as a starting point','Usar como ponto de partida')+ic('next')+'</button>':'')+'</div>').join('')
 const examples='<details class="exp" '+(sample?'open':'')+'><summary>'+T('Three requests to try','Três pedidos pra experimentar')+ic('down')+'</summary>'+sampleFields+'</details>'
 const msg=sample?T('Send one request at a time. Read the reply. Try the next request in the same conversation.','Envie um pedido por vez. Leia a resposta. Continue na mesma conversa.'):independent?T('Write your own request. Decide what to delegate and how to verify it. Ask a follow-up when you find a gap.','Escreva seu pedido. Decida o que delegar e como conferir. Se faltar algo, pergunte de novo.'):T('Try first. Adapt the examples to your situation if you need a start.','Tente primeiro. Se precisar, adapte os exemplos à sua situação.')
 return '<section class="panel agent"><div class="mini">'+stageName()+'</div><h2>'+T('Ask an agent','Peça ajuda à IA')+'</h2><p><strong>'+l.mission+'</strong> · '+l.problem+'</p><p>'+msg+'</p>'+(state.idea?'<p class="mine">'+esc(state.idea)+'</p>':'')+directions()+'<label>'+T('Your request','Seu pedido')+'<textarea id="prompt" maxlength="4000" rows="4" placeholder="'+T('Describe the result you need in your own words…','Descreva o resultado que você precisa…')+'">'+esc(state[key]??(sample?l.prompt:''))+'</textarea></label><div class="wrap"><button data-a="copy" class="pill dark">'+ic('copy')+T('Copy','Copiar')+'</button>'+ext('https://claude.ai/new','Claude')+ext('https://chatgpt.com/','ChatGPT')+'</div><small>'+T('This course sends nothing to the chat. Share only practice material. No publishing or paid actions.','O curso não envia nada ao chat. Compartilhe só o material de treino. Sem publicar nem gastar.')+'</small>'+(page>=12?'<details class="exp"><summary>'+T('I’m stuck','Travei')+ic('down')+'</summary><p>'+T('Tell the agent what you tried, what you see and what you expected. Ask what it can do itself, what it needs from you and how to test the result. If it lacks access, offer a fictional example.','Conte o que tentou, o que vê e o que esperava. Pergunte o que a IA consegue fazer, o que precisa de você e como testar o resultado. Sem acesso, use um exemplo fictício.')+'</p></details>':'')+(id==='final'?'':examples)+'</section>'
}
function evidence(){
 const a=T(['What did you ask the agent to do?','What was missing or wrong in the first answer?','How did you change the request or the work?','What did you check outside the chat? What happened?','What could you do tomorrow without waiting for instructions?'],['O que você pediu ao agente?','O que faltou ou saiu errado na primeira resposta?','Como você mudou o pedido ou o trabalho?','O que conferiu fora do chat? O que aconteceu?','O que pode começar amanhã sem esperar instruções?'])
 if(id==='final'){a[0]=T('What did you decide to delegate, and why?','O que decidiu delegar e por quê?');a[1]=T('Which suggestion did you reject or change?','Que sugestão você recusou ou mudou?')}
 return a.slice(0,(id==='final'?2:depth())).map((s,i)=>field('test'+i,s)).join('')
}
function proofReady(){return Array.from({length:(id==='final'?2:depth())},(_,i)=>state['test'+i]?.trim()).every(Boolean)}
function refreshReady(){if($('done')){$('done').disabled=!ready();$('status').textContent=statusText()}}
document.addEventListener('input',e=>{let k=e.target.dataset.field;if(k){state[k]=e.target.value;save();refreshReady()}})
document.addEventListener('click',e=>{
 let u=e.target.closest('[data-use]');if(!u)return
 let p=$('prompt'),v=[l.prompt,l.revise,l.check][+u.dataset.use]
 if(p.value.trim()&&![l.prompt,l.revise,l.check].includes(p.value)&&!confirm(T('Replace your draft with this example?','Substituir seu rascunho por este exemplo?')))return
 p.value=v;p.dispatchEvent(new Event('input',{bubbles:true}));p.focus()
})
function myProject(panel,btn,result){
 const labels=T(['The first image','What changes','Ending A','Ending B'],['Primeira imagem','O que muda','Final A','Final B'])
 panel(T('Test two endings','Teste dois finais'),'<p>'+T('Write a short line for each moment. Compare both sequences. Or try two solutions to a workflow problem and record the results below.','Escreva uma frase por momento e compare as sequências. Ou teste duas soluções pra uma rotina e registre os resultados abaixo.')+'</p>'+labels.map((n,i)=>field('shot'+i,n,1)).join('')+'<div class="wrap">'+btn(T('Play A','Ver A'),'playA')+btn(T('Play B','Ver B'),'playB')+'</div><div class="cinema" id="screen" aria-live="polite">2s · 1s · 3s</div>'+field('learned',T('What did you learn to do with AI?','O que aprendeu a fazer com a IA?'))+field('made',T('What did the agent actually make for you? How did you test it?','O que o agente produziu pra você? Como testou?'))+field('next',T('My next ten minutes · day, place and first action','Meus próximos dez minutos · dia, lugar e primeira ação')))
 for(const k of ['A','B'])$('play'+k).onclick=()=>{
 clearInterval(gameTimer);let seq=[state.shot0,state.shot1,state[k==='A'?'shot2':'shot3']],screen=$('screen')
 if(seq.some(t=>!t?.trim())){screen.textContent=T('Fill in the opening, change and chosen ending.','Preencha o início, a mudança e o final escolhido.');return}
 let t=performance.now();screen.textContent=seq[0]
 gameTimer=setInterval(()=>{let s=performance.now()-t;screen.textContent=s<2000?seq[0]:s<3000?seq[1]:s<6000?seq[2]:T('End ','Fim ')+k;if(s>=6000)clearInterval(gameTimer)},60)
 }
}

function transfer(){
 if(!l.shift)return ''
 let test=id==='cut'?'<label>'+T('Final frame boundary, counted from zero','Limite final em quadros, contando do zero')+'<input style="display:block;margin:10px 0" id="frameAnswer" type="number" value="'+esc(state.frameAnswer)+'"></label><p role="status" id="frameHint"></p>':''
 return '<section class="panel challenge"><div class="mini">'+T('A new constraint','Uma nova condição')+'</div><h2>'+T('Now the plan changes','Agora o plano mudou')+'</h2><p>'+l.shift+'</p>'+test+field('transfer',T('What did you get the agent to produce? What did you test or change?','O que você conseguiu produzir com a IA? O que testou ou mudou?'))+'</section>'
}
function transferOK(){return !l.shift||state.transfer?.trim().length>=12&&(id!=='cut'||Number(state.frameAnswer)===57)}
function bindFrame(){
 if(!$('frameAnswer'))return
 const measure=()=>{state.frameAnswer=$('frameAnswer').value;save()
 $('frameHint').textContent=!state.frameAnswer?'':Number(state.frameAnswer)===57?T('Yes. The fourth beat ends at 56.69 frames, rounded to 57.','Isso. O quarto tempo termina em 56,69 quadros, arredondados pra 57.'):T('Check the full duration before rounding. Compare with the last point in Try it.','Confira a duração total antes de arredondar. Compare com o último ponto em Pratique.');refreshReady()}
 $('frameAnswer').oninput=measure;measure()
}

function projectReady(){return id!=='final'||['learned','made','next'].every(k=>state[k]?.trim())}
