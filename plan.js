function docBlocks(course,includeEvidence=false){
  const title=text=>({text,heading:true}),p=text=>({text});
  const scope=W.courses.some(c=>c.sourceNote?.includes("演示"))?"包含演示课程安排。":"";
  if(course){
    const c=course, incoming=analysis.edges.filter(e=>e.to===c.id), outgoing=analysis.edges.filter(e=>e.from===c.id);
    const goals=W.goals.filter(g=>g.courses.includes(c.id)), timing=Planning.lessonHours(c);
    const blocks=[p(W.school+" · "+W.college),p(W.program+"　|　"+c.kind+"　|　第 "+c.term+" 学期　|　"+c.hours+" 学时　|　"+c.credits+" 学分"),
      title("课程目标"),p(c.goal||"课程目标待补充。"),title("支撑的培养目标"),...goals.map(g=>p(g.text)),
      ...(!goals.length?[p("尚未建立目标对应关系。")]:[]),title("先修与后续应用"),
      p(incoming.map(e=>cn(e.from).name+"（"+e.concepts.join("、")+"）").join("；")||"当前未识别到跨课先修衔接。"),
      p("后续课程　"+(outgoing.map(e=>cn(e.to).name).join("、")||"当前未列出。")),title("课次安排与教学重点")];
    if(timing.grid.some(x=>x.estimated))blocks.push(p("未单独填写学时的课次按剩余学时均分，标为建议学时。"));
    if(timing.conflict)blocks.push(p("学时待核　课程计划 "+c.hours+" 学时，课次已分配 "+timing.assigned+" 学时。"));
    blocks.push({headers:["课次","主题","教学周","学时"],widths:[940,5140,1550,1670],rows:c.lessons.map((l,i)=>{
      const h=timing.grid[i];return [String(i+1),l.title,l.week?String(l.week):"待定",h.hours===null?"待分配":(h.estimated?"建议 ":"")+h.hours];
    })});
    c.lessons.forEach((l,i)=>{
      const h=timing.grid[i];
      const time=[l.week?"第 "+l.week+" 教学周":"",h.hours!==null?(h.estimated?"建议 ":"")+h.hours+" 学时":"学时待分配"].filter(Boolean).join("　");
      blocks.push({text:"第 "+(i+1)+" 课　"+l.title,subhead:true},p(time),p("重点　"+l.teach.map(t=>t.name+"（"+Curriculum.levels[t.level]+"）").join("、")),
        p("课前准备　"+(formatNeeds(l)||"入门课次")),p("课堂活动　"+(l.activity||("建议用一个具体案例练习"+l.teach[0].name+"，并说明步骤。"))),
        p("评价任务　"+(l.assessment||("建议请学生用新例子解释"+l.teach[0].name+"并给出判断依据。"))));
    });
    blocks.push(title("待协调的先修条件"),p(analysis.gaps.filter(g=>g.c.id===c.id).map(g=>"第 "+(g.i+1)+" 课 · "+g.label+"（"+g.reason+"）").join("；")||"当前记录中没有先修待核项。"),p(c.sourceNote||"教师审阅课程"));
    if(includeEvidence){
      blocks.push(title("课次材料与教师修订"),{headers:["课次","依据类型及位置","材料摘录与修订说明"],widths:[850,2250,6200],
        rows:c.lessons.map((l,i)=>{
          const quote=l.source||"本课尚未填写材料说明。";
          const short=quote.length>200?quote.slice(0,200)+"…":quote;
          const notes=(l.revisions||[]).map(r=>"教师修订　"+r.note);
          return [String(i+1),[evidenceLabel(l),l.origin].filter(Boolean).join("\n"),[short,...notes].join("\n")];
        })});
    }
    return blocks;
  }
  const courses=W.courses,terms=unique(courses.map(c=>c.term)).sort((a,b)=>a-b);
  const credits=list=>Number(list.reduce((s,c)=>s+c.credits,0).toFixed(2));
  const blocks=[p(W.school+" · "+W.college+"　|　课程群培养方案草案"),p(W.program+"　|　"+courses.length+" 门课程　|　开设 "+credits(courses)+" 学分　|　"+courses.reduce((s,c)=>s+c.hours,0)+" 学时"),
    p("必修 "+credits(courses.filter(c=>c.kind==="必修"))+" 学分，选修供给 "+credits(courses.filter(c=>c.kind==="选修"))+" 学分，未标注 "+credits(courses.filter(c=>c.kind==="未标注"))+" 学分。"),
    title("培养目标与课程支撑")];
  W.goals.forEach((g,i)=>{
    blocks.push(p("目标 "+(i+1)+"　"+g.text),p("支撑课程　"+(g.courses.map(id=>cn(id)?.name).filter(Boolean).join("、")||"待对齐")));
  });
  blocks.push(title("学期课程与学分"),{headers:["学期","课程","必修学分","选修学分","未标注学分"],widths:[850,4150,1350,1350,1600],
    rows:terms.map(term=>{const set=courses.filter(c=>c.term===term);return [String(term),set.map(c=>c.name).join("、"),...Workspace.kinds.map(k=>String(credits(set.filter(c=>c.kind===k))))]})});
  blocks.push(title("课程模块"));
  for(const group of unique(courses.map(c=>c.group))){const set=courses.filter(c=>c.group===group);blocks.push(p(group+"　"+set.map(c=>c.name).join("、")+"（"+set.reduce((n,c)=>n+c.hours,0)+" 学时）"))}
  for(const term of terms){
    const part=courses.filter(c=>c.term===term);
    blocks.push(title("第 "+term+" 学期 · "+credits(part)+" 学分"));
    for(const c of part){
      const edges=analysis.edges.filter(e=>e.to===c.id);
      blocks.push(p(c.name+"　"+c.code+"　"+c.kind+"　"+c.credits+" 学分 / "+c.hours+" 学时"),p("课程目标　"+(c.goal||"待补充")),
        p("知识铺垫来源　"+(edges.map(e=>cn(e.from).name+"（"+e.concepts.join("、")+"）").join("；")||"当前没有已识别的跨课衔接")));
    }
  }
  if(W.foundations.length)blocks.push(title("共同入学基础"),...W.foundations.map(f=>p(f.name+"（"+Curriculum.levels[f.level]+"）　"+f.evidence)));
  blocks.push(title("教学衔接与协调事项"),p(analysis.gaps.map(g=>lineInfo(g)+" · "+g.label+"（"+g.reason+"）").join("\n")||"当前没有先修待核项。"),
    p("待核同层重叠　"+(analysis.overlaps.filter(o=>o.kind==="同层重叠"&&!isReviewed(o)).map(o=>o.n+"（"+o.a[0].c.name+"、"+o.b[0].c.name+"）").join("；")||"无。")),
    ...analysis.overlaps.filter(o=>o.kind==="同层重叠"&&isReviewed(o)).map(o=>p("已核有意复习　"+o.n+"（"+o.a[0].c.name+"、"+o.b[0].c.name+"）　"+(W.reviewNotes[o.sig]?.note||"教研组确认保留。"))),
    p(scope+"学分按当前纳入的课程汇总；实际修读总量需按适用的选课与毕业规则确定。"));
  return blocks;
}
const docHTML=blocks=>blocks.map(b=>{
  if(b.rows)return `<div class="tableWrap docTable"><table><thead><tr>${b.headers.map(h=>"<th>"+esc(h)+"</th>").join("")}</tr></thead><tbody>${b.rows.map(row=>"<tr>"+row.map(v=>"<td>"+esc(v)+"</td>").join("")+"</tr>").join("")}</tbody></table></div>`;
  if(b.heading||b.subhead)return b.subhead?"<h4>"+esc(b.text)+"</h4>":"<h3>"+esc(b.text)+"</h3>";
  return "<p>"+esc(b.text)+"</p>";
}).join("");

