function directory(title,placeholder,entries){
  openDlg(title,`<label class="field">筛选<input id="directoryQuery" type="search" placeholder="${esc(placeholder)}"></label><div class="rowline"><small id="directoryCount"></small><div class="actions" id="directoryNav"></div></div><div class="searchResults" id="directoryResult"></div>`);
  const input=$("#directoryQuery");let page=0;
  const update=()=>{
    const q=Curriculum.norm(input.value),alt=analysis.canon(q);
    const list=q?entries.filter(e=>e.search.includes(q)||e.search.includes(alt)):entries;
    const size=14,total=Math.max(1,Math.ceil(list.length/size));page=Math.max(0,Math.min(page,total-1));
    $("#directoryCount").textContent=list.length+" 条记录"+(total>1?" · 第 "+(page+1)+" / "+total+" 页":"");
    const nav=$("#directoryNav");nav.replaceChildren();
    if(total>1)for(const [label,step] of [["上一页",-1],["下一页",1]]){
      const b=document.createElement("button");b.className="small";b.textContent=label;b.disabled=page+step<0||page+step>=total;
      b.onclick=()=>{page+=step;update()};nav.append(b);
    }
    $("#directoryResult").innerHTML=list.slice(page*size,page*size+size).map(e=>`<button class="searchResult" data-act="${e.action}" data-id="${esc(e.id)}"><span class="tag ${e.warn?"warn":""}">${esc(e.badge)}</span><span><strong>${esc(e.title)}</strong><small>${esc(e.detail)}</small></span></button>`).join("")||'<p class="empty">没有匹配的记录。</p>';
  };
  input.oninput=()=>{page=0;update()};input.onkeydown=e=>{if(e.key==="Enter")$("#directoryResult button")?.click()};update();input.focus();
}
actions.edgeList=id=>{
  const [way,course]=String(id||"").split("/");
  const edges=analysis.edges.filter(e=>!course||(way==="in"?e.to:e.from)===course);
  directory("课程衔接清单","按课程名称或概念筛选",edges.map(e=>{
    const title=cn(e.from).name+" → "+cn(e.to).name,detail=e.concepts.join("、");
    return {title,detail,search:Curriculum.norm(title+" "+detail),badge:e.concepts.length+" 概念",id:e.from+"/"+e.to,action:"edge"};
  }));
};
actions.gapList=()=>directory("先修待核","按课程、原因或概念筛选",analysis.gaps.map(g=>({
  title:g.label,detail:lineInfo(g),search:Curriculum.norm(g.label+" "+g.n+" "+g.reason+" "+lineInfo(g)),badge:g.reason,id:g.k,action:"inspectLesson",warn:true
})));
actions.conceptDirectory=()=>{
  const entries=[...analysis.names].map(n=>{
    const provided=analysis.taught.get(n)||[],used=analysis.needsIndex.get(n)||[];
    const courses=unique([...provided.map(p=>p.c.name),...used.map(x=>x.r.c.name)]);
    return {title:n,detail:provided.length+" 个教授课次 · "+used.length+" 个使用课次　"+courses.join("、"),
      search:Curriculum.norm(n+" "+courses.join(" ")),badge:!provided.length?"仅被需要":used.length?"有衔接":"教授",warn:!provided.length,
      action:"conceptDetail",id:n};
  });
  directory("学院知识点索引","按知识点、同义词或课程名筛选",entries);
};
actions.conceptDetail=name=>{
  const ps=analysis.taught.get(name)||[],needs=analysis.needsIndex.get(name)||[];
  const lesson=(r,level,status)=>`<div class="needLine"><div>${tag(Curriculum.levels[level],"gray")} <b>${esc(lineInfo(r))}</b>${status?tag(status,"warn"):""}</div>${button("课次依据","inspectLesson",r.k,"small")}</div>`;
  const section=(heading,rows)=>`<section><h3>${heading} · ${rows.length} 课次</h3>${rows.slice(0,8).join("")}${rows.length>8?`<details><summary>展开剩余 ${rows.length-8} 个课次</summary>${rows.slice(8).join("")}</details>`:""}${rows.length?"":'<p class="meta">尚无对应课次。</p>'}</section>`;
  const f=analysis.base.get(name);
  openDlg("知识点 · "+name,(f?`<div class="note">共同入学基础　${Curriculum.levels[f.level]} · ${esc(f.evidence)}</div>`:"")+
    section("在哪里教",ps.map(p=>lesson(p,p.level,"")))+section("在哪里用",needs.map(x=>lesson(x.r,x.need.level,x.reason))));
};

