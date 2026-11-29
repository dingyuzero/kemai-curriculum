function showPairEvidence(c){
  const edge=analysis.edges.find(e=>e.from===c.id)||analysis.edges.find(e=>e.to===c.id);
  if(!edge)return '<div class="empty">当前课程还没有跨课衔接记录。</div>';
  const {n,p,r}=edge.evidence[0];
  return `<div class="pathStrip"><div class="sectionhead"><h3>一条知识路径</h3>${button("比较课程","compare",edge.from+"/"+edge.to,"small")}</div><div class="pathSteps"><div><small>引出概念</small><strong>${esc(p.c.name)} · 第 ${p.i+1} 课</strong><span>${esc(p.l.title)}</span></div><b class="pathConcept">${esc(n)}</b><div><small>后续使用</small><strong>${esc(r.c.name)} · 第 ${r.i+1} 课</strong><span>${esc(r.l.title)}</span></div></div></div>`;
}
function pairRequirements(a,b){
  const targets=analysis.rows.filter(row=>row.c.id===b.id);
  const items=[];
  for(const r of targets){
    for(const need of analysis.needsByRow.get(r.k)){
      const source=need.sources.filter(p=>p.c.id===a.id);
      if(!source.length)continue;
      const provided=need.eligible.filter(p=>p.c.id===a.id);
      const temporal=source.filter(p=>analysis.before(p,r));
      const label=provided.length?(a.kind==="必修"?"可提供":a.kind==="选修"?"选修来源":"性质待核"):
        temporal.length?"层级不足":"时序未满足";
      items.push({need,r,label,source:provided.length?provided:source});
    }
  }
  return `<div class="pairDirection"><h3>${esc(a.name)} → ${esc(b.name)}</h3><p class="meta">${esc(b.name)}明确需要、且${esc(a.name)}有教授记录的概念。</p>${items.map(x=>`<details class="evidencePair"><summary>${tag(x.label,x.label==="可提供"?"":"warn")}　<b>${esc(x.need.label)}</b> · 第 ${x.r.i+1} 课需${Curriculum.levels[x.need.level]}</summary><div><strong>需求　${esc(lineInfo(x.r))}</strong>${recordEvidence(x.r.l)}</div>${x.source.map(p=>`<div><strong>供给　${esc(lineInfo(p))} · ${Curriculum.levels[p.level]}</strong>${recordEvidence(p.l)}</div>`).join("")}</details>`).join("")||'<p class="empty">当前没有可对照的供需概念。</p>'}</div>`;
}
actions.compare=id=>{
  const [a,b]=id.split("/");
  openDlg("两门课程的知识对照",`<div class="fields"><label>课程 A<select id="pairA">${opts(choices(),a||selected().id)}</select></label><label>课程 B<select id="pairB">${opts(choices(),b||W.courses.find(c=>c.id!==selected().id)?.id)}</select></label></div><div class="stack" id="pairResult"></div>`);
  const update=()=>{
    const a=cn($("#pairA").value),b=cn($("#pairB").value);
    if(a.id===b.id){$("#pairResult").innerHTML='<p class="note">请选择两门不同的课程。</p>';return;}
    const concepts=c=>new Set(c.lessons.flatMap(l=>l.teach.map(t=>analysis.canon(t.name))));
    const x=concepts(a),y=concepts(b);
    const same=analysis.overlaps.filter(o=>(o.a[0].c.id===a.id&&o.b[0].c.id===b.id)||(o.a[0].c.id===b.id&&o.b[0].c.id===a.id));
    const gaps=analysis.gaps.filter(g=>g.c.id===a.id||g.c.id===b.id);
    $("#pairResult").innerHTML=pairRequirements(a,b)+pairRequirements(b,a)+
      `<div><h3>共同教授 · ${same.length} 个概念</h3>${same.map(o=>`<div class="dotline">${tag(o.kind,o.kind==="同层重叠"?"violet":"")}　<b>${esc(o.n)}</b><p>${esc(o.a.map(lineInfo).join("、"))}<br>${esc(o.b.map(lineInfo).join("、"))}</p></div>`).join("")||'<p class="dim">当前未发现共同教授的概念。</p>'}</div><div><h3>两门课在学院范围内的先修待核 · ${gaps.length}</h3>${gaps.map(g=>`<div class="needLine"><div>${tag(g.reason,"warn")}　<b>${esc(g.label)}</b></div><small>${esc(lineInfo(g))}</small>${canEdit()?button("查看与修订","fixGap",g.k+"|"+g.n,"small"):""}</div>`).join("")||'<p class="dim">已录入的先修需求均有铺垫。</p>'}</div>${[[a,x,y],[b,y,x]].map(([c,set,other])=>`<div class="mutebox"><b>仅${esc(c.name)}教授</b><p>${esc([...set].filter(n=>!other.has(n)).join("、")||"无")}</p></div>`).join("")}`;
  };$("#pairA").onchange=update;$("#pairB").onchange=update;update();
};