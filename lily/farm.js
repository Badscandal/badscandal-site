// The course only prepares text. It never connects to a remote computer, submits an edit or publishes a video.
function claudeHelp(){
 const prompt=T('I’m learning “','Estou aprendendo “')+l.title+T('”. I’m on my Mac. Look at the cropped screenshot I attached. Which app and window am I in? Tell me one thing to click, what I should see, and wait. If you cannot tell, ask me. Help me understand the decision.','”. Estou no Mac. Olhe a captura recortada que anexei. Em qual aplicativo e janela estou? Diga onde clicar uma vez, o que deve aparecer e espere. Se não der pra saber, pergunte. Me ajude a entender a decisão.')
 return '<div class="res"><p>'+T('Keep your own Claude beside the course. You choose what to share. Nothing from this page goes into a chat automatically.','Deixe seu Claude ao lado do curso. Você escolhe o que compartilhar. Esta página não envia nada automaticamente.')+'</p><div class="windowkeys"><kbd>Shift</kbd> + <kbd>⌘ Command</kbd> + <kbd>4</kbd></div><p>'+T('On your Mac, click outside VNC Viewer first. Press the three keys together, release and drag across just the button or error. Release to save. Leave accounts, private footage, passwords and other windows out. Press Esc to cancel.','No seu Mac, primeiro clique fora do VNC Viewer. Aperte as três teclas juntas, solte e arraste só sobre o botão ou erro. Solte pra salvar. Deixe contas, vídeos privados, senhas e outras janelas de fora. Esc cancela.')+'</p><p>'+T('Click the blue Finder face → Go → Desktop. Drag the screenshot into your own Claude message box. Check the thumbnail before sending. If it is missing, Shift + Command + 5 → Options shows where screenshots go.','Clique no rosto azul do Finder → Ir → Mesa. Arraste a captura pra caixa de mensagem do seu Claude. Confira a miniatura antes de enviar. Se a imagem sumiu, Shift + Command + 5 → Opções mostra onde as capturas são salvas.')+'</p><textarea id="helpCopy" readonly aria-label="Claude">'+esc(prompt)+'</textarea><div class="wrap"><button id="copyHint" class="pill dark">'+ic('copy')+T('Copy question','Copiar pergunta')+'</button>'+ext('https://claude.ai/new',T('Open Claude','Abrir Claude'))+'</div><p>'+T('Paste with ⌘ V. Try the click, then tell Claude what actually happened.','Cole com ⌘ V. Tente o clique e conte ao Claude o que aconteceu de verdade.')+'</p></div>'
}
function localCopy(button,area){
 button.onclick=async()=>{try{await navigator.clipboard.writeText(area.value);button.textContent=T('Copied ✓','Copiado ✓')}catch{area.focus();area.select();button.textContent=T('Press ⌘ C','Aperte ⌘ C')}}
}
function bindHelp(){localCopy($('copyHint'),$('helpCopy'))}
// Keep "farm" for the original five creator steps in saved notebooks.
const farmLabels=()=>T(['Find a Reel','Connect','Send it','Direct','Review'],['Buscar','Conectar','Enviar','Dirigir','Revisar'])
const farmCount=(key='farm')=>data[key]?.log?.filter(v=>v?.done).length||0
const farmTitle=(key='farm')=>key==='operations'?T('Run the Farm','Operação da Farm'):T('Content creation','Criação de conteúdo')
const practicalLabels=key=>key==='operations'?opsLabels():farmLabels()
function farmRows(){
 return ['farm','operations'].flatMap(key=>practicalLabels(key).map((name,i)=>{
  const a=data[key]?.log?.[i]
  return [farmTitle(key)+' '+(i+1),name,a?.done?T('Complete','Concluída'):a?.tries||a?.note?T('Started','Iniciada'):T('New','Nova'),a?.tries||0,'','',a?.done?new Date(a.done).toISOString().slice(0,10):'']
 })).concat([[T('Assignment','Trabalho'),'Survivors · Anime Edits',assignmentDone(data.survivors)?T('Ready for review','Para revisão'):T('Pending','Pendente'),'','','','']])
}
function farmLink(wide=false){
 return '<div class="practicals'+(wide?' wide':'')+'">'+['operations','farm'].map(key=>{
  const ops=key==='operations'
  const description=ops?T('Phones, accounts & Calendar','Celulares, contas e agenda'):T('Reel → Mac mini → Drive','Reel → Mac mini → Drive')
  return '<button class="farmcard '+key+'" data-a="'+key+'"><span class="ficon">'+ic(ops?'learn':'play')+'</span><span><b>'+farmTitle(key)+'</b><small>'+description+'</small></span><strong class="farmcount" data-count="'+key+'">'+farmCount(key)+'/'+practicalLabels(key).length+'</strong></button>'
 }).join('')+assignmentLink()+'</div>'
}
const driveTrail='Google Drive → Shared drives → Team Folder → Badscandal → Completed GPT Edits'
function farmPlan(){
 const b=T
 return [
 {title:b('Find one Reel worth studying','Escolha um Reel para estudar'),
 device:b('Your phone · Instagram','Seu celular · Instagram'),
 steps:[
 b('Start on your phone. In Instagram tap Search and try “flow edit”, “anime lyric edit” or “lyric videos”. Look through Reels. Save one with a moment you can describe. Use one main reference so the creator knows what matters most.',
 'Comece no seu celular. Na busca do Instagram, experimente “flow edit”, “anime lyric edit” ou “lyric videos”. Veja os Reels e salve um que tenha um momento que você consegue explicar. Escolha uma referência principal para deixar a prioridade clara.'),
 b('Watch once with sound. Note the first image, where the beat lands and how it ends. Watch again muted. Pause on a transition. Does a sleeve cover the lens, a face pass in front of the words, or a new shot follow the same movement?',
 'Veja uma vez com som. Anote a primeira imagem, quando entra a batida e como termina. Reveja sem som e pause numa transição. Uma manga cobre a câmera? Um rosto passa na frente da letra? O movimento continua no plano seguinte?'),
 b('Write the time and the effect in your own words. Try “At 0:03 the arm hides the cut. At 0:05 the words slip behind her. I want that feeling of acceleration, with a different opening and story.” Choose the song, its start time, the approved footage and the feeling you want to leave.',
 'Anote o tempo e o efeito com suas palavras. Por exemplo, “Em 0:03 o braço esconde o corte. Em 0:05 o texto passa atrás dela. Quero essa aceleração, com outra abertura e outra história.” Escolha a música, o ponto de entrada, os vídeos autorizados e a sensação que quer deixar.'),
 b('Use Share → Copy link or keep an allowed reference file ready. Your own Claude can explain a term or a cropped practice screenshot. The actual edit belongs in the creator chat on the Mac mini. Leave terminal windows alone.',
 'Use Compartilhar → Copiar link ou separe um arquivo de referência que possa compartilhar. Seu Claude pode explicar um termo ou uma captura recortada do exercício. A edição é feita na conversa de criação no Mac mini. Deixe as janelas de Terminal como estão.')],
 q:b('Which note gives the creator a clear direction?','Qual anotação dá uma direção clara?'),
 options:[b('Make it cool','Deixe legal'),b('At 0:03 hide the cut behind the moving arm','Em 0:03 esconda o corte atrás do braço em movimento'),b('Copy every shot','Copie todos os planos')],correct:1,
 hint:b('Give a time and something visible.','Indique o tempo e algo visível.'),
 evidence:b('Describe a cut and its time. Keep the link out of your notebook.','Descreva um corte e o tempo. Deixe o link fora do caderno.')},

 {title:b('Connect to the Mac mini','Conecte-se ao Mac mini'),
 device:b('Your Mac · RealVNC Viewer','Seu Mac · RealVNC Viewer'),
 steps:[
 b('On your Mac, press ⌘ Space and search for RealVNC Viewer or VNC Viewer. Missing? Use the official Mac download below. Open Finder → Go → Downloads. Double-click the download. If a disk image opens, drag Viewer to Applications, or follow the installer and select Viewer if asked. Open it from Finder → Applications. The mini already accepts connections. You only need the viewer on your Mac.','No seu Mac, use ⌘ Espaço e procure RealVNC Viewer ou VNC Viewer. Não achou? Use o download oficial abaixo. Abra Finder → Ir → Downloads. Clique duas vezes no arquivo. Se abrir uma imagem de disco, arraste o Viewer pra Aplicativos ou siga o instalador e escolha Viewer se aparecer a opção. Abra em Finder → Aplicativos. O mini já aceita conexões. Você só precisa do visualizador no seu Mac.'),
 b('Sign in with the account Luke invited. Check with Luke that the mini is free. Open Address book → Luke’s Team (Lite). Double-click Claude god. On first connection verify the identity with Luke before accepting and use only the access he provided. If the team or tile is missing, the identity changed, or access is denied, stop and check the invitation with Luke.','Entre com a conta que o Luke convidou. Veja com ele se o mini está livre. Abra Address book → Luke’s Team (Lite). Clique duas vezes em Claude god. Na primeira conexão, confira a identidade com o Luke antes de aceitar. Use só o acesso autorizado. Se faltar a equipe ou o computador, se a identidade mudou ou se o acesso foi negado, pare e confirme o convite com o Luke.'),
 b('Look for “Claude god (Lukes-Mac-mini)” in the Viewer title. Keep Viewer in a window. The Dock and menu inside belong to the mini. Click the Finder face inside, then click your own course outside. Tell Claude which Mac each click controlled. For help, capture a tiny safe area from outside Viewer. Never share sign-in screens.','Procure “Claude god (Lukes-Mac-mini)” no título do Viewer. Deixe o Viewer em uma janela. O Dock e o menu de dentro são do mini. Clique no rosto do Finder lá dentro e depois no curso do lado de fora. Conte ao Claude qual Mac recebeu cada clique. Pra pedir ajuda, faça um recorte pequeno e seguro pelo lado de fora. Nunca compartilhe telas de login.')],
 q:b('Which tile should open the mini?','Qual opção abre o mini?'),options:['MacBook Pro','My Mac','Claude god'],correct:2,
 hint:b('The tile uses a nickname. Check the mini’s name in the title after connecting.','O computador tem um apelido. Confira o nome do mini no título depois de entrar.'),
 evidence:b('Name one sign you were inside the mini and how you got back to your Mac. No login details.','O que mostrou que você estava no mini e como voltou ao seu Mac? Sem dados de acesso.')},
 {title:b('Bring the reference to the creator','Leve a referência ao criador'),
 device:b('Your computer → Mac mini','Seu computador → Mac mini'),
 steps:[
 b('Open the existing ChatGPT creator conversation on the mini. Look for HQ & Content → VIDEO CREATOR. On this Mac it may appear inside Codex. Check the chat title and previous edit work. If it is missing, ask Luke to identify the window. Keep the original conversation and its access to After Effects.',
 'No mini, procure a conversa de criação do ChatGPT já aberta em HQ & Content → VIDEO CREATOR. Nesse Mac ela também pode aparecer no Codex. Confira o título e as edições anteriores. Se não encontrar, peça ao Luke para indicar a janela. Use a conversa original, que tem acesso ao After Effects.'),
 b('Move the link from your phone to a note on your own Mac using an approved private method. Open it once to check the Reel. Copy just the link with ⌘ C, click inside the mini’s chat box and paste with ⌘ V. If clipboard sharing fails, ask for an approved handoff. Leave the message unsent until your brief is ready.',
 'Passe o link do celular para uma nota no seu Mac por um meio privado autorizado. Abra o link e confira o Reel. Copie só o link com ⌘ C, clique na caixa de mensagem dentro do mini e cole com ⌘ V. Se a área de transferência falhar, combine uma forma de envio. Espere o pedido ficar pronto antes de enviar.'),
 b('For files, use the attachment button inside the mini or drag an authorised file from the mini’s Finder into the chat. Label it “Reference”. Identify our source clips and song separately by exact filename or approved Drive location. Verify the attachments are visible. Ask the creator to name the footage and audio it can actually open.',
 'Para arquivos, use o botão de anexo no mini ou arraste um arquivo autorizado do Finder do mini para o chat. Identifique como “Referência”. Informe separadamente os nomes exatos ou as pastas autorizadas dos nossos vídeos e da música. Confira os anexos e peça que o criador identifique quais imagens e áudio consegue abrir.')],
 q:b('Which existing conversation gets the edit?','Qual conversa recebe a edição?'),
 options:['VIDEO CREATOR','HQ & FARM FIXER',b('A new chat','Uma conversa nova')],correct:0,
 hint:b('The existing creator knows the project and save location.','O criador já conhece o projeto e a pasta de destino.'),
 evidence:b('Name the three inputs and how you would check each arrived.','Cite os três materiais e diga como conferir se cada um chegou.')},
 {title:b('Choose the frame and direct the cut','Escolha o formato e dirija a edição'),
 device:'Mac mini · VIDEO CREATOR',
 steps:[
 b('Aspect ratio means width compared with height. A 9:16 frame stands upright. A 16:9 frame is wide. You can also keep a whole wide shot inside an upright video. Look at the same scene below. Which version keeps both sides? Which fills your phone?',
 'Proporção é a relação entre largura e altura. O quadro 9:16 fica em pé. O 16:9 é horizontal. Também dá para manter a cena horizontal inteira dentro de um vídeo vertical. Compare a mesma cena abaixo. Qual preserva as laterais? Qual enche a tela do celular?'),
 b('Change the sample brief to give your reference, our song and footage, the duration, goal and one exact effect. Keep the clocks separate. The song starts at 0:15 in this example. The edit starts at 0:00. A cut at 0:03 in the Reel describes the reference.',
 'Adapte o exemplo com a referência, a nossa música, os vídeos, a duração, o objetivo e um efeito específico. Separe os tempos. A música começa em 0:15 neste exemplo. A edição começa em 0:00. O corte em 0:03 do Reel é o tempo da referência.'),
 b('Paste the brief beside the reference in VIDEO CREATOR. Read it, check the attachments and send it. Compare the first two cuts the creator describes with your notes. If Instagram is inaccessible, share an allowed clip or describe the motion with times. Never share a login. Ask for the plan again before rendering.',
 'Cole o pedido junto da referência no VIDEO CREATOR. Leia, confira os anexos e envie. Compare os dois primeiros cortes descritos com suas notas. Se o Instagram não abrir, envie um trecho permitido ou descreva os movimentos com os tempos. Nunca envie dados de login. Confira o plano de novo antes de renderizar.'),
 b('When the plan matches, reply in that chat. Try “Go ahead with take 01. Check the mask frame by frame and watch the full render with sound. Save the finished MP4 in Drive and give me its link, filename, format and version.” Keep the mini running.',
 'Quando o plano estiver certo, responda na mesma conversa. Por exemplo, “Pode fazer o take 01. Confira a máscara quadro a quadro e veja a renderização inteira com áudio. Salve o MP4 finalizado no Drive e me passe o link, nome, formato e versão.” Deixe o mini ligado.')],
 q:b('The creator cannot open the Reel. What will you do?','O criador não consegue abrir o Reel. O que fazer?'),
 options:[b('Assume it saw every cut','Presumir que viu os cortes'),b('Give timecodes and verify the plan','Passar os tempos e conferir o plano'),b('Send the same job twice','Enviar a mesma tarefa duas vezes')],correct:1,
 hint:b('Give the creator evidence it can check.','Dê ao criador uma referência que ele possa conferir.'),
 evidence:b('Which frame did you pick, and what must stay visible?','Qual formato escolheu e o que deve ficar visível?')},

 {title:b('Watch the exact take on your phone','Confira a versão certa no celular'),
 device:b('Google Drive · your phone → your computer','Google Drive · seu celular → seu computador'),
 steps:[
 b('Wait for the creator’s verified Drive link. In the Drive app choose the team account, then Files → Shared drives. Follow the folder path below. Open Anime Edits or Movie Edits, then the completion date in Dublin (YYYY-MM-DD). Match the filename, take and output format in the chat.',
 'Espere o link do Drive confirmado pelo criador. No app Drive, escolha a conta da equipe e abra Arquivos → Drives compartilhados. Siga o caminho abaixo. Abra Anime Edits ou Movie Edits e a data de conclusão em Dublin (YYYY-MM-DD, ano-mês-dia). Confira o nome, o take e o formato indicados no chat.'),
 b('For example, “Nightfall - Survivors - take-02 - Master.mp4”. Check which copy is for posting. A wide master, an upright viewing copy and a rotated export can look different. If the file is missing, check the account and date, search the full filename and ask the creator to verify the existing save. Never make the folder public.',
 'O arquivo pode se chamar “Nightfall - Survivors - take-02 - Master.mp4”. Confira qual cópia é para publicar. O master horizontal, a versão para assistir e a exportação girada podem ser diferentes. Se faltar o arquivo, confira a conta e a data, busque o nome completo e peça a confirmação do envio existente. Mantenha a pasta privada.'),
 b('Watch full screen with sound from the first frame to the last beat. Play it muted and check faces, text, spelling, the first cut and the ending. Pause where a word passes behind someone. Does the mask slip or clip a letter? Compare that moment with the reference. If Drive looks soft, wait for processing and check the downloaded original.',
 'Veja em tela cheia, com som, do primeiro quadro até a última batida. Reveja sem som e confira rostos, texto, grafia, primeiro corte e final. Pause quando uma palavra passa atrás de alguém. A máscara escapa ou corta uma letra? Compare com a referência. Se a prévia estiver borrada, espere o processamento e veja o original baixado.'),
 b('For a fix, reply in the same chat. “At 0:04 the last letter disappears. Keep the beat and framing. Fix the mask and save take 03 separately.” Review that version again. Wait for Luke’s approval of the exact take before scheduling.',
 'Para corrigir, responda no mesmo chat. “Em 0:04 a última letra desaparece. Mantenha a batida e o enquadramento. Corrija a máscara e salve o take 03 separado.” Confira a nova versão. Espere Luke aprovar a versão exata antes de agendar.'),
 b('On iPhone tap ⋯ beside the file → Open in → Save to Files, or use Download if offered. On your computer open Drive, right-click the file and choose Download. Reopen the local copy. Disconnect Viewer using its toolbar and leave the mini on. Open your own HQ → Farm → Calendar for the next step.',
 'No iPhone, use ⋯ ao lado do arquivo → Abrir com → Salvar em Arquivos ou Fazer download, se disponível. No computador abra o Drive, clique com o botão direito e escolha Fazer download. Abra a cópia baixada. Desconecte pela barra do Viewer e deixe o mini ligado. No seu HQ vá a Farm → Calendar para a próxima etapa.')],
 q:b('The remote preview stutters. What should decide the review?','A prévia remota trava. Qual a melhor base para revisar?'),
 options:[b('The remote thumbnail','A miniatura remota'),b('Any recent file','Qualquer arquivo recente'),b('The matching original on my phone','O original correto no meu celular')],correct:2,
 hint:b('Match the take before judging timing.','Confira a versão antes de avaliar o ritmo.'),
 evidence:b('Note a take number, one timecode and your review decision.','Anote o número do take, um tempo e sua decisão.')}
 ]
}