function similarTerms(label){
  const clean=s=>Curriculum.norm(s).replace(/[^\p{Letter}\p{Number}]/gu,"");
  const grams=s=>new Set(Array.from({length:Math.max(0,s.length-1)},(_,i)=>s.slice(i,i+2)));
  const src=clean(label),a=grams(src);if(!a.size)return [];
  const candidates=[];
  for(const n of analysis.names){
    const other=clean(n);if(analysis.canon(label)===n||other.length<2)continue;
    const b=grams(other),shared=[...a].filter(g=>b.has(g)).length;
    if(!shared)continue;
    const score=2*shared/(a.size+b.size)+(Math.min(src.length,other.length)>=3&&(src.includes(other)||other.includes(src))?.15:0);
    if(score>=.34)candidates.push({name:n,score});
  }
  return candidates.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,"zh")).slice(0,8).map(x=>x.name);
}
actions.aliases=()=>{
  openDlg("学院术语对齐",`<p>将不同课程中指向同一概念的词归入统一名称。课次保留原词，诊断使用统一名称。</p><div class="fields"><label>课程用词<input id="aliasFrom" list="conceptList" placeholder="如：工作记忆广度测验"></label><label>统一概念<input id="aliasTo" list="conceptList" placeholder="如：记忆广度"></label></div><div id="aliasSuggestions"></div><datalist id="conceptList">${[...analysis.names].slice(0,500).map(n=>'<option value="'+esc(n)+'">').join("")}</datalist><div class="actions">${button("预览对诊断的影响","aliasPreview","","btn","search")}${button("保存对齐","saveAlias","","btn primary")}</div><div aria-live="polite" id="aliasForecast"></div><div class="wrap">${Object.entries(W.aliases).map(([k,v])=>'<div class="rowline">'+esc(k+" → "+v)+button("撤销","dropAlias",k,"small")+'</div>').join("")}</div>`);
  const source=$("#aliasFrom"),target=$("#aliasTo");
  source.oninput=()=>{
    $("#aliasForecast").replaceChildren();const value=source.value.trim(),items=similarTerms(value);
    $("#aliasSuggestions").innerHTML=items.length?'<div class="sec">字面相近的候选词，请核对含义</div><div class="chips">'+items.map(n=>button(n,"aliasCandidate",n,"chip")).join("")+"</div>":"";
  };
  target.oninput=()=>$("#aliasForecast").replaceChildren();
};
actions.aliasCandidate=n=>{$("#aliasTo").value=n;actions.aliasPreview()};
function aliasValues(){
  const raw=$("#aliasFrom").value,from=Curriculum.norm(raw),target=analysis.canon($("#aliasTo").value);
  if(!from||!target||target===from)throw Error("请填写两个不同的非空术语。");
  return {from,target};
}
actions.aliasPreview=()=>{
  const {from,target}=aliasValues();
  const after=Curriculum.analyze(W.courses,{...W.aliases,[from]:target},W.foundations);
  const describe=(name)=>{
    const providers=analysis.taught.get(analysis.canon(name))||[],needs=analysis.needsIndex.get(analysis.canon(name))||[];
    const examples=[providers[0]&&lineInfo(providers[0]),needs[0]&&lineInfo(needs[0].r)].filter(Boolean);
    return '<div><b>'+esc(name)+'</b><small>'+esc(examples.join("　/　")||"当前课程中尚无直接使用记录")+'</small></div>';
  };
  $("#aliasForecast").innerHTML='<div class="revisionPreview"><div class="sec">合并前的用词位置</div>'+describe(from)+describe(target)+'<p>应用后先修待核 '+analysis.gaps.length+' → '+after.gaps.length+' 项，跨课衔接 '+analysis.edges.length+' → '+after.edges.length+' 条。</p></div>';
};
actions.saveAlias=async()=>{
  const {from,target}=aliasValues();
  if(await saveW(w=>{w.aliases[from]=target},"术语已对齐")){render();actions.aliases()}
};
actions.dropAlias=async id=>{if(await saveW(w=>delete w.aliases[id],"已撤销对齐")){render();actions.aliases()}};
