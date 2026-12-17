// The course only prepares text. It never connects to a remote computer, submits an edit or publishes a video.
function claudeHelp(){
 const prompt=T('I’m learning “','Estou aprendendo “')+l.title+T('”. I’m on my Mac. Look at the cropped screenshot I attached. Which app and window am I in? Tell me one thing to click, what I should see, and wait. If you cannot tell, ask me. Help me understand the decision.','”. Estou no Mac. Olhe a captura recortada que anexei. Em qual aplicativo e janela estou? Diga onde clicar uma vez, o que deve aparecer e espere. Se não der pra saber, pergunte. Me ajude a entender a decisão.')
 return '<div class="res"><p>'+T('Keep your own Claude beside the course. You choose what to share. Nothing from this page goes into a chat automatically.','Deixe seu Claude ao lado do curso. Você escolhe o que compartilhar. Esta página não envia nada automaticamente.')+'</p><div class="windowkeys"><kbd>Shift</kbd> + <kbd>⌘ Command</kbd> + <kbd>4</kbd></div><p>'+T('On your Mac, click outside VNC Viewer first. Press the three keys together, release and drag across just the button or error. Release to save. Leave accounts, private footage, passwords and other windows out. Press Esc to cancel.','No seu Mac, primeiro clique fora do VNC Viewer. Aperte as três teclas juntas, solte e arraste só sobre o botão ou erro. Solte pra salvar. Deixe contas, vídeos privados, senhas e outras janelas de fora. Esc cancela.')+'</p><p>'+T('Click the blue Finder face → Go → Desktop. Drag the screenshot into your own Claude message box. Check the thumbnail before sending. If it is missing, Shift + Command + 5 → Options shows where screenshots go.','Clique no rosto azul do Finder → Ir → Mesa. Arraste a captura pra caixa de mensagem do seu Claude. Confira a miniatura antes de enviar. Se a imagem sumiu, Shift + Command + 5 → Opções mostra onde as capturas são salvas.')+'</p><textarea id="helpCopy" readonly aria-label="Claude">'+esc(prompt)+'</textarea><div class="wrap"><button id="copyHint" class="pill dark">'+ic('copy')+T('Copy question','Copiar pergunta')+'</button>'+ext('https://claude.ai/new',T('Open Claude','Abrir Claude'))+'</div><p>'+T('Paste with ⌘ V. Try the click, then tell Claude what actually happened.','Cole com ⌘ V. Tente o clique e conte ao Claude o que aconteceu de verdade.')+'</p></div>'
}
function localCopy(button,area){
 button.onclick=async()=>{try{await navigator.clipboard.writeText(area.value);button.textContent=T('Copied ✓','Copiado ✓')}catch{area.focus();area.select();button.textContent=T('Press ⌘ C','Aperte ⌘ C')}}
}
function bindHelp(){localCopy($('copyHint'),$('helpCopy'))}
const farmLabels=()=>T(['Your Mac','Connect','Reference','Direct','Review'],['Seu Mac','Conexão','Referência','Direção','Revisão'])
const farmCount=()=>data.farm?.log?.filter(v=>v?.done).length||0
const farmTitle=()=>T('Farm practical','Prática da Farm')
function farmRows(){
 return farmLabels().map((name,i)=>{const a=data.farm?.log?.[i];return ['Farm '+(i+1),name,a?.done?T('Complete','Concluída'):a?.tries||a?.note?T('Started','Iniciada'):T('New','Nova'),a?.tries||0,'','',a?.done?new Date(a.done).toISOString().slice(0,10):'']})
}
function farmLink(wide=false){
 return '<button class="farmcard'+(wide?' wide':'')+'" data-a="farm"><span class="ficon">'+ic('play')+'</span><span><b>'+farmTitle()+'</b><small>'+T('Mac mini → phone review','Mac mini → revisão no celular')+'</small>'+(wide?'<span class="fblurb">'+T('Make a private Survivors edit in VIDEO CREATOR. Start after lesson 28, or practise the connection now.','Crie uma edição privada de Survivors no VIDEO CREATOR. Comece depois da aula 28 ou treine a conexão agora.')+'</span>':'')+'</span><strong class="farmcount">'+farmCount()+'/5</strong></button>'
}
function farmPlan(){
 const b=T
 return [
 {title:b('Which window has your attention?','Em qual janela você está?'),
 device:b('Your Mac · Claude','Seu Mac · Claude'),
 steps:[
 b('Open your own Claude with ⌘ Space → type Claude → Return, or open claude.ai in Safari. Leave this course beside it. In the Claude and ChatGPT desktop apps, you choose a conversation, attach a file and type a request in everyday words. A new chat may have different tools or files.','No seu Mac, use ⌘ Espaço → digite Claude → Return ou abra claude.ai no Safari. Deixe o curso ao lado. Nos apps Claude e ChatGPT, você escolhe uma conversa, anexa um arquivo e pede algo em linguagem comum. Uma nova conversa pode ter outras ferramentas ou arquivos.'),
 b('Terminal is a window for text commands. It can also be hosting an agent such as Claude Code. Return might run a command or send a request to an active session. Leave those windows running. On the mini, the GPT desktop window in Luke’s example says Codex. Its existing VIDEO CREATOR conversation has the project context.','O Terminal é uma janela de comandos de texto. Pode estar rodando um agente como o Claude Code. Return pode executar um comando ou enviar um pedido numa sessão ativa. Deixe essas janelas rodando. No mini, a janela do GPT no exemplo do Luke mostra Codex. A conversa VIDEO CREATOR já tem o contexto do projeto.'),
 b('Practise now. Press Shift + Command + 4, release, drag around the practice panel below and let go. In Finder → Go → Desktop, drag the screenshot into Claude’s message box. Check the thumbnail. Ask “Which window should I use to ask a question? Give me one clue.” Compare its clue with what you see.','Treine agora. Aperte Shift + Command + 4, solte, arraste sobre o painel de treino abaixo e solte. Em Finder → Ir → Mesa, arraste a captura pra caixa de mensagem do Claude. Confira a miniatura. Pergunte “Qual janela devo usar pra tirar uma dúvida? Me dê uma pista.” Compare com o que aparece na sua tela.')],
 q:b('Where do you ask for a plain-language explanation?','Onde pedir uma explicação em linguagem simples?'),
 options:['Terminal  ›  _',b('My Claude  ·  New chat','Meu Claude  ·  Nova conversa'),'Codex  ·  VIDEO CREATOR'],correct:1,
 hint:b('Keep learning questions on your Mac. The production conversation is for the edit.','Tire dúvidas no seu Mac. Use a conversa de produção pra editar.'),
 evidence:b('What did your Claude explain? Name one clue you checked.','O que seu Claude explicou? Dê uma pista que você conferiu.')},
 {title:b('Connect to the Mac mini','Conecte-se ao Mac mini'),
 device:b('Your Mac · RealVNC Viewer','Seu Mac · RealVNC Viewer'),
 steps:[
 b('On your Mac, press ⌘ Space and search for RealVNC Viewer or VNC Viewer. Missing? Use the official Mac download below. Open Finder → Go → Downloads. Double-click the download. If a disk image opens, drag Viewer to Applications, or follow the installer and select Viewer if asked. Open it from Finder → Applications. The mini already accepts connections. You only need the viewer on your Mac.','No seu Mac, use ⌘ Espaço e procure RealVNC Viewer ou VNC Viewer. Não achou? Use o download oficial abaixo. Abra Finder → Ir → Downloads. Clique duas vezes no arquivo. Se abrir uma imagem de disco, arraste o Viewer pra Aplicativos ou siga o instalador e escolha Viewer se aparecer a opção. Abra em Finder → Aplicativos. O mini já aceita conexões. Você só precisa do visualizador no seu Mac.'),
 b('Sign in with the account Luke invited. Check with Luke that the mini is free. Open Address book → Luke’s Team (Lite). Double-click Claude god. On first connection verify the identity with Luke before accepting and use only the access he provided. If the team or tile is missing, the identity changed, or access is denied, stop and check the invitation with Luke.','Entre com a conta que o Luke convidou. Veja com ele se o mini está livre. Abra Address book → Luke’s Team (Lite). Clique duas vezes em Claude god. Na primeira conexão, confira a identidade com o Luke antes de aceitar. Use só o acesso autorizado. Se faltar a equipe ou o computador, se a identidade mudou ou se o acesso foi negado, pare e confirme o convite com o Luke.'),
 b('Look for “Claude god (Lukes-Mac-mini)” in the Viewer title. Keep Viewer in a window. The Dock and menu inside belong to the mini. Click the Finder face inside, then click your own course outside. Tell Claude which Mac each click controlled. For help, capture a tiny safe area from outside Viewer. Never share sign-in screens.','Procure “Claude god (Lukes-Mac-mini)” no título do Viewer. Deixe o Viewer em uma janela. O Dock e o menu de dentro são do mini. Clique no rosto do Finder lá dentro e depois no curso do lado de fora. Conte ao Claude qual Mac recebeu cada clique. Pra pedir ajuda, faça um recorte pequeno e seguro pelo lado de fora. Nunca compartilhe telas de login.')],
 q:b('Which tile should open the mini?','Qual opção abre o mini?'),options:['MacBook Pro','My Mac','Claude god'],correct:2,
 hint:b('The tile uses a nickname. Check the mini’s name in the title after connecting.','O computador tem um apelido. Confira o nome do mini no título depois de entrar.'),
 evidence:b('Name one sign you were inside the mini and how you got back to your Mac. No login details.','O que mostrou que você estava no mini e como voltou ao seu Mac? Sem dados de acesso.')},
 {title:b('Carry a Reel across two screens','Leve a referência até o mini'),
 device:b('Instagram · phone → Mac → mini','Instagram · celular → Mac → mini'),
 steps:[
 b('On your phone, find an Instagram Reel with a cut you like. Watch once on mute and once with sound. Note the exact second of one cut, what changes and one thing you would do differently. Tap the paper plane or Share → Copy link. Some versions put Copy link under ⋯.','No celular, escolha um Reel do Instagram com um corte interessante. Veja uma vez sem som e outra com som. Anote o segundo de um corte, o que muda e uma coisa que faria diferente. Toque no aviãozinho ou Compartilhar → Copiar link. Em algumas versões, Copiar link fica em ⋯.'),
 b('On your own Mac open Notes → New Note and paste with ⌘ V. If your iPhone and Mac use the same Apple Account and are nearby with Wi-Fi, Bluetooth and Handoff on, Universal Clipboard can carry the link. Otherwise send it to yourself in a private chat you can open on your Mac. Check the link opens the right Reel.','No seu Mac, abra Notas → Nova Nota e cole com ⌘ V. Se o iPhone e o Mac estiverem próximos, na mesma Conta Apple, com Wi-Fi, Bluetooth e Handoff ativos, a Área de Transferência Universal pode levar o link. Se não funcionar, envie o link pra você mesma numa conversa privada que possa abrir no Mac. Confira se abre o Reel certo.'),
 b('Leave Viewer connected. Inside the mini, open Codex from the Dock or Finder → Applications. In the left sidebar, expand Projects → HQ & Content → VIDEO CREATOR. Check the chat title before pasting. On your own Mac select only the URL in Notes and press ⌘ C. Click inside the remote message box and press ⌘ V. Check the text. Leave it unsent. If the wrong text appears, remove it and recopy. If clipboard sharing is off, ask Luke for an approved handoff.','Mantenha o Viewer conectado. Dentro do mini, abra o Codex pelo Dock ou Finder → Aplicativos. Na barra esquerda, expanda Projects → HQ & Content → VIDEO CREATOR. Confira o título da conversa. No seu Mac, selecione só o link no Notas e use ⌘ C. Clique na caixa de mensagem remota e aperte ⌘ V. Confira o texto e deixe sem enviar. Se apareceu outro texto, apague e copie de novo. Se a transferência estiver bloqueada, combine outra forma com o Luke.')],
 q:b('Inside HQ & Content, which existing chat gets the edit?','Dentro de HQ & Content, qual conversa recebe a edição?'),options:['VIDEO CREATOR','HQ & FARM FIXER','New chat'],correct:0,
 hint:b('The fixer is for system problems. A fresh chat may lack the footage and save location.','O FIXER cuida de problemas do sistema. Uma conversa nova pode não conhecer os arquivos nem o destino.'),
 evidence:b('At what second did the reference change? Describe the cut in your own words. Leave out the URL.','Em que segundo a referência mudou? Descreva o corte com suas palavras. Não inclua o link.')},
 {title:b('Direct a private Survivors edit','Dirija uma edição privada de Survivors'),
 device:'Mac mini · Codex · VIDEO CREATOR',
 steps:[
 b('Keep the link in the draft. Decide what to borrow from the reference and what is yours. In the example, 0:15 is the start in the song Survivors. The edit starts at 0:00. An Instagram cut at 0:03 is a separate time. Choose your style below, adjust the direction, then copy the brief.','Deixe o link no rascunho. Decida o que aproveitar da referência e o que vai ser seu. Neste exemplo, 0:15 é o início do trecho da música Survivors. A edição começa em 0:00. Um corte no Reel em 0:03 é outro tempo. Escolha um estilo abaixo, ajuste a direção e copie o pedido.'),
 b('Inside VIDEO CREATOR click after the link. Add a space, paste the brief with ⌘ V and read it all before pressing Return. An Instagram link may be inaccessible. Ask the chat to describe the first two cuts. If they do not match, correct it with your timing notes or a reference you may share. Never send a login.','No VIDEO CREATOR, clique depois do link. Dê um espaço, cole o pedido com ⌘ V e leia tudo antes de apertar Return. O link do Instagram pode não abrir. Peça pro chat descrever os dois primeiros cortes. Se não baterem, corrija com suas anotações ou uma referência que possa compartilhar. Nunca envie dados de login.'),
 b('If asked about style, answer in the same chat with one visible rule. Try “Anime. Match the first two cuts closely. Hold our last shot half a second longer.” Ask it to name the footage and reference folder it found. Check the plan. Then ask it to render one private draft and use its usual automatic Drive save. Wait for the filename and upload confirmation.','Se perguntar o estilo, responda na mesma conversa com uma regra visual. Experimente “Anime. Siga de perto os dois primeiros cortes. Segure nosso último plano meio segundo a mais.” Peça os nomes dos materiais e da pasta de referências que encontrou. Confira o plano. Depois peça uma prévia privada e o salvamento automático de sempre no Drive. Espere o nome do arquivo e a confirmação do envio.')],
 q:b('The chat cannot see the Reel. What will you do?','O chat não consegue ver o Reel. O que fazer?'),
 options:[b('Assume it saw every cut','Presumir que viu os cortes'),b('Give timecodes and verify the plan','Passar os tempos e conferir o plano'),b('Resend the same job twice','Enviar a mesma tarefa duas vezes')],correct:1,
 hint:b('Give the editor something it can actually use. Ask it to say what it could verify.','Dê algo útil pro editor e peça pra explicar o que conseguiu confirmar.'),
 evidence:b('After the draft saves, record the filename, style and one choice you made yourself.','Depois de salvar, anote o nome do arquivo, o estilo e uma decisão sua.')},
 {title:b('Make the call on your phone','Decida pelo celular'),
 device:b('Google Drive · phone','Google Drive · celular'),
 steps:[
 b('The chat normally saves the edit automatically. On your phone, open Google Drive. Tap your profile picture to check the team account, then Files → Shared drives. Open the folders in order below. You want the purple Completed GPT Edits folder. Match the exact filename and version from VIDEO CREATOR. If there is a style subfolder, use the path it reports.','A conversa normalmente salva a edição automaticamente. No celular, abra o Google Drive. Toque na foto de perfil, confirme a conta da equipe e vá a Arquivos → Drives compartilhados. Siga as pastas abaixo até a pasta roxa Completed GPT Edits. Confira o nome exato e a versão informados pelo VIDEO CREATOR. Se houver uma subpasta de estilo, use o caminho informado.'),
 b('If it is missing, search Drive for the exact filename. Check the account and refresh. On the mini, Finder → Google Drive shows the same path. If Finder says Google Drive needs to be running, open Finder → Applications → Google Drive on the mini and check sync. Ask VIDEO CREATOR to verify the existing upload before you request a new render.','Se não achar, pesquise no Drive pelo nome exato. Confira a conta e atualize. No mini, Finder → Google Drive mostra o mesmo caminho. Se o Finder avisar que o Google Drive precisa estar em execução, abra Finder → Aplicativos → Google Drive no mini e confira a sincronização. Peça ao VIDEO CREATOR pra verificar o envio existente antes de gerar de novo.'),
 b('Open the video full screen on your phone. The remote screen can look soft or skip frames. Let Drive finish processing. If the preview is blurry, use ⋯ → Open in or Download where allowed and review the original on the phone. Watch with sound for beat sync, then muted for the opening, faces, text and ending. Compare the cut you chose.','Abra o vídeo em tela cheia no celular. A tela remota pode borrar ou pular quadros. Espere o Drive terminar o processamento. Se a prévia estiver ruim, use ⋯ → Abrir com ou Fazer download quando permitido e veja o original no celular. Assista com som pra conferir a batida e sem som pra avaliar a abertura, os rostos, os textos e o final. Compare o corte escolhido.'),
 b('Keep it or ask for one change in the same chat. For example, “At 0:04 of our edit the face disappears before the beat. Hold it two more frames. Keep the opening and music. Save v02 separately.” Check v02 on your phone. Record your decision for HQ. Leave the post unscheduled. Disconnect Viewer using its toolbar. Leave the mini running.','Mantenha a versão ou peça uma mudança na mesma conversa. Por exemplo, “Em 0:04 da nossa edição, o rosto some antes da batida. Segure mais dois quadros. Mantenha a abertura e a música. Salve a v02 separada.” Confira a v02 no celular. Registre a decisão pro HQ. Deixe o post sem agendar. Desconecte pela barra do Viewer e deixe o mini ligado.')],
 q:b('The mini looks choppy. What should decide the review?','A imagem do mini trava. Qual é a melhor base pra decidir?'),
 options:[b('The remote thumbnail','A miniatura remota'),b('The most recent file in any folder','O arquivo mais recente de qualquer pasta'),b('The matching original on my phone','O original correto no meu celular')],correct:2,
 hint:b('First check the version. A weak remote connection can hide good timing.','Primeiro confira a versão. Uma conexão remota ruim pode disfarçar um corte bem feito.'),
 evidence:b('Record the version watched on your phone, an edit timecode, your decision and one idea to test on the next Farm shift.','Anote a versão vista no celular, o tempo de um corte, sua decisão e uma ideia pra testar no próximo turno da Farm.')}
 ]
}
const driveTrail='Google Drive → Shared drives → Team Folder → Badscandal → Completed GPT Edits'
function draftBrief(style,close){
 const kind=style==='movie'?T('a cinematic movie edit','uma edição estilo cinema'):T('an anime edit','uma edição estilo anime')
 return T('Use the Instagram Reel linked above as a reference. Use Survivors starting at 0:15 in the song. Make '+kind+' with our own approved footage. Consult our Anime reference folder. '+(close?'Stay close to the pacing, cut points and transitions. Use our material for every shot.':'Borrow the rhythm of the opening, then invent a different ending with our footage.')+' First tell me if you can see the Reel, describe the first two cuts and say which source files you found. If anything is missing or the style is unclear, ask me. Wait for my go-ahead. Then render one private vertical draft, save automatically to the usual Completed GPT Edits folder in Google Drive and report the filename, path and sync status. No publishing or scheduling.',
 'Use o Reel do Instagram no link acima como referência. Use a música Survivors a partir de 0:15 da faixa. Faça '+kind+' com as nossas imagens autorizadas. Consulte nossa pasta de referências de anime. '+(close?'Siga de perto o ritmo, os pontos de corte e as transições. Use nosso material em todos os planos.':'Aproveite o ritmo da abertura e invente um final diferente com as nossas imagens.')+' Primeiro confirme se consegue ver o Reel, descreva os dois primeiros cortes e diga quais arquivos encontrou. Se faltar algo ou o estilo não estiver claro, me pergunte. Espere meu sinal. Depois gere uma prévia vertical privada, salve automaticamente na pasta de sempre, Completed GPT Edits no Google Drive, e informe o nome, o caminho e o estado da sincronização. Não publique nem agende.')
}
function farmVisual(i){
 const path=[T('Your Mac   /   Claude','Seu Mac   /   Claude'),'Address book → Luke’s Team (Lite) → Claude god','Codex → Projects → HQ & Content → VIDEO CREATOR','VIDEO CREATOR   /   Survivors   /   0:15',driveTrail][i]
 let html='<div class="farmmap"><span class="mini">'+T('On your screen','Na sua tela')+'</span><div>'+path.split(' → ').map(v=>'<span>'+v+'</span>').join('<i>→</i>')+'</div></div>'
 if(i===1)html+='<div class="wrap">'+ext('https://www.realvnc.com/en/connect/download/viewer/macos/',T('Get RealVNC Viewer','Baixar o RealVNC Viewer'))+'</div>'
 if(i===3)html+='<div class="briefmaker"><div class="wrap"><label>'+T('Edit style','Estilo')+'<select id="fstyle"><option value="anime">Anime</option><option value="movie">'+T('Movie edit','Cinema')+'</option></select></label><label>'+T('Reference','Referência')+'<select id="fmatch"><option value="close">'+T('Match closely','Seguir de perto')+'</option><option value="new">'+T('New ending','Novo final')+'</option></select></label></div><label>'+T('Edit this before copying. The link stays in Codex.','Ajuste antes de copiar. O link fica no Codex.')+'<textarea id="fbrief" rows="8"></textarea></label><button class="pill dark" id="fcopy">'+ic('copy')+T('Copy brief','Copiar pedido')+'</button></div>'
 return html
}
function openFarm(step){
 const f=data.farm??={at:0,log:[]},i=step??f.at
 const lesson=farmPlan()[i],a=f.log[i]??={tries:0},labels=farmLabels()
 f.at=i;save()
 const detail=lesson.steps.map((s,k)=>'<div class="fstep"><strong>'+num(k)+'</strong><p>'+esc(s)+'</p></div>'+(k===(i===2?2:0)?farmVisual(i):'')).join('')
 modal(farmTitle(),'<div class="farm"><div class="farmnav">'+labels.map((v,k)=>'<button data-fstep="'+k+'" '+(i===k?'aria-current="step"':'')+'><span>'+(f.log[k]?.done?'✓':num(k))+'</span>'+v+'</button>').join('')+'</div><div class="between"><b class="mini">'+lesson.device+'</b><small>'+farmCount()+' / 5</small></div><h2>'+lesson.title+'</h2>'+detail+
 '<details class="exp"><summary>'+T('I’m stuck · Ask my Claude','Travei · Perguntar ao meu Claude')+ic('down')+'</summary>'+claudeHelp()+'</details>'+
 '<div class="ftry"><div class="mini">'+T('Practice choice · no live action','Simulação · sem ação real')+'</div><h3>'+lesson.q+'</h3><div class="choices">'+lesson.options.map((v,k)=>'<button class="option" data-pick="'+k+'">'+esc(v)+'</button>').join('')+'</div><div role="status" id="fresult"></div></div>'+
 '<label class="fevidence">'+lesson.evidence+'<textarea id="fnote" maxlength="600" rows="2">'+esc(a.note)+'</textarea></label><small>'+T('Saved in this browser. Omit links, credentials and personal information.','Salvo neste navegador. Não inclua links, senhas nem dados pessoais.')+'</small><p class="ftip" id="fready"></p>'+
 '<div class="go">'+(i?'<button class="quiet" data-fstep="'+(i-1)+'">'+ic('back')+T('Back','Voltar')+'</button>':'')+'<button class="pill dark" id="fnext"></button></div></div>')
 bindHelp()
 $('helpCopy').value=T('I’m doing the Farm exercise “','Estou fazendo a prática da Farm “')+lesson.title+T('”. I need help with one step. Ask which device and app I am using. Explain the next click in simple English and wait. Do not request private data or run commands.','”. Preciso de ajuda em um passo. Pergunte qual aparelho e aplicativo estou usando. Explique o próximo clique em português simples e espere. Não peça dados privados nem execute comandos.')
 if(i===3){
  const area=$('fbrief'),sel=$('fstyle'),match=$('fmatch')
  let lastStyle='anime',lastMatch='close',last=draftBrief(lastStyle,true)
  area.value=last
  sel.onchange=match.onchange=()=>{
   if(area.value!==last&&!confirm(T('Replace your edited brief with a new example?','Trocar seu texto editado por um novo exemplo?'))){sel.value=lastStyle;match.value=lastMatch;return}
   lastStyle=sel.value;lastMatch=match.value;area.value=last=draftBrief(lastStyle,lastMatch==='close')
   $('fcopy').textContent=T('Copy brief','Copiar pedido')
  }
  localCopy($('fcopy'),area)
 }
 const refresh=()=>{
  document.querySelectorAll('.farmcount').forEach(el=>el.textContent=farmCount()+'/5')
  const noteOK=a.note?.trim().length>=12
  $('fnext').disabled=!a.pass||!noteOK
  $('fnext').textContent=a.done?T('Continue','Continuar'):T('I did this step','Fiz esta etapa')
  $('fready').textContent=!a.pass?T('Choose an answer above.','Escolha uma resposta acima.'):!noteOK?T('Do the real task, then write a short observation (12 characters or more).','Faça a tarefa de verdade e registre uma observação com pelo menos 12 caracteres.'):a.done?T('Step saved.','Etapa salva.'):T('Confirm only after doing the task yourself.','Confirme só depois de realizar a tarefa.')
 }
 const picked=k=>{
  const pass=k===lesson.correct
  $('modal').querySelectorAll('[data-pick]').forEach((el,j)=>{el.classList.toggle('pass',pass&&j===k);el.classList.toggle('bad',!pass&&j===k)})
  $('fresult').textContent=pass?T('Correct. Now try it yourself.','Acertou. Agora faça na prática.'):lesson.hint
 }
 if(a.pass)picked(lesson.correct)
 $('modal').querySelectorAll('[data-pick]').forEach(el=>el.onclick=()=>{
  const k=+el.dataset.pick;a.tries++;a.pass=k===lesson.correct;if(!a.pass)a.done=0
  picked(k);save();refresh()
 })
 $('modal').querySelectorAll('[data-fstep]').forEach(el=>el.onclick=()=>openFarm(+el.dataset.fstep))
 $('fnote').oninput=e=>{a.note=e.target.value;if(a.note.trim().length<12)a.done=0;save();refresh()}
 $('fnext').onclick=()=>{
  if(!a.pass||!(a.note?.trim().length>=12))return
  a.done=a.done||Date.now();save();refresh()
  if(i<4)return openFarm(i+1)
  if(farmCount()<5)return openFarm(labels.findIndex((v,k)=>!f.log[k]?.done))
  modal(farmTitle(),'<div class="res"><b class="mini">5 / 5</b><h2>'+T('Ready for the handover','Hora de passar o trabalho')+'</h2><p>'+T('Your phone review','Sua revisão no celular')+'</p><p>'+esc(a.note)+'</p><p>'+T('Next shift, choose a different reference. Write the brief yourself, ask Claude to challenge one decision and verify the new version on your phone.','No próximo turno, escolha outra referência. Escreva seu próprio pedido, peça ao Claude pra questionar uma decisão e confira a nova versão no celular.')+'</p><div class="wrap"><button class="pill dark" data-a="lesson" data-v="'+lessons.findIndex(x=>x.id==='hq')+'">'+T('Continue to HQ','Continuar pro HQ')+ic('next')+'</button><button class="pill light" data-a="progress">'+T('Progress','Progresso')+'</button></div></div>')
 }
 refresh()
}

