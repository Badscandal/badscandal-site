const unitOf=i=>Math.min(7,Math.floor(i/4))
const depth=()=>[0,1,1,2,2,2,3,4][unit]
const sources=[
 ['Claude · Projects','https://support.claude.com/en/articles/14116274-organize-your-tasks-with-projects-in-claude-cowork'],
 ['Claude · Directory','https://support.claude.com/en/articles/14328846-browse-skills-connectors-and-plugins-in-one-directory'],
 ['Claude · Connectors','https://support.claude.com/en/articles/11176164-use-connectors-to-extend-claude-s-capabilities'],
 ['Claude · Plugins','https://support.claude.com/en/articles/13837440-use-plugins-in-claude'],
 ['Claude · Remote MCP','https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp'],
 ['Claude · Desktop','https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop'],
 ['Microsoft Learn · MCP','https://learn.microsoft.com/en-us/training/support/mcp'],
 ['ChatGPT · Plugins','https://help.openai.com/en/articles/20001256-plugins-in-chatgpt'],
 ['ChatGPT · Accounts','https://help.openai.com/en/articles/20001494-connecting-and-managing-app-accounts-in-chatgpt'],
 ['ChatGPT · Custom MCP','https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt']
]
function linksForLesson(){
 const list=({project:[0],cowork:[0],discover:[1,7],connect:[2],chatapps:[7,8],skills:[3],remote:[6,4,2],local:[5],prototype:[3,4],diagnose:[9,8]})[id]
 return list?'<div class="wrap">'+list.map(i=>ext(sources[i][1],sources[i][0])).join('')+'</div>':''
}
function askTool(){
 const express=job=>T('I want to '+job+'. What can you do in this chat right now? Is there a built-in tool, connector, MCP server, plugin or skill for the exact action? Check the official provider guide and give me its link. Separate what is connected from what I could add. Compare cost, account access, permissions and a way to undo setup. Show me where to click on my Mac, one step at a time. If nothing fits, can we make a small version with fictional data? Suggest one test and a fallback. Ask before connecting, changing anything, sending or spending.','Quero '+job+'. O que você consegue fazer nesta conversa agora? Existe uma ferramenta integrada, conector, servidor MCP, plugin ou skill pra essa ação exata? Confira o guia oficial e me dê o link. Separe o que já está conectado do que eu poderia adicionar. Compare custo, conta, permissões e como desfazer. Mostre onde clicar no Mac, um passo por vez. Se nada servir, dá pra criar uma versão pequena com dados fictícios? Sugira um teste e outra opção. Pergunte antes de conectar, mudar, enviar ou gastar.')
 modal(T('Find a tool','Buscar ferramenta'),'<div class="res"><p>'+T('Start with a verb. A tool that finds a file may be unable to edit it.','Comece com um verbo. Uma ferramenta que localiza arquivos pode não conseguir editar.')+'</p><label>'+T('What do you want to get done?','O que você quer fazer?')+'<textarea id="job" maxlength="400" placeholder="'+T('compare two versions of a storyboard','comparar duas versões de um roteiro')+'">'+esc(state.job)+'</textarea></label><label>'+T('Your question for the agent','Sua pergunta pro agente')+'<textarea readonly id="toolbrief" rows="8"></textarea></label><div class="wrap"><button class="pill dark" id="copytool">'+T('Copy question','Copiar pergunta')+'</button>'+ext('https://claude.ai/new','Claude')+ext('https://chatgpt.com/','ChatGPT')+'</div><p>'+T('Paste it in a new chat with ⌘ V. Open the provider’s link yourself. Look for an exact match and a way to disconnect.','Cole em uma conversa nova com ⌘ V. Abra o link do fornecedor. Confira a ação exata e como desconectar.')+'</p><div class="wrap">'+ext('https://claude.ai/customize','Claude · Customize')+ext('https://chatgpt.com/plugins','ChatGPT · Plugins')+'</div>'+field('toolChoice',T('What worked, and what did you rule out?','O que funcionou e o que descartou?'))+'</div>')
 const update=()=>{let job=$('job').value.trim();$('copytool').disabled=!job;$('toolbrief').value=job?express(job):''}
 $('job').oninput=e=>{state.job=e.target.value;save();update()};update()
 $('copytool').onclick=async()=>{const p=$('toolbrief'),b=$('copytool');try{await navigator.clipboard.writeText(p.value);b.textContent=T('Copied ✓','Copiado ✓')}catch{p.select();b.textContent=T('Press ⌘ C','Aperte ⌘ C')}}
}
function progress(){
 const completed=count(),first=lessons.findIndex(x=>!data[x.id]?.done)
 const title=T('My progress','Meu progresso')
 const entries=lessons.map(x=>data[x.id]||{})
 const inProgress=entries.filter(a=>!a.done&&(a.visited||a.proof||a.idea||a.answer)).length
 const need=entries.filter(a=>a.retry).length
 const unitTable=groups().map((g,k)=>{
 let xs=lessons.filter((x,i)=>unitOf(i)===k),n=xs.filter(x=>data[x.id]?.done).length
 return '<details class="unit" '+(k===unit||xs.some(x=>data[x.id]?.retry)?'open':'')+'><summary>'+g+'<small>'+n+' / '+xs.length+'</small>'+ic('down')+'</summary>'+xs.map(x=>{
 const i=lessons.indexOf(x),a=data[x.id]||{},status=a.done?T('Complete','Concluída'):a.visited||a.idea||a.proof||a.answer?T('Started','Iniciada'):T('New','Nova')
 return '<button class="record" data-a="lesson" data-v="'+i+'"><b>'+num(i)+' · '+x[lang].title+'</b><small>'+status+(a.retry?T(' · Revisit',' · Rever'):'')+(a.attempts?' · '+a.attempts+T(' tries',' tentativas'):'')+(a.help?T(' · Help used',' · Com ajuda'):'')+(a.finished?' · '+new Date(a.finished).toLocaleDateString(T('en-IE','pt-BR')):'')+'</small></button>'
 }).join('')+'</details>'
 }).join('')
 modal(title,'<div class="res"><div class="numbers"><b>'+completed+' / '+lessons.length+'</b><b>'+Math.round(100*completed/lessons.length)+'%</b></div><div class="progressline"><div style="width:'+100*completed/lessons.length+'%"></div></div><p>'+inProgress+T(' in progress',' em andamento')+' · '+need+T(' to revisit',' pra rever')+'</p><p>'+T('Quiz attempts and help are recorded here. Practical work is self-reported. Mark a lesson to try again without hints.','Aqui ficam as tentativas e o uso de ajuda. A prática é uma autoavaliação. Marque uma aula pra tentar de novo sem pistas.')+'</p><div class="wrap">'+(first>=0?'<button data-a="lesson" data-v="'+first+'" class="pill dark">'+T('Next unfinished','Próxima pendente')+' · '+num(first)+'</button>':'')+'<button class="pill light" id="tag">'+(state.retry?T('Clear review mark','Tirar marcação'):T('Revisit lesson ','Rever aula ')+num(page))+'</button></div>'+unitTable+'<p>'+T('Saved in this browser on this device. Save a backup before moving. In Notes choose Import progress on the other device. The report contains progress only.','Salvo neste navegador e aparelho. Salve uma cópia antes de mudar. No outro aparelho, abra Notas e Importar progresso. O relatório contém só o progresso.')+'</p><div class="wrap"><button class="pill dark" id="report">'+T('Export report','Exportar relatório')+'</button><button class="pill light" id="keep">'+T('Save progress','Salvar progresso')+'</button><button class="quiet" data-a="notes">'+T('Notes & import','Notas e importação')+'</button></div></div>')
 $('tag').onclick=()=>{state.retry=!state.retry;save();progress()}
 $('keep').onclick=()=>download('Lilian-progress.json',JSON.stringify({chapter:1,edition:2,data}),'application/json')
 $('report').onclick=()=>download('Lilian-progress.csv','\ufeff'+[T(['Lesson','Title','Status','Quiz attempts','Help used','Revisit','Completed'],['Aula','Título','Situação','Tentativas','Ajuda','Rever','Conclusão']),...lessons.map((x,i)=>{const a=entries[i];return [i+1,x[lang].title,a.done?T('Complete','Concluída'):a.visited||a.proof||a.idea||a.answer?T('Started','Iniciada'):T('New','Nova'),a.attempts||0,+!!a.help,+!!a.retry,a.finished?new Date(a.finished).toISOString().slice(0,10):'']})].map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv')
}
function assistTracker(){
 const current=state
 document.querySelectorAll('.aid,.mac,.agent details').forEach(el=>{if(!el.open)el.addEventListener('toggle',()=>{if(el.open){current.help=true;save()}})})
}
function aiLab(panel,btn,result){
 let demo=T('Practice only. No account is connected here.','Simulação. Nenhuma conta está conectada aqui.')
 const infos={
 start:['A01 Ready · A02 Hold · A03 Ready · A04 Hold · A05 Review','A01 Ready · A02 Hold · A03 Ready · A04 Hold · A05 Review','Which pair should the review list contain?','Que dupla deve aparecer na revisão?','A01 + A03','A02 + A04','A02 + A05',1,'Hold means wait. Check rows 3 and 5 including the header.','Hold é espera. Confira as linhas 3 e 5 contando o cabeçalho.'],
 project:['Orbit · Three shots · Portuguese · Lilian chooses the end','Orbit · Três planos · Português · Lilian escolhe o final','Which handover preserves all three rules?','Qual resumo preserva as três regras?','Three shots, any language','Português, três planos, final do Claude','Português, três planos, final da Lilian',2,'Check language, number and who decides.','Confira idioma, quantidade e quem decide.'],
 cowork:['Finder → Documents → Orbit practice → Orbit.csv','Finder → Documentos → Orbit treino → Orbit.csv','What should Claude make?','O que o Claude deve criar?','Orbit-review.csv','Orbit.csv','Documents.zip',0,'Keep the input. Create a separate report.','Guarde a origem. Crie outro relatório.'],
 compare:['Claude · 1 + 3 + 2 s    /    ChatGPT · 2 + 3 + 2 s','Claude · 1 + 3 + 2 s    /    ChatGPT · 2 + 3 + 2 s','Which draft is exactly six seconds?','Qual versão tem seis segundos?','ChatGPT','Claude','Both / Ambas',1,'Add the seconds. The second version needs a trim.','Some os segundos. A segunda versão precisa de um corte.'],
 discover:['One small practice table. No ongoing updates.','Uma tabela pequena de treino. Sem atualizações.','What is the simplest route?','Qual o caminho mais simples?','MCP','Plugin','Attach / Anexar',2,'An attachment supplies the needed input.','O anexo já fornece o necessário.'],
 chatapps:['ElevenLabs · 0 credits allowed','ElevenLabs · 0 créditos permitidos','Which action lets you browse?','Que ação permite consultar?','Generate speech','List voices','Clone voice',1,'Read the action before approving.','Leia a ação antes de autorizar.'],
 skills:['Every caption needs the same three checks. You have the text.','Toda legenda passa pelas mesmas três verificações. Você tem o texto.','Which would you try first?','Qual tentaria primeiro?','Skill','Drive','MCP',0,'A saved method works with the text you give it.','Uma rotina salva usa o texto que você fornece.'],
 local:['Claude Desktop · Settings','Claude Desktop · Settings','Where do desktop extensions live in the current layout?','Onde ficam as extensões no layout atual?','Safari','Desktop app → Extensions → Manage','Finder → Downloads',1,'Older layouts may show Extensions directly.','Algumas versões mostram Extensions diretamente.'],
 diagnose:['An account can find titles. Content reads fail.','A conta acha títulos. A leitura falha.','Which capability needs checking?','Qual capacidade conferir?','Publish / Publicar','Search / Buscar','Read file / Ler arquivo',2,'Check service rights and available tools separately.','Confira permissões do serviço e ferramentas separadamente.']
 }
 if(id==='connect'||id==='remote'){
 const remote=id==='remote'
 const steps=remote?[
 [T('Choose a type','Escolha o tipo'),['Custom → Web','Desktop app','Skills'],0],
 [T('Which address did Microsoft publish?','Qual endereço a Microsoft publicou?'),['https://learn.microsoft.com','https://learn.microsoft.com/api/mcp','https://example.com/mcp'],1],
 [T('Check what the tools offer','Confira o que oferecem'),['Publish to HQ','Upload to Drive','Search Microsoft Learn'],2],
 [T('Prove where the answer came from','Comprove a origem'),[T('Open the returned Microsoft page','Abra a página da Microsoft'),T('Trust the summary','Confie no resumo')],0]
 ]:[
 [T('Find Google Drive in Claude','Ache o Google Drive no Claude'),['Customize → Plugins','Customize → Connectors','Settings → Desktop app'],1],
 [T('Choose the approved practice account','Escolha a conta de treino aprovada'),['Personal · Orbit · 2019','Team · Payroll','Practice · Orbit · 2026'],2],
 [T('A listing asks to delete files for a reading task.','Um serviço pede pra apagar arquivos numa tarefa de leitura.'),[T('Cancel and use a copy','Cancele e use uma cópia'),T('Allow','Permita')],0],
 [T('The test file starts with “Shot 3”. Which result matches?','O teste começa com “Plano 3”. Qual resultado confere?'),['Personal · Orbit · 3','Practice · Orbit · 3','Practice · Orbit · 1'],1]]
 let n=0
 function paint(){
 const row=steps[n]
 panel(remote?T('Try a remote setup','Simule a configuração remota'):T('Try a Drive setup','Simule o acesso ao Drive'),'<p>'+demo+'</p>'+(row?'<div class="box"><small>'+(n+1)+' / 4</small><h3>'+row[0]+'</h3><div class="choices">'+row[1].map((s,i)=>'<button class="option" data-step="'+i+'">'+s+'</button>').join('')+'</div></div>'+result:'<p>✓ '+T('Practice complete. No permissions changed.','Treino concluído. Nenhuma permissão alterada.')+'</p>'+btn(T('Practise again','Repetir'),'redo'))+linksForLesson())
 if(!row){$('redo').onclick=()=>{n=0;paint()};state.labOK=true;save();return}
 document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{if(+b.dataset.step===row[2]){n++;paint()}else{$('result').textContent=T('Check the provider, task and scope. Try another option.','Confira fornecedor, tarefa e acesso. Tente outra opção.');b.classList.add('bad')}})
 }
 paint();return true
 }
 if(id==='prototype'){
 panel(T('Test a tiny review tool','Teste uma ferramenta de revisão'),'<p>'+demo+' A01 Ready · A02 Hold</p><label for="recordID">ID</label><div class="wrap"><input id="recordID" value="A02">'+btn(T('Look up','Consultar'),'findrecord')+'</div>'+result+'<p>'+T('Try a02 with spaces, Z99 and a blank. Ask Claude to reproduce this behaviour with your own example.','Teste a02 com espaços, Z99 e uma entrada vazia. Peça ao Claude um exemplo seu com esse comportamento.')+'</p>'+linksForLesson())
 $('findrecord').onclick=()=>{let s=$('recordID').value.toUpperCase().trim();$('result').textContent=s?new Map([['A01','Ready'],['A02','Hold']]).get(s)||T('No match','Sem resultado'):T('Enter an ID','Digite um código')};return true
 }
 if(!infos[id])return false
 let a=infos[id]
 panel(T('Try a decision','Tome uma decisão'),'<p>'+demo+'</p><div class="box">'+T(a[0],a[1])+'</div><p>'+T(a[2],a[3])+'</p><div class="choices">'+a.slice(4,7).map((s,i)=>'<button class="option" data-choice="'+i+'">'+s+'</button>').join('')+'</div>'+result+'<div class="wrap">'+(['start','cowork','project'].includes(id)?file('Orbit.csv'):'')+(id==='discover'?'<button class="pill dark" data-a="tools">'+T('Find a tool','Buscar ferramenta')+'</button>':'')+'</div>'+linksForLesson())
 document.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{const yes=Number(b.dataset.choice)===a[7];b.classList.add(yes?'pass':'bad');$('result').textContent=(yes?'✓ ':T('Try again. ','Tente de novo. '))+T(a[8],a[9])})
 return true
}

