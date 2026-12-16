function extra(title,text){return '<section class="panel"><h3>'+title+'</h3><p>'+text+'</p></section>'}
function extras(){
 let content=''
 if(id==='brief')content=extra(T('Before you start','Antes de começar'),T('Use English or switch to PT-BR above. Your place stays the same. Learn gives you the idea, Try it opens the activity, and Check saves your work. You can stop after any lesson.','Use o inglês ou mude pra PT-BR lá em cima. Você continua no mesmo lugar. Aprenda traz a ideia, Pratique abre a atividade e Teste salva o trabalho. Pare no fim de qualquer aula.'))
 if(id==='agents')content=extra(T('Which kind of help?','Que tipo de ajuda?'),T('Chat can reason over what you provide. A browser agent can inspect a permitted tab. Claude Code works inside a local folder. A connected app may fetch a file. No model can grant itself a missing licence, recover unseen context or guarantee a correct result.','O chat trabalha com o que você fornece. Um agente de navegador pode ver uma aba permitida. Claude Code trabalha numa pasta local. Um aplicativo conectado pode buscar um arquivo. Nenhum modelo consegue se dar uma licença, recuperar contexto que nunca viu ou garantir um resultado correto.'))
 if(id==='blender')content=extra(T('Frame and render','Enquadre e renderize'),T('Select the camera. In the N sidebar set Location to 0, 0, 6 and Rotation to 0, 0, 0. Choose Orthographic with scale 3.6. Use View → Cameras → Active Camera. In Output set 1080 × 1080 at 100%, PNG and RGBA in a new empty folder. For transparency enable Render Properties → Film → Transparent. Test with Render Image at frames 1 and 46. Then choose Render → Render Animation. If the ring looks black, brighten a light and aim it at the ring.','Selecione a câmera. No painel N, ajuste Location para 0, 0, 6 e Rotation para 0, 0, 0. Escolha Orthographic com escala 3,6. Use View → Cameras → Active Camera. Em Output, escolha 1080 × 1080 a 100%, PNG e RGBA numa pasta vazia. Pra transparência use Render Properties → Film → Transparent. Teste Render Image nos quadros 1 e 46. Depois use Render → Render Animation. Se o anel ficar escuro, aumente a luz e aponte pro anel.'))
 if(id==='after')content=extra(T('If Adobe says footage is missing','Se o Adobe avisar que falta mídia'),T('Work on a copy. Right-click a missing item in Project → Replace Footage → File. Select the matching clip from this project’s own media folder. Numbered files in other projects may have identical names. Check the first and last frames and the audio position before saving a new version.','Na cópia, clique com o botão direito no item ausente em Project → Replace Footage → File. Escolha o clipe da pasta de mídia deste projeto. Nomes numerados podem se repetir. Confira o primeiro e o último quadro e a posição do áudio antes de salvar outra versão.'))
 if(id==='repair')content=extra(T('Two different uploads','Dois envios diferentes'),T('A stopped transfer into Library is different from a phone sending a post. For a paused personal Library upload, use the same login and reselect the same file within six hours if offered. For a phone post already attempted, check its history before any retry. If access, pairing or a wider outage is involved, leave it on hold and contact Luke.','Enviar um arquivo pra Library é uma etapa. Um celular publicar é outra. Se o envio pessoal à Library pausou, entre com a mesma conta e selecione o mesmo arquivo em até seis horas, se a opção aparecer. Se o celular já tentou publicar, veja o histórico antes de repetir. Em caso de acesso, vínculo de conta ou falha geral, mantenha em espera e fale com Luke.'))
 const related={browser:['https://www.awwwards.com/','Awwwards'],drive:['https://drive.google.com/','Drive'],terminal:['https://code.claude.com/docs/en/quickstart','Claude Code'],web:['https://www.awwwards.com/','Awwwards'],models:['https://higgsfield.ai/creator-hub/help-center/ai-models/which-ai-model-should-i-use','Higgsfield'],seedance:['https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-use-seedance','Seedance'],blender:['https://www.blender.org/download/','Blender'],after:['https://www.adobe.com/products/aftereffects.html','After Effects']}
 let resource=related[id]||(unit===4?[url,T('Open HQ','Abrir HQ')]:null)
 const kits={mcp:'Orbit-MCP.zip',sheets:'Orbit.csv',after:'Orbit.mp4',jsx:'Orbit-Title.jsx'}
 return content+((resource||kits[id])?'<div class="wrap">'+(resource?ext(...resource):'')+(kits[id]?file(kits[id]):'')+'</div>':'')
}
function modelList(){
 let rows=[
 ['Seedance','People, expressions and motion references. Test a single gesture.','Pessoas, expressões e movimento de referência. Teste um gesto.'],
 ['Kling / Motion Control','Direct an action across shots or transfer motion. Watch hands and feet.','Dirija ações entre planos ou transfira movimento. Confira mãos e pés.'],
 ['Kling o1','Combine references in a complex scene. Check object placement.','Combine referências numa cena complexa. Confira a posição dos objetos.'],
 ['Higgsfield DOP','Choose a deliberate camera move or effect. Try a slow push-in.','Escolha um movimento de câmera ou efeito. Teste uma aproximação lenta.'],
 ['Wan','Try a transition between start and end frames when supported.','Teste uma transição entre imagens inicial e final quando houver suporte.'],
 ['Veo','Try a cinematic scene with environment sound. Check audio support.','Teste uma cena cinematográfica com som ambiente. Confira o suporte a áudio.'],
 ['Grok Imagine','Try a short scene with synchronised sound. Listen for timing.','Teste uma cena curta com som sincronizado. Confira o tempo.'],
 ['MiniMax / Hailuo','Draft fast action and compare silhouettes. Look for edge warping.','Esboce ação rápida e compare silhuetas. Observe distorções nas bordas.'],
 ['Sora','If listed, test whether an object remains consistent after passing behind another.','Se disponível, teste se o objeto continua igual depois de passar atrás de outro.'],
 ['Magi · Sand.ai','Extend the end of a shot. Check the join. Separate service.','Estenda o fim de um plano. Confira a emenda. Serviço separado.'],
 ['Soul / Soul Cinema','Build a fashion or film look. Check identity between stills.','Crie um visual de moda ou cinema. Confira a identidade entre fotos.'],
 ['Popcorn','Plan consecutive storyboard frames. Match screen direction.','Planeje quadros em sequência. Confira o sentido do movimento.'],
 ['Nano Banana','Edit with reference images. Test whether a jacket stays the same.','Edite com referências. Veja se a jaqueta continua igual.'],
 ['GPT Image','Test precise colours or short lettering. Always proofread.','Teste cores específicas ou texto curto. Revise cada palavra.'],
 ['Seedream','Try a composition with spatial constraints. Check left and right.','Crie uma composição com limites espaciais. Confira esquerda e direita.'],
 ['Recraft','Explore poster graphics and vector-style shapes. Inspect export format.','Explore cartazes e formas vetoriais. Confira o formato de saída.'],
 ['FLUX','Quick detailed stills for alternate visual directions.','Imagens detalhadas pra testar outros caminhos visuais.'],
 ['Kling Image','Try a still as the starting point for motion.','Crie uma imagem inicial pra depois animar.'],
 ['Upscale','Enhance resolution. Compare texture at full size.','Aumente a resolução. Compare a textura em tamanho real.']]
 return rows
}
function lab(){
 const root=$('lab'),panel=(title,body)=>{root.innerHTML='<section class="panel"><div class="mini" style="color:#73736e;margin-bottom:10px">'+T('Practice studio','Estúdio de treino')+'</div><h2>'+title+'</h2>'+body+'</section>'}
 const btn=(name,key)=>'<button class="pill dark" id="'+key+'">'+name+'</button>'
 const opts=(arr,k)=>'<select aria-label="'+esc(arr[0])+'" id="'+k+'">'+arr.map((x,j)=>'<option value="'+j+'">'+esc(x)+'</option>').join('')+'</select>'
 const txt=(a,b)=>'<p>'+T(a,b)+'</p>'
 const show=(a,b)=>{$('result').textContent=T(a,b)}
 const result='<div class="box" id="result" aria-live="polite"></div>'
 if(id==='brief'||id==='final'){
 const objects=T(['A cold coffee','An orange ring','An empty seat','A wet window','A torn ticket'],['Um café frio','Um anel laranja','Um banco vazio','Uma janela molhada','Uma passagem rasgada'])
 const tones=T(['longing','relief','suspense','freedom','joy'],['saudade','alívio','suspense','liberdade','alegria'])
 panel(T('Choose your first frame','Escolha seu primeiro quadro'),txt('Choose an object and a feeling. Write your own twist in the prompt below.','Escolha um objeto e uma emoção. Personalize o pedido abaixo.')+'<div class="wrap">'+opts(objects,'object')+opts(tones,'tone')+btn(T('Build my brief','Montar pedido'),'build')+'</div><div class="timebar"><b style="flex:2">2 s</b><b style="flex:1">1 s</b><b style="flex:3">3 s</b></div>'+txt('Detail → interruption → consequence. Can you tell the story with no dialogue?','Detalhe → interrupção → consequência. Dá pra contar a história sem diálogo?'))
 $('build').onclick=()=>{let a=objects[$('object').value],b=tones[$('tone').value];$('prompt').value=T('Start with this image. '+a+'. I want to evoke '+b+'. Help me plan a vertical six-second teaser with three shots of 2, 1 and 3 seconds. I have a phone and no actors. Ask me how I want it to end before proposing ideas.','Comece com esta imagem. '+a+'. Quero transmitir '+b+'. Me ajude a planejar um vídeo vertical de seis segundos em três planos de 2, 1 e 3 segundos. Tenho um celular e nenhum ator. Pergunte como quero terminar antes de sugerir ideias.');$('prompt').oninput({target:$('prompt')});$('prompt').focus()}
 }else if(id==='llm'){
 panel(T('A fact or a guess?','Fato ou palpite?'),txt('Source note — One coffee. A closed train door. Select the claim that adds a detail.','Anotação — Um café. Uma porta de trem fechada. Escolha a frase que acrescenta um detalhe.')+'<div class="wrap">'+btn(T('The door is closed','A porta está fechada'),'truth')+btn(T('Someone missed the train','Alguém perdeu o trem'),'guess')+'</div>'+result)
 $('truth').onclick=()=>show('That detail is in the note. Try again.','Isso está na anotação. Tente de novo.')
 $('guess').onclick=()=>show('Exactly. A plausible story still needs a label. This is fiction.','Isso! Uma história possível ainda precisa de identificação. É ficção.');show('Read the note literally.','Leia a anotação ao pé da letra.')
 }else if(id==='mcp'){
 panel(T('Call a read-only tool','Teste uma ferramenta de leitura'),'<div class="wrap">'+file('Orbit-MCP.zip')+'</div><label for="ident">lookup_edit (id)</label><div class="wrap"><input size="10" id="ident" value="A02">'+btn(T('Look up','Consultar'),'lookup')+'</div><pre class="term" id="out"></pre>'+txt('Simulation. Try A02, then Z99. The download contains the real local connector.','Simulação. Tente A02 e depois Z99. O arquivo inclui o conector local de verdade.'))
 $('lookup').onclick=()=>{let k=$('ident').value.toUpperCase();$('out').textContent=JSON.stringify({id:k,status:new Map([['A01','Ready'],['A02','Hold'],['A03','Ready'],['A04','Hold'],['A05','Review']]).get(k)||'unknown'},null,2)};$('lookup').click()
 }else if(id==='sheets'){
 panel(T('Count the holds','Conte as pendências'),'<div class="wrap">'+file('Orbit.csv')+'</div><div class="grid" id="cells"></div>'+result+txt('Simulated column C. Change C3 and watch the result in E2. Now repeat it in Excel.','Simulação da coluna C. Mude C3 e veja o resultado em E2. Repita no Excel.'))
 $('cells').innerHTML=['Ready','Hold','Ready','Hold','Review'].map((x,i)=>'<label>C'+(i+2)+' · A0'+(i+1)+'<br><select>'+['Ready','Hold','Review'].map(v=>'<option '+(x===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>').join('')
 const tally=()=>{$('result').textContent='E2   =   '+Array.from($('cells').querySelectorAll('select')).filter(x=>x.value==='Hold').length}
 $('cells').onchange=tally;tally()
 }else if(id==='terminal'){
 panel(T('Practice terminal','Terminal de treino'),txt('This simulator only recognises the buttons below. No commands run on your computer.','Este simulador só reconhece os botões abaixo. Não executa comandos no computador.')+'<pre class="term" id="console">$</pre><div class="wrap" id="commands"></div>')
 let dir=false,inside=false
 ;['pwd','ls','mkdir -p ~/LilyPractice','cd ~/LilyPractice','claude --version'].forEach(c=>{let b=document.createElement('button');b.className='pill light';b.textContent=c;b.onclick=()=>{let resp=c==='pwd'?'/Users/Student'+(inside?'/LilyPractice':''):c==='ls'?(inside?'':dir?'LilyPractice  Desktop':'Desktop'):c.startsWith('mkdir')?(dir=true,''):c.startsWith('cd')?dir?(inside=true,''):T('No such directory. Create it first.','Pasta não encontrada. Crie primeiro.'):T('Example only. The real command prints a version if installed.','Só um exemplo. O comando real mostra a versão se estiver instalado.');$('console').textContent+=' '+c+'\n'+resp+'\n$'};$('commands').append(b)})
 }else if(id==='game'){
 panel(T('Hit the light','Acerte a luz'),txt('Tap the button or use Space while it has focus. Get inside the orange strip. One try per pass.','Toque no botão ou use Espaço com ele em foco. Acerte a faixa laranja. Uma tentativa por passagem.')+'<div id="game"><div id="zone"></div><div id="pin"></div></div><div class="wrap">'+btn(T('Start','Começar'),'hit')+btn(T('Restart','Reiniciar'),'again')+opts(T(['Normal','Slow'],['Normal','Devagar']),'speed')+'</div>'+result)
 let start=0,score=0,prev=-1,delay=0,ended=false,rounds=8
 const reset=()=>{clearInterval(gameTimer);start=0;score=0;prev=-1;ended=false;$('pin').style.left='0';$('hit').textContent=T('Start','Começar');show('Aim for the centre.','Mire no centro.')}
 reset();$('again').onclick=reset;$('speed').onchange=reset
 $('hit').onclick=()=>{
 if(ended)reset()
 if(!start){start=performance.now();delay=$('speed').value==='0'?1300:2300;$('hit').textContent=T('Tap!','Toque!');gameTimer=setInterval(()=>{
 let t=(performance.now()-start)/delay;if(t>=rounds){clearInterval(gameTimer);ended=true;$('hit').textContent=T('Play again','Jogar de novo');show('Final score · '+score+'/8','Resultado · '+score+'/8');return}
 $('pin').style.left=(t%1*100)+'%';$('hit').textContent=T('Tap','Toque')+' · '+(Math.floor(t)+1)+'/8'
 },25);return}
 let t=(performance.now()-start)/delay,i=Math.floor(t);if(i===prev||i>=rounds)return;prev=i
 if(Math.abs(t%1-.5)<=.10){score++;show('Hit! '+score+'/8','Acertou! '+score+'/8')}else $('result').textContent=t%1<.4?T('Early','Cedo'):T('Late','Tarde')
 }
 }else if(id==='models'){
 let rows=modelList()
 panel(T('Pick the right tool','Escolha a ferramenta'),txt('Compare model families. The live selector decides which versions you can use.','Compare as famílias de modelos. Confira no seletor quais versões estão disponíveis.')+'<div class="wrap">'+opts(rows.map(r=>r[0]),'model')+ext('https://higgsfield.ai/creator-hub/help-center/ai-models/which-ai-model-should-i-use',T('Live guide','Guia atualizado'))+'</div>'+result)
 $('model').onchange=()=>{$('result').textContent=rows[$('model').value][lang==='en'?1:2]};$('model').onchange()
 }else if(id==='seedance'){
 panel(T('Score the two clips','Avalie os dois vídeos'),txt('Rate motion, identity and framing from 1 to 5. Leave blank if you have no renders.','Dê notas de 1 a 5 pra movimento, identidade e enquadramento. Deixe em branco se não gerou os vídeos.')+'<div id="scores">'+['A','B'].map(a=>'<h4>'+a+'</h4><div class="wrap">'+T(['Motion','Identity','Frame'],['Movimento','Identidade','Quadro']).map((v,i)=>opts([v,1,2,3,4,5],a+i)).join('')+'</div>').join('')+'</div>'+result)
 $('scores').onchange=()=>{$('result').textContent=['A','B'].map(a=>{let vals=[0,1,2].map(i=>+$(a+i).value);return a+' · '+(vals.includes(0)?T('Untested','Não testado'):vals.reduce((s,n)=>s+n,0)+'/15')}).join('    /    ')}
 $('scores').onchange()
 }else if(['blender','after','jsx','cut'].includes(id)){
 panel(T('Loop workbench','Bancada de edição'),'<div class="wrap">'+file('Orbit.mp4')+file('Orbit-Title.jsx')+'</div><video style="height:275px" id="demo" loop muted playsinline controls src="'+asset('Orbit.mp4')+'"></video>'+txt('Three-second practice render. Pause on the join. Compare your next frame with the first.','Render de treino de três segundos. Pause na emenda. Compare o próximo quadro com o primeiro.')+'<label for="bpm">BPM</label><input id="bpm" min="40" max="240" type="number" value="150">'+result)
 $('bpm').oninput=()=>{let bpm=+$('bpm').value,b=1800/bpm;if(bpm<40||bpm>240){$('result').textContent='40 – 240 BPM';return}
 let t=[0,1,2,4].map(f=>Math.round(f*b))
 $('result').innerHTML='<b>30 fps · '+T('cut points','pontos de corte')+' · '+t.join(' / ')+'</b><div class="timebar">'+[1,2,3].map(i=>'<b style="flex:'+(t[i]-t[i-1])+'">'+(t[i]-t[i-1])+' f</b>').join('')+'</div>'+T('Round each absolute beat marker.','Arredonde cada ponto a partir do início.')};$('bpm').oninput()
 }else if(id==='hq'||id==='make'){
 const map=[['Content','Review','Watch the cut, check spelling and framing, then request specific changes.','Assista, confira ortografia e enquadramento e peça ajustes específicos.'],['Content','Library','Find Ready, upload your finished edit or verify the caption.','Encontre Ready, envie sua edição pronta ou confira a legenda.'],['Content','Make','Choose Movie or Anime, a reference, a song and direction. Stop before sending.','Escolha Movie ou Anime, referência, música e direção. Pare antes de enviar.'],['Farm','Home','Check alerts and when systems last reported. Compare failures with missing proof.','Confira avisos e horários dos últimos sinais. Separe falhas de falta de confirmação.'],['Farm','Accounts','Match the destination and platform. Check the pairing. Leave account changes to the owner.','Confira destino, plataforma e vínculo. Deixe mudanças de conta com o responsável.'],['Farm','Calendar','Find a booking, inspect the date, destination and status.','Encontre o agendamento. Confira data, destino e estado.'],['Farm','Phones','Check the Mac worker, the assigned device, the latest run and its time.','Confira o worker do Mac, o aparelho atribuído, a última tentativa e o horário.']]
 panel(T('Explore a practice HQ','Explore o HQ de treino'),txt('Select a section. This map never touches real jobs. English button names match HQ.','Escolha uma seção. O mapa não mexe em tarefas reais. Os botões mantêm os nomes em inglês do HQ.')+['Content','Farm'].map(k=>'<h4 style="margin-top:16px">'+k+'</h4><div class="grid">'+map.map((v,i)=>v[0]===k?'<button class="route" data-index="'+i+'">'+v[1]+'</button>':'').join('')+'</div>').join('')+result+'<div class="wrap">'+ext(url,T('Open real HQ','Abrir HQ real'))+'</div>')
 let btns=root.querySelectorAll('.route')
 btns.forEach(b=>b.onclick=()=>{btns.forEach(x=>x.classList.toggle('sel',x===b));let r=map[b.dataset.index];$('result').innerHTML='<h4>'+r[0]+' → '+r[1]+'</h4><p>'+T(r[2],r[3])+'</p>'});btns[id==='hq'?0:2].click()
 }else if(id==='schedule'){
 panel(T('Preview a booking','Simule um agendamento'),txt('Practice only. No account is connected.','Apenas treino. Nenhuma conta está conectada.')+'<label for="cap">'+T('Caption','Legenda')+'</label><input id="cap" maxlength="160" value="'+T('One train later.','Um trem depois.')+'"><div class="wrap"><input type="time" aria-label="Time" id="hour" value="18:00">'+opts(['Europe/Dublin','America/Sao_Paulo'],'zone')+btn(T('Preview','Prévia'),'preview')+'</div>'+result)
 $('preview').onclick=()=>{if(!$('hour').value||!$('cap').value.trim())return show('Add time and caption.','Inclua hora e legenda.');state.booking=['Orbit v02',T('Friday','Sexta'),$('hour').value,$('zone').selectedOptions[0].textContent,T('1 practice account','1 conta de treino'),$('cap').value].join(' · ');save();$('result').textContent=state.booking}
 $('result').textContent=state.booking||T('Preview to freeze a caption. Edit the field and see which text the preview kept.','Crie a prévia pra guardar a legenda. Edite o campo e veja qual texto a prévia manteve.')
 }else if(id==='repair'){cases(panel)}
 else {
 const prompts={agents:['Claude · ChatGPT','Same screenshot in both chats','A mesma captura nos dois chats'],browser:['Awwwards','Find one interaction and describe what changes when you scroll.','Ache uma interação e descreva o que muda ao rolar.'],drive:['Drive','Find a practice source before asking the assistant.','Encontre uma fonte de treino antes de pedir ajuda.'],web:['Awwwards','Try the layout at phone width, then press Tab.','Teste a página na largura de um celular e aperte Tab.']}
 let [a,b,c]=prompts[id]
 panel(a,txt(b,c)+'<div class="wrap">'+(id==='agents'?ext('https://claude.ai/new','Claude')+ext('https://chatgpt.com/','ChatGPT'):ext(id==='drive'?'https://drive.google.com/':'https://www.awwwards.com/',a))+'</div>')
 }
}
function cases(panel){
 const items=T([
 ['A phone sent the request at 09:00. The connection dropped before it received a reply.',['Retry now','Check the exact account, post ID and visibility','Dismiss the warning'],1,'The result is uncertain. Check the original run and keep the booking on hold.'],
 ['The correct public post is visible at its exact URL. HQ is missing the receipt.',['Keep the link, report the discrepancy and do not repost','Upload a second copy','Remove the booking'],0,'The post exists. The missing record needs attention.'],
 ['The original run failed before sending. The export is missing audio. No other run is queued.',['Send it silently','Restart the entire farm','Correct the export, verify it and ask the authorised operator to review one retry'],2,'Fix the actual cause. Recheck for duplicates and verify the outcome after any authorised retry.']
 ],[
 ['O celular enviou o pedido às 9h. A conexão caiu antes da resposta.',['Tentar de novo','Conferir a conta, o ID exato e a visibilidade','Dispensar o aviso'],1,'O resultado é incerto. Confira a tentativa original e mantenha o agendamento em espera.'],
 ['O post público correto está no endereço exato. Falta o comprovante no HQ.',['Guardar o link, relatar a diferença e não repetir','Enviar uma segunda cópia','Excluir o agendamento'],0,'O post existe. O que falta é corrigir o registro.'],
 ['A tentativa falhou antes do envio. O vídeo está sem áudio. Não há outra tentativa na fila.',['Enviar sem som','Reiniciar toda a Farm','Corrigir o arquivo, conferir e pedir ao responsável que avalie uma nova tentativa'],2,'Corrija a causa. Confira duplicatas e verifique o resultado após uma nova tentativa autorizada.']])
 let n=state.cases||0
 function draw(){
 if(n>=3){panel(T('All three cases resolved','Três casos resolvidos'),'<p>'+T('Write the handover in Check.','Registre a passagem de turno em Teste.')+'</p><button id="restartCases" class="pill light">'+T('Practise again','Treinar de novo')+'</button>');$('restartCases').onclick=()=>{n=0;draw()};return}
 let [q,a,win,hint]=items[n]
 panel(T('Incident ','Ocorrência ')+(n+1)+' / 3','<p>'+q+'</p><div class="choices">'+a.map((s,i)=>'<button class="option" data-answer="'+i+'">'+s+'</button>').join('')+'</div><p role="status" id="why"></p><button id="continueCase" class="pill dark" style="display:none">'+T('Continue','Continuar')+'</button>')
 document.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{const ok=+b.dataset.answer===win;b.classList.add(ok?'pass':'bad');$('why').textContent=(ok?'✓ ':T('Try again. ','Tente de novo. '))+hint;if(ok){$('continueCase').style.display='inline-flex';$('continueCase').onclick=()=>{n++;state.cases=Math.max(state.cases||0,n);save();draw()}}})
 }
 draw()
}

// Short, explicitly local skill checks. Read text, never load or run a learner's HTML.
function evidenceLab(){
 const activity=$('lab')
 if(['game','web'].includes(id)){
 activity.insertAdjacentHTML('beforeend','<section class="panel"><h3>'+T('Check your HTML','Confira seu HTML')+'</h3><p>'+T('Choose the single HTML file you made. This checks for clues in the text locally. It never runs the file. Try every interaction yourself too.','Escolha o HTML que criou. A verificação procura pistas no texto, só neste aparelho, sem executar o arquivo. Teste cada interação você mesma.')+'</p><label for="htmlwork">'+T('My HTML file','Meu arquivo HTML')+'</label><input id="htmlwork" type="file" accept=".html,.htm"><div id="htmlreport" aria-live="polite"></div></section>')
 $('htmlwork').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 if(f.size>8000000){$('htmlreport').textContent=T('Use a practice page smaller than 8 MB.','Escolha uma página menor que 8 MB.');return}
 let text=await f.text()
 const tests=[[T('A page title','Título da página'),/<title[^>]*>\s*[^<\s]/i],[T('Mobile viewport','Configuração de tela móvel'),/name\s*=\s*["']?viewport/i],[T('Button or keyboard control','Botão ou controle de teclado'),/<button\b|keydown/i],[T('Event handling','Interação programada'),/addEventListener|onclick|onpointer|onkeydown/i],...(id==='game'?[[T('Restart logic','Lógica de reinício'),/reset|restart|reinici/i],[T('Touch or pointer input','Toque ou clique'),/pointer|touch|click/i]]:[[T('Reduced motion','Redução de movimento'),/prefers-reduced-motion/i]])]
 const hits=tests.filter(x=>x[1].test(text)).length
 $('htmlreport').innerHTML='<div class="box"><b>'+hits+' / '+tests.length+' · '+T('signals found','sinais encontrados')+'</b>'+tests.map(([n,x])=>'<p>'+(x.test(text)?'✓ ':'? ')+n+'</p>').join('')+'<p>'+T('Ask Claude to show how it handled a missing item. Then prove it in the local preview.','Peça ao Claude pra mostrar como lidou com um item ausente. Depois comprove na prévia local.')+'</p></div>'
 }
 }
 if(id==='blender'){
 activity.insertAdjacentHTML('afterbegin','<section class="panel"><h3>'+T('Open an editable example','Abra um modelo editável')+'</h3><p>'+T('Use a new scene at 30 fps. File → Import → glTF 2.0. Select Orbit.glb. Look from above with View → Viewpoint → Top. Choose Material Preview and press Space. The last pose duplicates the first. Change the orange material and save a new .blend. The example uses a simpler shape than the finished practice movie.','Numa cena nova a 30 fps, use File → Import → glTF 2.0 e escolha Orbit.glb. Veja de cima em View → Viewpoint → Top. Escolha Material Preview e aperte Espaço. A última pose repete a primeira. Mude o material laranja e salve outro .blend. O exemplo tem uma forma mais simples que o vídeo de treino.')+'</p><div class="wrap">'+file('Orbit.glb')+'</div></section>')
 }
 if(id==='repair'){
 const list=T(['Home · Read the latest warnings','Calendar · Compare due times with actual results','Accounts · Match the destination','Phones · Check the Mac and last device run','Proof · Match exact post, ID and visibility','Handover · Record unresolved issues and owner'],['Home · Ler os avisos recentes','Calendar · Comparar horários e resultados','Accounts · Confirmar o destino','Phones · Conferir o Mac e a última tentativa','Evidência · Conferir post, ID e visibilidade','Passagem · Anotar pendências e responsável'])
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Dublin'}).format(new Date())
 if(state.day!==day){state.day=day;state.daily=[]}
 activity.insertAdjacentHTML('afterend','<section class="panel"><h3>'+T('Daily HQ check','Rotina diária do HQ')+'</h3><p>'+day+' · '+T('Dublin time. A personal checklist only.','Horário de Dublin. Lista pessoal de conferência.')+'</p>'+list.map((x,i)=>'<label><input class="daily" type="checkbox" '+(state.daily?.[i]?'checked':'')+'> '+x+'</label>').join('')+'<div class="wrap">'+ext(url,T('Open HQ','Abrir HQ'))+'</div></section>')
 document.querySelectorAll('.daily').forEach(b=>b.onchange=()=>{state.daily=Array.from(document.querySelectorAll('.daily')).map(c=>c.checked);save()})
 }
 if(id==='final'){
 const list=T(['HTML opens locally and the interaction works on a phone','Game restarts with a clean score','The 3D loop joins cleanly and the title is legible','A caption and booking are ready for a human review','The incident handover protects against duplicate posts','I can explain one creative decision and my next test'],['O HTML abre e a interação funciona no celular','O jogo reinicia com o placar zerado','O loop 3D encaixa e o título está legível','Legenda e agendamento estão prontos pra revisão humana','A passagem de turno evita post duplicado','Consigo explicar uma decisão criativa e o próximo teste'])
 activity.insertAdjacentHTML('beforeend','<section class="panel"><h3>'+T('Show Luke the result','Mostre o resultado ao Luke')+'</h3><p>'+T('Demonstrate each item before checking it. Use the gaps as your next practice session.','Demonstre cada item antes de marcar. Use as pendências como treino na próxima sessão.')+'</p>'+list.map((x,i)=>'<label><input class="finalcheck" type="checkbox" '+(state.rubric?.[i]?'checked':'')+'> '+x+'</label>').join('')+'<div class="box" id="grade"></div></section>')
 function report(){state.rubric=Array.from(document.querySelectorAll('.finalcheck')).map(b=>b.checked);$('grade').textContent=state.rubric.filter(Boolean).length+' / 6 · '+T('demonstrated','demonstrados');save()}
 document.querySelectorAll('.finalcheck').forEach(c=>c.onchange=report);report()
 }
}
