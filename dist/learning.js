const demoProfiles=["学习者 A","学习者 B"];
const statusNames={lit:"已学",absent:"缺课待补",partial:"有新增内容",todo:"待学"};
function markLabel(state,teacher){
  if(state==="partial")return "有新增内容";
  if(teacher)return state==="lit"?"已授":"待授";
  return statusNames[state];
}
function learnRow(c,l,i){
  const teacher=role==="teacher",key=kOf(c,l),student=(P[state.profile]||{})[key];
  const taught=Curriculum.lessonProgress(l,W.taught[key],analysis.canon);
  const individual=Curriculum.lessonProgress(l,student,analysis.canon);
  const current=teacher?taught:individual,lit=current.status==="lit",partial=current.status==="partial";
  const mark=teacher?(lit?"撤销已授":partial?"补记新增内容":"授课点亮") :
    lit?"撤销已学":partial?"补学新增内容":individual.status==="absent"?"补学点亮":"学习点亮";
  return `<article class="lesson" id="row-${esc(l.id)}"><span class="ordinal ${lit?"done":partial?"partial":""}">${lit?"✓":String(i+1).padStart(2,"0")}</span><div><h3>${esc(l.title)}</h3><div class="chips" style="margin:8px 0">${l.teach.map(p=>tag(p.name+" · "+Curriculum.levels[p.level],current.covers(p)?"":"gray")).join("")}</div><span class="meta">教师${markLabel(taught.status,true)}${teacher?"":"　·　个人"+markLabel(individual.status,false)}　·　${current.count}/${l.teach.length} 个知识点</span></div><div class="actions">${button(mark,teacher?"markT":"markS",key,lit?"small":"small primary")}${teacher?"":button(individual.status==="absent"?"撤销缺课":"记为缺课","absent",key,"small")}${button("后续影响","impact",key,"small")}</div></article>`;
}
renderers.learn=()=>{
  const c=selected(),records=role==="teacher"?W.taught:(P[state.profile]||{});
  const stats=c.lessons.map(l=>Curriculum.lessonProgress(l,records[kOf(c,l)],analysis.canon));
  const done=stats.filter(x=>x.status==="lit").length, points=stats.reduce((n,x)=>n+x.count,0);
  const total=c.lessons.reduce((n,l)=>n+l.teach.length,0);
  $("#page").innerHTML=hero("课程实施 · "+(role==="teacher"?"授课记录":"个人学习记录"),role==="teacher"?"课堂技能树":"我的学习技能树",role==="teacher"?"点亮已讲授的内容；新增或提高层级的知识点可在下一次授课后补记。":"记录已学与缺课，找到先要补什么、接下来哪一课会用到它。")+
  `<div class="toolbar"><div class="actions"><select id="chooseCourse" aria-label="学习课程">${opts(choices(),c.id)}</select>${role==="student"&&!live()?'<select id="profile" aria-label="演示学习者">'+opts(demoProfiles.map(x=>[x,x]),state.profile)+'</select>':""}</div><span class="meta">${live()?"共享课堂":"本浏览器演示"}　·　点亮记录授课或学习自报</span></div><section class="panel"><div class="panelHead sectionhead"><div><h2>${esc(c.name)}</h2><p class="meta">${role==="teacher"?"已授":"已学"} ${done} / ${c.lessons.length} 课次　·　点亮 ${points} / ${total} 个课内节点</p></div>${role==="student"?button("我的补学清单","catchup","","btn","flag"):button("班级进度","classSummary","","btn","layers")}</div><div class="graphArea" id="graph"></div></section><section class="panel below"><div class="panelHead"><h2>课次记录</h2></div><div class="panelBody">${c.lessons.map((l,i)=>learnRow(c,l,i)).join("")}</div></section>`;
  graph($("#graph"),"course",c);
  if(state.lesson){document.getElementById("row-"+state.lesson)?.scrollIntoView({block:"nearest"});state.lesson=""}
};
function changeMark(map,key,status,lesson){
  if(status==="todo"){delete map[key];return;}
  const covered=status==="lit"?lesson.teach:[];
  const levels={};
  for(const p of covered)levels[p.name]=Math.max(levels[p.name]||0,p.level);
  map[key]={status,points:Object.keys(levels),levels,time:new Date().toISOString()};
}
actions.markT=async key=>{
  const r=analysis.rowMap.get(key);
  const old=Curriculum.lessonProgress(r.l,W.taught[key],analysis.canon);
  const status=old.status==="lit"?"todo":"lit";
  if(await saveW(w=>changeMark(w.taught,key,status,r.l),status==="lit"?"本节知识点已记为已授":"已撤销这节课的授课记录"))render();
};
async function studentMark(key,status){
  const r=analysis.rowMap.get(key),old=Curriculum.lessonProgress(r.l,P[state.profile]?.[key],analysis.canon);
  const target=old.status===status?"todo":status;
  if(await saveP(p=>{p[state.profile]||={};changeMark(p[state.profile],key,target,r.l)},statusNames[target]+" · 已保存")){
    render();if(target==="absent")actions.impact(key);
  }
}
actions.markS=key=>studentMark(key,"lit");
actions.absent=key=>studentMark(key,"absent");
function traceFor(key,retainPartial=false){
  const profile=role==="student"?P[state.profile]||{}:{};
  const levels=Curriculum.learnedLevels(analysis,profile,key);
  if(retainPartial)for(const [n,level] of Curriculum.recordedLevels(profile[key],analysis.canon))levels.set(n,Math.max(levels.get(n)||0,level));
  return Curriculum.impact(analysis,key,levels,profile);
}
function traceChain(start, item, index){
  const chain=[item.r];
  let prev=item.via;
  while(prev!==start&&index.has(prev)){
    const step=index.get(prev);chain.push(step.r);prev=step.via;
  }
  chain.push(analysis.rowMap.get(start));
  return chain.reverse().map(r=>r.c.name+"第"+(r.i+1)+"课").join(" → ");
}
function traceDetail(key,x,index){
  const names=unique(x.reasons.map(q=>q.n+"（"+Curriculum.levels[q.required]+"）"));
  return `<details class="traceItem"><summary>${tag(x.direct?"直接用到":"间接影响",x.direct?"warn":"blue")} <strong>${esc(lineInfo(x.r))}</strong><small>${esc(names.join("、"))}</small></summary><div class="traceBody"><p>课程路径　${esc(traceChain(key,x,index))}</p>${x.reasons.map(q=>{const p=analysis.rowMap.get(q.via);return `<p>${esc(lineInfo(p))} 提供「${esc(q.n)}」，本课需达到${Curriculum.levels[q.required]}层级。</p>`}).join("")}${button("查看后续课次依据","inspectLesson",x.r.k,"small")}</div></details>`;
}
actions.inspectLesson=k=>showLesson(analysis.rowMap.get(k));
actions.impact=key=>{
  const r=analysis.rowMap.get(key),profile=P[state.profile]||{};
  const partial=role==="student"&&Curriculum.lessonProgress(r.l,profile[key],analysis.canon).status==="partial";
  const items=traceFor(key,partial);
  items.sort((a,b)=>a.depth-b.depth||a.r.c.term-b.r.c.term||a.r.i-b.r.i);
  const index=new Map(items.map(i=>[i.r.k,i])),direct=items.filter(i=>i.direct).length;
  const courses=unique(items.map(x=>x.r.c.id)).map(id=>[id,cn(id).name]);
  openDlg("缺课后的知识影响",`<div class="mutebox"><div class="meta">${partial?"针对本课新增或提高层级的内容":"模拟错过这一课"}</div><h3>${esc(lineInfo(r))}</h3><p>${esc(r.l.teach.filter(p=>!partial||!Curriculum.lessonProgress(r.l,profile[key],analysis.canon).covers(p)).map(t=>t.name).join("、"))}</p></div><div class="note"><b>先补什么</b><p>${esc(r.l.activity||"复习本课重点，完成一道应用题。")}</p><p>自查　${esc(r.l.assessment||"用自己的例子解释本课知识。")}</p></div><p class="helpText">直接涉及 ${direct} 课次，沿后续依赖另涉及 ${items.length-direct} 课次。其他学习记录或共同入学基础已覆盖的知识会自动排除。间接项用于安排复查，可结合后续课次的评价任务核对。</p>${items.length?`<div class="traceFilters"><label>路径<select id="traceType">${opts([["","全部"],["direct","直接用到"],["indirect","间接影响"]],"")}</select></label><label>后续课程<select id="traceCourse">${opts([["","全部课程"],...courses],"")}</select></label></div>`:""}<div id="traceResults" class="traceList"></div>`);
  let page=0;
  const update=()=>{
    const type=$("#traceType")?.value,course=$("#traceCourse")?.value;
    const list=items.filter(x=>(!course||x.r.c.id===course)&&(!type||(type==="direct")===x.direct));
    const size=10,start=page*size,total=Math.ceil(list.length/size);
    $("#traceResults").innerHTML=list.slice(start,start+size).map(x=>traceDetail(key,x,index)).join("")||'<p>当前范围没有需要提示的后续课次。</p>';
    if(total>1){
      $("#traceResults").insertAdjacentHTML("beforeend",`<div class="rowline"><span class="meta">第 ${page+1} / ${total} 页 · ${list.length} 个课次</span><div class="actions"><button class="small" id="prevTrace" ${page?"":"disabled"}>上一页</button><button class="small" id="nextTrace" ${page+1<total?"":"disabled"}>下一页</button></div></div>`);
      $("#prevTrace").onclick=()=>{page--;update();$("#traceResults").scrollIntoView({block:"start"})};
      $("#nextTrace").onclick=()=>{page++;update();$("#traceResults").scrollIntoView({block:"start"})};
    }
  };
  if(items.length)for(const id of ["#traceCourse","#traceType"])$(id).onchange=()=>{page=0;update()};
  update();
};
actions.catchup=()=>{
  const profile=P[state.profile]||{},items=[];
  for(const r of analysis.rows){
    const progress=Curriculum.lessonProgress(r.l,profile[r.k],analysis.canon);
    if(["absent","partial"].includes(progress.status))items.push({r,progress,impacts:traceFor(r.k,progress.status==="partial")});
  }
  const pendingKeys=new Set(items.map(x=>x.r.k)),parents=new Map();
  for(const x of items)for(const use of x.impacts){
    if(pendingKeys.has(use.r.k)){if(!parents.has(use.r.k))parents.set(use.r.k,new Set());parents.get(use.r.k).add(x.r.k);}
  }
  const priority=(a,b)=>b.impacts.length-a.impacts.length||a.r.c.term-b.r.c.term||a.r.i-b.r.i;
  const ordered=[];
  while(pendingKeys.size){
    const remaining=items.filter(x=>pendingKeys.has(x.r.k)).sort(priority);
    const x=remaining.find(x=>![...(parents.get(x.r.k)||[])].some(k=>pendingKeys.has(k)))||remaining[0];
    ordered.push(x);pendingKeys.delete(x.r.k);
  }
  openDlg("我的补学清单",ordered.length?'<p class="helpText">清单覆盖已记缺课及尚未补学的新增知识。存在依赖时，建议先补提供铺垫的课次。</p>'+ordered.map(({r,progress,impacts},i)=>`<article class="mutebox"><div class="rowline"><span class="code">建议顺序 ${i+1}</span>${tag(progress.status==="partial"?"有新增内容":"缺课待补","warn")}</div><h3>${esc(lineInfo(r))}</h3><p>待补知识　${esc(r.l.teach.filter(p=>!progress.covers(p)).map(p=>p.name+"（"+Curriculum.levels[p.level]+"）").join("、"))}</p><p>${esc(r.l.activity||r.l.title)}</p><small>涉及 ${impacts.length} 个后续课次</small><div class="actions">${button("回到课次","jumpLearn",r.k,"small")}${button("展开影响路径","impact",r.k,"small")}</div></article>`).join(""):"<p>当前没有待补课次。</p>");
};
