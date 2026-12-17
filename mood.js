(() => {
  if (window.SPARK_APP?.isPreview) return;
  const key = 'spark.moods.v1:' + location.pathname.replace(/index\.html$/, '');
  const groups = ['高昂','平穩','低沉','緊繃'];
  const names = '開心 興奮 期待 滿足 感動 平靜 放鬆 安心 悠閒 舒服 難過 疲憊 孤單 失落 委屈 生氣 焦慮 煩躁 緊張 壓力'.split(' ');
  const colors = ['#ffda51','#afe08b','#91cffb','#ff9180'];
  const eyes = ['M12 22q3-7 6 0m12 0q3-7 6 0','M15 18v5m18-5v5','M12 20q3 5 6 0m12 0q3 5 6 0','M12 22l6-1m12 0 6 1','M12 18l6 4-6 2m24-6-6 4 6 2'];
  function face(i) {
    const g = Math.floor(i/5), n=i%5;
    const mouth = g<2 ? ['M19 27q5 7 10 0','M19 27h10q-5 12-10 0Z','M20 28q2 4 4 0 2 4 4 0','M21 28q3 3 6 0','M21 29q3 5 6 0'][n] :
      ['M19 31q5-6 10 0','M20 29h8','M21 30q3-6 6 0Z','M19 30l3-2 4 2 3-2','M20 31q4-4 8 0'][n];
    return `<svg class="m-face m-kind-${g}" style="--lag:-${i*.19}s" aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="#21263b" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path fill="${colors[g]}" d="M2 28C2 16 11 2 24 2S46 17 46 29C46 41 35 45 24 45S2 41 2 28Z"/>
    <path stroke="white" opacity=".7" d="M12 13q2-3 6-4"/>
    <path stroke="#eb6462" opacity=".6" stroke-width="4" d="M10 28h3m22 0h3"/>
    <g class="m-expression"><path class="m-eyes" d="${eyes[(n+[0,2,1,4][g])%5]}"/><path d="${mouth}"/></g>
    <g class="m-wow" fill="#21263b"><circle cx="15" cy="21" r="2"/><circle cx="33" cy="21" r="2"/><ellipse cx="24" cy="29" rx="2" ry="3"/></g>
    ${g===3?'<path d="M12 14l6 3m12 0 6-3"/>':g===2||i===4?'<path stroke="white" stroke-width="3" d="M15 26v5"/>':''}</svg>`;
  }
  const launch=document.createElement('button');
  launch.className='mood-launch';
  launch.innerHTML='<span>'+[10,0,5,15].map(face).join('')+'</span><strong>心情小宇宙</strong><span>今天感覺如何？</span><b>＋ 記心情</b>';
  document.querySelector('#sections').before(launch);
  const box=document.createElement('dialog');
  box.id='mood';
  box.setAttribute('aria-labelledby','m-title');
  box.innerHTML=`
    <header><h2 id="m-title">心情小宇宙</h2><button id="m-close" aria-label="關閉">×</button></header>
    <div class="m-body">
    <form id="m-form">
    <label>紀錄日期 <input type="date" id="m-date" required></label>
    <h3 id="m-question">現在感覺如何？</h3>
    ${groups.map((g,j)=>`<div class="m-row"><strong>${g}</strong>${names.slice(j*5,j*5+5).map((name,k)=>`<button type="button" data-face="${j*5+k}">${face(j*5+k)}${name}</button>`).join('')}</div>`).join('')}
    <details id="m-reasons"><summary>什麼影響了你？<span id="m-picked"></span></summary>
    <div id="m-tags"></div>
    <div class="m-line"><input id="m-custom" maxlength="16" autocomplete="off" placeholder="自訂原因" aria-label="自訂原因"><button id="m-add" type="button">加入</button></div>
    <small role="status" id="m-limit">每筆最多選 6 個，儲存後可再次選用。</small></details>
    <input id="m-note" maxlength="240" placeholder="想留一句話嗎？（選填）" aria-label="心情備註" autocomplete="off">
    <select id="m-activity" aria-label="連結活動矩陣"></select><div class="m-line"><button type="button" id="m-delete">刪除</button><button type="button" id="m-reset">取消</button><button id="m-save" disabled>收進收藏罐</button></div>
    </form>
    <p id="m-status" role="status"></p>
    <div class="m-line"><h3>心情收藏罐</h3><button id="m-week">近 7 天</button><button id="m-month">整月</button><button id="m-calendar">月曆</button></div>
    <div class="m-line"><button id="m-prev" aria-label="上一期">‹</button><strong id="m-range"></strong><button id="m-next" aria-label="下一期">›</button></div>
    <div id="m-days" hidden></div><button id="m-addday" hidden>補記這天的心情</button><div id="m-glass"><div id="m-jar" aria-label="拖動表情，或點選查看紀錄"></div></div>
    <p id="m-summary"></p>
    <details id="m-log"><summary>查看或編輯紀錄</summary><div></div></details>
    <details><summary>儲存與私人同步</summary>
    <p>預設只存在此瀏覽器，清除網站資料會遺失。同步會將所有紀錄與備註傳到你設定的試算表，試算表共用者也能閱讀。</p>
    <p>啟用後，這個瀏覽器會以明文記住心情密碼並自動同步。請只在私人裝置使用。</p>
    <input id="m-pass" name="moodPassword" type="password" autocomplete="off" aria-label="心情同步密碼" placeholder="心情同步密碼（至少 16 字元）">
    <button id="m-sync" type="button">啟用自動同步</button>
    <button id="m-forget" type="button" hidden>停止同步並忘記密碼</button></details>
    <p id="m-result" role="status"></p>
    </div>`;
  document.body.append(box);
  const $=id=>box.querySelector('#m-'+id);
  const day=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const today=()=>day(new Date());
  const shift=(s,n)=>{const d=new Date(s+'T12:00'); d.setDate(d.getDate()+n);return day(d)};
  let choice,editing,weekly=false,anchor,stop=()=>{};
  function read(){
    const rows=JSON.parse(localStorage.getItem(key)||'[]');
    if(!Array.isArray(rows)) throw Error();
    return rows;
  }
  function merge(rows){
    const map=new Map(read().map(r=>[r.id,r]));
    for(const r of rows) if(!map.has(r.id)||map.get(r.id).updated<r.updated) map.set(r.id,r);
    localStorage.setItem(key,JSON.stringify([...map.values()]));
  }
  function choose(i){
    choice=i;
    box.querySelectorAll('[data-face]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.face)===i));
    $('save').disabled=i==null;
    $('save').textContent=(editing?'儲存修改':i==null?'收進收藏罐':'收進收藏罐 · '+names[i]);
  }
  const reasons = {
    生活:['睡眠','美食','天氣','健康'],人際:['家人','朋友','感情','社交'],
    成長:['工作','學習','創作','成就'],放鬆:['旅行','追劇','運動','獨處']
  };
  let picked=new Set(),calendar=false,selectedDay='';
  function paintTags(){
    const known=new Set(Object.values(reasons).flat());
    const custom=new Set(picked);
    try{for(const row of read())for(const tag of row.tags||[])custom.add(tag)}catch{}
    $('tags').replaceChildren();
    for(const [label,tags] of Object.entries({...reasons,自訂:[...custom].filter(t=>!known.has(t))})){
      if(!tags.length)continue;
      const line=document.createElement('div'),title=document.createElement('strong');
      title.textContent=label;line.append(title);
      for(const tag of tags){
        const b=document.createElement('button');
        b.type='button';b.textContent=tag;
        b.onclick=()=>{
          if(picked.has(tag))picked.delete(tag);
          else if(picked.size<6)picked.add(tag);
          else return warn();
          refreshTags();
        };
        line.append(b);
      }
      $('tags').append(line);
    }
    refreshTags();
  }
  function warn(){$('limit').textContent='已選 6 個，請先取消一個再加入。'}
  function refreshTags(){
    $('limit').textContent='每筆最多選 6 個，儲存後可再次選用。';
    $('picked').textContent=[...picked].join('、');
    $('tags').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',picked.has(b.textContent)));
  }
  $('add').onclick=()=>{
    const tag=$('custom').value.trim().slice(0,16);
    if(!tag)return;
    if(picked.size>=6&&!picked.has(tag))return warn();
    picked.add(tag);$('custom').value='';paintTags();$('custom').focus();
  };
  $('custom').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('add').click()}};
  function reset(r){
    picked=new Set(r?.tags||[]);$('custom').value='';$('reasons').open=false;paintTags();
    editing=r;
    $('date').max=today();
    $('date').value=r?.date||selectedDay||today();
    $('note').value=r?.note||'';
    const activities=window.SPARK_APP.getContent().activityMatrix?.activities||[];
    const select=$('activity');
    select.replaceChildren(new Option('連結活動矩陣（選填）',''));
    for(const a of activities)select.add(new Option(a.name,a.name));
    if(r?.activity&&!activities.some(a=>a.name===r.activity))select.add(new Option(r.activity,r.activity));
    select.value=r?.activity||'';
    $('delete').hidden=$('reset').hidden=!r;
    $('question').textContent=r?'編輯 '+r.time+' 的心情':'現在感覺如何？';
    choose(r?.face);
  }
  function edit(r){
    reset(r);
    box.scrollTop=0;
    box.querySelector('[data-face="'+r.face+'"]').focus({preventScroll:true});
    $('status').textContent='';
  }
  function save(remove){
    const now=new Date(),date=$('date').value;
    const id=editing?.id||crypto.randomUUID();
    const row={id,updated:Date.now()};
    if(remove) row.deleted=true;
    else Object.assign(row,{date,time:editing?.time||now.toTimeString().slice(0,5),face:choice,tags:[...picked],activity:$('activity').value,note:$('note').value.trim()});
    try{merge([row])}catch{ $('status').textContent='儲存失敗，請確認瀏覽器允許本機儲存且空間足夠。';return }
    selectedDay=calendar?date:'';
    anchor=weekly?today():date; if(weekly&&date<shift(today(),-6))anchor=shift(today(),-7*Math.floor((Date.parse(today())-Date.parse(date))/604800000));
    reset();
    $('status').textContent=remove?'已刪除':'已收進收藏罐，儲存於本機。';
    autoSync();
    render();
    if(!remove)$(calendar?'days':'jar').scrollIntoView({block:'nearest'});
  }
  box.querySelectorAll('[data-face]').forEach(b=>b.onclick=()=>choose(Number(b.dataset.face)));
  $('form').onsubmit=e=>{e.preventDefault();if(choice!=null)save(false)};
  $('delete').onclick=()=>{if(confirm('刪除這筆心情和備註？'))save(true)};
  $('reset').onclick=()=>reset();
  $('close').onclick=()=>box.close();
  box.onclose=()=>{stop();$('pass').value='';$('note').value='';$('log').querySelector('div').replaceChildren()};
  function openMood(date,week=false,project=""){
    calendar=false;selectedDay='';$('log').open=false;anchor=date||today();weekly=week;reset();$('date').value=anchor;$('status').textContent='';$('result').textContent='';
    if(project){$("activity").add(new Option(project,project));$("activity").value=project;} box.showModal();box.scrollTop=0;render();
    autoSync();
    if(week)$('week').scrollIntoView({block:'center'});
  };
  launch.onclick=()=>openMood();
  window.SPARK_MOOD={open:openMood};
  box.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation()});
  function page(n){
    if(weekly) return shift(anchor,n*7);
    const d=new Date(anchor.slice(0,7)+'-01T12:00');d.setMonth(d.getMonth()+n);return day(d);
  }
  function hasDraft(){return editing||choice!=null||$('note').value||picked.size||$('custom').value}
  function clearDay(){
    if(selectedDay&&!hasDraft())$('date').value=today();
    selectedDay='';
  }
  $('prev').onclick=()=>{clearDay();anchor=page(-1);render()};
  $('next').onclick=()=>{clearDay();anchor=page(1);render()};
  $('week').onclick=()=>{clearDay();calendar=false;weekly=true;anchor=today();render()};
  $('month').onclick=()=>{clearDay();weekly=false;calendar=false;render()};
  $('calendar').onclick=()=>{clearDay();weekly=false;calendar=true;render()};
  $('addday').onclick=()=>{
    if(hasDraft()){
      if(!confirm('放棄尚未儲存的內容，改為新增這一天的心情？'))return;
    }
    reset();box.scrollTop=0;box.querySelector('[data-face]').focus({preventScroll:true});
  };
  function drawMonth(month,entries){
    const grid=$('days');
    grid.replaceChildren();
    for(const name of '一二三四五六日'){
      const heading=document.createElement('span');heading.textContent=name;grid.append(heading);
    }
    const first=month+'-01';
    for(let date=first;date.startsWith(month);date=shift(date,1)){
      const dayKey=date,b=document.createElement('button');
      if(date===first)b.style.gridColumnStart=1+(new Date(date+'T12:00').getDay()+6)%7;
      const items=entries.filter(r=>r.date===date).sort((a,b)=>b.time.localeCompare(a.time));
      b.textContent=Number(date.slice(-2));
      b.disabled=date>today();
      if(date===today())b.setAttribute('aria-current','date');
      b.setAttribute('aria-pressed',date===selectedDay);
      b.setAttribute('aria-label',date+'，'+items.length+' 筆'+(items.length?'，最近一次'+names[items[0].face]:''));
      if(items.length)b.insertAdjacentHTML('beforeend',face(items[0].face));
      b.onclick=()=>{
        selectedDay=selectedDay===dayKey?'':dayKey;
        if(!hasDraft())$('date').value=selectedDay||today();
        $('log').open=!!selectedDay;render();
        $('days').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
        if(selectedDay)$('log').querySelector('summary').scrollIntoView({block:'nearest'});
        else $('calendar').focus({preventScroll:true});
      };
      grid.append(b);
    }
  }
  function render(){
    stop();
    let rows;
    try{rows=read()}catch{$('status').textContent='無法讀取本機紀錄。';return}
    const start=shift(anchor,-6),month=anchor.slice(0,7);
    let entries=rows.filter(r=>!r.deleted&&(weekly?r.date>=start&&r.date<=anchor:r.date.startsWith(month)))
      .sort((a,b)=>b.updated-a.updated);
    $('week').setAttribute('aria-pressed',weekly);
    $('month').setAttribute('aria-pressed',!weekly&&!calendar);
    $('calendar').setAttribute('aria-pressed',calendar);
    $('addday').hidden=!selectedDay;
    $('addday').textContent='＋ 記下 '+selectedDay+' 的心情';
    $('days').hidden=!calendar;$('glass').hidden=calendar;
    if(calendar)drawMonth(month,entries);
    if(selectedDay)entries=entries.filter(r=>r.date===selectedDay);
    $('log').querySelector('summary').textContent=selectedDay?selectedDay+' · '+entries.length+' 筆紀錄':'查看或編輯紀錄';
    $('next').disabled=page(1)>today();
    $('range').textContent=(weekly?start.slice(5)+' 至 '+anchor:selectedDay||month)+' · '+entries.length+' 筆';
    $('summary').textContent=entries.length?groups.map((g,i)=>g+' '+entries.filter(r=>Math.floor(r.face/5)===i).length).join('　'):'';
    const list=$('log').querySelector('div');
    list.replaceChildren();
    for(const r of entries){
      const b=document.createElement('button');
      b.innerHTML=face(r.face);
      b.append(r.date+' '+r.time+'　'+names[r.face]+'　'+[r.activity,...(r.tags||[])].filter(Boolean).join('、')+'　'+r.note);
      b.onclick=()=>edit(r);list.append(b);
    }
    $('jar').textContent=entries.length?'':'記下第一個心情，讓它掉進罐子裡。';
    const byActivity=new Map();
    for(const r of entries)if(r.activity){
      const counts=byActivity.get(r.activity)||[0,0,0,0];
      counts[Math.floor(r.face/5)]++;
      byActivity.set(r.activity,counts);
    }
    for(const [name,counts] of byActivity){
      const line=document.createElement('div');
      line.textContent=name+' · '+counts.map((n,i)=>n?groups[i]+' '+n:'').filter(Boolean).join('、');
      $('summary').append(line);
    }
    const counts=new Map();
    for(const r of entries)for(const t of r.tags||[])counts.set(t,(counts.get(t)||0)+1);
    if(counts.size){
      const line=document.createElement('div');
      line.textContent='常見原因 · '+[...counts].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([t,n])=>t+' × '+n).join('、');
      $('summary').append(line);
    }
    if(!calendar&&entries.length>60)$('summary').append('（罐內顯示最近更新的 60 筆）');
    if(!calendar&&entries.length)stop=simulate($('jar'),entries.slice(0,60).reverse());
  }

  function simulate(jar,rows){
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width=jar.clientWidth,height=jar.clientHeight,frame,held,origin,ticks;
    const size=Math.min(54,Math.floor(Math.sqrt(width*height*.65/rows.length)),Math.floor(width/Math.ceil(Math.sqrt(rows.length*width/height))));
    const cols=Math.floor(width/size);
    const balls=rows.map((r,i)=>{
      const b=document.createElement('button');
      b.innerHTML=face(r.face);b.setAttribute('aria-label',r.date+' '+r.time+' '+names[r.face]);
      b.style.width=b.style.height=size+'px';jar.append(b);
      const ball={b,x:i%cols*size,y:height-size*(1+Math.floor(i/cols)),vx:0,vy:0};
      if(!reduced&&i===rows.length-1){ball.x=width*.52;ball.y=0;ball.vx=-1.4}
      b.onclick=e=>{if(!e.detail||!ball.drag)edit(r)};
      if(!reduced){
        b.onpointerdown=e=>{
          if(held||e.button!==0)return;
          b.setPointerCapture(e.pointerId);held=ball;ball.drag=false;b.classList.add('m-held');wake();
          origin=[e.clientX,e.clientY,ball.x,ball.y];b.style.zIndex=2;
        };
        b.onpointermove=e=>{
          if(held!==ball||!b.hasPointerCapture(e.pointerId))return;
          const dx=e.clientX-origin[0],dy=e.clientY-origin[1];
          if(Math.hypot(dx,dy)>4)ball.drag=true;
          ball.x=origin[2]+dx;ball.y=origin[3]+dy;ball.vx=ball.vy=0;wake();
        };
        b.onlostpointercapture=()=>{if(held===ball){held=null;b.classList.remove('m-held');b.style.zIndex='';wake()}};
      }
      return ball;
    });
    function step(){
      for(const a of balls)if(a!==held){a.vy+=.39;a.y+=a.vy;a.x+=a.vx;a.vx*=.987}
      for(let k=0;k<4;k++){
        for(let i=0;i<balls.length;i++){
          const a=balls[i];
          for(let j=0;j<i;j++){
            const b=balls[j],dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
            if(d>=size||!d)continue;
            const nx=dx/d,ny=dy/d;
            const impulse=Math.min(0,(a.vx-b.vx)*nx+(a.vy-b.vy)*ny)*1.38;
            const factor=a===held||b===held?1:.5;
            for(const p of [a,b])if(p!==held){
              const f=p===a?factor:-factor;
              p.x+=nx*(size-d)*f;p.y+=ny*(size-d)*f;
              p.vx-=nx*impulse*f;p.vy-=ny*impulse*f;
            }
          }
        }
        for(const p of balls){
          if(p.x<0||p.x>width-size)p.vx*=-.58;
          if(p.y<0||p.y>height-size){
            if(p.vy>3)p.squash=Math.min(.26,p.vy*.022);
            p.vy=Math.abs(p.vy)<1?0:-p.vy*.48;p.vx*=.88}
          p.x=Math.max(0,Math.min(width-size,p.x));p.y=Math.max(0,Math.min(height-size,p.y));
        }
      }
    }
    let last=0;
    function draw(t){
      if(!reduced&&t-last<15){frame=requestAnimationFrame(draw);return}
      last=t;
      if(!reduced)step();
      for(const a of balls){
        const s=a===held?-.12:(a.squash||0);
        a.squash=(a.squash||0)*.78;
        a.b.style.transform='translate('+a.x+'px,'+(a.y+size*s/2)+'px) rotate('+Math.round(a.vx*6)+'deg) scale('+(1+s)+','+(1-s)+')';
      }
      frame=!reduced&&--ticks>0?requestAnimationFrame(draw):0;
    }
    function wake(){ticks=145;if(!frame)frame=requestAnimationFrame(draw)}
    wake();
    const observer=new ResizeObserver(()=>{if(box.open&&jar.clientWidth!==width)render()});
    observer.observe(jar);
    return ()=>{observer.disconnect();cancelAnimationFrame(frame)};
  }
  const settingsKey=key+':sync';
  let busy=false,queued=false,generation=0;
  function settings(){
    try{return JSON.parse(localStorage.getItem(settingsKey))}catch{return null}
  }
  function controls(){
    const saved=settings(),active=saved?.url===window.SPARK_APP.getApiUrl() && !!saved?.password;
    $('pass').hidden=active;
    $('forget').hidden=!saved;
    $('sync').textContent=active?'立即同步':'啟用自動同步';
    $('result').textContent=active?'上次同步 '+new Date(saved.time).toLocaleString():
      saved?'雲端網址已變更，自動同步暫停。請確認網址後重新輸入密碼。':'';
  }
  function autoSync(){
    if(settings())sync(false);
  }
  $('forget').onclick=()=>{
    localStorage.removeItem(settingsKey);
    generation++;
    queued=false;
    $('pass').value='';
    controls();
    $('result').textContent='已停止自動同步並忘記密碼。本機和雲端紀錄仍保留。';
    $('pass').focus();
  };
  $('sync').onclick=()=>sync(true);
  $('pass').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();sync(true)}};
  async function sync(manual){
    if(busy){queued=true;return}
    const url=window.SPARK_APP.getApiUrl(),saved=settings(),start=generation;
    const password=saved?.url===url?saved.password:manual?$('pass').value:'';
    if(!manual&&!password){controls();return}
    const editorPassword=getCloudPassword();
    if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)||!editorPassword){
      $('result').textContent='請先到「雲端編輯」設定 Apps Script 的 /exec 網址與編輯密碼。';return;
    }
    if(password.length<16){
      $('result').textContent='請輸入至少 16 字元的心情同步密碼。';$('pass').focus();return;
    }
    if(!navigator.onLine){
      $('result').textContent=saved?.url===url?'離線中，連線後會自動同步。':'目前離線，請連線後再啟用。';return;
    }
    busy=true;
    $('sync').disabled=true;$('result').textContent='同步中…';
    try{
      const response=await fetch(url,{method:'POST',body:JSON.stringify({action:'syncMoodV2',password:editorPassword,moodPassword:password,rows:read()}),signal:AbortSignal.timeout(30000)});
      const data=await response.json();
      if(start!==generation||url!==window.SPARK_APP.getApiUrl()){controls();return}
      if(data?.ok===false){
        const messages=new Map([
          ['編輯密碼錯誤，請檢查雲端設定。','雲端編輯密碼錯誤，請到「雲端編輯」更新設定。'],
          ['心情同步未設定或驗證失敗','請確認心情同步密碼與 Apps Script 的 MOOD_PASSWORD 相同。'],
          ['請先更換預設的雲端編輯密碼，再到 Spark 更新設定。'],
          ['請設定至少 16 字元且與雲端編輯密碼不同的 MOOD_PASSWORD。'],
          ['心情同步密碼錯誤，請核對 MOOD_PASSWORD。'],
          ['請在 Apps Script 的指令碼屬性設定 SPREADSHEET_ID。'],
          ['無法開啟同步試算表，請確認 SPREADSHEET_ID 及部署帳號的試算表權限。'],
          ['不支援的操作：syncMoodV2','目前的 /exec 網址指向舊版後端，請確認 Apps Script 的部署版本。'],
          ['紀錄格式錯誤','後端發現格式不符的心情紀錄。'],
          ['心情標籤格式錯誤','後端發現格式不符的心情標籤。']
        ]);
        $('result').textContent=messages.has(data.error)
          ? messages.get(data.error) || data.error
          : '後端無法完成同步，請查看 Apps Script 的執行記錄。';
        return;
      }
      if(!data.ok||!Array.isArray(data.rows))throw Error();
      const before=localStorage.getItem(key);
      merge(data.rows);
      localStorage.setItem(settingsKey,JSON.stringify({url,password,time:Date.now()}));
      $('pass').value='';
      controls();
      if(box.open&&before!==localStorage.getItem(key))render();
    }catch{
      if(start===generation)$('result').textContent='同步未完成，請確認網路、瀏覽器儲存空間及雲端設定後再試。';
    }finally{
      busy=false;
      $('sync').disabled=false;
      if(queued){queued=false;autoSync()}
    }
  };
  controls();
  autoSync();
  addEventListener('online',autoSync);
  addEventListener('pageshow',e=>{if(e.persisted)autoSync()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoSync()});
  setInterval(()=>{if(box.open&&!document.hidden&&!busy)autoSync()},60000);
  addEventListener('storage',e=>{
    if(!e.key||e.key===settingsKey){
      if(settings()?.password==null)generation++;
      controls();
    }
  });
  addEventListener('storage',e=>{if(e.key===key&&box.open)render()});
})();
