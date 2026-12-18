function lessonBackup(r){
 const out={}
 for(let x of lessons){let n=r.data[x.id]||r.data[({finder:"terminal",lookup:"mcp",title:"jsx"})[x.id]];let v={};for(let k of ['proof','note','booking',...journal.map(x=>x[0])])if(typeof n?.[k]==='string')v[k]=n[k].slice(0,6000)
 if([1,2,3].includes(n?.answer))v.answer=n.answer
 if([1,2,3].includes(n?.cases))v.cases=n.cases
 if(Array.isArray(n?.rubric))v.rubric=n.rubric.slice(0,6).map(Boolean)
 if(Array.isArray(n?.daily)){v.daily=n.daily.slice(0,6).map(Boolean);v.day=String(n.day)}
 v.done=n?.done===true
 for(const flag of ['visited','help','retry','labOK'])v[flag]=n?.[flag]===true
 if(Number.isSafeInteger(n?.attempts)&&n.attempts>=0)v.attempts=n.attempts
 if(Number.isSafeInteger(n?.finished)&&n.finished>0&&n.finished<=Date.now()+86400000)v.finished=n.finished
 if(Array.isArray(n?.local))v.local=n.local.filter(c=>typeof c?.text==='string').slice(-100).map(c=>({text:c.text.slice(0,1000),at:Number(c.at)||Date.now()}))
 if(r.edition!==2){delete v.answer;delete v.rubric;delete v.cases;v.retry=v.done}
 out[x.id]=v}
 for(const [key,n] of [['farm',5],['operations',6]]){
  const f=r.data[key]
  if(!f||typeof f!=='object')continue
  out[key]={at:Number.isInteger(f.at)&&f.at>=0&&f.at<n?f.at:0,log:[]}
  for(let i=0;i<n;i++){
   const v=f.log?.[i]
   out[key].log.push({pass:v?.pass===true,tries:Number.isSafeInteger(v?.tries)&&v.tries>=0?v.tries:0,
    note:typeof v?.note==='string'?v.note.slice(0,600):'',done:v?.pass===true&&Number.isSafeInteger(v?.done)&&v.done>0&&v.done<=Date.now()+86400000?v.done:0})
  }
 }
 const task=r.data.survivors
 if(task && typeof task==='object')out.survivors={
  checks:Array.from({length:6},(_,i)=>Array.isArray(task.checks)&&task.checks[i]===true),
  note:typeof task.note==='string'?task.note.slice(0,600):''
 }
 out.lang=r.data.lang==='pt'?'pt':'en'
 out.last=lessons.find(x=>x.id===r.data.last||({finder:'terminal',lookup:'mcp',title:'jsx'})[x.id]===r.data.last&&r.data.last)?.id||'start'
 out.tab=[0,1,2].includes(r.data.tab)?r.data.tab:0
 return out
}
function guide(){
 const toolkit=[
 ['RealVNC Viewer','https://www.realvnc.com/en/connect/download/viewer/macos/',T('Viewer for your own Mac','Viewer pro seu Mac')],
 ['HQ','https://badscandal.com/hq',T('Your invited account','Sua conta convidada')],
 ['Awwwards','https://www.awwwards.com/',T('Collect one interaction','Escolha uma interação')],
 ['Blender','https://www.blender.org/download/',T('3D modelling','Modelagem 3D')],
 ['After Effects','https://www.adobe.com/products/aftereffects.html',T('Via Creative Cloud','Pela Creative Cloud')],
 ['Google Drive','https://drive.google.com/',T('Shared drives','Drives compartilhados')],
 ['Claude','https://claude.ai/download',T('Desktop app','Aplicativo para computador')],
 ['ChatGPT','https://chatgpt.com/download/',T('Desktop app','Aplicativo para computador')],
 ['Higgsfield','https://higgsfield.ai/',T('Check tool and price','Confira a ferramenta e o custo')],
 ['Magi','https://sand.ai/magi',T('Extend a shot','Prolongue um plano')]]
 const guides=[...sources,
 ['Finder · Mac','https://support.apple.com/en-au/102650'],
 ['Notes · Mac','https://support.apple.com/guide/notes/create-and-edit-notes-not9474646a9/mac'],
 ['Claude in Chrome','https://support.claude.com/en/articles/12012173-get-started-with-claude-in-chrome'],
 ['Claude · Artifacts','https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them'],
 ['Higgsfield','https://higgsfield.ai/creator-hub/help-center/ai-models/which-ai-model-should-i-use'],
 ['Seedance','https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-use-seedance'],
 ['Blender','https://docs.blender.org/manual/en/latest/'],
 ['After Effects','https://helpx.adobe.com/after-effects/user-guide.html']]
 const clips=[
 ['3Blue1Brown','LPZh9BOjkQs',T('LLMs · Predict the next word. 9M+ views.','LLMs · Preveja a próxima palavra. Mais de 9 mi de views.')],
 ['Ben Marriott','hb2bbfiNBXA',T('AE · Animate one property. 5.8M+ views.','AE · Anime uma propriedade. Mais de 5,8 mi de views.')],
 ['Blender Guru','z-Xl9tGqH14',T('3D · Orbit and move an object. 3.1M+ views.','3D · Gire a vista e mova um objeto. Mais de 3,1 mi de views.')],
 ['Leila Gharani','0tdlR1rBwkM',T('Excel · Read a cell reference. 3.2M+ views.','Excel · Leia o endereço de uma célula. Mais de 3,2 mi de views.')],
 ['Brainstorm Tutoriais','SP0387hmlF8',T('PT-BR · Follow the AE timeline.','PT-BR · Acompanhe a linha do tempo no AE.')],
 ['Wellington Coloni','QX_D7uhqGfI',T('PT-BR · Try Blender navigation.','PT-BR · Treine a navegação no Blender.')],
].map(([n,k,d])=>[n,'https://www.youtube.com/watch?v='+k,d])
 const cards=arr=>'<div class="links">'+arr.map(([n,h,d])=>ext(h,'<span>'+n+(d?'<small>'+d+'</small>':'')+'</span>','linkbox')).join('')+'</div>'
 const words=[
 ['AI / IA','Software that learns patterns to produce predictions or new material.','Programa que aprende padrões pra fazer previsões ou criar material.'],
 ['LLM','A large language model predicts pieces of language using context.','Um grande modelo de linguagem prevê trechos de texto pelo contexto.'],
 ['Prompt','The instruction, material and constraints you supply.','O pedido, o material e os limites que você fornece.'],
 ['Token','A piece of text a model processes, sometimes part of a word.','Um pedaço de texto que o modelo processa, às vezes parte de uma palavra.'],
 ['Context','What the model can use for this turn. It has a size limit.','O que o modelo pode usar nesta resposta. Há limite de espaço.'],
 ['Agent','An assistant that takes steps with tools and checks results.','Um assistente que usa ferramentas em etapas e confere resultados.'],
 ['Artifact','An interactive or editable output in Claude.','Uma criação interativa ou editável no Claude.'],
 ['Markdown / .md','Plain text with headings and lists. You can read it before attaching it.','Texto simples com títulos e listas. Dá pra ler antes de anexar.'],
 ['Worker','A program that picks up work and reports its result.','Um programa que pega uma tarefa e informa o resultado.'],
 ['Queue / Job','A list of waiting tasks and an individual task on it.','Uma fila de tarefas e uma tarefa individual.'],
 ['Receipt','Evidence returned after an action. Check visibility separately.','Comprovante de uma ação. Confira a visibilidade à parte.'],
 ['Composition','A timed canvas with layers, size and frame rate.','Uma tela com camadas, duração, tamanho e taxa de quadros.'],
 ['Keyframe','A value saved at one instant, such as 0% opacity.','Um valor salvo em um instante, como 0% de opacidade.'],
 ['FPS / BPM','Frames each second and musical beats each minute.','Quadros por segundo e batidas por minuto.'],
 ['Render','Calculate the finished frames from a project.','Gerar os quadros finais a partir de um projeto.'],
 ['Mask / Alpha','A boundary on a layer and the channel that records transparency.','Um limite na camada e o canal que registra a transparência.'],
 ['9:16','A portrait frame such as 1080 pixels wide by 1920 tall.','Quadro vertical, como 1080 pixels de largura por 1920 de altura.'],
 ['A/B','Compare two versions while changing a single variable.','Compare duas versões mudando só uma variável.'],
 ['Brief','A short description of what you want to make and for whom.','Uma descrição curta do que você quer criar e pra quem.']]
 modal(T('Resources','Recursos'),'<div class="res"><button class="pill dark" data-a="coach">'+ic('spark')+T('Study with Claude','Estude com o Claude')+'</button><h3>'+T('First setup','Primeiros passos')+'</h3><p>'+T('Start with one chat account. Use the course previews if you lack an app. Work with practice material only.','Comece com uma conta de chat. Se faltar algum app, use as prévias do curso. Use só material de treino.')+'</p>'+cards(toolkit)+
 '<h3>'+T('Practice kit','Kit de treino')+'</h3><div class="wrap">'+['Orbit.csv','Orbit.mp4','Orbit.glb','Lilian-Claude.md'].map(f=>file(f)).join('')+'</div><details class="exp"><summary>'+T('Glossary','Glossário')+' · '+words.length+ic('down')+'</summary><input id="findword" style="width:100%;margin-top:16px" placeholder="'+T('Look up a term…','Busque um termo…')+'"><div id="words">'+words.map(([n,a,b])=>'<p><b>'+n+'</b> · '+T(a,b)+'</p>').join('')+'</div></details><h3>'+T('Watch, pause, make','Assista, pause e faça')+'</h3><p>'+T('Choose one skill. Stop after five minutes and repeat the move without the video. View counts are rounded snapshots from December 2026.','Escolha uma habilidade. Pare após cinco minutos e repita o movimento sem o vídeo. Visualizações aproximadas de dezembro de 2026.')+'</p>'+cards(clips)+
 '<p>'+T('For a second teacher, try Jake In Motion for effects or Grant Abbitt for 3D. Compare the community recommendations below.','Pra outra explicação, experimente Jake In Motion em efeitos ou Grant Abbitt em 3D. Confira as recomendações da comunidade.')+'</p>'+cards([['r/AfterEffects','https://www.reddit.com/r/AfterEffects/comments/1i5bfki'],['r/blenderTutorials','https://www.reddit.com/r/blenderTutorials/comments/1uiixox/blender_youtube_channels/']])+'<h3>'+T('Official guides','Guias oficiais')+'</h3>'+cards(guides)+'</div>')
 $('findword').oninput=e=>{for(let p of $('words').children)p.hidden=!p.textContent.toLowerCase().includes(e.target.value.toLowerCase())}
}
const journal=[["job","Tool request","Pedido de ferramenta"],["toolChoice","Tool decision","Escolha de ferramenta"],["transfer","New constraint","Nova condição"],["frameAnswer","Frame","Quadro"],["idea", "Idea", "Ideia"], ["draften", "Request EN", "Pedido EN"], ["draftpt", "Request PT", "Pedido PT"], ["test0", "Task", "Tarefa"], ["test1", "Gap", "Lacuna"], ["test2", "Change", "Mudança"], ["test3", "Independent test", "Teste independente"], ["test4", "Initiative", "Iniciativa"], ["song", "Song", "Música"], ["label", "Button", "Botão"], ["line", "Line", "Frase"], ["wording", "Word", "Palavra"], ["shot0", "Opening", "Início"], ["shot1", "Change on screen", "Mudança na tela"], ["shot2", "Ending A", "Final A"], ["shot3", "Ending B", "Final B"], ["learned", "What I learned", "Aprendizado"], ["made", "What the agent made", "O que a IA fez"], ["next", "Next ten minutes", "Próximos dez minutos"]]
function exportBook(){
 let txt='# '+T('Lilian’s Studio · Chapter 1','Estúdio da Lilian · Capítulo 1')+'\n\n'+count()+' / '+lessons.length+'\n'
 lessons.forEach((x,i)=>{const a=data[x.id]||{}
 txt+='\n## '+num(i)+' · '+x[lang].title+(a.done?' ✓':'')+'\n\n'+journal.map(([k,a1,b])=>a[k]?T(a1,b)+' — '+a[k]+'\n\n':'').join('')+(a.proof||'')+'\n\n'+(a.note||'')+'\n'+(a.booking||'')+'\n'+(a.local||[]).map(c=>'- '+c.text).join('\n')+'\n'})
 for(const key of ['farm','operations'])txt+='\n## '+farmTitle(key)+'\n'+practicalLabels(key).map((a,i)=>'\n'+(i+1)+'. '+a+(data[key]?.log[i]?.done?' ✓':'')+'\n'+(data[key]?.log[i]?.note||'')+'\n').join('')
 if(data.survivors)txt+='\n## Survivors · Anime Edits\n'+survivorsSteps().map(([title],i)=>
  '- ['+(data.survivors.checks?.[i]?'x':' ')+'] '+title).join('\n')+'\n'+(data.survivors.note||'')+'\n'
 download('Lilian-'+lang+'.md',txt)
}
async function notes(finished=false){
 const key=id,slot=state,endpoint='/api/lily/feedback?lesson='+id
 modal(finished?T('Your progress','Seu progresso'):T('Notebook & feedback','Caderno e comentários'),'<div class="res"><div class="between"><b>'+num(page)+' · '+l.title+'</b><small>'+count()+' / '+lessons.length+'</small></div><div class="progressline"><div style="width:'+(count()/lessons.length*100)+'%"></div></div>'+
 (finished?'<p>'+ (count()===lessons.length?T('You finished Chapter One. Start your next experiment while the question is fresh.','Você terminou o capítulo um. Comece seu próximo teste enquanto a pergunta está fresca.'):'<button data-a="lesson" data-v="'+lessons.findIndex(x=>!data[x.id]?.done)+'">'+T('Continue unfinished lessons','Voltar às aulas pendentes')+ic('next')+'</button>')+'</p>':'')+
 '<h3>'+T('My notes','Minhas notas')+'</h3><p class="small">'+T('Stored in this browser only. Export before switching devices or clearing data. Keep passwords and private material out.','Salvas só neste navegador. Exporte antes de mudar de aparelho ou limpar os dados. Não inclua senhas ou informações privadas.')+'</p><textarea maxlength="5000" id="note" aria-label="'+T('My notes','Minhas notas')+'">'+esc(slot.note)+'</textarea><div class="wrap"><button id="export" class="pill dark">'+ic('download')+T('Export notebook','Exportar caderno')+'</button><button class="pill light" id="backup">'+T('Save progress','Salvar progresso')+'</button><button id="restore" class="quiet">'+T('Import progress','Importar progresso')+'</button></div><input hidden type="file" id="progressfile" accept=".json"><small id="restoremsg"></small><h3>'+T('Lesson comments','Comentários da aula')+'</h3><p id="scope" class="small"></p><div id="thread"></div><textarea maxlength="1000" id="reply" placeholder="'+T('Feedback for this lesson…','Comentário sobre esta aula…')+'"></textarea><div class="wrap"><button id="post" class="pill dark" disabled>…</button><button class="quiet" id="refresh">'+T('Refresh','Atualizar')+'</button></div><small id="feedstatus" role="status"></small></div>')
 $('note').oninput=e=>{slot.note=e.target.value;save()}
 $('export').onclick=exportBook
 $('backup').onclick=()=>download('Lilian-progress.json',JSON.stringify({chapter:1,edition:2,data}), 'application/json')
 $('restore').onclick=()=>$('progressfile').click()
 $('progressfile').onchange=async e=>{
 try{let f=e.target.files[0];if(!f||f.size>8000000)throw Error()
 let r=JSON.parse(await f.text());if(r.chapter!==1||!r.data||typeof r.data!=='object')throw Error()
 if(r.edition!==2&&!confirm(T('Keep your previous completions and notes? Earlier completions will be marked for review.','Manter as aulas concluídas e as notas anteriores? As aulas já concluídas serão marcadas pra rever.')))return
 if(!confirm(T('Replace lesson progress and notes with this backup?','Substituir progresso e notas por este backup?')))return
 data=lessonBackup(r)
 const resume=lessons.findIndex(x=>x.id===data.last)
 save();closeModal();if(resume>=0)history.replaceState(null,'','#'+lessons[resume].id+'/'+([0,1,2].includes(r.data.tab)?r.data.tab:0));render()
 }catch{$('restoremsg').textContent=T('Choose a valid course backup.','Escolha um backup válido do curso.')}}
 let live=false,rows=[],current=()=>id===key&&$('thread')===thread,thread=$('thread')
 function show(){
 $('scope').innerHTML=live?T('Shared with signed-in HQ admins. Your notebook stays on this device.','Compartilhados com administradores do HQ. O caderno fica neste aparelho.'):T('Local comments only. On the deployed site, sign in to HQ as an admin and refresh for shared comments.','Comentários só neste aparelho. No site publicado, entre no HQ como administrador e atualize para compartilhar.')+' '+ext(url,T('Open HQ','Abrir HQ'),'quiet')
 $('post').disabled=false;$('post').textContent=live?T('Post to team','Enviar à equipe'):T('Save locally','Salvar aqui')
 thread.innerHTML=[...(slot.local||[]),...rows].map(c=>'<div class="box"><small>'+esc(c.author||T('This browser','Neste navegador'))+' · '+new Date(c.at).toLocaleString(T('en-IE','pt-BR'))+'</small><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(c.text)+'</p></div>').join('')
 }
 async function refresh(){
 live=false;rows=[];$('post').disabled=true
 if(location.protocol==='https:'&&!window.packed)try{const r=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(6000)});if(r.ok){rows=(await r.json()).comments;live=Array.isArray(rows);if(!live)rows=[]}}catch{}
 if(current())show()
 }
 $('refresh').onclick=refresh
 $('post').onclick=async()=>{
 const text=$('reply').value.trim();if(!text)return
 $('post').disabled=true
 try{
 if(live){let r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});if(!r.ok)throw Error();rows.push((await r.json()).comment)}
 else{(slot.local??=[]).push({text,at:Date.now()});save()}
 if(current()){$('reply').value='';$('feedstatus').textContent=live?T('Shared.','Compartilhado.'):T('Saved here only.','Salvo só aqui.');show()}
 }catch{if(current()){$('feedstatus').textContent=T('Could not confirm. Refresh before retrying.','Sem confirmação. Atualize antes de tentar de novo.');$('post').disabled=false}}}
 await refresh()
}