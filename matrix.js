// A matrix counts relationships across the entire curriculum, including courses on other graph pages.
function renderMatrix(){
  const semester=(state.matrixGroup||"term")==="term",count=new Map();
  for(const c of W.courses){const group=semester?c.term:c.group;count.set(group,(count.get(group)||0)+1);}
  const sorted=[...count.keys()].sort(semester?(a,b)=>a-b:(a,b)=>count.get(b)-count.get(a)||a.localeCompare(b,"zh"));
  const keys=semester||sorted.length<=12?sorted:sorted.slice(0,11).concat([Symbol("other")]);
  const byKey=new Map(keys.map((k,i)=>[k,i]));
  const group=c=>byKey.get(semester?c.term:c.group)??keys.length-1;
  const title=k=>typeof k==="symbol"?"其余模块":semester?"第 "+k+" 学期":k;
  const groups=keys.map(k=>({title:title(k),courses:0})),cells=keys.map(()=>keys.map(()=>[]));
  W.courses.forEach(c=>groups[group(c)].courses++);
  const ids=new Map(W.courses.map(c=>[c.id,c]));
  for(const e of analysis.edges)cells[group(ids.get(e.from))][group(ids.get(e.to))].push(e);
  const max=Math.max(1,...cells.flat().map(x=>x.length)),nonempty=cells.flat().filter(x=>x.length).length;
  const tone=n=>n?Math.min(4,1+Math.floor(3*Math.log1p(n)/Math.log1p(max))):0;
  $("#matrixBody").innerHTML=`<div class="matrixCaption"><div><h3>${semester?"学期":"课程模块"}之间的知识供需</h3><p>从左侧的铺垫来源，向右查找使用它的课程。点击数字可追溯到每一条课程衔接。</p></div><div class="matrixScale" aria-label="颜色由浅至深表示连线由少到多"><span>少</span>${[1,2,3,4].map(i=>'<i class="heat'+i+'"></i>').join("")}<span>多</span></div></div><div class="matrixScroll" tabindex="0" role="region" aria-label="学院课程关联矩阵"><table class="matrixTable"><thead><tr><th scope="col">提供铺垫 ↓<small>后续使用 →</small></th>${groups.map(g=>`<th scope="col">${esc(g.title)}<small>${g.courses} 门课</small></th>`).join("")}</tr></thead><tbody>${groups.map((g,i)=>`<tr><th scope="row">${esc(g.title)}</th>${cells[i].map((es,j)=>`<td>${es.length?`<button type="button" class="matrixCell heat${tone(es.length)}" data-cell="${i}/${j}" aria-label="${esc(g.title)}提供给${esc(groups[j].title)}，${es.length}条课程衔接">${es.length}</button>`:'<span class="matrixCell heat0" aria-label="无衔接">—</span>'}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="matrixFoot">${W.courses.length} 门课程 · ${analysis.edges.length} 条跨课衔接 · ${nonempty} 组有知识往来</div>`;
  $("#matrixBody").style.setProperty("--matrix-columns",String(keys.length));
  $("#matrixBody").onclick=e=>{
    const hit=e.target.closest("[data-cell]");if(!hit)return;
    const [i,j]=hit.dataset.cell.split("/").map(Number);
    directory(groups[i].title+" → "+groups[j].title,"按课名或知识点筛选",cells[i][j].map(edge=>{
      const label=ids.get(edge.from).name+" → "+ids.get(edge.to).name,detail=edge.concepts.join("、");
      return {title:label,detail,search:Curriculum.norm(label+" "+detail),badge:edge.concepts.length+" 概念",action:"edge",id:edge.from+"/"+edge.to};
    }));
  };
}
