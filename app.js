"use strict";
const $=s=>document.querySelector(s);
const esc=value=>String(value??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
const icons={atlas:"M4 16L10 6l10 9M4 16l16-1 M4 13v6m-2-3h4 M8 6h4 M18 15h4",diagnosis:"M2 12h5l3-7 4 14 3-7h5",studio:"M4 5h7a3 3 0 013 3v12a5 5 0 00-4-2H4z M14 8a3 3 0 013-3h4v13h-4a4 4 0 00-3 2",plan:"M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5",learn:"M4 8l8-4 8 4-8 4z M7 10v5q5 5 10 0v-5 M20 8v7",help:"M12 21a9 9 0 100-18 9 9 0 000 18 M9 9a3 3 0 116 0c0 2-3 2-3 5 M12 17h.01",add:"M12 5v14 M5 12h14",layers:"M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",node:"M6 9v6 M8 8l8-3 M8 16l8 3 M4 6h4v4H4z M4 14h4v4H4z M16 3h4v4h-4z M16 17h4v4h-4z",link:"M9 15l6-6 M7 12l-2 2a4 4 0 006 6l3-3 M10 7l3-3a4 4 0 016 6l-2 2",flag:"M5 21V3 M5 4c4-4 9 4 14 0v9c-5 4-10-4-14 0",export:"M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5",search:"M15 15l6 6 M17 10a7 7 0 11-14 0 7 7 0 0114 0",x:"M5 5l14 14 M19 5L5 19",edit:"M4 20l5-1 11-11-4-4L5 15z M14 6l4 4",check:"M4 12l5 5L20 6",settings:"M3 7h18 M3 17h18 M8 4v6 M16 14v6",calendar:"M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18",spark:"M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z",home:"M3 11l9-8 9 8 M5 10v11h14V10"};
const ic=n=>'<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="'+(icons[n]||icons.node)+'"/></svg>';
const labels={atlas:"课程图谱",diagnosis:"衔接诊断",studio:"课程工坊",plan:"培养方案",learn:"课堂技能树"};
let W,P,session={mode:"preview"},analysis,graphInstance,role="teacher",pending=false;
let state={page:"atlas",course:"experiment",graph:"college",diff:"缺口",studio:"list",query:"",diagCourse:"",planView:"program",lesson:"",profile:"学习者 A"};
const actions={},renderers={};
const cn=id=>W.courses.find(c=>c.id===id);
const selected=()=>cn(state.course)||W.courses[0];
const kOf=Curriculum.key;
const idAttr=v=>esc(v);
const button=(label,action,id="",style="btn",icon="")=>`<button type="button" class="${style}" data-act="${action}" data-id="${idAttr(id)}">${icon?ic(icon):""}${esc(label)}</button>`;
const tag=(text,style="")=>`<span class="tag ${style}">${esc(text)}</span>`;
const opts=(arr,v)=>arr.map(([k,t])=>`<option value="${esc(k)}" ${String(k)===String(v)?"selected":""}>${esc(t)}</option>`).join("");
const choices=()=>W.courses.map(c=>[c.id,c.name]);
const segments=(vals,cur,act)=>'<div class="seg">'+vals.map(([id,l])=>button(l,act,id,id===cur?"on":"")).join("")+'</div>';
const hero=(kicker,title,sub,controls="")=>`<div class="titleRow"><div><div class="eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p></div><div class="actions">${controls}</div></div>`;
const lineInfo=r=>r.c.name+" · 第 "+(r.i+1)+" 课 "+r.l.title;
const lessonInfo=(c,l)=>lineInfo({c,l,i:c.lessons.indexOf(l)});
const unique=Curriculum.unique;
const dialogHistory=[];
function openDlg(title,body){
  const d=$("#dialog");
  if(d.open && d.dataset.title!==title){
    const fragment=document.createDocumentFragment(),focus=document.activeElement,top=d.scrollTop;
    fragment.append(...d.childNodes);
    dialogHistory.push({title:d.dataset.title,fragment,top,focus});
  }
  d.dataset.title=title;
  const back=dialogHistory.length ? button("返回","backDialog","","small") : "";
  d.innerHTML=`<div class="dialogHead"><h2 id="dialogTitle" tabindex="-1">${esc(title)}</h2><div class="actions">${back}${button("关闭","close","","small")}</div></div><div class="dialogBody">${body}</div>`;
  d.scrollTop=0;if(!d.open)d.showModal();else $("#dialogTitle").focus({preventScroll:true});
}
actions.backDialog=()=>{
  const previous=dialogHistory.pop(),d=$("#dialog");
  if(previous){d.dataset.title=previous.title;d.replaceChildren(previous.fragment);d.scrollTop=previous.top;if(d.contains(previous.focus))previous.focus.focus({preventScroll:true});}
};
actions.close=()=>{dialogHistory.length=0;$("#dialog").close();};
$("#dialog").addEventListener("close",()=>{if(!$("#dialog").open)dialogHistory.length=0;});
let toastTimer;
function notice(s){const t=$("#toast");t.textContent=s;t.className="show";clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.className="",3600);}
const roleParam=new URLSearchParams(location.search).get("class");
function classroomHeaders(){
  const role=["teacher","student"].includes(roleParam)?roleParam:session.role;
  return role?{"X-Kemai-Role":role}:{};
}
async function api(path,data,signal){
  const options=data===undefined?{}:{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)};
  const r=await fetch(path,{...options,headers:{...classroomHeaders(),...options.headers},signal}),res=await r.json();
  if(!r.ok)throw Object.assign(Error(res.error||"请求失败"),{status:r.status});
  return res;
}
function mergeChanges(base,ours,theirs){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function merge(a,b,c){
    if(same(a,b))return c;
    if(same(a,c)||same(b,c))return b;
    if([a,b,c].every(Array.isArray) && [a,b,c].every(list=>list.every(item=>item&&typeof item.id==="string"))){
      const ids=list=>list.map(item=>item.id),old=ids(a),my=ids(b),their=ids(c);
      const stable=list=>list.filter(id=>old.includes(id));
      const ordered=list=>old.filter(id=>list.includes(id));
      const myMoved=!same(stable(my),ordered(my)),theirMoved=!same(stable(their),ordered(their));
      if(myMoved&&theirMoved&&!same(stable(my),stable(their)))throw Object.assign(Error("同一组课次顺序已被同时修改"),{name:"MergeConflict"});
      const order=unique(myMoved?[...my,...their]:[...their,...my]);
      const index=list=>new Map(list.map(item=>[item.id,item])),[x,y,z]=[a,b,c].map(index);
      return order.map(id=>merge(x.get(id),y.get(id),z.get(id))).filter(v=>v!==undefined);
    }
    const object=v=>v&&typeof v==="object"&&!Array.isArray(v);
    if(object(b)&&object(c)&&(a===undefined||object(a))){
      const out=Object.create(null);
      for(const k of unique([...Object.keys(b),...Object.keys(c)])){
        const v=merge(a?.[k],Object.hasOwn(b,k)?b[k]:undefined,Object.hasOwn(c,k)?c[k]:undefined);if(v!==undefined)out[k]=v;
      }
      return out;
    }
    throw Object.assign(Error("同一项内容已被另一窗口修改"),{name:"MergeConflict"});
  }
  return merge(base,ours,theirs);
}
function showConflict(conflict,retained){
  openDlg("需要核对同时修改的内容","<p>"+esc(conflict.message)+"。可以下载本次修改，再读取最新版核对。</p>"+button("下载我的版本","conflictDownload")+button("读取最新版","reloadClassroom","","btn primary"));
  actions.conflictDownload=()=>Materials.download(JSON.stringify(retained,null,2),"课脉-我的修改.json","application/json");
  actions.reloadClassroom=async()=>{if(editingDraft())await persistDraft();location.reload()};
}
const extendedExample=new URLSearchParams(location.search).get("example")==="extended";
const sampleSuffix=extendedExample?".extended":"";
const localKey="kemai.classroom.v1"+sampleSuffix,progressKey="kemai.learning.v1"+sampleSuffix;
const expandedLink='<a class="small" href="./?example=extended" target="_blank" rel="noopener">打开 32 门课扩展示例 ↗</a>';
const offlineRelease="https://github.com/dingyuzero/kemai-curriculum/releases/latest";
function initial(){return Workspace.sample();}
const live=()=>session.mode==="classroom";
const canEdit=()=>role==="teacher" && session.role!=="student";
async function commit(which,change,message){
  if(pending){notice("正在保存上一项修改");return false}
  if(which==="workspace"&&!canEdit()){notice("请切换到教师视图。");return false}
  pending=true;
  try{
    const isW=which==="workspace",base=isW?W:P;
    let copy=structuredClone(base);
    change(copy);
    if(live()){
      const rk=isW?"rev":"progressRev";
      let r;
      try{r=await api("/api/"+which,{rev:session[rk],body:copy})}
      catch(error){
        if(error.status!==409)throw error;
        const fresh=await api("/api/session"),current=isW?Workspace.load(fresh.workspace):fresh.progress;
        try{copy=mergeChanges(base,copy,current)}
        catch(conflict){
          showConflict(conflict,copy);return false;
        }
        r=await api("/api/"+which,{rev:fresh[rk],body:copy});
      }
      session[rk]=r.rev;
    }else{
      try{copy=await BrowserStore.save(isW?localKey:progressKey,base,copy,isW?Workspace.load:x=>x)}
      catch(error){if(error.name!=="MergeConflict")throw error;showConflict(error,copy);return false}
    }
    if(isW)W=copy;else P=copy;
    if(message)notice(message);
    return true;
  }finally{pending=false;}
}
const saveW=(change,msg)=>commit("workspace",change,msg);
const saveP=(change,msg)=>commit("progress",change,msg);
function go(page){if(editingDraft())persistDraft();state.page=page;window.scrollTo(0,0);render();if(!$("#dialog").open)$("#page").focus({preventScroll:true});}
actions.nav=id=>{if(role==="student"&&["studio","diagnosis","plan"].includes(id))return;go(id)};
function shell(){
  const nav=(id)=>`<button ${state.page===id?'aria-current="page"':""} class="navbutton ${state.page===id?"active":""}" data-act="nav" data-id="${id}">${ic(id)}${labels[id]}</button>`;
  const offlineLink=location.protocol==="https:"?`<a class="ghost offlineLink" href="${offlineRelease}" target="_blank" rel="noopener">${ic("export")}下载离线版</a>`:"";
  $("#rail").innerHTML=`<div class="brand"><img src="icon.svg" alt=""><div><strong>课脉</strong><small>培养方案工作台</small></div></div><div class="navgroup">学院工作区</div>${nav("atlas")}${canEdit()?nav("diagnosis")+nav("studio")+nav("plan"):""}<div class="navgroup">课堂与学习</div>${nav("learn")}<div class="brandfoot">${offlineLink}${button("工作区说明","about","","ghost","help")}<small>${live()?"共享课堂 · 本机服务":"本浏览器 · 独立工作区"}</small></div>`;
  $("#top").innerHTML=`<div class="crumb"><b>${esc(W.school)}</b><span class="tail">　/　${esc(W.college)}</span></div><div class="topright"><span class="avatar">${role==="teacher"?"教":"学"}</span>${session.role==="student"?tag("学生端"):`<select id="role" aria-label="切换教师或学生视图">${opts([["teacher","教师视图"],["student","学生视图"]],role)}</select>`}${button("说明","about","","small mobileLabel")}</div>`;
}
let analyzedWorkspace=null;
function render(){
  if(graphInstance){graphInstance.destroy();graphInstance=null}
  if(analyzedWorkspace!==W){
    analysis=Curriculum.analyze(W.courses,W.aliases,W.foundations);
    analyzedWorkspace=W;
  }
  shell();renderers[state.page]();
}
actions.about=()=>openDlg("工作区说明",`<p>课脉用同一份课次记录生成课程图谱、衔接诊断、培养方案与师生技能树。当前专业为${esc(W.program)}。</p><div class="note">${extendedExample?"扩展示例含 8 门公开资料中的课程名称和 24 门自拟课程，覆盖八个学期。":"主案例的 8 门课程名称依据北语公开授课资料。"} 课程编号、学期、知识点、示例活动与学分均为演示设定。完整培养方案以学院公示为准。</div><p><a href="https://xlrzkx.blcu.edu.cn/info/1108/4180.htm" target="_blank" rel="noreferrer">学院培养方案公示</a>　<a href="https://etc.blcu.edu.cn/info/1043/2304.htm" target="_blank" rel="noreferrer">参赛通知</a></p>${extendedExample?"":expandedLink}<h3>数据与课堂</h3><p>${live()?"本机服务使用 SQLite 保存学院方案。相同课堂的学生可以看到教师更新的图谱，在自己的浏览器身份下记录学习。":"当前数据保存在此浏览器。同一设备可切换角色试用。运行随作品提供的本机启动器，可连接独立学生端与本机模型。"} 同一知识点的教学层级分为引入、应用、迁移。</p>${location.protocol==="https:"?`<p><a href="${offlineRelease}" target="_blank" rel="noopener">下载离线版与使用说明</a></p>`:""}${canEdit()?button("备份学院方案","backup","","btn","export")+button("载入学院方案","restore","","btn","layers"):""}${live()&&session.studentLink&&canEdit()?`<label class="field">学生入口（在另一浏览器或无痕窗口打开）<input readonly value="${esc(session.studentLink)}"></label>`:""}`);
actions.backup=()=>Materials.download(JSON.stringify(W,null,2),"课脉-学院方案.json","application/json");
actions.selectCourse=id=>{state.course=id;state.lesson="";state.focusLesson="";state.focusConcept="";render()};
actions.courseGraph=id=>{state.course=id;state.graph="course";state.focusLesson="";state.focusConcept="";go("atlas")};
actions.viewMode=id=>{state.graph=id;render()};
actions.showDiag=id=>{state.diff=id||"缺口";state.diagCourse="";go("diagnosis")};
actions.newCourse=()=>{state.studio="new";go("studio")};
actions.showSyllabus=id=>{state.course=id;state.planView="course";go("plan")};
const pageSize=16;
const searchFocus=new Map();
actions.search=()=>{
  openDlg("查找课程或知识点",`<label class="field">课程、课次、知识点或其同义词<input id="finder" type="search" placeholder="例如：反应时间、统计功效" autocomplete="off"></label><div class="rowline"><span id="resultInfo" class="meta"></span><div id="resultNav" class="actions"></div></div><div id="found" class="searchResults"></div>`);
  let page=0;
  const update=()=>{
    const query=Curriculum.norm($("#finder").value),canonical=analysis.canon(query);
    const matches=s=>query && [query,canonical].some(t=>Curriculum.norm(s).includes(t)||analysis.canon(s).includes(t));
    const results=[];
    for(const c of W.courses){
      if(!query || matches(c.name+" "+c.code)) results.push({course:c,title:c.name,detail:c.code+" · 第 "+c.term+" 学期",label:"课程"});
    }
    if(query)for(const r of analysis.rows){
      const taught=r.l.teach.filter(t=>matches(t.name)).map(t=>t.name);
      const needs=r.l.needs.filter(matches);
      if(!taught.length && !needs.length && !matches(r.l.title))continue;
      const words=unique([...taught,...needs]);
      results.push({r,title:lineInfo(r),detail:words.length?words.join("、"):"课次主题匹配",
        label:taught.length&&needs.length?"教授 / 使用":taught.length?"教授":needs.length?"使用":"课次",focus:taught[0]||""});
    }
    const pages=Math.max(1,Math.ceil(results.length/pageSize));page=Math.min(page,pages-1);
    $("#resultInfo").textContent=results.length+" 个结果"+(pages>1?" · 第 "+(page+1)+" / "+pages+" 页":"");
    const nav=$("#resultNav");nav.replaceChildren();
    if(pages>1)for(const [label,step] of [["上一页",-1],["下一页",1]]){
      const b=document.createElement("button");b.className="small";b.textContent=label;b.disabled=page+step<0||page+step>=pages;
      b.onclick=()=>{page+=step;update()};nav.append(b);
    }
    searchFocus.clear();
    $("#found").innerHTML=results.slice(page*pageSize,(page+1)*pageSize).map(x=>{
      if(x.r)searchFocus.set(x.r.k,x.focus);
      const act=x.course?"foundCourse":"foundLesson",id=x.course?x.course.id:x.r.k;
      return `<button class="searchResult" data-act="${act}" data-id="${esc(id)}"><span class="tag">${esc(x.label)}</span><span><strong>${esc(x.title)}</strong><small>${esc(x.detail)}</small></span></button>`;
    }).join("")||'<p class="empty">未找到匹配的课程或课次。</p>';
  };
  $("#finder").oninput=()=>{page=0;update()};
  $("#finder").onkeydown=e=>{if(e.key==="Enter")$("#found button")?.click()};
  update();$("#finder").focus();
};
actions.foundCourse=id=>{actions.close();state.course=id;state.graph="college";state.focusLesson="";go("atlas")};
actions.foundLesson=k=>{
  const r=analysis.rowMap.get(k);
  state.course=r.c.id;state.graph="course";state.focusLesson=r.l.id;
  state.focusConcept=$("#finder")?searchFocus.get(k)||"":"";go("atlas");showLesson(r,state.focusConcept);
};
function showLesson(r,concept=""){
  const l=r.l,needs=analysis.needsByRow.get(r.k);
  const supply=needs.map(n=>{
    const supplied=unique(n.eligible.map(p=>p.c.name+"第"+(p.i+1)+"课"));
    const entry=n.baseline ? "入学基础 · "+n.baseline.evidence : "";
    return `<div class="needLine"><div><b>${esc(n.label)}</b> ${tag(Curriculum.levels[n.level],"gray")} ${n.reason?tag(n.reason,"warn"):""}</div><small>${esc([entry,...supplied].filter(Boolean).join("；")||"已录入的在先课次中尚无合适来源。")}</small></div>`;
  }).join("");
  openDlg(concept||l.title,`<div class="meta">${esc(lineInfo(r))}${l.week?" · 教学周 "+l.week:""}</div><div><div class="sec">本课教授</div><div class="chips">${l.teach.map(t=>tag(t.name+" · "+Curriculum.levels[t.level])).join("")}</div></div><div><div class="sec">本课需要与铺垫来源</div>${supply||'<span class="meta">未列先修知识</span>'}</div><div class="mutebox"><b>${esc(evidenceLabel(l))}</b><p>${esc(l.source||"教师自定义")}</p>${(l.revisions||[]).map(x=>'<p class="revisionNote">教师修订　'+esc(x.note)+'</p>').join("")}${l.origin?'<small>'+esc(l.origin)+'</small>':""}</div>${l.activity?'<p>课堂活动　'+esc(l.activity)+'</p>':""}${l.assessment?'<p>评价任务　'+esc(l.assessment)+'</p>':""}<div class="actions">${button("查看课堂进度","jumpLearn",r.k,"btn","learn")}${canEdit()?button("编辑课次","editLesson",r.k,"btn","edit"):""}</div>`);
}
actions.jumpLearn=k=>{if($("#dialog").open)actions.close();const r=analysis.rowMap.get(k);state.course=r.c.id;state.lesson=r.l.id;state.focusLesson=r.l.id;go("learn")};
function graph(container,mode,course=selected()){
  const records=role==="teacher"?W.taught:(P[state.profile]||{});
  const progress=new Map(course.lessons.map(l=>[l.id,Curriculum.lessonProgress(l,records[kOf(course,l)],analysis.canon)]));
  graphInstance=Atlas.mount(container,{
    mode,courses:W.courses,edges:analysis.edges,selected:course.id,course,canon:analysis.canon,evidenceLabel,
    focusLessonId:state.focusLesson,focusConcept:state.focusConcept,
    isLit:(lessonId,point)=>progress.get(lessonId)?.covers(point)||false,
    onSelect:id=>actions.selectCourse(id),
    onEdge:(from,to)=>actions.edge(from+"/"+to),
    onConcept:(name,lid)=>{const r=analysis.rowMap.get(course.id+"/"+lid);if(r)showLesson(r,name)}
  });
}
function inspector(c){
  const pre=analysis.edges.filter(e=>e.to===c.id),post=analysis.edges.filter(e=>e.from===c.id);
  const links=(list,field)=>list.length?list.slice(0,8).map(e=>button(cn(e[field]).name,"edge",e.from+"/"+e.to,"chip")).join("")+(list.length>8?button("全部 "+list.length+" 门","edgeList",(field==="from"?"in/":"out/")+c.id,"chip"):""):'<span class="meta">当前记录中暂无</span>';
  return `<div class="code">${esc(c.code)}　/　第 ${c.term} 学期</div><h3>${esc(c.name)}</h3><span class="pill">${esc(c.group)}</span><div class="line"></div><p>${esc(c.goal)}</p><div class="sec">提供铺垫的课程</div><div class="chips">${links(pre,"from")}</div><div class="sec">承接本课的课程</div><div class="chips">${links(post,"to")}</div><div class="line"></div><div class="actions">${state.graph==="college"?button("展开课内图谱","courseGraph",c.id,"small","node"):button("课堂技能树","jumpLearn",kOf(c,c.lessons[0]),"small","learn")}${canEdit()?button("生成大纲","showSyllabus",c.id,"small","plan"):""}</div>`;
}
function recordEvidence(l){return '<p><small>'+esc(evidenceLabel(l)+(l.origin?" · "+l.origin:""))+'</small><br>'+esc(l.source||"教师自定义")+'</p>'+(l.revisions||[]).map(x=>'<p class="revisionNote">教师修订　'+esc(x.note)+'</p>').join("")}
actions.edge=id=>{
  const e=analysis.links.get(id);
  openDlg("课程衔接依据",`<h3>${esc(cn(e.from).name)}　→　${esc(cn(e.to).name)}</h3><p class="helpText">以下是教学记录中的概念衔接。相同概念可以有多个铺垫来源。</p>${e.evidence.map(({n,p,r,required},i)=>`<details class="evidencePair" ${i===0?"open":""}><summary><b>${esc(n)}</b>　${esc(p.c.code)} 第 ${p.i+1} 课 → ${esc(r.c.code)} 第 ${r.i+1} 课</summary><div><span class="tag">提供 · ${Curriculum.levels[p.level]}</span><strong>${esc(lineInfo(p))}</strong>${recordEvidence(p.l)}</div><div><span class="tag blue">使用 · ${Curriculum.levels[required]}</span><strong>${esc(lineInfo(r))}</strong>${recordEvidence(r.l)}</div>${button("定位到需求课次","foundLesson",r.k,"small")}</details>`).join("")}`);
};
function metric(label,num,icon,sw,fg,act,id){
  return `<button class="stat" data-act="${act}" data-id="${id}"><span class="sym" style="--sw:${sw};--fg:${fg}">${ic(icon)}</span><span><small>${label}</small><strong>${num}</strong></span></button>`;
}
renderers.atlas=()=>{
  const c=selected(), gs=analysis.gaps, os=analysis.overlaps.filter(o=>o.kind==="同层重叠"&&!isReviewed(o));
  $("#page").innerHTML=hero("学院工作区 · 培养方案设计","课程关系图谱","沿着课程之间的知识连接，查看学生在哪里获得铺垫，又将在哪里使用它。",button("查找知识点","search","","btn","search")+(canEdit()?button("导入课程","newCourse","","btn primary","add"):""))+
  '<div class="stats">'+metric("纳入课程",W.courses.length,"layers","#e6f1e6","#4c7857","search","")+metric("知识点",analysis.names.size,"node","#ece9f8","#70639c","conceptDirectory","")+metric("课程衔接",analysis.edges.length,"link","#e5eff5","#497a90","edgeList","")+metric("先修待核",gs.length,"flag","#fff0d9","#aa7726",canEdit()?"showDiag":"gapList","缺口")+'</div>'+
  `<section class="panel mapPanel"><div class="mapHead sectionhead"><div><h2>知识地图</h2><span class="meta">${esc(W.program)} · 课程群</span></div><div class="toolset">${!extendedExample&&W.courses.length<=12?expandedLink:""}${segments([["college","课程关系"],["matrix","学院矩阵"],["course","课内知识"]],state.graph,"viewMode")}${state.graph==="matrix"?'<select id="matrixGroup" aria-label="矩阵分组方式">'+opts([["term","按学期"],["group","按课程模块"]],state.matrixGroup||"term")+'</select>':'<select id="chooseCourse" aria-label="聚焦课程">'+opts(choices(),c.id)+'</select>'}</div></div>${state.graph==="matrix"?'<div id="matrixBody"></div>':`<div class="mapBody"><div class="graphArea"><div id="graph"></div>${state.graph==="college"?showPairEvidence(c):""}</div><aside class="inspector">${inspector(c)}</aside></div>`}</section>`+
  (canEdit()?`<div class="below sectionhead"><h2>教学衔接提示</h2>${button("全部诊断","showDiag","缺口","small")}</div><div class="two" style="margin-top:11px">${gs.length?gapCard(gs[0]):'<div class="card">当前未发现先修缺口。</div>'}${os.length?overlapCard(os[0]):'<div class="card">当前没有待核同层重复。</div>'}</div>`:"");
  if(state.graph==="matrix")renderMatrix();else graph($("#graph"),state.graph);
};
function gapExplanation(g){
  const level=Curriculum.levels[g.required];
  const reasons={
    "缺少铺垫":"当前课程群没有教授该概念的课次。",
    "铺垫过晚":"有课次教授该概念，但开设时间晚于需求，或同一课次同时列为先修。",
    "先修层级不足":"已录入的来源中，尚无能及时提供「"+level+"」层级的课次。",
    "同学期待核时序":"同学期有可能的来源，现有教学周不足以确定先后。可以补录两课的教学周。",
    "修读性质待核":"提供铺垫的课程尚未标明必修或选修。核定修读性质后可重新判断覆盖范围。",
    "仅选修课覆盖":"目前只有选修课程提供合格铺垫，未修读该课的学生可能需要其他来源。"
  };
  return reasons[g.reason]||g.reason;
}
function gapCard(g){
  return `<article class="issue">${tag(g.reason,"warn")}<h3>${esc(g.label||g.n)}</h3><p>${esc(lineInfo(g))}</p><div class="sec">${esc(gapExplanation(g))}</div>${button("查看与修订","fixGap",g.k+"|"+g.n,"small")}</article>`;
}
function overlapSignature(o){
  return JSON.stringify([...o.a,...o.b].map(r=>[r.k,r.level,r.l.title,r.l.source,r.l.activity,r.l.assessment]).sort((a,b)=>a[0].localeCompare(b[0])));
}
function isReviewed(o){return !!W.reviews[o.sig]&&(!W.reviewNotes[o.sig]||W.reviewNotes[o.sig].signature===overlapSignature(o));}
function overlapCard(o){
  const reviewed=isReviewed(o);
  return `<article class="issue ${o.kind==="同层重叠"?"violet":"green"}">${tag(reviewed?"已确认复现":o.kind,o.kind==="同层重叠"?"violet":"")}<h3>${esc(o.n)}</h3><p>${esc(o.a[0].c.name)}　×　${esc(o.b[0].c.name)}</p><div class="sec">${esc(o.a.map(x=>Curriculum.levels[x.level]).join("、"))}　/　${esc(o.b.map(x=>Curriculum.levels[x.level]).join("、"))}</div>${button("比较两门课程","overlap",o.sig,"small")}</article>`;
}
renderers.diagnosis=()=>{
  const filter=state.diagCourse,applies=o=>!filter||o.a[0].c.id===filter||o.b[0].c.id===filter;
  const groups={
    "缺口":analysis.gaps.filter(g=>!filter||g.c.id===filter),
    "重叠":analysis.overlaps.filter(o=>applies(o)&&o.kind==="同层重叠"&&!isReviewed(o)),
    "递进":analysis.overlaps.filter(o=>applies(o)&&o.kind!=="同层重叠"),
    "已核":analysis.overlaps.filter(o=>applies(o)&&o.kind==="同层重叠"&&isReviewed(o))
  };
  const titles={缺口:"先修待核",重叠:"同层重叠",递进:"层级复现",已核:"已核复现"};
  const tabs=Object.entries(titles).map(([id,title])=>[id,title+" "+groups[id].length]);
  const list=groups[state.diff]||groups["缺口"],size=18;
  state.diagPage=Math.min(state.diagPage||0,Math.max(0,Math.ceil(list.length/size)-1));
  const visible=list.slice(state.diagPage*size,(state.diagPage+1)*size);
  const pageNav=list.length>size?`<div class="actions">${state.diagPage?button("上一页","diagPage",String(state.diagPage-1),"small"):""}<span class="meta">${state.diagPage+1} / ${Math.ceil(list.length/size)}</span>${(state.diagPage+1)*size<list.length?button("下一页","diagPage",String(state.diagPage+1),"small"):""}</div>`:"";
  $("#page").innerHTML=hero("教学协同","课程衔接诊断","核对需求原文、实际教学周和教学层级，再决定调整课程或确认已有基础。",button("比较课程","compare","","btn","layers")+button("术语对齐","aliases","","btn","settings")+button("入学基础","foundations","","btn","studio"))+
  `<div class="toolbar">${segments(tabs,state.diff,"diff")}<select id="diagCourse" aria-label="筛选诊断课程">${opts([["","全部课程"],...choices()],filter)}</select></div><div class="rowline skip"><span class="meta">${list.length} 条记录</span>${pageNav}</div><div class="three">${visible.map(state.diff==="缺口"?gapCard:overlapCard).join("")||'<div class="card">当前范围没有此类记录。</div>'}</div>`;
};
actions.diagPage=id=>{state.diagPage=Number(id);render()};
actions.diff=id=>{state.diff=id;state.diagPage=0;render()};
actions.overlap=sig=>{
  const o=analysis.overlaps.find(o=>o.sig===sig);
  const block=g=>g.map(r=>`<div class="mutebox"><span class="meta">${esc(lineInfo(r))}</span><h3>${esc(o.n)} · ${Curriculum.levels[r.level]}</h3>${recordEvidence(r.l)}${button("编辑课次","editLesson",r.k,"small")}</div>`).join("");
  const reviewed=isReviewed(o),previous=W.reviewNotes[sig];
  const note=o.kind==="同层重叠"?(previous&&!reviewed?'<p class="note">教学依据已变更，请结合本次记录重新判断。</p>':"")+'<label class="field">复习安排与协调意见（选填）<textarea id="reviewNote" rows="2" placeholder="例如：前课辨认概念，后课用新例子检验保留情况。">'+esc(previous?.note||"")+'</textarea></label>':"";
  openDlg("比较课程中的同一概念",block(o.a)+block(o.b)+note+(o.kind==="同层重叠"?button(reviewed?"重新列为待核":"确认有意复习","review",sig,"btn primary","check"):""));
};
actions.review=async sig=>{
  const o=analysis.overlaps.find(x=>x.sig===sig),reviewed=isReviewed(o),note=$("#reviewNote").value.trim();
  if(await saveW(w=>{if(reviewed){delete w.reviews[sig];delete w.reviewNotes[sig]}else{w.reviews[sig]=true;w.reviewNotes[sig]={note,signature:overlapSignature(o),date:new Date().toISOString().slice(0,10)}}},"已更新教学判断")){actions.close();render()}
};
function supplement(l,g,note){
  const point=l.teach.find(p=>analysis.canon(p.name)===g.n);
  if(point)point.level=Math.max(point.level,g.required);else l.teach.push({name:g.label,level:g.required});
  if(note){l.revisions=[...(l.revisions||[]),{concept:g.label,level:g.required,note,date:new Date().toISOString().slice(0,10)}];
    l.activity=[l.activity,note].filter(Boolean).join(" ");}
}
function previewSupplement(g){
  const row=analysis.rowMap.get($("#fixTarget").value),lesson=structuredClone(row.l);
  supplement(lesson,g,"");
  const courses=W.courses.map(c=>c.id!==row.c.id?c:{...c,lessons:c.lessons.map(l=>l.id===lesson.id?lesson:l)});
  const after=Curriculum.analyze(courses,W.aliases,W.foundations);
  const before=analysis.gaps.filter(v=>v.n===g.n),still=new Set(after.gaps.filter(v=>v.n===g.n).map(v=>v.k));
  const solved=before.filter(v=>!still.has(v.k));
  const oldOverlap=new Set(analysis.overlaps.map(o=>o.sig));
  const flagged=after.overlaps.filter(o=>o.n===g.n&&o.kind==="同层重叠"&&!oldOverlap.has(o.sig));
  const out=$("#fixPreview");
  out.innerHTML='<div class="sec">如果采用这项增补</div><p><b>'+esc(g.label)+'</b> 的先修待核 '+before.length+' → '+still.size+' 项。</p>'+
    (solved.length?'<small>可覆盖　'+esc(solved.map(lineInfo).join("、"))+'</small>':'')+
    (flagged.length?'<p class="statusText">同时新增同层重叠　'+esc(flagged.map(o=>o.a[0].c.name+" × "+o.b[0].c.name).join("、"))+'</p>':'');
}
actions.fixGap=id=>{
  const split=id.indexOf("|"),g=analysis.gaps.find(g=>g.k===id.slice(0,split)&&g.n===id.slice(split+1));
  if(!g){notice("这条诊断已随课程记录更新。");render();return;}
  const earlier=analysis.rows.filter(r=>analysis.before(r,g)&&(r.c.id===g.c.id||r.c.kind==="必修"));
  const otherNeeds=new Set(g.l.needs.map(n=>analysis.canon(n)));
  const rank=r=>3*r.l.teach.filter(t=>otherNeeds.has(analysis.canon(t.name))).length+(r.c.group===g.c.group?1:0)+(r.c.id!==g.c.id ? 0.5 : 0);
  const priority=[...earlier].sort((a,b)=>rank(b)-rank(a)||b.i-a.i)[0]?.k;
  const existing=g.sources.map(r=>`<div class="needLine"><div>${tag(Curriculum.levels[r.level],"gray")} ${esc(lineInfo(r))}　${r.l.week?"第 "+r.l.week+" 教学周":"教学周未填"} · ${esc(r.c.kind)}</div>${button("编辑来源课次","editLesson",r.k,"small")}${r.c.kind==="未标注"?button("核定修读性质","courseSettings",r.c.id,"small"):""}</div>`).join("");
  openDlg("修订先修铺垫",`<div>${tag(g.reason,"warn")}<h3 style="margin-top:8px">${esc(g.label)}</h3><p>${esc(lineInfo(g))}　·　所需层级：${Curriculum.levels[g.required]}</p></div><p class="note">${esc(gapExplanation(g))}</p><div class="mutebox"><b>需求依据</b>${recordEvidence(g.l)}</div>${existing?'<div><div class="sec">已记录的教授来源</div>'+existing+'</div>':""}${earlier.length?`<label class="field">补入较早课次<select id="fixTarget">${opts(earlier.map(r=>[r.k,lineInfo(r)]),priority)}</select></label><div id="fixPreview" class="revisionPreview" aria-live="polite"></div><label class="field">增补教学活动<textarea id="fixNote" rows="2">${esc("安排“"+g.label+"”的"+Curriculum.levels[g.required]+"活动，以实例核对学习表现。")}</textarea></label>${button("加入所选课次并重新诊断","applyGap",id,"btn primary","check")}`:'<p>当前没有可选的在先课次，可调整学期或复核课程需要。</p>'}<div class="actions">${button("编辑需求课次","editLesson",g.k,"small")}${button("登记为入学基础","newFoundation",id,"small")}</div>`);
  if(earlier.length){$("#fixTarget").onchange=()=>previewSupplement(g);previewSupplement(g)}
};
actions.applyGap=async id=>{
  const g=analysis.gaps.find(g=>g.k+"|"+g.n===id),[cid,lid]=$("#fixTarget").value.split("/"),note=$("#fixNote").value.trim();
  if(!note)throw Error("请写明此次增补的教学安排。");
  if(await saveW(w=>{
    const l=w.courses.find(c=>c.id===cid).lessons.find(l=>l.id===lid);
    supplement(l,g,note);
  },"已增补铺垫并重算课程衔接")){actions.close();render()}
};
actions.foundations=()=>{
  openDlg("共同入学基础",`<p>只登记该培养方向学生入学时已具备、且有依据的知识。系统按所需层级核对；超出认定层级的需求仍会提示。</p>${W.foundations.map((f,i)=>`<article class="mutebox"><div class="rowline"><b>${esc(f.name)} · ${Curriculum.levels[f.level]}</b>${button("移除","dropFoundation",String(i),"small")}</div><p>${esc(f.evidence)}</p></article>`).join("")||'<small>当前没有已登记的共同基础。</small>'}${button("登记入学基础","newFoundation","","btn","add")}`);
};
actions.newFoundation=id=>{
  const g=analysis.gaps.find(g=>g.k+"|"+g.n===id);
  openDlg("登记入学基础",`<div class="fields"><label>知识点<input id="entryName" value="${esc(g?.label||"")}"></label><label>可确认的层级<select id="entryLevel">${opts([[1,"引入"],[2,"应用"],[3,"迁移"]],g?.required||1)}</select></label><label class="full">认定依据<textarea id="entryEvidence" rows="3" placeholder="例如：入学诊断第 3 题及已完成的复核记录"></textarea></label></div>${button("保存并重新诊断","saveFoundation","","btn primary")}`);
};
actions.saveFoundation=async()=>{
  const f={name:$("#entryName").value.trim(),level:Number($("#entryLevel").value),evidence:$("#entryEvidence").value.trim()};
  if(!f.name||!f.evidence)throw Error("请填写知识点和认定依据。");
  if(await saveW(w=>{const i=w.foundations.findIndex(x=>analysis.canon(x.name)===analysis.canon(f.name));if(i<0)w.foundations.push(f);else w.foundations[i]=f},"已更新共同入学基础")){actions.close();render()}
};
actions.dropFoundation=async id=>{if(await saveW(w=>w.foundations.splice(Number(id),1),"已移除并重新诊断")){render();actions.foundations()}};
