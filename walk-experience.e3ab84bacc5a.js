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
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('id','walk-focus');
  group.setAttribute('pointer-events','none');
  const highlight = document.createElementNS('http://www.w3.org/2000/svg','path');
  highlight.setAttribute('class','walk-focus-line');
  group.append(highlight);
  $('#route-lines').append(group);
  let stages = [], active = -1;
  function nearest(place, edges) {
    let best = Infinity;
    for (const e of edges) {
      const a=nav.data.nodes[e.a], b=nav.data.nodes[e.b];
      const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
      if(len<0.01)continue;
      const t=Math.max(0,Math.min(1,((place.x-a[0])*dx+(place.y-a[1])*dy)/(len*len)));
      best=Math.min(best,Math.hypot(place.x-a[0]-t*dx,place.y-a[1]-t*dy)*e.length/len);
    }
    return best;
  }
  function surroundings(edges) {
    return nav.data.places.filter(p=>['food','service','landscape','study','sport'].includes(p.type))
      .map(p=>({p,d:nearest(p,edges)})).filter(item=>item.d<=80).sort((a,b)=>a.d-b.d);
  }
  function environment(stage) {
    const nearby=stage.nearby, labels=[];
    if(nearby.some(x=>x.p.type==='study'))labels.push('教学地标');
    if(nearby.some(x=>x.p.type==='landscape'))labels.push('景观线索');
    if(nearby.some(x=>['food','service'].includes(x.p.type)))labels.push('生活服务');
    if(nearby.some(x=>x.p.type==='sport'))labels.push('运动设施');
    return labels.length?labels:['沿校内道路行进'];
  }
  function choose(index, focus=true) {
    if(index<0||index>=stages.length)return;
    active=index;
    const stage=stages[index];
    document.querySelectorAll('[data-walk-stage]').forEach((button,i)=>button.setAttribute('aria-pressed',String(i===index)));
    highlight.setAttribute('d',stage.edges.map(e=>`M${nav.data.nodes[e.a].join(' ')}L${nav.data.nodes[e.b].join(' ')}`).join(''));
    $('#walk-stage-note').textContent=`${stage.title} · 累计约 ${minute(stage.end)} 分钟 / ${meters(stage.end)}。${stage.edges.some(e=>e.road<0)?'含推定入口接入，请现场确认。':'关注道路衔接与转弯处，实际通行以现场为准。'}`;
    $('#walk-nearby').innerHTML=stage.nearby.slice(0,3).map(({p,d})=>`<button type="button" data-walk-place="${esc(p.id)}"><span>${esc(p.name)}${p.confidence==='reference'?'（参考标注）':''}</span><small>距路段直线约 ${meters(d)}</small></button>`).join('') || '<p class="walk-muted">此段附近暂无已收录的环境地点，请结合现场观察。</p>';
    $('#walk-tags').innerHTML=environment(stage).map(t=>`<span>${t}</span>`).join('');
    if(focus)nav.focusWalkSegment(stage.edges);
  }
  function render(route) {
    highlight.setAttribute('d',''); active=-1; stages=[];
    const host=$('#walk-experience');host.hidden=true;
    if(!route||!route.segments.length)return;
    const count=Math.min(3,route.segments.length), names=count===1?['全程']:count===2?['从起点出发','接近目的地']:['从起点出发','沿途行进','接近目的地'];
    let total=0, bucket=0;
    route.segments.forEach((edge,i)=>{
      let stage=stages.at(-1);
      if(!stage||stage.bucket!==bucket){stage={bucket,title:names[bucket],start:total,end:total,edges:[]};stages.push(stage);}
      stage.edges.push(edge);total+=edge.length;stage.end=total;
      const remaining=route.segments.length-i-1, needed=count-bucket-1;
      if(needed>0&&remaining>=needed&&(total>=route.length*(bucket+1)/count||remaining===needed))bucket++;
    });
    for(const stage of stages)stage.nearby=surroundings(stage.edges);
    host.innerHTML=`<div class="walk-heading"><h3>沿途看看</h3><button type="button" id="walk-overview">全程视图</button></div><p class="walk-muted">点选行程，查看这一段的地点与环境线索。</p><div class="walk-timeline">${stages.map((s,i)=>`<button type="button" data-walk-stage="${i}" aria-pressed="false"><i></i><b>${s.title}</b><small>${minute(s.start)}–${minute(s.end)} 分钟</small></button>`).join('')}</div><div id="walk-tags" class="walk-tags"></div><p id="walk-stage-note" role="status"></p><div id="walk-nearby"></div><p class="walk-method">沿途地点按距路段约80米内的地图位置筛选，并不代表入口可达或需要绕行。橙色虚线表示所选路段；允许定位后行程可随位置切换；无有效定位时可手动预览。</p>`;
    host.hidden=false;choose(0,false);
  }
  window.addEventListener('xipu:route',e=>render(e.detail));
  window.addEventListener('xipu:progress',e=>{
    const index=stages.findIndex(s=>e.detail.progress<=s.end);
    if(index>=0&&index!==active)choose(index,false);
  });
  $('#walk-experience').addEventListener('click',e=>{
    const stage=e.target.closest('[data-walk-stage]'), place=e.target.closest('[data-walk-place]');
    if(stage)choose(Number(stage.dataset.walkStage));
    if(place)nav.showPlace(place.dataset.walkPlace);
    if(e.target.closest('#walk-overview')){
      highlight.setAttribute('d','');nav.fitRoute();
      document.querySelectorAll('[data-walk-stage]').forEach(b=>b.setAttribute('aria-pressed','false'));
      $('#walk-stage-note').textContent='正在查看全程；点选行程可再次聚焦对应路段。';
    }
  });
  function showKnowledge() {
    const p=nav.data.places.find(p=>p.id===nav.state.selected), host=$('#place-knowledge');
    if(!p){host.innerHTML='';return;}
    const item=knowledge[p.id];
    if(item)host.innerHTML=`<div class="walk-knowledge"><b>${esc(item[0])}</b><p>${esc(item[1])}</p>${item[2]?`<a href="${item[2]}" target="_blank" rel="noopener">${esc(item[3])}</a>`:`<small>${esc(item[3])}</small>`}</div>`;
    else host.innerHTML=`<div class="walk-knowledge"><b>步行观察</b><p>${p.type==='food'?'可把食堂作为途中辨认位置的地标；营业时间与入口以现场为准。':p.type==='study'?'可结合楼号辨认行进位置，接近目的地时再确认实际入口。':p.type==='landscape'?'景观地点可帮助辨认方位；靠近水体时沿实际开放道路行走。':'结合周边道路和建筑辨认方向，地图接入线不代表已核验的入口。'}</p><small>基于地图地点类别的读图提示</small></div>`;
  }
  new MutationObserver(showKnowledge).observe($('#place-name'),{childList:true,characterData:true,subtree:true});
})();