function goalMatrix(){
  if(!W.goals.length)return '<p class="note">尚未填写培养目标。</p>';
  return `<div class="goalMatrix">${W.goals.map((g,i)=>`<article><div class="rowline"><span class="code">目标 ${i+1}</span>${tag(g.courses.length?g.courses.length+" 门课支撑":"待对齐",g.courses.length?"":"warn")}</div><h3>${esc(g.text)}</h3><div class="chips">${g.courses.map(id=>button(cn(id).name,"showSyllabus",id,"chip")).join("")||'<small>可在「目标与支撑课程」中指定。</small>'}</div></article>`).join("")}</div>`;
}
renderers.plan=()=>{
  const courseMode=state.planView==="course",c=selected(),title=courseMode?c.name+"教学大纲":W.program+"课程群培养方案";
  $("#page").innerHTML=hero("教学设计与输出",courseMode?"课程教学大纲":"培养方案生成","按培养目标核对课程支撑，试排学期，并导出可编辑的 Word 文档。",button("导出 Word","exportDoc","","btn primary","export"))+
  `<div class="toolbar">${segments([["program","培养方案"],["course","教学大纲"]],state.planView,"planView")}<div class="actions">${courseMode?'<label class="docEvidence"><input type="checkbox" id="docEvidence" '+(state.docEvidence?'checked':'')+'> 附课次材料依据</label><select id="chooseCourse" aria-label="生成大纲的课程">'+opts(choices(),c.id)+'</select>':button("目标与支撑课程","editGoals","","small","edit")+button("试排学期","sequence","","small","calendar")}</div></div>${courseMode?"":goalMatrix()}<article class="panel"><div class="panelHead"><h2>${esc(title)}</h2></div><div class="panelBody doc">${docHTML(docBlocks(courseMode?c:null,state.docEvidence))}</div></article>`;
};
actions.planView=id=>{state.planView=id;render()};
actions.exportDoc=async()=>{const c=state.planView==="course"?selected():null,title=c?c.name+"教学大纲":W.program+"课程群培养方案";await Materials.word(title,docBlocks(c,state.docEvidence));notice("已生成 Word 文档")};

