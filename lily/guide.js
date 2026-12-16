function guide(){
 const toolkit=[
 ['HQ','https://badscandal.com/hq',T('Your invited account','Sua conta convidada')],
 ['Awwwards','https://www.awwwards.com/',T('Collect one interaction','Escolha uma interação')],
 ['Blender','https://www.blender.org/download/',T('3D modelling','Modelagem 3D')],
 ['After Effects','https://www.adobe.com/products/aftereffects.html',T('Via Creative Cloud','Pela Creative Cloud')],
 ['Google Drive','https://drive.google.com/',T('Shared drives','Drives compartilhados')],
 ['RealVNC Viewer','https://www.realvnc.com/en/connect/download/viewer/',T('Use the approved connection','Use a conexão aprovada')],
 ['Claude','https://claude.ai/download',T('Desktop app','Aplicativo para computador')],
 ['ChatGPT','https://chatgpt.com/download/',T('Desktop app','Aplicativo para computador')],
 ['Higgsfield','https://higgsfield.ai/',T('Check tool and price','Confira a ferramenta e o custo')],
 ['Magi','https://sand.ai/magi',T('Extend a shot','Prolongue um plano')]]
 const guides=[
 ['Claude in Chrome','https://support.claude.com/en/articles/12012173-get-started-with-claude-in-chrome'],
 ['Claude Code','https://code.claude.com/docs/en/quickstart'],['Claude · MCP','https://code.claude.com/docs/en/mcp'],
 [T('Custom connectors','Conectores personalizados'),'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp'],
 ['Claude · Google Workspace','https://support.claude.com/en/articles/10166901-use-google-workspace-connectors'],
 ['Claude · Artifacts','https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them'],
 ['Claude · Fable','https://www.anthropic.com/claude/fable'],
 ['GPT‑6.3 Astra','https://openai.com/index/introducing-gpt-6-3-astra/'],
 ['Work & Codex','https://help.openai.com/en/articles/20001275-chatgpt-work-and-codex'],
 ['Higgsfield · MCP','https://higgsfield.ai/creator-hub/help-center/integrations/how-do-i-connect-higgsfield-to-ai-agent'],
 ['Higgsfield · '+T('Model guide','Guia de modelos'),'https://higgsfield.ai/creator-hub/help-center/ai-models/which-ai-model-should-i-use'],
 ['Seedance','https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-use-seedance'],
 ['After Effects · JSX','https://helpx.adobe.com/after-effects/desktop/automate-in-after-effects/automate-animation/scripts.html'],
 ['Blender · Manual','https://docs.blender.org/manual/en/latest/'],
 ['Excel · COUNTIF','https://support.microsoft.com/en-us/office/use-the-countif-function-in-microsoft-excel-e0de10c6-f885-4e71-abb4-1f464816df34'],
 ['HQ · '+T('Release notes','Notas da versão'),'https://github.com/Badscandal/badscandal-site/blob/cdf98bcc264954b4bd268b2b3ad7383041ea90d4/docs/HANDOFF.md']]
 const clips=[
 ['3Blue1Brown','LPZh9BOjkQs',T('LLMs · Predict the next word. 9M+ views.','LLMs · Preveja a próxima palavra. Mais de 9 mi de views.')],
 ['Ben Marriott','hb2bbfiNBXA',T('AE · Animate one property. 5.8M+ views.','AE · Anime uma propriedade. Mais de 5,8 mi de views.')],
 ['Blender Guru','z-Xl9tGqH14',T('3D · Orbit and move an object. 3.1M+ views.','3D · Gire a vista e mova um objeto. Mais de 3,1 mi de views.')],
 ['SuperSimpleDev','G3e-cpL7ofc',T('HTML · Make a working button. 20M+ views.','HTML · Crie um botão que funcione. Mais de 20 mi de views.')],
 ['Leila Gharani','0tdlR1rBwkM',T('Excel · Read a cell reference. 3.2M+ views.','Excel · Leia o endereço de uma célula. Mais de 3,2 mi de views.')],
 ['Brainstorm Tutoriais','SP0387hmlF8',T('PT-BR · Follow the AE timeline.','PT-BR · Acompanhe a linha do tempo no AE.')],
 ['Wellington Coloni','QX_D7uhqGfI',T('PT-BR · Try Blender navigation.','PT-BR · Treine a navegação no Blender.')],
 ['Rodrigo do Carmo','I5RLz75eKU4',T('Claude Code · Start a practice folder.','Claude Code · Comece numa pasta de treino.')]].map(([n,k,d])=>[n,'https://www.youtube.com/watch?v='+k,d])
 const cards=arr=>'<div class="links">'+arr.map(([n,h,d])=>ext(h,'<span>'+n+(d?'<small>'+d+'</small>':'')+'</span>','linkbox')).join('')+'</div>'
 const words=[
 ['AI / IA','Software that learns patterns to produce predictions or new material.','Programa que aprende padrões pra fazer previsões ou criar material.'],
 ['LLM','A large language model predicts pieces of language using context.','Um grande modelo de linguagem prevê trechos de texto pelo contexto.'],
 ['Prompt','The instruction, material and constraints you supply.','O pedido, o material e os limites que você fornece.'],
 ['Token','A piece of text a model processes, sometimes part of a word.','Um pedaço de texto que o modelo processa, às vezes parte de uma palavra.'],
 ['Context','What the model can use for this turn. It has a size limit.','O que o modelo pode usar nesta resposta. Há limite de espaço.'],
 ['Agent','An assistant that takes steps with tools and checks results.','Um assistente que usa ferramentas em etapas e confere resultados.'],
 ['Artifact','An interactive or editable output in Claude.','Uma criação interativa ou editável no Claude.'],
 ['API / MCP','An API defines requests. MCP lets an AI discover and use tools.','Uma API define pedidos. O MCP permite descobrir e usar ferramentas.'],
 ['Markdown / .md','Plain text with headings and lists. You can read it before attaching it.','Texto simples com títulos e listas. Dá pra ler antes de anexar.'],
 ['Terminal / CLI','A window for typed instructions and the text commands a program accepts.','Uma janela pra digitar instruções e os comandos de texto aceitos pelo programa.'],
 ['HTML / CSS / JS','Page content, styling and behaviour.','Conteúdo, estilo e comportamento da página.'],
 ['VNC','A remote view of a real computer. A click affects that computer.','Acesso remoto a um computador real. Um clique age naquela máquina.'],
 ['Worker','A program that picks up work and reports its result.','Um programa que pega uma tarefa e informa o resultado.'],
 ['Queue / Job','A list of waiting tasks and an individual task on it.','Uma fila de tarefas e uma tarefa individual.'],
 ['Receipt','Evidence returned after an action. Check visibility separately.','Comprovante de uma ação. Confira a visibilidade à parte.'],
 ['AEP / JSX','An After Effects project and a script that can change one.','Um projeto do After Effects e um script que pode alterá-lo.'],
 ['Composition','A timed canvas with layers, size and frame rate.','Uma tela com camadas, duração, tamanho e taxa de quadros.'],
 ['Keyframe','A value saved at one instant, such as 0% opacity.','Um valor salvo em um instante, como 0% de opacidade.'],
 ['FPS / BPM','Frames each second and musical beats each minute.','Quadros por segundo e batidas por minuto.'],
 ['Render','Calculate the finished frames from a project.','Gerar os quadros finais a partir de um projeto.'],
 ['Mask / Alpha','A boundary on a layer and the channel that records transparency.','Um limite na camada e o canal que registra a transparência.'],
 ['9:16','A portrait frame such as 1080 pixels wide by 1920 tall.','Quadro vertical, como 1080 pixels de largura por 1920 de altura.'],
 ['A/B','Compare two versions while changing a single variable.','Compare duas versões mudando só uma variável.'],
 ['Deploy','Publish a build to a server. A preview is separate from production.','Publicar uma versão num servidor. A prévia é separada da produção.']]
 modal(T('Resources','Recursos'),'<div class="res"><button class="pill dark" data-a="coach">'+ic('spark')+T('Study with Claude','Estude com o Claude')+'</button><h3>'+T('First setup','Primeiros passos')+'</h3><p>'+T('Start with one chat account. Install creative tools on your own computer when you reach the lesson. Use an approved licence for paid tools.','Comece com uma conta de chat. Instale os programas no seu computador ao chegar à aula. Use uma licença autorizada nas ferramentas pagas.')+'</p>'+cards(toolkit)+
 '<h3>'+T('Practice kit','Kit de treino')+'</h3><div class="wrap">'+['Orbit.csv','Orbit-MCP.zip','Orbit.mp4','Orbit.glb','Orbit-Title.jsx','Lilian-Claude.md'].map(f=>file(f)).join('')+'</div><details class="exp"><summary>'+T('Glossary','Glossário')+' · '+words.length+ic('down')+'</summary><input id="findword" style="width:100%;margin-top:16px" placeholder="'+T('Look up a term…','Busque um termo…')+'"><div id="words">'+words.map(([n,a,b])=>'<p><b>'+n+'</b> · '+T(a,b)+'</p>').join('')+'</div></details><h3>'+T('Watch, pause, make','Assista, pause e faça')+'</h3><p>'+T('Choose one skill. Stop after five minutes and repeat the move without the video. View counts are rounded snapshots from December 2026.','Escolha uma habilidade. Pare após cinco minutos e repita o movimento sem o vídeo. Visualizações aproximadas de dezembro de 2026.')+'</p>'+cards(clips)+
 '<p>'+T('For a second teacher, try Jake In Motion for effects or Grant Abbitt for 3D. Compare the community recommendations below.','Pra outra explicação, experimente Jake In Motion em efeitos ou Grant Abbitt em 3D. Confira as recomendações da comunidade.')+'</p>'+cards([['r/AfterEffects','https://www.reddit.com/r/AfterEffects/comments/1i5bfki'],['r/blenderTutorials','https://www.reddit.com/r/blenderTutorials/comments/1uiixox/blender_youtube_channels/']])+'<h3>'+T('Official guides','Guias oficiais')+'</h3>'+cards(guides)+'</div>')
 $('findword').oninput=e=>{for(let p of $('words').children)p.hidden=!p.textContent.toLowerCase().includes(e.target.value.toLowerCase())}
}
function exportBook(){
 let txt='# '+T('Lilian’s Studio · Chapter 1','Estúdio da Lilian · Capítulo 1')+'\n\n'+count()+' / '+lessons.length+'\n'
 lessons.forEach((x,i)=>{const a=data[x.id]||{}
 txt+='\n## '+num(i)+' · '+x[lang].title+(a.done?' ✓':'')+'\n\n'+(a.proof||'')+'\n\n'+(a.note||'')+'\n'+(a.booking||'')+'\n'+(a.local||[]).map(c=>'- '+c.text).join('\n')+'\n'})
 download('Lilian-'+lang+'.md',txt)
}
async function notes(finished=false){
 const key=id,slot=state,endpoint='/api/lily/feedback?lesson='+id
 modal(finished?T('Your progress','Seu progresso'):T('Notebook & feedback','Caderno e comentários'),'<div class="res"><div class="between"><b>'+num(page)+' · '+l.title+'</b><small>'+count()+' / '+lessons.length+'</small></div><div class="progressline"><div style="width:'+(count()/lessons.length*100)+'%"></div></div>'+
 (finished?'<p>'+ (count()===lessons.length?T('You finished Chapter One. Show Luke the work you’re proudest of and the experiment you want to try next.','Você terminou o capítulo um. Mostre ao Luke seu trabalho favorito e o que quer experimentar em seguida.'):'<button data-a="lesson" data-v="'+lessons.findIndex(x=>!data[x.id]?.done)+'">'+T('Continue unfinished lessons','Voltar às aulas pendentes')+ic('next')+'</button>')+'</p>':'')+
 '<h3>'+T('My notes','Minhas notas')+'</h3><p class="small">'+T('Stored in this browser only. Export before switching devices or clearing data. Keep passwords and private material out.','Salvas só neste navegador. Exporte antes de mudar de aparelho ou limpar os dados. Não inclua senhas ou informações privadas.')+'</p><textarea maxlength="5000" id="note" aria-label="'+T('My notes','Minhas notas')+'">'+esc(slot.note)+'</textarea><div class="wrap"><button id="export" class="pill dark">'+ic('download')+T('Export notebook','Exportar caderno')+'</button><button class="pill light" id="backup">'+T('Save progress','Salvar progresso')+'</button><button id="restore" class="quiet">'+T('Import progress','Importar progresso')+'</button></div><input hidden type="file" id="progressfile" accept=".json"><small id="restoremsg"></small><h3>'+T('Lesson comments','Comentários da aula')+'</h3><p id="scope" class="small"></p><div id="thread"></div><textarea maxlength="1000" id="reply" placeholder="'+T('Feedback for this lesson…','Comentário sobre esta aula…')+'"></textarea><div class="wrap"><button id="post" class="pill dark" disabled>…</button><button class="quiet" id="refresh">'+T('Refresh','Atualizar')+'</button></div><small id="feedstatus" role="status"></small></div>')
 $('note').oninput=e=>{slot.note=e.target.value;save()}
 $('export').onclick=exportBook
 $('backup').onclick=()=>download('Lilian-progress.json',JSON.stringify({chapter:1,data}), 'application/json')
 $('restore').onclick=()=>$('progressfile').click()
 $('progressfile').onchange=async e=>{
 try{let f=e.target.files[0];if(!f||f.size>1000000)throw Error()
 let r=JSON.parse(await f.text());if(r.chapter!==1||!r.data||typeof r.data!=='object')throw Error()
 if(!confirm(T('Replace lesson progress and notes with this backup?','Substituir progresso e notas por este backup?')))return
 for(let x of lessons){let n=r.data[x.id];let v={};for(let k of ['proof','note','draften','draftpt','booking'])if(typeof n?.[k]==='string')v[k]=n[k].slice(0,6000)
 if([1,2,3].includes(n?.answer))v.answer=n.answer
 if([1,2,3].includes(n?.cases))v.cases=n.cases
 if(Array.isArray(n?.rubric))v.rubric=n.rubric.slice(0,6).map(Boolean)
 if(Array.isArray(n?.daily)){v.daily=n.daily.slice(0,6).map(Boolean);v.day=String(n.day)}
 v.done=n?.done===true
 if(Array.isArray(n?.local))v.local=n.local.filter(c=>typeof c?.text==='string').slice(-100).map(c=>({text:c.text.slice(0,1000),at:Number(c.at)||Date.now()}))
 data[x.id]=v}
 save();closeModal();render()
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
