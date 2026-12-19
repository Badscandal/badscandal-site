// Standalone Farm training. Screen names match HQ and the Mac's local device wizard.
// No live device, account or Calendar actions. Keep completed stages in their original order.
const opsLabels=()=>T(['Home','Pair','Register','Accounts','Calendar','Fix a problem'],
 ['Início','Conectar','Registrar','Contas','Agenda','Resolver'])
function opsPlan(){
 const b=T
 return [
 {title:b('Start a Farm shift','Comece um turno na Farm'),
 device:b('Your computer · HQ → Farm','Seu computador · HQ → Farm'),
 steps:[
 b('Open HQ on your own computer with your own login. Choose Farm → Home. Read Needs you, the next booking and the last check-in. If the report is old, refresh before you act. Clearing a notice only hides it. Check the original issue first.',
 'No seu computador, entre no HQ com a sua conta. Vá a Farm → Home. Veja os avisos em Needs you, o próximo agendamento e a hora da última atualização. Se os dados estiverem antigos, atualize a página. Limpar um aviso só o esconde. Confira primeiro o problema.'),
 b('Use Content → Make for generation jobs, Review for drafts and Library → Ready for saved videos. A finished creator edit starts in Drive. Farm → Calendar tells you whether a video actually has a booking. Search the day and account before adding anything.',
 'Em Content, Make mostra os pedidos de criação, Review mostra as prévias e Library → Ready reúne os vídeos salvos. A edição do criador chega pelo Drive. Em Farm → Calendar, veja se ela já tem agendamento. Confira a data e a conta antes de incluir algo.'),
 b('Open Accounts and choose the exact app and handle. Overview tells you what it posts. Schedule shows what is due. Activity records what happened. Settings controls its phone and posting rules. One phone can carry several accounts, so its label alone cannot identify a destination.',
 'Abra Accounts e escolha o aplicativo e o @ exatos. Overview mostra o que a conta publica. Schedule mostra o que está previsto. Activity mostra o que aconteceu. Em Settings ficam o aparelho e as regras. Um iPhone pode ter várias contas. Confira também o perfil.'),
 b('In Phones check the last report, battery, charging, Now, Next and each account’s Health check. Online means connected. Working means leave it alone. Offline means check the connection. The Mac mini connects the schedule to the phones and reports results. A fresh report from the Mac does not prove a post is public.',
 'Em Phones confira a última atualização, bateria, carga, Now, Next e o Health check de cada conta. Online indica conexão. Se aparecer Working, não mexa. Offline pede uma verificação da conexão. O Mac mini repassa os trabalhos aos celulares e informa os resultados. Uma atualização recente do Mac não confirma que o post está público.')],
 q:b('The video is in Ready. How do you know it has a slot?','O vídeo está em Ready. Como saber se já tem horário?'),
 options:[b('Check its file size','Conferir o tamanho'),b('Match the account and video in Calendar','Conferir a conta e o vídeo em Calendar'),b('Look for a charging phone','Procurar um celular carregando')],correct:1,
 hint:b('Ready holds files. Calendar holds bookings.','Ready guarda os arquivos. Calendar mostra os agendamentos.'),
 evidence:b('Choose a missing file or a missed slot. Where would you look first, and why?','Imagine um arquivo sumido ou um horário perdido. Onde procuraria primeiro e por quê?')},

 {title:b('Pair a new iPhone with the mini','Conecte um novo iPhone ao mini'),
 device:b('At the mini · dedicated Farm iPhone','No mini · iPhone exclusivo da Farm'),
 steps:[
 b('Check Phones → Open slots first. If the assigned accounts need a new iPhone, arrange setup with someone beside the equipment. Agree its label, assigned apps and accounts with Luke. Use only a dedicated Farm device. Leave personal phones and working cables alone. In HQ → Farm → Phones check that this label is new. If the device is already listed, troubleshoot that entry.',
 'Veja Phones → Open slots primeiro. Se as contas precisarem de outro iPhone, combine o cadastro com alguém perto dos aparelhos. Combine com Luke o nome do iPhone, os apps e as contas. Use só um aparelho dedicado à Farm. Deixe celulares pessoais e cabos em uso onde estão. Confira o nome em HQ → Farm → Phones. Se o aparelho já estiver lá, investigue o registro existente.'),
 b('Charge it, check the mobile data plan and load a page with Wi-Fi off. Use the approved dedicated-device settings. Keep the screen awake during setup. On the iPhone, install TikTok for the setup check and Instagram when assigned. Open each app, let the account owner complete sign-in and verify the exact profile in its account switcher.',
 'Carregue o celular e abra uma página com os dados móveis e o Wi-Fi desligado. Use a configuração aprovada para o aparelho e mantenha a tela ativa durante o cadastro. Instale o TikTok para o teste e o Instagram se for usado. Abra cada app, deixe o responsável fazer login e confira o @ no seletor de contas.'),
 b('Connect a data-capable USB cable to the mini and unlock the phone. For this trusted mini only, select the device in Finder, accept Trust if asked and tap Trust This Computer on the phone. The owner enters any code on the device. Open Xcode → Window → Devices and Simulators. Pick the physical phone. Wait for Connected.',
 'Use um cabo USB de dados para conectar o celular ao mini e desbloqueie a tela. Só nesse mini de confiança, selecione o aparelho no Finder e confirme Confiar se aparecer. No iPhone, toque em Confiar Neste Computador. O responsável digita o código no aparelho. Abra Xcode → Window → Devices and Simulators. Escolha o iPhone físico e aguarde Connected.'),
 b('With the owner’s approval, on this iPhone open Settings → Privacy & Security → Developer Mode. Turn it on, restart when prompted, unlock and confirm. Recheck Connected in Xcode. Missing switch? Complete pairing first. If Preparing persists, recheck the cable and unlock state. Hand an unavailable device or software update to Luke.',
 'Com a autorização do responsável, no iPhone abra Ajustes → Privacidade e Segurança → Modo de Desenvolvedor (Developer Mode). Ative, reinicie quando solicitado, desbloqueie e confirme. Verifique Connected de novo no Xcode. Se a opção não aparecer, conclua o pareamento primeiro. Travou em Preparing? Confira o cabo e o desbloqueio. Se continuar indisponível ou pedir uma atualização, chame Luke.')],
 q:b('It charges but never appears in Xcode. What comes first?','Carrega, mas não aparece no Xcode. Por onde começar?'),
 options:[b('Create an HQ account','Criar uma conta no HQ'),b('Unplug every phone','Desconectar todos'),b('Check this cable, unlock and trust','Verificar este cabo, desbloqueio e confiança')],correct:2,
 hint:b('Power and data are separate. Check only the new phone.','Carga e dados são diferentes. Confira só o aparelho novo.'),
 evidence:b('What tells you pairing is complete? Use the example if you are away from the mini.','Que sinal confirma o pareamento? Se estiver longe do mini, use o exemplo.')},

 {title:b('Register and test the device','Cadastre e teste o aparelho'),
 device:b('Mac mini · local iOS Farm dashboard','Mac mini · painel local iOS Farm'),
 steps:[
 b('On the mini, open the local iOS Farm dashboard in its browser. Use the team bookmark or enter localhost:3000 on the mini. Choose Register device → Recheck. Match the connected phone, then Set up this device. If missing, check the existing devices and Disconnected devices before returning to pairing.',
 'No navegador do mini, abra o painel local iOS Farm pelo favorito da equipe ou use localhost:3000 no próprio mini. Escolha Register device → Recheck. Identifique o aparelho conectado e selecione Set up this device. Se faltar, procure nos aparelhos cadastrados e em Disconnected devices antes de voltar ao pareamento.'),
 b('Enter the agreed Device name. Check the recommended Coordinate profile matches the model. It tells the software where to tap. Add only TikTok handles already signed in, separated by commas. Leave optional secrets to the owner. Choose Save details. If the model or screen layout is unfamiliar, pause for a profile check.',
 'Preencha Device name com o nome combinado. Confira se o Coordinate profile sugerido corresponde ao modelo. Ele define onde o sistema toca. Informe só os perfis já conectados no TikTok, separados por vírgulas. Deixe os campos de segurança com o responsável. Clique em Save details. Se o modelo ou a tela forem diferentes, peça a verificação do perfil.'),
 b('Let the authorised team member confirm the Apple registration checkbox and choose Register and prepare WDA. WebDriverAgent (WDA) lets the mini see and control this phone. Keep it unlocked. If signing, a certificate or a profile blocks setup, stop and show the exact message to Luke. Never trust an unknown profile.',
 'O responsável autorizado marca a caixa de registro na Apple e escolhe Register and prepare WDA. O WebDriverAgent (WDA) permite que o mini veja e controle o iPhone. Mantenha a tela desbloqueada. Se houver bloqueio de assinatura, certificado ou perfil, pare e mostre a mensagem ao Luke. Nunca aceite um perfil desconhecido.'),
 b('Put TikTok on its Home feed and clear ordinary onboarding screens. Choose Verify Appium, video, touch, and accounts. Appium should open TikTok, show a live frame, tap Profile then Home, and check the listed accounts. A failed tap suggests a blocked screen or a wrong layout. Resolve the specific failure, use Recheck state and repeat verification.',
 'Deixe o TikTok na tela inicial e conclua a apresentação do app. Escolha Verify Appium, video, touch, and accounts. O Appium deve abrir o TikTok, mostrar imagem ao vivo, tocar em Perfil e depois em Início e conferir as contas informadas. Se o toque falhar, procure uma janela bloqueando a tela ou um perfil incorreto. Corrija a causa, use Recheck state e repita o teste.'),
 b('When all checks pass, choose Finish registration once. Confirm the device card and a current screen on the mini. After the next sync, find the same name Online in HQ → Farm → Phones. If only the mini sees it, check the last Farm report and ask Luke to check the connection to HQ. Keep the existing registration.',
 'Quando tudo passar, clique uma vez em Finish registration. Confira o cartão do aparelho e a imagem atual no mini. Depois da sincronização, procure o mesmo nome Online em HQ → Farm → Phones. Se só o mini o vê, confira a última atualização da Farm e peça ao Luke para verificar a conexão com o HQ. Mantenha o cadastro existente.')],
 q:b('The preview works but the tap test fails. What now?','A imagem aparece, mas o teste de toque falhou. E agora?'),
 options:[b('Check the visible screen and coordinate profile','Conferir a tela e o perfil de coordenadas'),b('Finish anyway','Concluir mesmo assim'),b('Publish a test Reel','Publicar um Reel de teste')],correct:0,
 hint:b('Seeing a screen and tapping the right control are different checks.','Ver a tela e acertar o botão são testes diferentes.'),
 evidence:b('Name two checks that must pass before you assign a phone in HQ.','Cite dois sinais que precisa conferir antes de associar o celular no HQ.')},


 {title:b('Match the account to the phone','Ligue a conta ao celular certo'),
 device:b('Your computer · Farm → Accounts','Seu computador · Farm → Accounts'),
 steps:[
 b('Look up the app and exact handle first. If it already exists, open that entry. For a new authorised account choose + Add account, select TikTok or Instagram, and enter the signed-in handle. Numbers only tracks results without posting. Leave it off for an assigned posting account.',
 'Primeiro procure o app e o @ exato. Se já existir, abra esse cadastro. Para uma conta nova autorizada, use + Add account, escolha TikTok ou Instagram e informe o @ conectado. Numbers only serve para acompanhar números sem publicar. Deixe desmarcado para uma conta de publicação.'),
 b('Use Posts the same videos as only when the two apps are meant to share edits. Otherwise pick its own category under What it posts. Check Run it on the iPhone farm for an approved Farm account, then Add account. Keep personal profiles off the Farm. Let Luke handle YouTube authorisation separately.',
 'Use Posts the same videos as só quando os dois apps devem receber as mesmas edições. Caso contrário, escolha a categoria em What it posts. Marque Run it on the iPhone farm para a conta autorizada e clique em Add account. Mantenha contas pessoais fora da Farm. Luke cuida da autorização do YouTube separadamente.'),
 b('Open the account → Settings → Warming and posting → Phone and select the registered label. The selection can save immediately. After sync, reopen the account and match its app and handle on the phone card. A saved assignment still needs the actual app login. If the account is missing, have the owner sign in on that idle phone and check again.',
 'Abra a conta → Settings → Warming and posting → Phone e escolha o nome cadastrado. A escolha pode ser salva na hora. Depois da sincronização, abra a conta de novo e compare o app e o @ no cartão do celular. A associação ainda exige login no app. Se faltar uma conta, peça ao responsável para entrar no iPhone quando estiver livre e confira de novo.'),
 b('Read Health check, Track only, Warming, Posting and How often. Warming up shows progress toward the configured start. Leave the agreed pace and pauses in place. Before using a real booking, verify the approved handle is signed in, healthy, assigned, eligible to post and listed on the right phone. A green device alone is only one check.',
 'Confira Health check, Track only, Warming, Posting e How often. Warming up mostra o progresso até o início configurado. Mantenha o ritmo e as pausas combinadas. Antes de um agendamento real, confirme que o perfil autorizado está conectado, saudável, liberado para publicar e listado no iPhone certo. O sinal verde do aparelho é só uma das etapas.')],
 q:b('The phone is Online. The account says Numbers only. Will it publish?','O aparelho está Online. A conta está em Numbers only. Vai publicar?'),
 options:[b('Yes, when the battery is full','Sim, quando terminar de carregar'),b('No. Check the agreed role and posting settings','Não. Confira a função e as regras da conta'),b('Yes, add it again','Sim, cadastre de novo')],correct:1,
 hint:b('Tracking collects numbers. Check who is authorised to post.','Acompanhar a conta coleta números. Confira quem pode publicar.'),
 evidence:b('List the three things to compare between the app, account and phone card.','Cite três dados que você compararia entre o app, a conta e o cartão do celular.')},

 {title:b('Book the approved take','Agende a versão aprovada'),
 device:b('Your computer or phone · HQ → Farm → Calendar','Seu computador ou celular · HQ → Farm → Calendar'),
 steps:[
 b('Use your own HQ login outside the remote window. Search Calendar for the video and check Content → Library → Ready before uploading. If already saved, use the existing item. If already booked, open the event and use Move when available. Check the revised plan. Never book it twice.',
 'Use seu próprio login do HQ fora da janela remota. Procure o vídeo em Calendar e em Content → Library → Ready antes de enviar. Se já estiver salvo, use esse item. Se já estiver agendado, abra o evento e use Move quando disponível. Confira o novo plano. Evite um segundo agendamento.'),
 b('With scheduling access, open Farm → Calendar → + New post on your own login. You can book your own uploads at a specific time. For a saved draft, use Choose from Ready. If a button or file is missing, refresh once and ask Luke, the HQ owner, to check access. Leave existing bookings in place.',
 'Com permissão de agendamento, abra Farm → Calendar → + New post no seu login. Você pode marcar a hora dos seus próprios envios. Para retomar um rascunho, use Choose from Ready. Se faltar o botão ou o arquivo, atualize uma vez e peça ao Luke, proprietário do HQ, para verificar o acesso. Mantenha os agendamentos existentes.'),
 b('For a new file, select Choose video or drop it into a desktop time slot. Pick the approved download from Files or Downloads. Use MP4 or MOV up to 200 MB. Watch the preview and verify its version. If too large, request a smaller delivery export from the same take, then check it on your phone.',
 'Para um arquivo novo, escolha Choose video ou arraste o arquivo para um horário no computador. Selecione a versão aprovada em Arquivos ou Downloads. Use MP4 ou MOV de até 200 MB. Confira a prévia e a versão. Se for grande demais, peça uma cópia menor da mesma versão e confira no celular.'),
 b('Choose Account group. Movie edits, Anime Edits and Herself Journal each include TikTok, Instagram and YouTube automatically. Check all three handles against the approval. If any account is missing or incorrect, stop. A 16:9 original also needs an approved 9:16 file for YouTube. Set Date and TikTok time, for example 19:30 in the time zone printed below. For an exact booking, keep the time filled in and check the day in that zone.',
 'Em Account group, escolha Movie edits, Anime Edits ou Herself Journal. Cada grupo já inclui TikTok, Instagram e YouTube. Confira se os três perfis foram aprovados. Se algum estiver errado ou faltando, pare. Para um original em 16:9, adicione também a versão aprovada em 9:16 para o YouTube. Defina Date e TikTok time, por exemplo 19:30 no fuso exibido logo abaixo. Para reservar uma hora exata, mantenha o horário preenchido e confira o dia nesse fuso.'),
 b('Choose Upload & draft. Claude suggests a caption and hashtags. Read them for names, spelling, relevance and any required disclosures. Edit and save changes. Keep in Ready leaves the file unbooked. Choose Review schedule, check every destination, time, conflict and warning. If the plan is correct and approved, Confirm once. Reopen Calendar and match the saved entry.',
 'Escolha Upload & draft. O Claude sugere legenda e hashtags. Confira os nomes, a grafia, o contexto e os avisos necessários. Edite e salve as mudanças. Keep in Ready guarda o arquivo sem agendar. Em Review schedule, confira cada destino, horário, conflito e aviso. Se estiver correto e aprovado, clique uma vez em Confirm. Volte ao Calendar e confira o registro.')],
 q:b('Upload & draft finished. Is the post booked?','Upload & draft terminou. Já está agendado?'),
 options:[b('Yes, the caption proves it','Sim, já tem legenda'),b('Upload the same take again','Enviar a mesma versão de novo'),b('Review the plan, confirm once and check Calendar','Revisar o plano, confirmar uma vez e conferir o Calendar')],correct:2,
 hint:b('A saved video can still be waiting in Ready.','O vídeo salvo ainda pode estar em Ready.'),
 evidence:b('Practise booking with an invented filename, destination, date, time and zone. Omit real links.','Simule o agendamento com arquivo, destino, data, hora e fuso fictícios. Não inclua links reais.')},

 {title:b('Follow a post and fix a problem','Acompanhe o post e resolva problemas'),
 device:b('Farm → Calendar · Accounts · Phones','Farm → Calendar · Accounts · Phones'),
 steps:[
 b('Once booked, leave the mini and phones running. HQ supplies the plan and the phone opens the assigned app when due. The Mac waits for confirmed TikTok delivery before sending the Short to YouTube by API. Instagram posts later from the assigned phone. Check each result separately.',
 'Depois de agendar, deixe o mini e os celulares ligados. O HQ fornece o plano e o celular abre o app indicado na hora prevista. O Mac espera a confirmação do TikTok para enviar o Short ao YouTube pela API. O Instagram publica depois, pelo iPhone indicado. Confira cada resultado separadamente.'),
 b('Open the event in Calendar. Scheduled means booked. While it is running, leave the device alone. For a reported success, check the exact profile, clip and time or public link. An upload that stays private on YouTube still needs review. A missing profile match is uncertain. Check the original before any retry.',
 'Abra o evento em Calendar. Scheduled indica agendamento. Durante a execução, deixe o aparelho trabalhar. Se houver indicação de sucesso, confira o perfil, vídeo e horário ou o link público. Um envio privado no YouTube ainda precisa de revisão. Se faltar a confirmação no perfil, o resultado é incerto. Confira o original antes de repetir.'),
 b('For a failed or late result, read the event reason, then the account’s Activity and the phone log at that time. A missing reason is worth reporting as unknown. Use the guide below. Check the existing booking again after a fix and pass any remaining uncertainty to Luke.',
 'Se falhar ou atrasar, veja o motivo no evento e confira Activity da conta e o histórico do iPhone naquele horário. Se faltar o motivo, registre que ele é desconhecido. Use o guia abaixo. Após a correção, confira de novo o agendamento original e leve as dúvidas ao Luke.')],
 q:b('TikTok is confirmed. YouTube shows Private. What do you do?','TikTok confirmado. YouTube mostra Private. O que fazer?'),
 options:[b('Keep both records and review the existing YouTube ID','Guardar os dois registros e verificar o ID do YouTube'),b('Schedule both again','Agendar os dois de novo'),b('Mark both public','Marcar os dois como públicos')],correct:0,
 hint:b('A private copy already exists. Keep the same video ID.','Já existe uma cópia privada. Preserve o ID do vídeo.'),
 evidence:b('Write a short example report with the stage, time zone, symptom and next check.','Escreva um exemplo curto com a etapa, o fuso, o sintoma e a próxima verificação.')}
 ]
}