function formatOptions(){
 return [
  {id:'vertical',label:'9:16',size:'1080 × 1920',
   name:T('Full phone','Tela cheia'),
   line:T('Fill the upright frame. Reframe each shot to keep faces and lyrics clear of the phone controls.',
          'Preencha a tela vertical. Reenquadre cada plano e deixe rostos e letras longe dos botões do celular.')},
  {id:'wide',label:'16:9',size:'1920 × 1080',
   name:T('Landscape','Horizontal'),
   line:T('Deliver a wide frame. Keep the full scene and the movement on both sides.',
          'Entregue um quadro horizontal. Preserve a cena inteira e os movimentos dos dois lados.')},
  {id:'inset',label:T('16:9 in 9:16','16:9 em 9:16'),size:'1080 × 1920',
   name:T('Wide inside','Cena inteira'),
   line:T('Centre the whole 16:9 shot inside the vertical 9:16 export. Keep the space above and below dark. No stretching, turning or cropping.',
          'Centralize a cena 16:9 inteira no arquivo vertical 9:16. Deixe as faixas acima e abaixo escuras. Sem esticar, girar ou cortar.')}
 ]
}
function draftBrief(style,close,format='vertical'){
 const movie=style==='movie', all=formatOptions()
 const f=(!movie&&all.find(x=>x.id===format))||all[0]
 const folder=movie?'Movie Edits':'Anime Edits'
 const frame=f.label+' · '+f.size+'. '+f.line
 return T([
  'Use the attached clip or Instagram Reel as a style reference. Create a fresh 20-second '+(movie?'movie':'anime')+' edit in After Effects. Start quietly and build to a strong reveal on the beat.',
  'Use our approved footage [clip names or folder] and our master of Survivors starting at 0:15. Check the first two reference cuts with me. At 0:03, use a moving foreground arm to hide the transition. Let the next lyric pass behind the subject.',
  close?'Match the rhythm and transition detail with different shots and an original opening.':'Borrow the opening rhythm, then tell a new story and hold the final shot half a second longer.',
  frame,
  'Tell me what you saw and which files you can open. Ask about missing material and wait for my go-ahead. Then review the finished render, save the MP4 to Google Drive → Completed GPT Edits → '+folder+' → Dublin completion date, and return the verified link, filename and take. Keep it private. Do not schedule or publish.'
 ],[
  'Use o vídeo anexado ou o Reel do Instagram como referência de estilo. Crie uma edição original de '+(movie?'filme':'anime')+' de 20 segundos no After Effects. Comece com calma e crie uma revelação forte na batida.',
  'Use as nossas imagens autorizadas [nomes ou pasta dos vídeos] e o nosso master de Survivors a partir de 0:15. Confira comigo os dois primeiros cortes da referência. Em 0:03, use o braço em primeiro plano para esconder a transição. Faça o texto seguinte passar atrás da pessoa.',
  close?'Siga o ritmo e o cuidado das transições com outros planos e uma abertura original.':'Aproveite o ritmo da abertura, conte uma história nova e segure o plano final meio segundo a mais.',
  frame,
  'Diga o que viu e quais arquivos consegue abrir. Se faltar material, pergunte e espere minha confirmação. Depois revise o resultado, salve o MP4 no Google Drive → Completed GPT Edits → '+folder+' → data de conclusão em Dublin e me passe o link conferido, o nome e a versão. Mantenha o vídeo privado. Não agende nem publique.'
 ]).join('\n\n')
}

