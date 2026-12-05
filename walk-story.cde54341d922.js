(() => {
  'use strict';
  const nav = window.XipuNav;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const meters = n => `${Math.round(n)} 米`;
  const minute = n => Math.ceil(n / 75);
  const source = 'https://clxy.swjtu.edu.cn/info/1117/28526.htm';
  const knowledge = {
    library: ['依湖而建的学习地标', '犀浦校区图书馆于2007年启用，半环状建筑依犀湖而建。认路时可结合图书馆轮廓与湖面判断方位。', source, '学校入馆教育介绍'],
    lake: ['图书馆与犀湖', '学校介绍将犀湖与图书馆的半环状建筑联系起来。地图上的湖面可以辅助辨认方位；当前景观地点标记仍为参考位置。', source, '学校入馆教育介绍'],
    westgate: ['从校园主门出发', '西门为本图默认出发点。先确认入口，再结合沿途建筑和道路辨认方向；实际入校通行要求以现场为准。', null, '主门信息：用户现场反馈']
  };
  nav.data.environmentAreas=window.XipuEnvironment||[];
  const model=window.XipuWalkModel, ns='http://www.w3.org/2000/svg';
  const overlay=document.createElement('section');overlay.id='story-map';overlay.hidden=true;
  overlay.setAttribute('aria-label','路线通行关系示意图');
  $('.map-stage').append(overlay);
  const layer=document.createElementNS(ns,'g');layer.id='story-layer';layer.setAttribute('pointer-events','none');$('#route-lines').append(layer);
  let stages=[],anchors=[],route=null,active=-1,preview=false,playback=null,schematic=false,current=0;
  function pause(){if(playback!==null)clearInterval(playback);playback=null;const b=$('#story-play');if(b)b.textContent='播放演示';}
  function previewMode(value){preview=value;window.dispatchEvent(new CustomEvent('xipu:preview',{detail:{active:value}}));}
  function observation(p) {
    if(!p)return {title:'留意道路衔接',text:'结合路线转折和道路交会处辨认行进位置。入口虚线为推定接入，应在现场确认。',credit:'依据地图路网的读图提示'};
    const known=knowledge[p.id];
    if(known)return {title:known[0],text:known[1],url:known[2],credit:known[3]};
    const text={study:'结合楼号与建筑轮廓辨认位置；接近目的地时，再确认实际开放的入口。',landscape:'景观地点可作为辨认方位的线索。靠近水体时沿实际开放道路行走，勿将景观标注当作通道。',sport:'地图收录的运动设施可帮助识别这一带的位置，实际开放与通行条件以现场为准。',food:'食堂可作为途中辨认位置的生活地标；营业时间及入口需现场确认。',service:'服务地点可作为行程中的方位参照；地图距离不代表建筑入口可达。'};
    return {title:p.name+' · 步行观察',text:text[p.type]||'结合周边建筑与道路辨认方位。',credit:'依据地图地点类别的读图提示'};
  }
  function knowledgeHTML(item){return `<b>${esc(item.title)}</b><p>${esc(item.text)}</p>${item.url?`<a href="${item.url}" target="_blank" rel="noopener">${esc(item.credit)}</a>`:`<small>${esc(item.credit)}</small>`}`;}
  function pointAt(distance){
    let passed=0;
    for(const e of route.segments){
      if(passed+e.length>=distance){const a=nav.data.nodes[e.a],b=nav.data.nodes[e.b],t=e.length?(distance-passed)/e.length:0;return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];}
      passed+=e.length;
    }return nav.data.nodes[route.segments.at(-1).b];
  }
  function highlight(stage){
    const path=stage.edges.map(e=>`M${nav.data.nodes[e.a].join(' ')}L${nav.data.nodes[e.b].join(' ')}`).join('');
    let markup=nav.data.environmentAreas.filter(a=>stage.areaIds.includes(a.id)).map(a=>`<path class="story-area-context" fill="${{water:'#3c9eae',green:'#75a154',sport:'#b88759'}[a.kind]}" fill-rule="evenodd" d="${a.rings.map(r=>'M'+r.coords.map(p=>p.join(' ')).join('L')+'Z').join('')}"/>`).join('');
    markup+=`<path class="walk-focus-line" d="${path}"/>`;
    const end=nav.data.nodes[stage.edges.at(-1).b];
    markup+=`<circle cx="${end[0]}" cy="${end[1]}" r="15" class="story-decision"/>`;
    for(const {p} of stage.nearby.slice(0,3)){
      let best=null;
      for(const e of stage.edges){const a=nav.data.nodes[e.a],b=nav.data.nodes[e.b],dx=b[0]-a[0],dy=b[1]-a[1],sq=dx*dx+dy*dy;const t=sq?Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.y-a[1])*dy)/sq)):0;const x=a[0]+t*dx,y=a[1]+t*dy,d=Math.hypot(p.x-x,p.y-y);if(!best||d<best.d)best={x,y,d};}
      markup+=`<path class="story-association" d="M${best.x} ${best.y}L${p.x} ${p.y}"/><circle cx="${p.x}" cy="${p.y}" r="16" class="story-place-ring"/>`;
    }
    if(preview){const p=pointAt(current);markup+=`<g transform="translate(${p.join(' ')})"><circle r="13" class="story-preview-dot"/><text class="story-preview-label" y="-24" text-anchor="middle">演示位置</text></g>`;}
    layer.innerHTML=markup;
    document.querySelectorAll('.map-place').forEach(e=>e.classList.toggle('walk-related',stage.nearby.some(x=>x.p.id===e.dataset.poi)));
  }
  function choose(index,focus=false){
    if(index<0||index>=stages.length)return;const stage=stages[index];
    if(active===index){highlight(stage);if(focus&&!schematic)nav.focusWalkSegment(stage.edges);return;}
    active=index;
    document.querySelectorAll('[data-story-stage]').forEach(e=>e.setAttribute('aria-pressed',String(Number(e.dataset.storyStage)===index)));
    $('#story-tags').innerHTML=stage.tags.map(t=>`<span>${esc(t)}</span>`).join('');
    $('#story-stage-title').textContent=stage.title;
    const roadNames=[...new Set(stage.edges.map(e=>nav.data.roads[e.road]?.[0]).filter(Boolean))];
    $('#story-stage-note').textContent=`${meters(stage.end-stage.start)} · 累计约 ${minute(stage.end)} 分钟。${roadNames.length?'道路线索：'+roadNames.join('、')+'。':''}${stage.edges.some(e=>e.road<0)?'本段含推定入口接入。':'留意'+stage.anchor.kind+'与道路衔接。'}`;
    $('#story-nearby').innerHTML=stage.nearby.slice(0,3).map(({p,d})=>`<button type="button" data-walk-place="${esc(p.id)}"><b>${esc(p.name)}</b><small>距路段直线约 ${meters(d)}${p.confidence==='reference'?' · 位置待核实':''}</small></button>`).join('')||'<p class="walk-muted">这一段暂无已收录的附近地点，可结合路口与转折辨认位置。</p>';
    const feature=stage.nearby.find(x=>knowledge[x.p.id])||stage.nearby.find(x=>x.p.confidence!=='reference')||stage.nearby[0];
    const known=feature&&knowledge[feature.p.id];
    const area=stage.areas.includes('water')?'水体':stage.areas.includes('sport')?'运动场地':stage.areas.includes('green')?'绿地':null;
    const areaObservation=area?{title:'观察路边的'+area,text:'公开地图边界显示，本段60米邻域内有'+area+'。可以结合这些空间形态辨认行进位置；邻近关系不代表道路穿过该区域，也不代表现场开放或可直接进入。',url:'https://www.openstreetmap.org/way/207566638',credit:'依据 OSM 校园空间数据推断'}:null;
    $('#story-knowledge').innerHTML=knowledgeHTML(known?observation(feature.p):areaObservation||observation(feature?.p));
    highlight(stage);
    if(focus&&!schematic)nav.focusWalkSegment(stage.edges);
    const selected=overlay.querySelector(`[data-story-stage="${index}"]`);
    if(schematic&&selected)selected.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
  }
  function seek(distance,manual=false,focus=false){
    if(!route)return;current=Math.max(0,Math.min(route.length,distance));
    if(manual)previewMode(true);
    const index=stages.findIndex(s=>current<s.end);
    choose(index<0?stages.length-1:index,focus);
    $('#story-slider').value=String(current);
    const cursor=$('#story-diagram-cursor');
    if(cursor){const i=Math.max(0,active),s=stages[i],width=Math.max(650,(anchors.length-1)*190+140),gap=(width-140)/(anchors.length-1),t=(current-s.start)/Math.max(1,s.end-s.start);cursor.setAttribute('transform',`translate(${70+(i+t)*gap} 120)`);cursor.querySelector('text').textContent=preview?'演示位置':'行程进度';}
    $('#story-progress').textContent=`${preview?'手动预览':'行程位置'} · ${meters(current)} / ${meters(route.length)} · 约 ${minute(current)} 分钟`;
  }
  function setSchematic(value){
    schematic=value;overlay.hidden=!value;
    document.querySelectorAll('[data-story-view]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.storyView==='schematic')===value)));
    $('.map-stage').classList.toggle('story-geographic',!value&&Boolean(route));
    if(!value)nav.fitRoute();
    else if(active>=0)requestAnimationFrame(()=>overlay.querySelector(`[data-story-stage="${active}"]`)?.scrollIntoView({block:'nearest',inline:'center'}));
  }
  function diagram(){
    const width=Math.max(650,(anchors.length-1)*190+140),gap=(width-140)/(anchors.length-1),x=i=>70+i*gap;
    let lines=`<path class="story-schematic-line" d="${anchors.map((a,i)=>(i?'L':'M')+x(i)+' 120').join(' ')}"/>`;
    anchors.forEach((a,i)=>{lines+=`<g class="story-map-node"><circle cx="${x(i)}" cy="120" r="12"/><text x="${x(i)}" y="65" text-anchor="middle">${esc(a.title.slice(0,11))}</text><text class="story-map-meta" x="${x(i)}" y="88" text-anchor="middle">${esc(a.kind)} · ${meters(a.progress)}</text></g>`;});
    stages.forEach((s,i)=>{
      const mid=(x(i)+x(i+1))/2;
      lines+=`<g data-story-stage="${i}" role="button" tabindex="0" aria-label="${esc(s.title)}" aria-pressed="false"><rect class="story-map-segment" x="${x(i)+15}" y="108" width="${gap-30}" height="24" rx="12"/><text class="story-map-meta" x="${mid}" y="163" text-anchor="middle">约 ${minute(s.end-s.start)} 分钟</text></g>`;
      s.nearby.slice(0,2).forEach(({p},j)=>{const y=215+j*60;lines+=`<path class="story-schematic-link" d="M${mid} 135V${y-20}"/><g class="story-map-feature" data-walk-place="${esc(p.id)}" role="button" tabindex="0" aria-label="${esc(p.name)}"><rect x="${mid-83}" y="${y-18}" width="166" height="35" rx="8"/><text x="${mid}" y="${y+5}" text-anchor="middle">${esc((p.short||p.name).slice(0,10))}${p.confidence==='reference'?' *':''}</text></g>`;});
      if(!s.nearby.length)s.tags.filter(t=>t.startsWith('邻近')).slice(0,2).forEach((tag,j)=>{const y=215+j*60;lines+=`<path class="story-schematic-link" d="M${mid} 135V${y-20}"/><g class="story-map-area" data-story-stage="${i}" role="button" tabindex="0" aria-label="查看${esc(tag)}的路段" aria-pressed="false"><rect x="${mid-83}" y="${y-18}" width="166" height="35" rx="8"/><text x="${mid}" y="${y+5}" text-anchor="middle">${esc(tag)}</text></g>`;});
    });
    lines+='<g id="story-diagram-cursor" transform="translate(70 120)" pointer-events="none"><circle r="8" fill="#c67e28" stroke="white" stroke-width="3"/><text y="-20" text-anchor="middle" class="story-map-meta">行程进度</text></g>';
    overlay.innerHTML=`<div class="story-map-heading"><div><h2>这条路，怎么走</h2><p>只看行进顺序、关键节点和附近地标</p></div><button type="button" data-story-view="geographic">返回地理地图</button></div><div class="story-diagram-scroll"><svg style="width:100%;min-width:${Math.min(width,900)}px;height:auto" width="${width}" height="330" viewBox="0 0 ${width} 330" aria-label="从${esc(anchors[0].title)}到${esc(anchors.at(-1).title)}的通行关系示意">${lines}</svg></div><p class="story-map-legend">粗线：所选路线　圆点：起终点与关键节点　细虚线：附近地点关联<br>图形不按地理比例，连线不代表额外通道；* 为参考标注。窄屏可左右滑动查看。</p>`;
  }
  function render(value){
    pause();previewMode(false);route=value;active=-1;current=0;layer.innerHTML='';overlay.hidden=true;
    document.querySelectorAll('.walk-related').forEach(e=>e.classList.remove('walk-related'));
    $('.map-stage').classList.remove('story-geographic');
    const host=$('#walk-experience');host.hidden=true;
    if(!route||!route.segments.length)return;
    const from=nav.data.places.find(p=>p.id===nav.state.start),to=nav.data.places.find(p=>p.id===nav.state.end);
    ({anchors,stages}=model.build(route,nav.data,nav.graph,from,to));
    host.innerHTML=`<div class="walk-heading"><h3>沿途行程</h3><button type="button" id="walk-overview">全程视图</button></div><div class="story-view" role="group" aria-label="路线表达方式"><button type="button" data-story-view="geographic" aria-pressed="true">地理地图</button><button type="button" data-story-view="schematic" aria-pressed="false">路线示意</button></div><p class="walk-muted">按路口、转折与地图环境线索组织行程，环境判断并非现场实测。</p><div class="story-profile" aria-label="沿途环境线索">${stages.map((s,i)=>`<button type="button" data-story-stage="${i}" style="flex-grow:${s.end-s.start}" aria-pressed="false"><span>${esc(s.tags[0])}</span><small>${meters(s.end-s.start)}</small></button>`).join('')}</div><label class="story-slider-label" for="story-slider">行程预览</label><input id="story-slider" type="range" min="0" max="${route.length}" step="1" value="0" aria-describedby="story-progress"><p id="story-progress" role="status"></p><div class="story-playback"><button id="story-play" type="button">播放演示</button><button id="story-live" type="button">返回定位随行</button></div><div class="story-stages">${stages.map((s,i)=>`<button type="button" data-story-stage="${i}" aria-pressed="false"><i>${i+1}</i><span><b>${esc(s.title)}</b><small>累计 ${meters(s.end)} · 约 ${minute(s.end)} 分钟</small></span></button>`).join('')}</div><div id="story-tags" class="walk-tags"></div><h4 id="story-stage-title"></h4><p id="story-stage-note"></p><div id="story-nearby"></div><div id="story-knowledge" class="walk-knowledge"></div><details class="story-method"><summary>环境线索如何判断</summary><p>根据地图路网的交会、转折、附近地点及水体、草地、运动场边界组织行程。环境邻近按路段60米范围判断，边界做了约2米尺度简化。附近地点以距路段80米内的直线距离筛选，并非可达入口或实测环境区划。关联虚线只表达关系。演示位置不是真实定位；不推断树荫、安静程度或无障碍条件。</p><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">空间资料：OpenStreetMap</a></details>`;
    host.hidden=false;diagram();setSchematic(schematic);seek(0);
  }
  window.addEventListener('xipu:route',e=>render(e.detail));
  window.addEventListener('xipu:progress',e=>{if(!preview)seek(e.detail.progress);});
  function interact(event){
    const stage=event.target.closest('[data-story-stage]'),place=event.target.closest('[data-walk-place]'),view=event.target.closest('[data-story-view]');
    if(stage){pause();seek(stages[Number(stage.dataset.storyStage)].start,true,true);}
    if(place)nav.showPlace(place.dataset.walkPlace);
    if(view)setSchematic(view.dataset.storyView==='schematic');
  }
  for(const el of [$('#walk-experience'),overlay]){el.addEventListener('click',interact);el.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.tagName.toLowerCase()==='g'){e.preventDefault();interact(e);}});}
  $('#walk-experience').addEventListener('input',e=>{if(e.target.id==='story-slider'){pause();seek(Number(e.target.value),true,true);}});
  $('#walk-experience').addEventListener('click',e=>{
    if(e.target.closest('#story-play')){
      if(playback!==null){pause();return;}previewMode(true);if(current>=route.length)current=0;
      $('#story-play').textContent='暂停演示';playback=setInterval(()=>{seek(current+route.length/60,true,true);if(current>=route.length)pause();},500);
    }
    if(e.target.closest('#story-live')){pause();previewMode(false);$('#story-progress').textContent='等待有效定位更新；无定位时可继续手动预览。';layer.innerHTML='';}
    if(e.target.closest('#walk-overview')){pause();previewMode(true);layer.innerHTML='';nav.fitRoute();if(schematic)overlay.querySelector('.story-diagram-scroll').scrollTo({left:0,behavior:'smooth'});}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
  window.addEventListener('pagehide',pause);
  function showKnowledge(){const p=nav.data.places.find(p=>p.id===nav.state.selected);$('#place-knowledge').innerHTML=p?`<div class="walk-knowledge">${knowledgeHTML(observation(p))}</div>`:'';}
  new MutationObserver(showKnowledge).observe($('#place-name'),{childList:true,characterData:true,subtree:true});
})();
