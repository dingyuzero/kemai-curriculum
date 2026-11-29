let draft=null,rawText="",sourceFile="",agentMode="教材提取",agentOut="",draftSettings=null;
let designTopics="",designDepth=2;
let draftId="",targetCourse="",purpose="material",checkpoint=null,activeGeneration=null;
let draftTimer,writeQueue=Promise.resolve(),currentMaterialRead=0;
const sampleMaterial="第1讲 语音范畴知觉\n知识点：语音连续体、范畴边界\n活动：给连续变化的音节贴上类别标签，绘制辨认曲线。\n第2讲 母语经验与范畴学习\n先修：语音连续体、范畴边界\n重点：范畴学习、知觉训练\n比较训练前后辨认曲线的边界变化。";
const field=(label,id,value,type="text",extra="")=>`<label>${esc(label)}<input id="${id}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const evidenceLabels={heading:"原文目录",quote:"原文摘录",teacher:"教师核定",proposal:"设计建议",unmatched:"原文待核",sample:"演示教案"};
function evidenceLabel(l){
  return evidenceLabels[l.evidenceKind]||(l.source?.startsWith("演示教案")?"演示教案":"教师记录");
}
function metaForm(c){
  return `<div class="fields">${field("课程名称","cname",c.name)}${field("课程编号","ccode",c.code)}${field("开课学期","cterm",c.term,"number",'min="1" max="12"')}${field("课程模块","cgroup",c.group)}<label>修读性质<select id="ckind">${opts(Workspace.kinds.map(x=>[x,x]),c.kind||"未标注")}</select></label>${field("学分","ccredits",c.credits,"number",'min="0" step=".1"')}${field("学时","chours",c.hours,"number",'min="1" step="1"')}<label class="full">课程目标<textarea id="cgoal" rows="2">${esc(c.goal)}</textarea></label></div>`;
}
function rawMetadata(){
  return {name:$("#cname").value,code:$("#ccode").value,term:$("#cterm").value,kind:$("#ckind").value,group:$("#cgroup").value,credits:$("#ccredits").value,hours:$("#chours").value,goal:$("#cgoal").value};
}
function metadata(){
  const raw=rawMetadata();
  const c={...raw,name:raw.name.trim(),code:raw.code.trim(),term:Number(raw.term),credits:Number(raw.credits),hours:Number(raw.hours),group:raw.group.trim(),goal:raw.goal.trim()};
  if(!c.name||!Number.isInteger(c.term)||c.term<1||c.term>12||c.credits<0||!Number.isFinite(c.credits)||c.hours<1||!Number.isInteger(c.hours))throw Error("请填写课程名称、1–12 学期、有效学分及正整数学时。");
  return c;
}
const blankLesson=()=>({id:Materials.uid(),title:"",teach:[],needs:[],source:"",activity:"",assessment:"",evidenceKind:"teacher"});
function formatNeeds(l){return l.needs.map(n=>l.needLevels?.[n]>1?n+" | "+l.needLevels[n]:n).join("、")}
function rawLesson(l){
  return l.raw||{title:l.title,needs:formatNeeds(l),teach:l.teach.map(t=>t.name+" | "+t.level).join("\n"),week:l.week??"",hours:l.hours??"",
    source:l.source||"",activity:l.activity||"",assessment:l.assessment||"",evidenceKind:l.evidenceKind||(l.source?.startsWith("演示教案")?"sample":"teacher")};
}
function lessonForm(l,index="one"){
  const p="l"+index,raw=rawLesson(l);
  const evidenceOptions=Object.entries(evidenceLabels).filter(([id])=>id==="teacher"||id==="proposal"||id===raw.evidenceKind);
  return `<div class="fields">${field("课次主题",p+"title",raw.title)}<label>先修知识（顿号分隔，可写“概念 | 所需层级”）<input id="${p}needs" value="${esc(raw.needs)}"></label>${field("教学周（选填）",p+"week",raw.week,"number",'min="1" max="52"')}${field("本课学时（选填）",p+"hours",raw.hours,"number",'min=".01" step=".01"')}<label class="full">本课教授的知识点（每行一项，1 引入、2 应用、3 迁移）<textarea id="${p}teach" rows="3" placeholder="效应量 | 1">${esc(raw.teach)}</textarea></label><label class="full">材料依据或教师说明<textarea id="${p}source" rows="2">${esc(raw.source)}</textarea></label><label>依据类型<select id="${p}evidenceKind">${opts(evidenceOptions,raw.evidenceKind)}</select></label><div class="originNote"><small>${esc(l.origin||"")}</small></div>${field("课堂活动",p+"activity",raw.activity)}${field("评价任务",p+"assessment",raw.assessment)}</div>`;
}
function readNeeds(text){
  const needLevels=Object.create(null);
  for(const item of text.split(/[、，,；;\n]/).map(s=>s.trim()).filter(Boolean)){
    const [name,level="1",...extra]=item.split(/[|｜]/).map(s=>s.trim());
    if(!name||extra.length||!/^[123]$/.test(level))throw Error("先修层级可留空，或写成“概念 | 2”。");
    needLevels[name]=Math.max(needLevels[name]||1,Number(level));
  }
  return {needs:Object.keys(needLevels),needLevels};
}
const lessonKeys=["title","needs","teach","week","hours","source","activity","assessment","evidenceKind"];
function readLessonForm(index){
  return Object.fromEntries(lessonKeys.map(name=>[name,$("#l"+index+name).value]));
}
function valuesLesson(l,index="one"){
  const raw=readLessonForm(index),title=raw.title.trim();
  const teach=raw.teach.split(/\n/).map(s=>s.trim()).filter(Boolean).map(s=>{
    const [name,level="1",...extra]=s.split(/[|｜]/).map(v=>v.trim());
    if(!name||extra.length||!/^[123]$/.test(level))throw Error("知识点格式示例：效应量 | 1");
    return {name,level:Number(level)};
  });
  if(!title||!teach.length)throw Error("每一课需要课次主题和至少一个知识点。");
  const week=raw.week===""?null:Number(raw.week),hours=raw.hours===""?null:Number(raw.hours);
  if(week!==null&&(!Number.isInteger(week)||week<1||week>52))throw Error("教学周需为 1–52 的整数。");
  if(hours!==null&&(!Number.isFinite(hours)||hours<=0))throw Error("课次学时须大于零。");
  const {raw:unused,...prior}=l;
  let evidenceKind=raw.evidenceKind;
  if(["quote","heading"].includes(evidenceKind)&&raw.source!==l.source)evidenceKind="teacher";
  return {...prior,title,teach,week,hours,...readNeeds(raw.needs),source:raw.source.trim(),
    evidenceKind,activity:raw.activity.trim(),assessment:raw.assessment.trim()};
}
const blankMeta=()=>({name:"",code:"",term:1,kind:"未标注",group:"专业课程",credits:1,hours:16,goal:""});
const draftScope=()=>live()?"shared-classroom":"browser-preview"+sampleSuffix;
function editingDraft(){return Boolean(draftId && $("#newCourseEditor")?.dataset.draftId===draftId)}
function captureDraft(){
  if(!editingDraft())return;
  if(!targetCourse)draftSettings=rawMetadata();
  rawText=$("#rawText").value;agentOut=$("#agentOut")?.value??agentOut;
  purpose=$("#materialPurpose")?.value||purpose;
  designTopics=$("#designTopics")?.value??designTopics;designDepth=Number($("#designDepth")?.value||designDepth);
  if(draft)draft.forEach((l,i)=>{if($("#l"+i+"title"))l.raw=readLessonForm(i)});
}
function snapshot(){
  return structuredClone({id:draftId,scope:draftScope(),updated:Date.now(),settings:draftSettings,targetCourse,rawText,sourceFile,agentMode,agentOut,purpose,designTopics,designDepth,checkpoint,lessons:draft||[]});
}
function draftStatus(text){const el=$("#draftStatus");if(el)el.textContent=text;}
function persistDraft(){
  clearTimeout(draftTimer);
  if(!draftId)return writeQueue;
  captureDraft();
  const item=snapshot();
  if(!item.rawText&&!item.designTopics&&!item.lessons.length&&!item.settings.name&&!item.agentOut)return writeQueue;
  writeQueue=writeQueue.catch(()=>{}).then(()=>DraftStore.put(item)).then(()=>{
    if(draftId===item.id)draftStatus("草案已保存到本浏览器");
  }).catch(()=>{if(draftId===item.id)draftStatus("浏览器未能保存，请先导出草案");});
  return writeQueue;
}
function dirtyDraft(){
  if(!editingDraft())return;
  draftStatus("草案保存中…");clearTimeout(draftTimer);
  draftTimer=setTimeout(persistDraft,450);
}
document.addEventListener("input",e=>{if(e.target.closest("#newCourseEditor"))dirtyDraft()});
window.addEventListener("pagehide",()=>{if(editingDraft())persistDraft()});
function stopGeneration(){
  if(activeGeneration)activeGeneration.controller.abort();
  activeGeneration=null;
}
async function switchDraft(item){
  if(editingDraft())await persistDraft();stopGeneration();
  currentMaterialRead++;clearTimeout(draftTimer);
  draftId=item.id;draftSettings=item.settings;targetCourse=item.targetCourse||"";
  designTopics=item.designTopics||"";designDepth=Number(item.designDepth)||2;
  draft=item.lessons||[];rawText=item.rawText||"";sourceFile=item.sourceFile||"";
  agentOut=item.agentOut||"";agentMode=item.agentMode||"教材提取";purpose=item.purpose||"material";checkpoint=item.checkpoint||null;
  state.studio="new";go("studio");
}
actions.newCourse=()=>switchDraft({id:Materials.uid(),settings:blankMeta()});
actions.extendCourse=id=>switchDraft({id:Materials.uid(),targetCourse:id,settings:{...blankMeta(),...Object.fromEntries(Object.keys(blankMeta()).map(k=>[k,cn(id)[k]]))}});
actions.studioList=async()=>{if(editingDraft())await persistDraft();state.studio="list";go("studio")};
actions.resumeDraft=async id=>{const data=await DraftStore.read(id);if(!data)throw Error("此草案已移除。");await switchDraft(data)};
actions.downloadDraft=()=>{captureDraft();Materials.download(JSON.stringify(snapshot(),null,2),(draftSettings.name||"课脉")+"-课程草案.json","application/json")};
actions.clearStoredDraft=async id=>{await DraftStore.remove(id);if(id===draftId){stopGeneration();draftId="";}library();notice("已移除这份草案")};
async function showSavedDrafts(root){
  try{
    const items=await DraftStore.list(draftScope());if(!root.isConnected||!items.length)return;
    root.innerHTML=`<section class="panel draftShelf"><div class="panelHead"><h2>我的课程草案</h2></div><div class="panelBody">${items.map(d=>`<div class="draftLine"><div><b>${esc(d.settings?.name||"未命名课程")}</b><small>${d.lessons.length} 个草案课次 · ${esc(new Date(d.updated).toLocaleString("zh-CN",{hour12:false}))}</small></div><div class="actions">${button("继续编辑","resumeDraft",d.id,"small")}${button("移除草案","clearStoredDraft",d.id,"small")}</div></div>`).join("")}</div></section>`;
  }catch{if(root.isConnected)root.textContent="此浏览器的草案存储暂不可用。";}
}
function library(){
  $("#page").innerHTML=hero("教学设计","课程工坊","建立或增补课程，审阅教材依据、知识层级和课次安排。",'<label class="btn">载入草案<input type="file" id="draftFile" accept=".json,application/json" class="visuallyHidden"></label>'+button("导入课程","newCourse","","btn primary","add"))+
  `<div id="draftShelf"></div><div class="toolbar"><label class="inline">查找课程　<input type="search" id="libraryQuery" placeholder="课名、编号或模块"></label><select id="libraryTerm" aria-label="筛选课程学期">${opts([["","全部学期"],...unique(W.courses.map(c=>c.term)).sort((a,b)=>a-b).map(t=>[t,"第 "+t+" 学期"])],"")}</select></div><div class="three" id="libraryCards"></div>`;
  const update=()=>{
    const q=Curriculum.norm($("#libraryQuery").value),term=$("#libraryTerm").value;
    const cs=W.courses.filter(c=>(!term||c.term===Number(term))&&Curriculum.norm([c.code,c.name,c.group].join(" ")).includes(q));
    $("#libraryCards").innerHTML=cs.map(c=>`<article class="card"><div class="rowline"><span class="code">${esc(c.code)}</span>${tag("第 "+c.term+" 学期")}</div><h2 style="margin:14px 0 7px">${esc(c.name)}</h2><p>${esc(c.goal)}</p><div class="sec">${esc(c.group)} · ${esc(c.kind)} · ${c.lessons.length} 课次 · ${c.hours} 学时</div><div class="actions">${button("编辑课程","openCourse",c.id,"small","edit")}${button("查看图谱","courseGraph",c.id,"small","node")}</div></article>`).join("")||'<div class="card">没有匹配的课程。</div>';
  };
  $("#libraryQuery").oninput=update;$("#libraryTerm").onchange=update;update();
  showSavedDrafts($("#draftShelf"));
}
function courseEditor(){
  const c=selected(),timing=Planning.lessonHours(c);
  const weeks=c.lessons.flatMap((l,i)=>l.week?[{i,week:l.week}]:[]);
  const weekConflict=weeks.find((v,i)=>i>0&&v.week<weeks[i-1].week);
  $("#page").innerHTML=hero("课程工坊 · 第 "+c.term+" 学期",c.name,c.goal,button("返回课程库","studioList")+button("生成教学大纲","showSyllabus",c.id,"btn primary","plan"))+
  `<section class="panel"><div class="panelHead sectionhead"><div><h2>课程与课次</h2><div class="meta">${esc(c.code)} · ${esc(c.kind)} · ${c.credits} 学分 · ${c.hours} 学时 · ${c.lessons.length} 课次</div></div><div class="actions">${button("课程设置","courseSettings",c.id,"small","settings")}${button("从教材增补","extendCourse",c.id,"small","studio")}${button("增加课次","addLesson",c.id,"small","add")}</div></div><div class="panelBody">${weekConflict?'<p class="note">第 '+(weekConflict.i+1)+' 课登记的教学周早于前面的课次。请核对周次或排列顺序。</p>':""}${timing.conflict?'<p class="note">已分配 '+timing.assigned+' 学时，课程设置为 '+c.hours+' 学时。请核对总量或单节学时。</p>':""}${c.lessons.map((l,i)=>`<article class="lesson"><span class="ordinal">${String(i+1).padStart(2,"0")}</span><div><h3>${esc(l.title)}</h3><div class="chips" style="margin:8px 0">${l.teach.map(t=>tag(t.name+" · "+Curriculum.levels[t.level])).join("")}</div><p class="dim">先修　${esc(formatNeeds(l)||"无已列先修")}</p><small>${l.week?"教学周 "+l.week+"　":""}${timing.grid[i].hours!==null?(timing.grid[i].estimated?"建议 ":"")+timing.grid[i].hours+" 学时　":""}${esc(evidenceLabel(l))}</small></div><div class="actions">${i?button("上移","upLesson",kOf(c,l),"small"):""}${button("编辑","editLesson",kOf(c,l),"small")}</div></article>`).join("")}</div></section><p class="source below">${esc(c.sourceNote||"教师自定义课程")}　${c.sourceUrl?`<a href="${esc(c.sourceUrl)}" target="_blank" rel="noreferrer">课名来源</a>`:""}</p>`;
}
actions.openCourse=id=>{state.course=id;state.studio="edit";go("studio")};
actions.upLesson=async key=>{const [cid,lid]=key.split("/");if(await saveW(w=>{const ls=w.courses.find(c=>c.id===cid).lessons,i=ls.findIndex(l=>l.id===lid);if(i>0)[ls[i-1],ls[i]]=[ls[i],ls[i-1]]},"课次顺序已更新"))render()};
actions.courseSettings=id=>openDlg("课程设置",metaForm(cn(id))+button("保存课程设置","saveCourseMeta",id,"btn primary"));
actions.saveCourseMeta=async id=>{const info=metadata();if(await saveW(w=>Object.assign(w.courses.find(c=>c.id===id),info),"课程信息已保存")){actions.close();render()}};
actions.addLesson=id=>openDlg("增加课次",lessonForm(blankLesson())+button("添加到课程末尾","saveLesson",id+"/","btn primary"));
actions.editLesson=key=>{const r=analysis.rowMap.get(key);openDlg("编辑课次",lessonForm(r.l)+button("保存并更新图谱","saveLesson",key,"btn primary","check"))};
actions.saveLesson=async key=>{
  const [cid,lid]=key.split("/"),row=analysis.rowMap.get(key),l=valuesLesson(row?.l||blankLesson());
  if(await saveW(w=>{const lessons=w.courses.find(c=>c.id===cid).lessons;if(lid)lessons[lessons.findIndex(q=>q.id===lid)]=l;else lessons.push(l)},"课次与图谱已更新")){actions.close();render()}
};
function generationControls(){
  if(agentMode==="教材提取"&&purpose==="design")return `<div class="fields"><label>要教授的主题<input id="designTopics" value="${esc(designTopics)}" placeholder="如：选择性注意、工作记忆"></label><label>每个主题的课次<select id="designDepth">${opts([[1,"一课 · 引入"],[2,"两课 · 引入、应用"],[3,"三课 · 引入、应用、迁移"]],designDepth)}</select></label></div><p class="helpText">按指定主题安排教学层级，上一层级为下一阶段的先修。课程活动与评价以设计建议入稿。</p>${button("按主题生成课次","designLessons","","btn primary","layers")}`;
  if(agentMode==="教材提取")return '<p class="helpText">按目录、课次标题和知识点标记读取。明确写出的活动、评价和先修要求会保留。</p>'+button("提取课次草案","generate","","btn primary","layers");
  if(agentMode==="手工编排")return '<p class="helpText">为每节课填写重点、先修条件及课堂活动。</p>'+button("新建空白课次","manual","","btn primary","add");
  if(agentMode==="本机 AI"){
    if(!live())return '<p class="note">本机 AI 由本地工作台连接 Ollama。此网页可使用教材提取或智能体协作。</p>';
    const running=activeGeneration?.id===draftId;
    const label=checkpoint?.next>0&&!checkpoint.finished?"继续生成剩余批次":"用本机模型生成";
    const controls=running?button("暂停生成","stopAI","","btn"):button(label,"generateAI","","btn primary","spark");
    return `<p class="helpText">模型 ${esc(session.model)}。教材按段落分批，每完成一批即保留课次结果。</p>${controls}`;
  }
  return `<div class="stack"><p class="helpText">复制材料与任务到所选智能体，将返回的 JSON 粘贴或从文件读取。提交前可核对引用位置。</p><div class="actions">${button("复制智能体任务","agentPrompt","","btn","spark")}<label class="small">读取结果文件<input type="file" id="agentFile" accept=".json,.txt" class="visuallyHidden"></label></div><textarea id="agentOut" rows="4" placeholder='{"lessons":[…]}'>${esc(agentOut)}</textarea>${button("解析智能体结果","agentImport","","btn primary")}</div>`;
}
function newEditor(){
  const m=draftSettings||blankMeta(),target=targetCourse?cn(targetCourse):null;
  $("#page").innerHTML=hero("课程工坊",target?"增补「"+target.name+"」课次":"生成课程知识图谱","导入材料，审阅课次，再写入学院图谱。编辑中的草案单独保存。",button("返回课程库","studioList"))+
  `<div class="stack" id="newCourseEditor" data-draft-id="${esc(draftId)}">${target?`<div class="note">本次确认的课次将接在「${esc(target.name)}」现有 ${target.lessons.length} 课之后。</div>`:`<section class="panel"><div class="panelHead"><h2>课程信息</h2></div><div class="panelBody">${metaForm(m)}</div></section>`}<section class="panel"><div class="panelHead sectionhead"><h2>教材与教学意图</h2><div class="actions">${button("填入示例","sampleMat","","small")}<label class="small">读取教材<input type="file" id="fileMat" accept=".txt,.md,.docx,.pdf" class="visuallyHidden"></label></div></div><div class="panelBody stack"><div class="rowline"><label class="inline">输入类型　<select id="materialPurpose">${opts([["material","教材或课程大纲"],["design","自定义教学意图"]],purpose)}</select></label><span class="meta" id="draftStatus">${draftId?"本浏览器课程草案":""}</span></div><label class="field">教材摘录、目录或自定义要求 <small id="materialLabel">${esc(sourceFile||"支持 TXT、Markdown、Word 和文字版 PDF")}</small><textarea id="rawText" rows="7" placeholder="粘贴目录、正文，或描述希望学生完成的任务。">${esc(rawText)}</textarea></label>${segments([["教材提取",purpose==="design"?"按主题编排":"本地教材提取"],["本机 AI","本机 AI"],["智能体协作","智能体协作"],["手工编排","手工编排"]],agentMode,"agentMode")}<div id="genActions">${generationControls()}</div><div id="genStatus" class="statusText" aria-live="polite">${checkpoint&&!checkpoint.finished?"已完成 "+checkpoint.next+" / "+checkpoint.total+" 批。":""}</div></div></section><div id="draftZone">${draft?.length?draftHTML():""}</div></div>`;
}
renderers.studio=()=>state.studio==="new"?newEditor():state.studio==="edit"?courseEditor():library();
function draftHTML(){
  return `<section class="panel"><div class="panelHead sectionhead"><div><h2>审阅课次草案</h2><p class="meta">${draft.length} 个课次，按当前顺序加入。重新提取的结果追加在末尾。</p></div><div class="actions">${button("增加课次","extendDraft","","small","add")}${button("导出草案","downloadDraft","","small","export")}</div></div><div class="panelBody stack">${draft.map((l,i)=>`<details class="editorRow" ${i===0?"open":""}><summary>第 ${i+1} 课　${esc(rawLesson(l).title||"待填写")}　${tag(evidenceLabels[rawLesson(l).evidenceKind]||"待审阅",rawLesson(l).evidenceKind==="unmatched"?"warn":"gray")}</summary>${lessonForm(l,i)}<div class="actions">${i?button("上移","draftUp",String(i),"small"):""}${button("移除此课次","removeDraft",String(i),"small")}</div></details>`).join("")}${button(targetCourse?"确认并增补到已有课程":"确认并加入学院图谱","publishDraft","","btn primary","check")}</div></section>`;
}
function showDraft(scroll=true){
  const area=$("#draftZone");
  if(!area)return;
  area.innerHTML=draft?.length?draftHTML():"";
  if(scroll&&draft?.length)area.scrollIntoView({behavior:"smooth",block:"start"});
}
function addResults(ls,scroll=true){
  captureDraft();
  draft=[...(draft||[]),...ls];
  showDraft(scroll);
  persistDraft();
}
actions.sampleMat=()=>{
  if(!targetCourse&&!$("#cname").value.trim())$("#cname").value="语音知觉专题";
  $("#rawText").value=sampleMaterial;sourceFile="自拟教学材料";$("#materialLabel").textContent=sourceFile;dirtyDraft();
  notice("已填入两课样例。");
};
actions.agentMode=id=>{captureDraft();agentMode=id;newEditor();persistDraft()};
actions.generate=()=>{
  captureDraft();if(!rawText.trim())throw Error("请先输入教材内容。");
  const vocabulary=unique(analysis.rows.flatMap(r=>r.l.teach.map(t=>t.name)));
  const ls=Materials.extract(rawText,vocabulary,sourceFile);
  if(!ls.length)throw Error("未读到可以划分的课程内容。");
  if(purpose==="design")for(const l of ls)l.evidenceKind="proposal";
  addResults(ls);
};
actions.designLessons=()=>{captureDraft();addResults(Materials.design(designTopics,designDepth,rawText||draftSettings.goal));};
actions.manual=()=>addResults([blankLesson()]);actions.extendDraft=actions.manual;
actions.removeDraft=id=>{captureDraft();draft.splice(Number(id),1);showDraft(false);persistDraft()};
actions.draftUp=id=>{captureDraft();const i=Number(id);if(i>0)[draft[i-1],draft[i]]=[draft[i],draft[i-1]];showDraft(false);persistDraft()};
async function clipboardOrDialog(title,value){
 try{await navigator.clipboard.writeText(value);notice("已复制到剪贴板")}catch{openDlg(title,`<textarea rows="12" readonly>${esc(value)}</textarea>`)}
}
actions.agentPrompt=async()=>{
  captureDraft();if(!rawText.trim())throw Error("请提供教材或教学意图。");
  const res=await fetch("workflow.txt");if(!res.ok)throw Error("请通过本机启动器或托管网页打开智能体工作流。");
  const prompt=await res.text();
  await clipboardOrDialog("智能体任务",prompt+"\n\n"+JSON.stringify({course:draftSettings.name||"新课程",purpose,hours:draftSettings.hours,goal:draftSettings.goal,
    vocabulary:[...analysis.names],material:rawText},null,2));
};
actions.agentImport=()=>{
  captureDraft();const src=agentOut.trim().replace(/^```(?:json)?\s*|\s*```$/gi,"");
  let value;try{value=JSON.parse(src)}catch{throw Error("未能解析 JSON。请粘贴智能体返回的完整 lessons 对象。")}
  addResults(Materials.fromAgent(value,rawText,{filename:sourceFile,purpose}));
};
function materialSignature(text){
  let hash=2166136261;
  for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619)}
  return text.length+"-"+(hash>>>0);
}
function generationStatus(message){
  if(editingDraft()){
    $("#genStatus").textContent=message;
    if(agentMode==="本机 AI")$("#genActions").innerHTML=generationControls();
  }
}
actions.stopAI=()=>{stopGeneration();generationStatus("已暂停，已完成的课次留在草案中。");persistDraft()};
actions.generateAI=async()=>{
  if(activeGeneration?.id===draftId)return;
  captureDraft();const content=rawText,settings={...draftSettings},inputPurpose=purpose,filename=sourceFile;
  if(!content.trim())throw Error("请填写教材或想开设的课程。");
  const chunks=Materials.batches(content),signature=materialSignature([content,settings.name,settings.goal,settings.hours,inputPurpose].join("\n"));
  const job={id:draftId,controller:new AbortController()};
  const start=checkpoint?.signature===signature&&!checkpoint.finished?checkpoint.next:0;
  checkpoint={signature,next:start,total:chunks.length,finished:false};
  activeGeneration=job;
  try{
    for(let i=start;i<chunks.length;i++){
      generationStatus("本机模型正在读取第 "+(i+1)+" / "+chunks.length+" 批材料。");
      const chunk=chunks[i],vocabulary=[...analysis.names].sort((a,b)=>Number(chunk.text.includes(b))-Number(chunk.text.includes(a)));
      const res=await api("/api/extract",{name:settings.name,text:chunk.text,purpose:inputPurpose,goal:settings.goal,hours:settings.hours,
        batch:i+1,total:chunks.length,priorTitles:(draft||[]).map(l=>l.title).slice(-16),vocabulary},job.controller.signal);
      if(activeGeneration!==job||draftId!==job.id)return;
      const ls=Materials.fromAgent(res,chunk.text,{filename,purpose:inputPurpose,offset:chunk.offset,page:chunk.page});
      checkpoint.next=i+1;checkpoint.finished=checkpoint.next===chunks.length;
      addResults(ls,false);
      await writeQueue;
    }
    if(editingDraft())showDraft(true);
    generationStatus("各批材料已生成，请审阅课次、层级与原文。");
  }catch(error){
    if(error.name!=="AbortError"&&activeGeneration===job){
      generationStatus("生成停在第 "+(checkpoint.next+1)+" 批。已完成的课次可继续编辑。");
      notice(error.message);
    }
  }finally{
    if(activeGeneration===job){activeGeneration=null;if(editingDraft()&&agentMode==="本机 AI")$("#genActions").innerHTML=generationControls();persistDraft()}
  }
};
actions.publishDraft=async()=>{
  captureDraft();if(activeGeneration?.id===draftId)throw Error("生成正在进行，可先暂停再确认已完成课次。");
  if(!draft?.length)throw Error("请先增加至少一课。");
  const lessons=draft.map((l,i)=>{try{return valuesLesson(l,i)}catch(error){const row=$("#l"+i+"title")?.closest("details");if(row){row.open=true;row.scrollIntoView({block:"center"})}throw Error("第 "+(i+1)+" 课："+error.message)}});
  const id=targetCourse||Materials.uid(),m=targetCourse?cn(targetCourse):metadata();
  if(!m)throw Error("目标课程已变更，请在课程库中核对。");
  const c={...m,id,code:m.code||"CUS-"+String(W.courses.length+1).padStart(3,"0"),group:m.group||"自定义课程",lessons,
    sourceNote:sourceFile?"教师审阅材料 · "+sourceFile:"教师自定义或审阅课程",sourceUrl:""};
  const published=await saveW(w=>{
    if(targetCourse)w.courses.find(x=>x.id===id).lessons.push(...lessons);
    else w.courses.push(c);
  },targetCourse?"课次已增补到课程":"课程已加入学院图谱");
  if(!published)return;
  const savedId=draftId;clearTimeout(draftTimer);draftId="";await writeQueue;
  try{await DraftStore.remove(savedId)}catch{}
  draft=null;checkpoint=null;state.studio="list";state.course=id;state.graph="course";state.focusLesson=lessons[0].id;state.focusConcept="";go("atlas");
};
