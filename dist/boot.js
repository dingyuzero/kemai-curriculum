document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-act]");if(!b)return;
  const fn=actions[b.dataset.act];if(!fn)return;
  try{await fn(b.dataset.id,b)}catch(error){notice(error.message);const msg=$("#genStatus");if(msg)msg.textContent=error.message;}
});
async function loadDraftFile(file){
  const value=JSON.parse(await file.text());
  if(!value.settings||!Array.isArray(value.lessons)||typeof value.rawText!=="string"||
     !value.lessons.every(l=>l&&typeof l.title==="string"&&Array.isArray(l.teach)&&Array.isArray(l.needs)))throw Error("请选择课脉导出的课程草案 JSON。");
  const ids=new Set();
  for(const l of value.lessons){if(!l.id||ids.has(l.id))l.id=Materials.uid();ids.add(l.id);}
  const target=cn(value.targetCourse);value.targetCourse=target?.id||"";
  await switchDraft({...value,id:Materials.uid(),settings:{...blankMeta(),...value.settings}});
  await persistDraft();notice("已将文件读取为一份独立草案");
}
document.addEventListener("change",async e=>{
  const el=e.target;
  try{
    if(el.id==="role"){if(editingDraft())await persistDraft();stopGeneration();role=session.role==="student"?"student":el.value;go(role==="student"?"learn":"atlas")}
    if(el.id==="chooseCourse"){state.course=el.value;state.lesson="";state.focusLesson="";state.focusConcept="";render()}
    if(el.id==="docEvidence"){state.docEvidence=el.checked;render()}
    if(el.id==="matrixGroup"){state.matrixGroup=el.value;renderMatrix()}
    if(el.id==="diagCourse"){state.diagCourse=el.value;state.diagPage=0;render()}
    if(el.id==="profile"){state.profile=el.value;render()}
    if(el.id==="materialPurpose"){captureDraft();newEditor();persistDraft()}
    if(el.id==="draftFile"&&el.files[0])await loadDraftFile(el.files[0]);
    if(el.id==="agentFile"&&el.files[0]){const output=$("#agentOut"),value=await el.files[0].text();if(output.isConnected){output.value=value;await persistDraft()}}
    if(el.id==="fileMat"&&el.files[0]){
      const f=el.files[0],status=$("#genStatus"),request=++currentMaterialRead;status.textContent="正在读取 "+f.name;
      const text=await Materials.read(f);if(!text.trim())throw Error("未读到正文。扫描件可粘贴 OCR 后的文字。");
      if(!status.isConnected||currentMaterialRead!==request)return;
      $("#rawText").value=text;sourceFile=f.name;rawText=text;$("#materialLabel").textContent=f.name;
      if(!targetCourse&&!$("#cname").value.trim())$("#cname").value=f.name.replace(/\.[^.]+$/,"");
      status.textContent="已读取 "+f.name+" · "+text.length+" 字符，可审阅后提取。";await persistDraft();
    }
  }catch(err){notice(err.message);if($("#genStatus"))$("#genStatus").textContent=err.message}
});
let syncing=false;
async function syncClassroom(){
  if(syncing||!live()||document.hidden||pending||$("#dialog").open||editingDraft()||document.activeElement?.matches("input,textarea,select"))return;
  syncing=true;
  const oldRevision=session.rev,oldProgress=session.progressRev;
  try{
    const fresh=await api("/api/session?rev="+oldRevision+"&progressRev="+oldProgress);
    if(pending||oldRevision!==session.rev||oldProgress!==session.progressRev||editingDraft()||$("#dialog").open)return;
    let changed=false;
    if(fresh.workspace&&fresh.rev!==session.rev){session.rev=fresh.rev;W=Workspace.load(fresh.workspace);changed=true}
    if(fresh.progress&&fresh.progressRev!==session.progressRev){session.progressRev=fresh.progressRev;P=fresh.progress;changed=true}
    if(changed){if(!cn(state.course))state.course=W.courses[0].id;render()}
  }catch{}finally{syncing=false}
}
(async()=>{
  W=initial();P={};
  if(extendedExample){
    const res=await fetch("examples/psych-32.json");if(!res.ok)throw Error("扩展示例未能加载。");
    W=Workspace.load(await res.json());state.graph="matrix";
  }
  if(!extendedExample&&location.protocol==="http:"){
    try{const r=await fetch("/api/session",{headers:classroomHeaders()});if(r.ok&&(r.headers.get("content-type")||"").includes("application/json"))session=await r.json()}catch{}
  }
  if(live()){
    W=session.workspace?Workspace.load(session.workspace):initial();P=session.progress||{};
    if(session.role==="student"){role="student";state.page="learn"}
    else if(!session.workspace){await commit("workspace",()=>{});}
    setInterval(syncClassroom,12000);window.addEventListener("focus",syncClassroom);
  }else{
    const [data,progress]=await Promise.all([BrowserStore.read(localKey),BrowserStore.read(progressKey)]);
    if(data)W=Workspace.load(data);if(progress)P=progress;
    BrowserStore.subscribe(async key=>{
      if(![localKey,progressKey].includes(key)||pending||$("#dialog").open||editingDraft())return;
      const value=await BrowserStore.read(key);
      if(!value||pending||$("#dialog").open||editingDraft())return;
      if(key===localKey)W=Workspace.load(value);else P=value;
      render();
    });
  }
  if(W.courses.length>48&&state.page==="atlas")state.graph="matrix";
  render();
})().catch(error=>{$("#page").innerHTML='<p class="note">'+esc(error.message)+'</p>'});