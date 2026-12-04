const $ = s => document.querySelector(s);
const resultsEl = $('#results');
const favs = new Set(JSON.parse(localStorage.getItem('leadRadarFavs') || '[]'));
let lastResults = [];

function saveFavs(){ localStorage.setItem('leadRadarFavs', JSON.stringify([...favs])); $('#favCount').textContent=favs.size; }
saveFavs();

function escapeHtml(s=''){return String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#039;','"':'&quot;'}[c]));}
function fmtDate(v){ if(!v) return '—'; try{return new Date(v).toLocaleString('ru-RU');}catch{return v;} }

async function health(){
  try{
    const r=await fetch('/api/health'); const d=await r.json();
    const parts=[];
    parts.push(d.serperConfigured?'SEARCH ONLINE':'SERPER KEY MISSING');
    parts.push(d.autoScanEnabled?`AUTO ${d.autoScanMinutes} MIN`:'AUTO OFF');
    parts.push(d.emailConfigured?'GMAIL READY':'GMAIL SETUP NEEDED');
    parts.push(d.telegramConfigured?(d.telegramChatReady?'TELEGRAM READY':'TELEGRAM /START NEEDED'):'TELEGRAM TOKEN MISSING');
    $('#status').textContent='● '+parts.join(' / ');
    $('#status').style.color=d.serperConfigured?'var(--accent)':'var(--hot)';
  }catch{$('#status').textContent='● SERVER OFFLINE';}
}

async function automationStatus(){
  try{
    const r=await fetch('/api/automation/status'); const d=await r.json();
    $('#autoMinutes').textContent=d.intervalMinutes;
    $('#nextScan').textContent=fmtDate(d.nextAutoScanAt);
    $('#emailStatus').textContent=d.emailConfigured?'READY':'SETUP REQUIRED';
    $('#emailStatus').className=d.emailConfigured?'ok':'warn';
    $('#telegramStatus').textContent=d.telegramConfigured?(d.telegramChatId?'READY':'PRESS /START'):'TOKEN MISSING';
    $('#telegramStatus').className=d.telegramConfigured&&d.telegramChatId?'ok':'warn';
    $('#sentCount').textContent=d.state?.sentEmailLeadCount||0;
    $('#telegramSentCount').textContent=d.state?.sentTelegramLeadCount||0;
    const lr=d.state?.lastAutoResult;
    $('#lastScan').textContent=lr?`${lr.newLeads} new / ${lr.telegramSent||0} TG / ${lr.emailed||0} mail`:'—';
    $('#autoStatus').textContent=d.running
      ? 'Сканирование уже идёт…'
      : d.state?.lastError
        ? `Последняя ошибка: ${d.state.lastError}`
        : d.telegramConfigured && d.telegramChatId
          ? 'Автопилот активен. Новые горячие лиды будут сразу уходить в Telegram и, если настроен Gmail, также на почту.'
          : d.telegramConfigured
            ? 'Telegram-токен найден. Открой your configured Telegram bot, нажми /start и затем TEST TELEGRAM.'
            : 'Автопилот активен, но Telegram не настроен.';
  }catch(e){ $('#autoStatus').textContent='Не удалось получить статус автосканера.'; }
}

health();
automationStatus();
setInterval(automationStatus, 30000);

function sourceValues(){ return [...document.querySelectorAll('#sources input:checked')].map(x=>x.value); }
function render(list){
  lastResults=list;
  $('#resultCount').textContent=list.length;
  $('#hotCount').textContent=list.filter(x=>x.score>=55).length;
  if(!list.length){resultsEl.innerHTML='<div class="empty">Ничего подходящего не найдено. Уменьши score или поставь «Без фильтра» по свежести.</div>';return;}
  resultsEl.innerHTML=list.map(r=>`
    <article class="card">
      <div class="score ${r.score>=55?'hot':''}">${r.score}<small>LEAD SCORE</small></div>
      <div>
        <h3>${escapeHtml(r.title)}</h3>
        <p>${escapeHtml(r.snippet||'Сниппет отсутствует')}</p>
        <div class="meta"><span class="tag">${escapeHtml(r.sourceLabel)}</span><span class="tag">⚡ ${escapeHtml(r.freshnessLabel||r.date||'FRESH')}</span><span class="tag">${escapeHtml(r.languagePriority||'')}</span><span class="tag">${escapeHtml(r.projectType||'')}</span><span class="tag">PUBLIC WEB</span></div>
      </div>
      <div class="card-actions">
        <button class="fav ${favs.has(r.url)?'on':''}" data-url="${encodeURIComponent(r.url)}" title="Сохранить">★</button>
        <a href="${r.url}" target="_blank" rel="noopener noreferrer" title="Открыть">↗</a>
      </div>
    </article>`).join('');

  document.querySelectorAll('.fav').forEach(btn=>btn.onclick=()=>{
    const url=decodeURIComponent(btn.dataset.url);
    favs.has(url)?favs.delete(url):favs.add(url); btn.classList.toggle('on',favs.has(url)); saveFavs();
  });
}

async function scan(){
  const btn=$('#searchBtn'); btn.disabled=true; btn.innerHTML='SCANNING…';
  $('#message').textContent='Ищу публикации из выбранного свежего окна. Қазақша и разовые проекты получают повышенный приоритет…';
  resultsEl.innerHTML='<div class="empty">Поиск…</div>';
  try{
    const r=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      query:$('#query').value,
      sources:sourceValues(),
      lang:$('#lang').value,
      freshness:$('#freshness').value,
      minScore:Number($('#minScore').value)
    })});
    const d=await r.json();
    if(!r.ok) throw new Error(d.error||'Ошибка поиска');
    render(d.results||[]);
    const tg=d.telegramDelivery;
    const tgText=tg?(tg.error?` Telegram: не отправлено (${tg.error}).`:` Telegram: отправлено ${tg.sent||0} новых лидов 55+.`):'';
    $('#message').textContent=`Готово. ${d.count} уникальных результатов. Сортировка — по вероятности заказа.${tgText}`;
  }catch(e){resultsEl.innerHTML=`<div class="empty">${escapeHtml(e.message)}</div>`;$('#message').textContent='Поиск завершился ошибкой.';}
  finally{btn.disabled=false;btn.innerHTML='SCAN NOW <b>↗</b>';}
}