function faultGuide(){
 const b=T
 return [
 [b('The phone is missing or offline','O aparelho sumiu ou está offline'),
 b('Check Phones → Now. Never unplug a working device. For the idle affected phone, check power, the USB data cable, unlock and Xcode. Check for an existing registration. If the mini sees it but HQ does not, report the last sync time. If every phone vanishes, check the Mac report first.',
 'Confira Phones → Now. Nunca desconecte um aparelho em uso. No celular afetado e livre, confira carga, cabo USB de dados, desbloqueio e Xcode. Procure um cadastro existente. Se o mini o vê e o HQ não, informe a última sincronização. Se todos sumirem, confira primeiro o relatório do Mac.')],
 [b('The preview is black or taps miss','A tela fica preta ou o toque erra'),
 b('On the new phone, check the lock screen, permission prompts and whether TikTok Home is visible. Compare the model and Coordinate profile. Recheck the failed item in the wizard. Send a signing or WDA error to the maintainer. Leave other devices and services running.',
 'No celular novo, confira o bloqueio, as permissões e a tela inicial do TikTok. Compare modelo e Coordinate profile. Repita o teste com falha no assistente. Encaminhe erros de assinatura ou WDA ao responsável técnico. Mantenha os outros aparelhos e serviços ligados.')],
 [b('Wrong profile, login or challenge','Perfil errado, login ou verificação'),
 b('Stop at the prompt. Compare the signed-in handle with Accounts → Settings → Phone. Let the owner handle passwords, identity checks and privacy decisions. Check the next health report before proceeding. Keep any restriction or pause in place.',
 'Pare no aviso. Compare o @ conectado com Accounts → Settings → Phone. Senhas, verificações de identidade e decisões de privacidade ficam com o responsável. Confira o próximo relatório de saúde. Mantenha restrições e pausas.')],
 [b('Missing group or Check access','Falta o grupo ou aparece Check access'),
 b('Check the approved accounts, phone health and YouTube connection. Use the existing Ready item while the owner checks access. Never substitute another channel just to fill the slot.',
 'Confira as contas aprovadas, a saúde do celular e a conexão do YouTube. Mantenha o item em Ready enquanto o responsável verifica o acesso. Nunca troque de canal só para preencher o horário.')],
 [b('No caption, time conflict or lost connection','Sem legenda, conflito de horário ou conexão perdida'),
 b('Check Phones → Mac mini for a fresh report. Look for the saved file in Ready and the slot in Calendar before retrying. Resume an interrupted upload where offered. If a time is unavailable or locked, ask for a new approved time. Review every proposed move.',
 'Confira a última atualização em Phones → Mac mini. Procure o arquivo em Ready e o horário em Calendar antes de tentar de novo. Retome um envio interrompido se houver essa opção. Se o horário estiver ocupado ou bloqueado, peça outro horário aprovado. Revise cada mudança proposta.')],
 [b('Failed, late or no public match','Falhou, atrasou ou não aparece no perfil'),
 b('Read the event, Activity and the phone log together. If Fixing is shown, let it finish. Check the destination profile or saved link. Report the platform, date, time zone, take, exact error and last confirmed step privately. Preserve any public post or private ID. Leave a retry to Luke after duplicate checks.',
 'Compare evento, Activity e histórico do celular. Se aparecer Fixing, aguarde. Confira o perfil ou o link salvo. Informe em particular a plataforma, a data, o fuso, a versão, o erro exato e a última etapa confirmada. Preserve o post ou ID privado. Deixe a nova tentativa com Luke após verificar duplicatas.')]
 ]
}
function bookingPreview(day,time,channel){
 if(!['movie','anime'].includes(channel))return null
 if(!/^\d{4}-\d\d-\d\d$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null
 const group=channel==='movie'?'Movie edits':'Anime Edits'
 return group+' · '+day+' · '+time+' · Europe/Dublin\nTikTok'+T(' then Instagram on phone',' e depois Instagram no celular')+
 T('\nYouTube waits for TikTok confirmation.','\nO YouTube aguarda a confirmação do TikTok.')
}
function opsVisual(i){
 if(i===0)return '<div class="flowmap">'+[
   ['HQ',T('Booking','Agenda')],['Mac mini',T('Dispatch','Distribuição')],['iPhone',T('Post','Postagem')],['HQ',T('Result','Resultado')]
 ].map(([label,action])=>'<div><b>'+label+'</b><small>'+action+'</small></div>').join(ic('next'))+'</div>'
 if(i===4)return '<div class="dryrun"><b class="mini">'+T('Practice only · no upload','Só treino · sem envio')+'</b><h3>'+T('Try a time slot','Teste um horário')+'</h3><p>'+T('Take 02 is a movie edit. Pick the matching group and try 19:30.','O take 02 é uma edição de filme. Escolha o grupo certo e teste 19:30.')+'</p>'+
 '<label>Account group<select id="trialPair"><option value="">'+T('Choose accounts','Escolher contas')+'</option><option value="anime">Anime Edits</option><option value="movie">Movie edits</option></select></label>'+
 '<div class="trialfields"><label>Date<input type="date" id="trialDay"></label><label>TikTok time<input type="time" id="trialTime"></label></div><small>Europe/Dublin</small><p>TikTok · Instagram · YouTube</p><button class="pill dark" type="button" id="trialReview">'+T('Review practice schedule','Revisar simulação')+'</button><output role="status" id="trialResult"></output></div>'
 if(i===5)return '<div class="fixes"><h3>'+T('What do you see?','O que aparece na tela?')+'</h3>'+faultGuide().map(([q,a])=>'<details class="exp"><summary>'+esc(q)+ic('down')+'</summary><p>'+esc(a)+'</p></details>').join('')+'</div>'
 return ''
}
function bindTrial(){
 const result=$('trialResult')
 const update=()=>bookingPreview($('trialDay').value,$('trialTime').value,$('trialPair').value)
 const reset=()=>{
  result.textContent=''
  $('trialReview').disabled=!update()
 }
 for(const field of ['trialPair','trialDay','trialTime'])$(field).oninput=reset
 $('trialReview').onclick=()=>{
  if(!update())return
  if($('trialPair').value!=='movie'){
   result.textContent=T('Check the file. Take 02 is a movie edit. Choose Movie edits before continuing.','Confira o arquivo. O take 02 é de filme. Selecione Movie edits antes de continuar.')
   return
  }
  result.textContent=update()+T('\nPractice only. Nothing was scheduled.','\nSimulação. Nada foi agendado.')
 }
 reset()
}

// A self-assessment only. The actual work happens in VIDEO CREATOR, Drive and the signed-in Calendar.
function survivorsSteps(){
 const b=T
 return [
 [b('Pick a reference and a moment','Escolha uma referência e um trecho'),
 b('Find an anime flow or lyric edit on Instagram. Watch it twice. Explain what happens at two exact times, including one transition or mask. Choose a section of the approved Survivors master and describe how the feeling should change on the beat.',
 'Encontre um flow edit de anime ou um anime lyric edit no Instagram. Veja duas vezes. Explique o que acontece em dois tempos exatos, incluindo uma transição ou máscara. Escolha um trecho do master aprovado de Survivors e descreva como a emoção deve mudar na batida.')],
 [b('Direct an original Anime Edit','Dirija uma edição original de anime'),
 b('On the Mac mini, open HQ & Content → VIDEO CREATOR. Give Codex the reference, the Survivors audio cut and our cleared footage. Ask for an After Effects edit. Specify the opening, one carefully masked transition and the final beat. Choose a frame you can defend on a phone. Check the planned shots are fresh before you approve the render.',
 'No Mac mini, abra HQ & Content → VIDEO CREATOR. Passe ao Codex a referência, o trecho de Survivors e nossas imagens autorizadas. Peça uma edição no After Effects. Defina a abertura, uma transição com máscara bem feita e a batida final. Escolha o formato e explique por que funciona no celular. Confira se os planos são originais antes de autorizar a renderização.')],
 [b('Review the exported take','Revise a versão exportada'),
 b('In Google Drive, open Team Folder → Badscandal → Completed GPT Edits → Anime Edits → the Dublin completion date. Play the MP4 on your phone with sound and then muted. Compare the hook, beat sync, framing, mask edges and readable words against the reference. Give one timecoded observation. Request revisions in the same chat and recheck the final take.',
 'No Google Drive, abra Team Folder → Badscandal → Completed GPT Edits → Anime Edits → data de conclusão em Dublin. Veja o MP4 no celular com som e depois sem som. Compare a abertura, a sincronia, o enquadramento, as bordas da máscara e a leitura das palavras com a referência. Anote uma observação com o tempo exato. Peça ajustes no mesmo chat e confira a versão final.')],
 [b('Get the exact take and slot approved','Confirme a versão e o horário'),
 b('Show Luke the final Drive file privately. Agree on the approved take, all three Anime Edits accounts, future date, time and time zone. Check Calendar and Ready for a matching file or booking. In + New post, verify all three handles. If Anime Edits says Check access, keep the file, tell Luke and pause here. Never choose a different channel.',
 'Mostre o arquivo final do Drive ao Luke em particular. Confirme a versão aprovada, os três perfis de Anime Edits e a data, hora e fuso futuros. Confira Calendar e Ready para evitar duplicatas. Em + New post, confira os três perfis. Se Anime Edits mostrar Check access, guarde o arquivo, avise o Luke e pare aqui. Nunca troque de canal.')],
 [b('Make one real booking','Faça um agendamento real'),
 b('In your own HQ → Farm → Calendar → + New post, choose your saved draft or the approved download. Select Anime Edits, set Date and TikTok time. Check that TikTok, Instagram and YouTube are all listed. For a new file, choose Upload & draft. Check the caption, hashtags and disclosures. In Review schedule, compare every destination and time with the approval. If they match, Confirm once. This can publish publicly.',
 'No seu HQ → Farm → Calendar → + New post, escolha o rascunho salvo ou o arquivo aprovado. Selecione Anime Edits e defina Date e TikTok time. Confira se TikTok, Instagram e YouTube aparecem juntos. Para arquivo novo, use Upload & draft. Revise legenda, hashtags e avisos. Em Review schedule, compare cada destino e horário com o combinado. Se estiver correto, use Confirm uma vez. Isso pode publicar o vídeo para o público.')],
 [b('Prove it is scheduled','Comprove o agendamento'),
 b('Reopen Calendar. Find one Scheduled booking for the right take, group and local time. Check both phone slots. TikTok goes first and YouTube waits for TikTok confirmation. Show Luke the saved entry and the finished MP4 privately. If the result is unclear, stop and check the existing entry together. Never submit again to test it.',
 'Reabra Calendar. Localize um único agendamento com status Scheduled para a versão, o grupo e o horário local aprovados. Confira os horários do TikTok e do Instagram. O TikTok sai primeiro e o YouTube aguarda a confirmação do TikTok. Mostre o registro salvo e o MP4 final ao Luke em particular. Se houver dúvida, parem e confiram o registro existente juntos. Nunca envie outra vez para testar.')]
 ]
}
function assignmentDone(a){
 return !!(a&&Array.isArray(a.checks)&&a.checks.length===6&&a.checks.filter(x=>x===true).length===6&&typeof a.note==='string'&&a.note.trim().length>=12)
}
function assignmentLink(){
 return '<button class="farmcard exam" data-a="survivors"><span class="ficon">'+ic('mark')+'</span><span><b>'+T('Final assignment','Trabalho final')+'</b><small>Survivors · Anime Edits</small></span><strong class="farmcount" data-exam>'+ (assignmentDone(data.survivors)?'✓':ic('next'))+'</strong></button>'
}
function openSurvivors(){
 const a=data.survivors??={checks:Array(6).fill(false),note:''}
 const steps=survivorsSteps()
 modal(T('Final assignment','Trabalho final'),'<div class="res examwork">'+
 '<div class="examintro"><div class="mini">Anime Edits · '+T('Live project','Projeto real')+'</div><h2>Survivors</h2><p>'+
 T('After both practicals, make an original edit and schedule it yourself. A pass needs the approved MP4 and one verified HQ booking. Show both to Luke.',
 'Após as duas práticas, crie uma edição original e faça o agendamento. Para passar, mostre ao Luke o MP4 aprovado e um único agendamento confirmado no HQ.')+'</p></div>'+
 '<div class="wrap examlinks">'+['farm','operations'].map(key=>'<button class="pill light" data-a="'+key+'">'+farmTitle(key)+' · '+farmCount(key)+'/'+practicalLabels(key).length+'</button>').join('')+'</div>'+
 '<p>'+T('Check each step after you do it. This page only saves your notes.','Marque cada etapa depois de realizá-la. Esta página só salva suas anotações.')+'</p>'+
 steps.map(([title,text],i)=>'<section><label><input type="checkbox" data-exam-step="'+i+'" '+(a.checks[i]?'checked':'')+'><span>'+num(i)+' · '+esc(title)+'</span></label><p>'+esc(text)+'</p></section>').join('')+
 '<div class="dryrun"><label for="examnote"><b>'+T('Your review note','Sua nota de revisão')+'</b></label><p>'+
 T('Record the take number, one timecoded creative choice and the confirmed date, time and zone. Keep links, handles and screenshots private.',
 'Anote a versão, uma escolha criativa com o tempo exato e a data, a hora e o fuso confirmados. Mantenha links, perfis e capturas de tela em particular.')+'</p>'+
 '<textarea id="examnote" maxlength="600" rows="4">'+esc(a.note)+'</textarea><output id="examstatus" role="status"></output></div></div>')
 function update(){
  const done=assignmentDone(a)
  $('examstatus').textContent=a.checks.filter(Boolean).length+' / 6 · '+(done?
   T('Ready for Luke’s review. This checklist cannot verify HQ.','Pronto para o Luke avaliar. Esta lista não verifica o HQ.'):
   a.checks.every(Boolean)?T('Add a short review note (12 characters or more).','Inclua uma nota de pelo menos 12 caracteres.'):
   T('In progress. Only check the last step after verifying the booking.','Em andamento. Marque a última etapa só depois de conferir o agendamento.'))
  document.querySelectorAll('[data-exam]').forEach(x=>x.innerHTML=done?'✓':ic('next'))
 }
 $('modal').querySelectorAll('[data-exam-step]').forEach(x=>x.onchange=()=>{a.checks[+x.dataset.examStep]=x.checked;save();update()})
 $('examnote').oninput=e=>{a.note=e.target.value;save();update()}
 update()
}
