function renderVoteForm(){
 const labels=['Первый сотрудник','Второй сотрудник','Третий сотрудник'];
 hero('<h2>Кто твои люди года?</h2><p>Выбери трёх разных сотрудников. Каждый получит один голос.</p><div class="vote-fields">'+labels.map((label,i)=>`<div class="vote-field"><label for="candidate-${i}">${label}</label><input id="candidate-${i}" autocomplete="off" placeholder="Начни вводить ФИО…" aria-describedby="chosen-${i}"><div id="suggestions-${i}" class="vote-suggestions" aria-live="polite"></div><div id="chosen-${i}" class="selected" aria-live="polite"></div></div>`).join('')+'</div><p id="voteProgress" class="hint" aria-live="polite"></p><button id="vote" disabled>Отдать 3 голоса</button><p class="hint">Нужно выбрать трёх разных сотрудников. Голосовать за себя нельзя. Все три голоса отправляются вместе.</p>',state.year);
 const slots=labels.map((_,i)=>({selected:null,results:[],seq:0,input:document.getElementById('candidate-'+i),suggestions:document.getElementById('suggestions-'+i),chosen:document.getElementById('chosen-'+i)}));
 const voteButton=document.getElementById('vote');
 let submitting=false;
 function ready(){return slots.every(slot=>slot.selected)&&new Set(slots.map(slot=>slot.selected.id)).size===3;}
 function paint(){
  voteButton.disabled=submitting||!ready();
  document.getElementById('voteProgress').textContent='Выбрано: '+slots.filter(slot=>slot.selected).length+' из 3';
  slots.forEach(slot=>{
   slot.chosen.textContent=slot.selected?'✓ '+slot.selected.name+' · '+slot.selected.city:'';
   slot.suggestions.replaceChildren();
   if(slot.selected||submitting)return;
   const available=slot.results.filter(emp=>!slots.some(other=>other!==slot&&other.selected?.id===emp.id));
   for(const emp of available){
    const button=document.createElement('button');
    button.type='button';button.className='option';button.textContent=emp.name+' · '+emp.city;
    button.onclick=()=>{
     if(submitting||slots.some(other=>other!==slot&&other.selected?.id===emp.id))return;
     slot.selected=emp;slot.seq++;slot.input.value=emp.name;slot.results=[];paint();
    };
    slot.suggestions.append(button);
   }
   if(slot.input.value.trim()&&!available.length){
    const message=document.createElement('p');message.className='hint';message.textContent='Нет доступных совпадений. Уже выбранные сотрудники исключены. Попробуй изменить запрос.';
    slot.suggestions.append(message);
   }
  });
 }
 slots.forEach(slot=>{
  slot.input.oninput=act(async()=>{
   slot.selected=null;slot.results=[];const seq=++slot.seq;paint();
   const q=slot.input.value.trim();if(!q)return;
   const result=await api('search',{q});
   if(seq!==slot.seq||submitting)return;
   slot.results=result.employees;paint();
  });
 });
 bind('vote',async()=>{
  if(submitting||!ready())return;
  const candidates=slots.map(slot=>slot.selected.id);
  if(!confirm('Подтвердить голоса за трёх сотрудников?\n\n'+slots.map(slot=>slot.selected.name+' · '+slot.selected.city).join('\n')+'\n\nИзменить выбор после отправки нельзя.'))return;
  submitting=true;slots.forEach(slot=>slot.input.disabled=true);voteButton.textContent='Отправка…';paint();
  try{await api('vote',{candidates});await refresh();}
  catch(e){submitting=false;slots.forEach(slot=>slot.input.disabled=false);voteButton.textContent='Отдать 3 голоса';paint();throw e;}
 });
 paint();
}