function goalEditorRow(g){
  return `<section class="goalEditor" data-goal="${esc(g.id)}"><div class="rowline"><b>培养目标</b>${button("移除此目标","removeGoal","","small")}</div><textarea class="goalText" rows="2" placeholder="学生完成课程群后应能做什么？">${esc(g.text)}</textarea><div class="sec">支撑课程</div><div class="checkGrid">${W.courses.map(c=>`<label><input type="checkbox" value="${esc(c.id)}" ${g.courses.includes(c.id)?"checked":""}> ${esc(c.name)}</label>`).join("")}</div></section>`;
}
actions.editGoals=()=>{
  openDlg("培养目标与支撑课程",`<div class="fields"><label>学校<input id="schoolName" value="${esc(W.school)}"></label><label>学院<input id="collegeName" value="${esc(W.college)}"></label><label class="full">专业或方向<input id="programName" value="${esc(W.program)}"></label></div><div id="goalEditors" class="stack">${W.goals.map(goalEditorRow).join("")}</div><div class="actions">${button("增加培养目标","addGoal","","btn","add")}${button("保存目标与对应关系","saveGoals","","btn primary","check")}</div>`);
};
actions.addGoal=()=>$("#goalEditors").insertAdjacentHTML("beforeend",goalEditorRow({id:Materials.uid(),text:"",courses:[]}));
actions.removeGoal=(_,b)=>b.closest(".goalEditor").remove();
actions.saveGoals=async()=>{
  const program=$("#programName").value.trim(),school=$("#schoolName").value.trim(),college=$("#collegeName").value.trim();
  const goals=[...document.querySelectorAll("#goalEditors .goalEditor")].map(row=>({id:row.dataset.goal,text:row.querySelector("textarea").value.trim(),
    courses:[...row.querySelectorAll("input:checked")].map(el=>el.value)}));
  if(!program||!school||!college||!goals.length||goals.some(g=>!g.text))throw Error("请补全学校、学院、专业及培养目标。");
  if(await saveW(w=>Object.assign(w,{school,college,program,goals}),"培养目标与课程对应关系已保存")){actions.close();render()}
};