function screening(){
 const theme={
 start:['Which part could Claude count for you? What would you check yourself?', 'Que parte o Claude poderia contar pra você? O que você conferiria sozinha?'],
 project:['Which camera decision would you save for a new conversation?', 'Que decisão sobre a câmera você guardaria pra próxima conversa?'],
 cowork:['What would you ask Claude to copy before editing? How will you recognise the original?', 'Antes de editar, o que você pediria pro Claude copiar? Como reconheceria o original?'],
 compare:['Check the running time yourself. What exact numbers should you give ChatGPT to challenge the plan?', 'Confira a duração. Quais números você daria ao ChatGPT pra ele questionar o plano?'],
 discover:['If all you need is a count, would you attach a file or connect an account? What would change your mind?', 'Se você só precisa de uma contagem, anexaria o arquivo ou conectaria uma conta? O que faria você mudar de ideia?'],
 connect:['Which action only needs permission to read? At what point would you need more access?', 'Qual ação exige só permissão de leitura? Em que momento seria preciso mais acesso?'],
 chatapps:['Name one action a spreadsheet plugin must support to reproduce the change. How could you test it on a copy?', 'Qual ação o plugin de planilhas precisa oferecer pra repetir a mudança? Como testar numa cópia?'],
 skills:['What check would you teach Claude to repeat every time a new list arrives?', 'Que conferência você ensinaria ao Claude pra repetir a cada lista nova?'],
 remote:['If a server can search help pages, can it also count the rows of this file? What is missing?', 'Se um servidor busca páginas de ajuda, também consegue contar as linhas deste arquivo? O que falta?'],
 local:['Choose one file or a whole folder. Which would you share for a single count? Why?', 'Um arquivo ou a pasta toda? O que você compartilharia pra fazer uma contagem só? Por quê?'],
 prototype:['Give your tool one input and one expected answer. Which change in the video should change that answer?', 'Escolha uma entrada e uma resposta esperada pra sua ferramenta. Qual mudança no vídeo deveria alterar a resposta?'],
 diagnose:['If the answer stays at two after the change, how would you check which version the agent opened?', 'Se o resultado continuar em dois depois da mudança, como conferir qual versão o agente abriu?']
 }[id]
 return theme ? '<div class="res"><b>'+T('As you watch','Enquanto assiste')+'</b><p>'+T(...theme)+'</p></div>' : ''
}
