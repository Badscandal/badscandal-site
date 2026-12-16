'use strict';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),num=i=>String(i+1).padStart(2,'0');
const icons={
mark:'M2 12h1m2-5v10M8 3v18m3-15v12m3-15v18m3-14v10m3-8v6m2-3h.1',
book:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14',chat:'M5 18l-2 4 6-2h10a3 3 0 003-3V6a3 3 0 00-3-3H5a3 3 0 00-3 3v9q0 2 3 3M7 9h10M7 13h7',
down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',next:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',
play:'M6 4l13 8-13 8Z',x:'M5 5l14 14M19 5L5 19',check:'M4 12l5 5L20 6',
learn:'M3 4h18v13H3zM8 21h8m-4-4v4',try:'M5 2l15 10-7 1 4 7-3 2-4-8-5 5Z',quiz:'M21 11a9 9 0 11-6-8M8 11l4 4 9-11',
copy:'M9 9h12v12H9zM5 15H3V3h12v2',download:'M12 2v13m-5-5 5 5 5-5M4 15v6h16v-6',open:'M7 17L20 4M8 4h12v12',
focus:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',audio:'M3 9v6h4l5 4V5L7 9ZM16 8q4 4 0 8m3-12q7 8 0 16',menu:'M3 5h18M3 12h18M3 19h18',
spark:'M10 3Q10 12 2 13q8 1 8 9 2-8 9-9-8-1-9-10M19 1v7m-3-3h6',clock:'M12 3a9 9 0 100 18 9 9 0 100-18m0 4v5l3 2'}
const ic=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'" '+(k==='play'||k==='mark'?'style="fill:currentColor"':'')+'/></svg>'
let data={},persistent=true
try{data=JSON.parse(localStorage.getItem('bs-lily-1')||'{}')}catch{persistent=false}
const save=()=>{try{localStorage.setItem('bs-lily-1',JSON.stringify(data))}catch{persistent=false}}
const T=(en,pt)=>data.lang==='pt'?pt:en
const groups=()=>[T('AI foundations','Fundamentos da IA'),T('Tools & connections','Ferramentas e conexões'),T('Creative coding & AI','Código e criação'),T('3D & motion','3D e movimento'),T('Running HQ','Rotina do HQ')]
let page=0,tab=0,lang,l,unit,id,state,gameTimer,timer,speech=false
const url='https://badscandal.com/hq'
const go=(i,t=0)=>{closeModal();if(i<0||i>=lessons.length)return;const hash='#'+lessons[i].id+'/'+t;if(location.hash===hash)render();else location.hash=hash}
function render(){
 stop();clearInterval(gameTimer)
 let [route,view]=location.hash.slice(1).split('/')
 page=Math.max(0,lessons.findIndex(x=>x.id===(route||data.last)));tab=['0','1','2'].includes(view)?Number(view):route?0:data.tab||0
 lang=data.lang==='pt'?'pt':'en';unit=Math.min(4,Math.floor(page/4));id=lessons[page].id;l=lessons[page][lang];data.last=id;data.tab=tab;state=data[id]??={};save()
 document.documentElement.lang=T('en','pt-BR');document.title=l.title+' · '+T('Lilian’s Studio','Estúdio da Lilian')
 $('top').innerHTML='<div class="row"><button id="burger" data-a="menu" aria-label="'+T('Lessons','Aulas')+'">'+ic('menu')+'</button><button class="brand" data-a="home">'+ic('mark')+'badscandal<em>'+T('Lilian’s Studio','Estúdio da Lilian')+'</em></button></div><nav>'+[['guide','book',T('Resources','Recursos')],['notes','chat',T('Notes','Notas')]].map(([a,i,t])=>'<button aria-label="'+t+'" data-a="'+a+'">'+ic(i)+'<span>'+t+'</span></button>').join('')+'<div class="lang"><button data-a="en" aria-label="English" aria-pressed="'+(lang==='en')+'" class="'+T('on','')+'">EN</button><button data-a="pt" aria-label="Português do Brasil" aria-pressed="'+(lang==='pt')+'" class="'+T('','on')+'">PT-BR</button></div></nav>'
 $('rail').innerHTML=menu()
 const movie=movies[videoKey()],label=T('Lesson','Aula')+' '+num(page)
 $('stage').innerHTML='<div class="between crumb"><div class="row"><span>'+groups()[unit]+'</span>'+ic('right')+'<b>'+label+'</b></div><button data-a="focus" class="quiet">'+ic('focus')+(document.body.classList.contains('focus')?T('Show lessons','Ver aulas'):T('Focus mode','Modo foco'))+'</button><small class="mobile">'+count()+' / '+lessons.length+'</small></div>'+
 '<section class="hero"><img alt="" src="'+asset(unit+'.jpg')+'"><div class="copy"><div class="mini">'+T('Chapter 01','Capítulo 01')+' &nbsp; / &nbsp; '+lessons[page].min+' MIN</div><h1>'+l.title+'</h1><p>'+l.goal+'</p><button class="pill white" data-a="watch">'+ic('play')+(page===0?T('Watch intro','Ver introdução'):videoKey().startsWith('ae')?T('Watch demo','Ver exemplo'):T('Unit video','Vídeo da unidade'))+'<span>'+Math.floor(movie.seconds/60)+':'+String(movie.seconds%60).padStart(2,'0')+'</span></button></div><span class="stamp">BS &nbsp; / &nbsp; 01.'+num(page)+'</span></section>'+
 '<div class="tabs">'+[T('Learn','Aprenda'),T('Try it','Pratique'),T('Check','Teste')].map((n,i)=>'<button data-a="tab" data-v="'+i+'" class="'+(tab===i?'chosen':'')+'" aria-pressed="'+(tab===i)+'">'+ic(['learn','try','quiz'][i])+n+'</button>').join('')+'<button class="end" data-a="listen" aria-label="'+T('Listen','Ouvir')+'">'+ic('audio')+'<span>'+T('Listen','Ouvir')+'</span></button></div><div id="body"></div>'
 paintBody();window.scrollTo(0,0)
 const active=$('rail').querySelector('.active');if(active&&active.offsetTop>$('rail').clientHeight-90)$('rail').scrollTop=active.offsetTop-220
}
function count(){return lessons.filter(x=>data[x.id]?.done).length}
function menu(){
 return '<span class="mini" style="color:#74746e">'+T('Chapter 01','Capítulo 01')+'</span><h2>'+T('AI in practice','IA na prática')+'</h2><div class="between"><span class="small">'+count()+T(' of ',' de ')+lessons.length+T(' lessons',' aulas')+'</span><b class="small">'+Math.round(count()/lessons.length*100)+'%</b></div><div class="bar">'+lessons.map((x,i)=>'<i class="'+(data[x.id]?.done?'done':i===page?'now':'')+'"></i>').join('')+'</div>'+
 groups().map((g,k)=>'<details class="unit" '+(k===unit?'open':'')+'><summary><span class="mini">'+num(k)+'</span>'+g+ic('down')+'</summary>'+lessons.map((x,i)=>Math.min(4,Math.floor(i/4))!==k?'':'<button class="lesson '+(i===page?'active':'')+'" data-a="lesson" data-v="'+i+'" '+(i===page?'aria-current="page"':'')+'><i class="bubble '+(data[x.id]?.done?'checked':'')+'">'+(data[x.id]?.done?ic('check'):'')+'</i><span>'+x[lang].title+'</span><small>'+x.min+'m</small></button>').join('')+'</details>').join('')+
 '<button class="coach" data-a="coach">'+ic('spark')+'<span>'+T('Study with Claude','Estude com o Claude')+'<small>'+T('Get your AI guide','Baixe seu guia de IA')+'</small></span>'+ic('download')+'</button>'
}
function paintBody(){
 const box=$('body'),next=(s,v)=>'<div class="go"><button class="quiet" data-a="'+(tab?'tab':'coach')+'" data-v="'+(tab-1)+'">'+ic(tab?'back':'spark')+(tab?T('Back','Voltar'):T('Get my Claude guide','Baixar guia pro Claude'))+'</button><button class="pill dark" data-a="tab" data-v="'+v+'">'+s+ic('next')+'</button></div>'
 let learn=l.steps.map((x,i)=>{const [a,b]=x.split('|');return '<div class="flow"><span class="n">'+(i+1)+'</span><div><h3>'+a+'</h3><p>'+b+'</p></div></div>'}).join('')
 if(!tab)box.innerHTML='<section class="panel">'+learn+'</section>'+extras()+next(T('Try it yourself','Hora de praticar'),1)
 if(tab===1){
 box.innerHTML='<div id="lab"></div><section class="panel"><div class="between"><h2>'+T('Try this prompt','Experimente este pedido')+'</h2>'+ic('spark')+'</div><p>'+T('Make one change before you send it.','Mude um detalhe antes de enviar.')+'</p><textarea id="prompt" rows="5" aria-label="Prompt">'+esc(state['draft'+lang]??l.prompt)+'</textarea><div class="wrap"><button data-a="copy" class="pill dark">'+ic('copy')+T('Copy prompt','Copiar pedido')+'</button>'+ext('https://claude.ai/new','Claude')+ext('https://chatgpt.com/','ChatGPT')+'<button class="quiet" data-a="original">'+T('Original','Original')+'</button></div></section>'+next(T('Test yourself','Faça o teste'),2)
 $('prompt').oninput=e=>{state['draft'+lang]=e.target.value;save()};lab();evidenceLab()
 }
 if(tab===2){
 const q=l.quiz,order=[[2,1,3],[3,2,1],[1,3,2],[3,1,2],[1,2,3]][page%5]
 box.innerHTML='<section class="panel"><p class="mini">'+T('Quick check','Teste rápido')+'</p><h2 style="margin-top:10px">'+q[0]+'</h2><div class="choices">'+order.map((v,i)=>'<button class="option '+(state.answer===v?(v===1?'pass':'bad'):'')+'" data-a="answer" data-v="'+v+'"><span class="n">'+String.fromCharCode(65+i)+'</span>'+q[v]+'</button>').join('')+'</div><div role="status">'+(state.answer?'<b>'+(state.answer===1?T('Exactly. ','Isso! '):T('Try again. ','Tente de novo. '))+'</b>'+q[4]:'')+'</div></section>'+
 '<section class="panel"><h3>'+T('Show your work','Mostre o que fez')+'</h3><p>'+l.proof+'</p><textarea id="proof" maxlength="4000" placeholder="'+T('My evidence or practice filename…','Minha evidência ou nome do arquivo de treino…')+'">'+esc(state.proof)+'</textarea><small id="status">'+statusText()+'</small><div class="go"><button data-a="tab" data-v="1" class="quiet">'+ic('back')+T('Practice','Praticar')+'</button><button data-a="done" class="pill dark" id="done" '+(ready()?'':'disabled')+'>'+(state.done?T('Continue','Continuar'):T('Complete lesson','Concluir aula'))+ic('check')+'</button></div></section>'
 $('proof').oninput=e=>{state.proof=e.target.value;save();$('done').disabled=!ready();$('status').textContent=statusText()}
 }

}
function ready(){return (id!=='final'||state.rubric?.filter(Boolean).length===6)&&state.answer===1&&state.proof?.trim().length>=12&&(id!=='repair'||state.cases===3)}
function statusText(){return !persistent?T('Browser storage unavailable. Export before closing.','Sem armazenamento. Exporte antes de fechar.'):state.answer!==1?T('Choose the correct answer to finish.','Escolha a resposta certa pra terminar.'):id==='repair'&&state.cases!==3?T('Finish the three practice cases first.','Resolva os três casos de treino primeiro.'):id==='final'&&state.rubric?.filter(Boolean).length!==6?T('Demonstrate the six items in Try it first.','Demonstre os seis itens em Pratique primeiro.'):!ready()?T('Add a short piece of evidence (12 characters minimum).','Inclua uma evidência curta (mínimo de 12 caracteres).'):T('Saved here. The practical work is self-reported.','Salvo aqui. A parte prática é uma autoavaliação.')}
function ext(h,t,c='pill light'){return '<a rel="noopener noreferrer" target="_blank" class="'+c+'" href="'+h+'">'+t+ic('open')+'</a>'}
function asset(f){return window.packed?.[f]||'media/'+f}
function file(f,n=f){return '<a class="pill light" href="'+asset(f)+'" download="'+f+'">'+ic('download')+n+'</a>'}
function modal(title,content){
 const m=$('modal');stop();m.innerHTML='<div class="between modalhead"><h2 id="modalname">'+title+'</h2><button class="iconbtn" data-a="close" aria-label="'+T('Close','Fechar')+'">'+ic('x')+'</button></div><div class="inside">'+content+'</div>'
 m.setAttribute('aria-labelledby','modalname');if(!m.open)m.showModal();m.scrollTop=0
}
function closeModal(){if($('modal').open)$('modal').close();$('modal').innerHTML=''}
$('modal').addEventListener('close',()=>{if(!$('modal').open)$('modal').innerHTML=''})
$('modal').onclick=e=>{if(e.target===$('modal')&&e.clientX<$('modal').getBoundingClientRect().left)closeModal()}
function toast(s){clearTimeout(timer);$('toast').textContent=s;$('toast').className='show';timer=setTimeout(()=>$('toast').className='',3000)}
function stop(){let was=speech;speech=false;if(was&&window.speechSynthesis)window.speechSynthesis.cancel();const b=document.querySelector('[data-a=listen] span');if(b)b.textContent=T('Listen','Ouvir')}
function listen(){
 if(speech)return stop()
 if(!window.speechSynthesis)return toast(T('Speech unavailable. Use the unit video.','Áudio indisponível. Use o vídeo da unidade.'))
 let u=new SpeechSynthesisUtterance($('body').innerText);u.lang=T('en-US','pt-BR');u.rate=.95;u.onend=()=>{if(speech===u)stop()};u.onerror=()=>{if(speech===u){stop();toast(T('Check your device voices.','Confira as vozes do aparelho.'))}}
 speech=u;document.querySelector('[data-a=listen] span').textContent=T('Stop','Parar');speechSynthesis.speak(u)
}
function download(name,content,type='text/markdown'){
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function copy(txt,btn){
 try{await navigator.clipboard.writeText(txt);btn.textContent=T('Copied ✓','Copiado ✓')}catch{const area=$('prompt')||$('coachtext');area?.select();if(area)document.execCommand('copy');btn.textContent=T('Selected · ⌘C','Selecionado · ⌘C')}
}
function coach(){
 const msg=T('I’m on lesson ','Estou na aula ')+num(page)+' — '+l.title+'. '+T('Coach me in English.','Me oriente em português do Brasil.')+' '+l.prompt
 modal(T('Study with Claude','Estude com o Claude'),'<div class="res"><h3>'+T('1. Give Claude the guide','1. Entregue o guia ao Claude')+'</h3><p>'+T('Download this Markdown file. It’s plain text. Attach it to a new Claude chat using the + button, or add it to your project knowledge. It contains the lessons and teaching instructions, with no private notes or credentials.','Baixe o arquivo Markdown. É um texto simples. Anexe com o botão + em uma conversa nova do Claude ou adicione aos arquivos do projeto. Ele contém as aulas e orientações, sem notas privadas nem credenciais.')+'</p><div class="wrap">'+file('Lilian-Claude.md')+ext('https://claude.ai/new',T('Open Claude','Abrir Claude'))+'</div><h3>'+T('2. Start this lesson','2. Comece esta aula')+'</h3><textarea id="coachtext" readonly>'+esc(msg)+'</textarea><button data-a="copycoach" class="pill dark">'+ic('copy')+T('Copy introduction','Copiar início')+'</button></div>')
}
function videoKey(){return (['after','jsx'].includes(id)?'ae':unit)+lang}
function watch(){
 let m=movies[videoKey()]
 modal(m.name,'<video playsinline controls autoplay src="'+asset(videoKey()+'.mp4')+'"></video><div class="res"><h3>'+T('Transcript','Transcrição')+'</h3>'+m.captions.map(v=>'<p>'+v+'</p>').join('')+'</div>')
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-a]');if(!b)return
 const a=b.dataset.a,v=Number(b.dataset.v)
 if(a==='close')closeModal()
 if(a==='home')go(0)
 if(a==='menu')modal(T('Lessons','Aulas'),'<div class="drawer">'+menu()+'</div>')
 if(a==='lesson')go(v)
 if(a==='tab')go(page,v)
 if(a==='focus'){document.body.classList.toggle('focus');render()}
 if(a==='en'||a==='pt'){data.lang=a;render()}
 if(a==='watch')watch()
 if(a==='guide')guide()
 if(a==='listen')listen()
 if(a==='coach')coach()
 if(a==='notes')notes()
 if(a==='copy')copy($('prompt').value,b)
 if(a==='copycoach')copy($('coachtext').value,b)
 if(a==='original'){$('prompt').value=l.prompt;delete state['draft'+lang];save()}
 if(a==='answer'){state.answer=v;save();paintBody()}
 if(a==='done'&&ready()){
 state.done=true;save();const n=lessons.findIndex(x=>!data[x.id]?.done)
 if(n===-1||page===lessons.length-1){$('rail').innerHTML=menu();notes(true)}
 else {go(page+1);toast(T('Lesson complete.','Aula concluída.')+' '+count()+' / '+lessons.length)}
 }
})
window.addEventListener('hashchange',()=>{closeModal();render()})
render()
