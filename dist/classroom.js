actions.classSummary=async()=>{
  const c=selected();
  let data;
  if(live())data=await api("/api/class-summary?course="+encodeURIComponent(c.id));
  else{
    const profiles=Object.values(P),variants={};
    for(const profile of profiles)for(const [k,record] of Object.entries(profile)){
      if(k.startsWith(c.id+"/"))(variants[k]||=[]).push({record,count:1});
    }
    data={total:profiles.length,variants};
  }
  const rows=c.lessons.map((l,i)=>{
    const k=kOf(c,l),counts={lit:0,partial:0,absent:0};
    for(const v of data.variants[k]||[]){const {status}=Curriculum.lessonProgress(l,v.record,analysis.canon);if(status in counts)counts[status]+=v.count;}
    const untouched=data.total-counts.lit-counts.partial-counts.absent;
    const teacher=Curriculum.lessonProgress(l,W.taught[k],analysis.canon);
    return `<tr><th scope="row">${i+1}　${esc(l.title)}</th><td>${markLabel(teacher.status,true)}</td><td>${counts.lit}</td><td>${counts.partial}</td><td>${counts.absent}</td><td>${untouched}</td></tr>`;
  }).join("");
  openDlg("班级进度 · "+c.name,`<p>${live()?"共享课堂有 "+data.total+" 个独立学生浏览器身份。":"本浏览器有 "+data.total+" 个已留下记录的演示学习者。"} 按当前课次内容汇总学习自报。教师增补知识或提高层级后，原有学习记录会列入“有新增”。</p><div class="tableWrap"><table><thead><tr><th>课次</th><th>教师进度</th><th>已学</th><th>有新增</th><th>缺课</th><th>未记录</th></tr></thead><tbody>${rows}</tbody></table></div>`);
};
actions.restore=()=>openDlg("载入学院方案",`<label class="field">选择之前导出的学院方案 JSON<input type="file" id="restoreFile" accept="application/json,.json"></label><p>载入后，当前课程、术语、教师授课记录将替换为文件内容。可以先备份当前方案。</p><div class="actions">${button("备份当前方案","backup")}${button("确认载入","applyRestore","","btn primary")}</div>`);
actions.applyRestore=async()=>{
  const file=$("#restoreFile").files[0];if(!file)throw Error("请选择备份文件。");
  const w=Workspace.load(JSON.parse(await file.text()));
  if(await saveW(copy=>Object.assign(copy,w),"已载入学院方案")){actions.close();state.course=W.courses[0].id;go("atlas")}
};