$('#searchBtn').onclick=scan;
$('#presetBtn').onclick=()=>{$('#query').value='("ищу AI креатора" OR "нужно AI видео" OR "ии видео" OR "нейросети видео" OR "AI video creator" OR "монтаж reels" OR "AI видео керек")';$('#minScore').value='15';};
$('#sitePresetBtn').onclick=()=>{$('#query').value='("нужен сайт" OR "нужен лендинг" OR "ищу веб дизайнера" OR "кто сделает сайт" OR "сайт керек" OR "дизайнер керек" OR "әзірлеуші керек")';$('#minScore').value='15';};

$('#autoRunBtn').onclick=async()=>{
  const btn=$('#autoRunBtn'); btn.disabled=true; btn.textContent='SCANNING…';
  try{
    const r=await fetch('/api/automation/run',{method:'POST'}); const d=await r.json();
    if(!r.ok) throw new Error(d.error||'Ошибка автосканирования');
    $('#autoStatus').textContent=`Готово: найдено ${d.found}, новых ${d.newLeads}, Telegram ${d.telegramSent||0}, Gmail ${d.emailed||0}.`;
  }catch(e){$('#autoStatus').textContent=e.message;}
  finally{btn.disabled=false;btn.textContent='RUN AUTO SCAN';automationStatus();}
};

$('#testEmailBtn').onclick=async()=>{
  const btn=$('#testEmailBtn'); btn.disabled=true; btn.textContent='SENDING…';
  try{
    const r=await fetch('/api/email/test',{method:'POST'}); const d=await r.json();
    if(!r.ok) throw new Error(d.error||'Ошибка Gmail');
    $('#autoStatus').textContent=`Тестовое письмо отправлено: ${d.recipient}`;
  }catch(e){$('#autoStatus').textContent=e.message;}
  finally{btn.disabled=false;btn.textContent='TEST GMAIL';automationStatus();}
};


const testTelegramBtn = $('#testTelegramBtn');
if (testTelegramBtn) testTelegramBtn.onclick=async()=>{
  const btn=testTelegramBtn; btn.disabled=true; btn.textContent='SENDING…';
  try{
    const r=await fetch('/api/telegram/test',{method:'POST'}); const d=await r.json();
    if(!r.ok) throw new Error(d.error||'Ошибка Telegram');
    $('#autoStatus').textContent='Тестовое сообщение отправлено в Telegram. Chat ID сохранён автоматически.';
  }catch(e){$('#autoStatus').textContent=e.message;}
  finally{btn.disabled=false;btn.textContent='TEST TELEGRAM';automationStatus();health();}
};