function scheduleDialog(){
  const fixed=new Map(),terms=new Map(W.courses.map(c=>[c.id,c.term]));
  let strategy="keep",explanations=new Map(),blocked=new Map(),preview;
  openDlg("试排学期",`<p>先选择起排方式。可锁定有固定开课季的课程；同学期中已登记的先后教学周参与计算。</p><div class="fields"><label>起排方式<select id="planStrategy">${opts([["keep","保留现行学期，仅顺延所需课程"],["early","按知识依赖尽早开课"]],"keep")}</select></label><label>学分负荷提示线（选填）<input type="number" min="0.1" step=".1" id="loadCap" placeholder="每学期的建议上限"></label></div><div id="planForecast"></div><div class="actions">${button("重新试排","recalculatePlan","","btn","calendar")}${button("应用本次调整","applySequence","","btn primary","check")}</div>`);
  const recompute=()=>{
    strategy=$("#planStrategy").value;
    const plan=Planning.propose(analysis,W.courses,strategy,fixed);
    explanations=plan.explanations;blocked=plan.blocked;
    for(const c of W.courses)terms.set(c.id,plan.terms.get(c.id)>12?c.term:plan.terms.get(c.id));
    update();
  };
  const update=()=>{
    preview=Planning.compare(W,analysis,terms);
    const cap=Number($("#loadCap").value);
    const explain=c=>{
      const changed=blocked.get(c.id);
      if(changed)return tag(changed,"warn");
      const peers=unique((explanations.get(c.id)||[]).map(x=>x.provider.c.name));
      return esc(peers.join("、")||"当前没有需跨课排期的依赖");
    };
    const describe=g=>lineInfo(g)+" · "+g.label+"（"+g.reason+"）";
    $("#planForecast").innerHTML=`<div class="trialSummary"><b>${preview.changes.length} 门课程调整</b><span>先修待核　${analysis.gaps.length} → ${preview.after.gaps.length}</span></div><div class="tableWrap"><table class="trialTable"><thead><tr><th>课程 / 铺垫来源</th><th>现行</th><th>草案学期</th><th>锁定</th></tr></thead><tbody>${W.courses.map(c=>`<tr><td><strong>${esc(c.name)}</strong><small>${explain(c)}</small></td><td>${c.term}</td><td><select aria-label="${esc(c.name)}的草案学期" data-trial-term="${esc(c.id)}" ${fixed.has(c.id)?"disabled":""}>${opts(Array.from({length:12},(_,i)=>[i+1,"第 "+(i+1)+" 学期"]),terms.get(c.id))}</select></td><td><input type="checkbox" data-trial-lock="${esc(c.id)}" aria-label="锁定${esc(c.name)}" ${fixed.has(c.id)?"checked":""}></td></tr>`).join("")}</tbody></table></div><div class="sec">草案学分负荷</div><div class="chips">${preview.loads.map(l=>tag("第 "+l.term+" 学期 · "+l.credits+" 学分"+(cap>0&&l.credits>cap?" · 超过提示线":""),cap>0&&l.credits>cap?"warn":"gray")).join("")}</div><div class="sec">先修诊断的变化</div>${preview.resolved.map(g=>'<p class="meta">已消除　'+esc(describe(g))+'</p>').join("")}${preview.introduced.map(g=>'<p class="statusText">新出现　'+esc(describe(g))+'</p>').join("")}${preview.reclassified.map(x=>'<p class="meta">原因变化　'+esc(lineInfo(x.now)+" · "+x.now.label+"（"+x.prior.reason+" → "+x.now.reason+"）")+'</p>').join("")}${!preview.resolved.length&&!preview.introduced.length&&!preview.reclassified.length?'<span class="meta">当前草案与原方案的待核项一致。</span>':""}`;
    const apply=$("#dialog [data-act='applySequence']");apply.disabled=!preview.changes.length;
  };
  $("#planStrategy").onchange=recompute;$("#loadCap").oninput=update;
  $("#planForecast").onchange=e=>{
    const id=e.target.dataset.trialTerm,lock=e.target.dataset.trialLock;
    if(id){terms.set(id,Number(e.target.value));blocked.delete(id);update()}
    if(lock){if(e.target.checked)fixed.set(lock,terms.get(lock));else fixed.delete(lock);recompute()}
  };
  actions.recalculatePlan=recompute;
  actions.applySequence=async()=>{
    if(!preview.changes.length)return;
    if(await saveW(w=>w.courses.forEach(c=>{c.term=terms.get(c.id)}),"所选学期已应用，课程图谱已更新")){actions.close();render();}
  };
  recompute();
}
actions.sequence=scheduleDialog;
