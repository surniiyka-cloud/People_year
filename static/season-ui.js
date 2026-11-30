// Only aggregate turnout is public. Names, codes and individual choices stay private.
function rankingSection(){
 const total=data.ranking.reduce((sum,entry)=>sum+Number(entry.votes),0);
 return `<h2>${data.status==='closed'?'Итоговый':'Текущий'} рейтинг</h2><p>Сезон ${year} · Всего голосов: ${total}</p><p class="hint">Доступно только организаторам. Обновляется каждые 30 секунд. Для обновления сразу нажмите «Обновить».</p>${data.ranking.map((entry,i)=>`<div class="result"><div>${i+1}. ${esc(entry.name)}<small>${esc(entry.city)}</small></div><b>Голосов: ${entry.votes}</b></div>`).join('')||'<p>В этом сезоне пока нет голосов.</p>'}<button id="export">Скачать рейтинг · Excel</button>`;
}
function turnoutCards(summary){
 if(!summary)return '<p class="hint">Статистика временно недоступна</p>';
 return [['Допущены',summary.eligible],['Проголосовали',summary.voted],['Ожидаются',summary.pending],['Явка',summary.turnout+'%']]
  .map(([label,value])=>`<div class="turnout-card"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');
}
function seasonControls(){
 return `<div class="season-controls"><div><span class="eyebrow">УПРАВЛЕНИЕ СЕЗОНОМ</span><h3>Новый старт для ${year}</h3><p>Обнулите счётчики голосования выбранного сезона.</p></div><div class="season-control-actions"><button id="resetCounters">Обнулить счётчики</button><button class="ghost" id="revokeSeasonCodes">Обнулить коды</button><button class="restart-button" id="restartSeason">Начать сезон заново</button></div><p class="hint">Обнуление счётчиков и перезапуск очищают голоса и коды только сезона ${year} и переводят его в подготовку. Резервный снимок сохраняется автоматически. Справочник сотрудников и другие сезоны сохраняются. Обнуление кодов отдельно сохраняет голоса.</p></div>`;
}
async function restartSelectedSeason(){
 const chosenYear=year;
 if(!confirm('Обнулить счётчики сезона '+chosenYear+'?\n\nВсе голоса и коды этого сезона будут очищены, сессии участников завершатся. Сезон вернётся в подготовку. Сервер сохранит резервный снимок. Сотрудники и другие сезоны сохранятся.'))return;
 const buttons=['resetCounters','restartSeason','revokeSeasonCodes'].map(id=>document.getElementById(id)).filter(Boolean);
 buttons.forEach(button=>button.disabled=true);
 try{
  await api('restart-season',{year:chosenYear,confirm:'ПЕРЕЗАПУСК '+chosenYear});
  await refresh();
  alert('Сезон '+chosenYear+' обнулён. Счётчики обновлены. Выпустите новые коды и откройте голосование.');
 }finally{buttons.forEach(button=>{if(button.isConnected)button.disabled=false;});}
}
function bindSeasonControls(){
 bind('resetCounters',restartSelectedSeason);
 bind('restartSeason',restartSelectedSeason);
 bind('revokeSeasonCodes',async()=>{
  const chosenYear=year;
  if(prompt('Аннулировать все коды сезона '+chosenYear+'? Голоса сохранятся. Для подтверждения введите год.')!==String(chosenYear))return;
  const result=await api('reset-codes',{year:chosenYear,confirm:String(chosenYear)});
  await dashboard();alert('Коды аннулированы: '+result.revoked+'. Учтённые голоса сохранены.');
 });
}