function briefMaker(){
 return '<div class="briefmaker"><div class="wrap"><label>'+T('Edit style','Estilo')+'<select id="fstyle"><option value="anime">Anime</option><option value="movie">'+T('Movie edit','Cinema')+'</option></select></label><label>'+T('Reference','Referência')+'<select id="fmatch"><option value="close">'+T('Match closely','Seguir de perto')+'</option><option value="new">'+T('New ending','Novo final')+'</option></select></label></div>'+
 '<h3>'+T('Same scene, three frames','Uma cena, três formatos')+'</h3>'+
 '<p class="framenote">'+T('Width × height in pixels. Select a frame to change your brief.','Largura × altura em pixels. Selecione um formato para mudar o pedido.')+'</p>'+
 '<div class="frames" role="group" aria-label="'+T('Output frame','Formato de saída')+'">'+formatOptions().map(f=>
 '<button type="button" class="frame" data-frame="'+f.id+'"><span class="sample"><span class="canvas '+f.id+'"><img alt="" src="media/headland.svg"></span></span><b>'+f.label+'</b><span>'+f.name+'</span><small>'+f.size+'</small></button>').join('')+'</div>'+
 '<div class="framechoice" role="status" id="frameAdvice"></div><label>'+T('Adapt this example. Replace the brackets and check the song, timing and goal before you send it.','Adapte o exemplo. Substitua os colchetes e confira a música, o tempo e o objetivo antes de enviar.')+
 '<textarea id="fbrief" rows="10"></textarea></label><button class="pill dark" id="fcopy">'+ic('copy')+T('Copy brief','Copiar pedido')+'</button></div>'
}
function bindMaker(){
 const area=$('fbrief'),sel=$('fstyle'),match=$('fmatch'),buttons=[...$('modal').querySelectorAll('[data-frame]')]
 let style=sel.value,pace=match.value,frame='vertical',last=''
 function update(next){
  const movie=sel.value==='movie'
  if(movie)next='vertical'
  if(last&&style===sel.value&&pace===match.value&&next===frame)return
  if(area.value!==last&&!confirm(T('Replace your edited brief with a new example?','Trocar seu texto editado por um novo exemplo?'))){
   sel.value=style;match.value=pace;return
  }
  style=sel.value;pace=match.value;frame=next
  for(const btn of buttons){
   btn.disabled=movie&&btn.dataset.frame!=='vertical'
   btn.setAttribute('aria-pressed',String(btn.dataset.frame===frame))
  }
  $('frameAdvice').textContent=(movie?T('Movie edits always use 9:16. ','Edições de filme sempre usam 9:16. '):'')+formatOptions().find(x=>x.id===frame).line
  area.value=last=draftBrief(style,pace==='close',frame)
  $('fcopy').disabled=false
  $('fcopy').textContent=T('Copy brief','Copiar pedido')
 }
 sel.onchange=match.onchange=()=>update(frame)
 for(const btn of buttons)btn.onclick=()=>update(btn.dataset.frame)
 area.oninput=()=>{$('fcopy').textContent=T('Copy brief','Copiar pedido');$('fcopy').disabled=!area.value.trim()}
 update(frame)
 localCopy($('fcopy'),area)
}
function farmVisual(i){
 const path=['Instagram → '+T('Search','Buscar')+' → Reels','Address book → Luke’s Team (Lite) → Claude god','HQ & Content → VIDEO CREATOR','',driveTrail][i]
 if(i===3)return briefMaker()
 let html='<div class="farmmap"><span class="mini">'+T('On your screen','Na sua tela')+'</span><div>'+path.split(' → ').map(v=>'<span>'+esc(v)+'</span>').join(ic('next'))+'</div></div>'
 if(i===1)html+='<div class="wrap">'+ext('https://www.realvnc.com/en/connect/download/viewer/macos/',T('Get RealVNC Viewer','Baixar o RealVNC Viewer'))+'</div>'
 if(i===4)html+='<div class="branches"><span>Anime Edits</span><span>Movie Edits</span>'+ic('next')+'<b>YYYY-MM-DD</b></div>'
 return html
}
function practiceJump(key,i){
 if(key==='farm'&&i===4)return '<button class="handoff" data-a="operations" data-v="4">'+T('Next · Practise Calendar','A seguir · Treine o agendamento')+ic('next')+'</button>'
 if(key==='operations'&&i===4)return '<button class="handoff" data-a="farm" data-v="4">'+ic('back')+T('Find the approved file in Drive','Localize o arquivo aprovado no Drive')+'</button>'
 return ''
}
function openFarm(step,key='farm'){
 const ops=key==='operations',labels=practicalLabels(key),total=labels.length
 const f=data[key]??={at:0,log:[]},i=labels[step]?step:labels[f.at]?f.at:0
 const lesson=(ops?opsPlan():farmPlan())[i],a=f.log[i]??={tries:0}
 f.at=i;save()
 const detail=lesson.steps.map((s,k)=>'<div class="fstep"><strong>'+num(k)+'</strong><p>'+esc(s)+'</p></div>'+
   (ops?(k===(i===0?0:lesson.steps.length-1)?opsVisual(i):''):(k===(i===3?1:0)?farmVisual(i):''))).join('')
 modal(farmTitle(key),'<div class="farm"><div class="farmnav '+key+'">'+labels.map((v,k)=>'<button data-fstep="'+k+'" '+(i===k?'aria-current="step"':'')+'><span>'+(f.log[k]?.done?'✓':num(k))+'</span>'+v+'</button>').join('')+'</div><div class="between"><b class="mini">'+esc(lesson.device)+'</b><small>'+farmCount(key)+' / '+total+'</small></div><h2>'+esc(lesson.title)+'</h2>'+
 '<p class="practiceHint">'+T('Use the example to practise. Only carry out live steps with permission.','Use o exemplo para treinar. Só execute ações reais com autorização.')+'</p>'+detail+practiceJump(key,i)+
 '<details class="exp"><summary>'+T('I’m stuck · Ask my Claude','Travei · Perguntar ao meu Claude')+ic('down')+'</summary>'+claudeHelp()+'</details>'+
 '<div class="ftry"><div class="mini">'+T('Practice choice · no live action','Simulação · sem ação real')+'</div><h3>'+esc(lesson.q)+'</h3><div class="choices">'+lesson.options.map((v,k)=>'<button class="option" data-pick="'+k+'">'+esc(v)+'</button>').join('')+'</div><div role="status" id="fresult"></div></div>'+
 '<label class="fevidence">'+esc(lesson.evidence)+'<textarea id="fnote" maxlength="600" rows="2">'+esc(a.note)+'</textarea></label><small>'+T('Saved in this browser. Omit links, credentials and personal information.','Salvo neste navegador. Não inclua links, senhas nem dados pessoais.')+'</small><p class="ftip" id="fready"></p>'+
 '<div class="go">'+(i?'<button class="quiet" data-fstep="'+(i-1)+'">'+ic('back')+T('Back','Voltar')+'</button>':'')+'<button class="pill dark" id="fnext"></button></div></div>')
 bindHelp()
 $('helpCopy').value=T('I’m practising “','Estou praticando “')+lesson.title+T('”. Ask which device and app I am using. Explain one step in simple English and wait. Do not request private data or run commands.','”. Pergunte qual aparelho e aplicativo estou usando. Explique uma etapa em português simples e espere. Não peça dados privados nem execute comandos.')
 if(!ops&&i===3)bindMaker()
 if(ops&&i===4)bindTrial()
 const refresh=()=>{
  document.querySelectorAll('[data-count="'+key+'"]').forEach(el=>el.textContent=farmCount(key)+'/'+total)
  $('modal').querySelector('.farm .between small').textContent=farmCount(key)+' / '+total
  const noteOK=a.note?.trim().length>=12
  $('fnext').disabled=!a.pass||!noteOK
  $('fnext').textContent=a.done?T('Continue','Continuar'):T('Complete practice','Concluir prática')
  $('fready').textContent=!a.pass?T('Choose an answer above.','Escolha uma resposta acima.'):!noteOK?T('Write a short practice note (at least 12 characters).','Escreva uma nota de treino de pelo menos 12 caracteres.'):a.done?T('Step saved.','Etapa salva.'):T('Ready to save. No live action is required.','Tudo pronto para salvar. Não é preciso fazer ações reais.')
 }
 const picked=k=>{
  const pass=k===lesson.correct
  $('modal').querySelectorAll('[data-pick]').forEach((el,j)=>{el.classList.toggle('pass',pass&&j===k);el.classList.toggle('bad',!pass&&j===k)})
  $('fresult').textContent=pass?T('Correct. Record what you would check.','Acertou. Anote o que você conferiria.'):lesson.hint
 }
 if(a.pass)picked(lesson.correct)
 $('modal').querySelectorAll('[data-pick]').forEach(el=>el.onclick=()=>{
  const k=+el.dataset.pick;a.tries++;a.pass=k===lesson.correct;if(!a.pass)a.done=0
  picked(k);save();refresh()
 })
 $('modal').querySelectorAll('[data-fstep]').forEach(el=>el.onclick=()=>openFarm(+el.dataset.fstep,key))
 $('fnote').oninput=e=>{a.note=e.target.value;if(a.note.trim().length<12)a.done=0;save();refresh()}
 $('fnext').onclick=()=>{
  if(!a.pass||!(a.note?.trim().length>=12))return
  a.done=a.done||Date.now();save();refresh()
  if(i<total-1)return openFarm(i+1,key)
  if(farmCount(key)<total)return openFarm(labels.findIndex((v,k)=>!f.log[k]?.done),key)
  modal(farmTitle(key),'<div class="res"><b class="mini">'+total+' / '+total+'</b><h2>'+T('Practice complete','Prática concluída')+'</h2><p>'+esc(a.note)+'</p>'+practiceJump(key,i)+assignmentLink()+'<div class="wrap"><button class="pill dark" data-a="lesson" data-v="'+lessons.findIndex(x=>x.id==='hq')+'">'+T('Continue to HQ','Continuar pro HQ')+ic('next')+'</button><button class="pill light" data-a="progress">'+T('Progress','Progresso')+'</button></div></div>')
 }
 refresh()
}

