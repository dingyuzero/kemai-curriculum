window.Planning = (() => {
  function lessonHours(course) {
    const assigned = course.lessons.reduce((n,l)=>n+(Number(l.hours)||0),0);
    const blanks = course.lessons.filter(l=>!(Number(l.hours)>0)).length;
    const remainder = course.hours-assigned;
    const grid = course.lessons.map(l=>({hours:Number(l.hours)||null,estimated:false}));
    // Allocate unassigned time in hundredths of a teaching hour, without changing the sum.
    if(blanks && remainder>0) {
      const units=Math.round(remainder*100);
      let i=0;
      for(const entry of grid)if(entry.hours===null){
        entry.hours=(Math.floor((i+1)*units/blanks)-Math.floor(i*units/blanks))/100;
        entry.estimated=true;i++;
      }
    }
    const conflict=assigned>course.hours || (!blanks && Math.abs(remainder)>.005) || (blanks>0 && remainder<=0);
    return {grid,assigned,blanks,remainder,conflict};
  }

  function makeRules(analysis) {
    const rules=new Map();
    for(const r of analysis.rows){
      if(!rules.has(r.c.id))rules.set(r.c.id,[]);
      for(const need of analysis.needsByRow.get(r.k)){
        if(need.baseline)continue;
        if(need.eligible.some(p=>p.c.id===r.c.id))continue;
        const peers=need.sources.filter(p=>p.c.id!==r.c.id && p.level>=need.level && p.c.kind==="必修");
        if(!peers.length)continue;
        // Alternatives supply the same requirement. Each source carries the actual teaching week.
        const options=peers.map(p=>({
          row:p,lag:(p.l.week && r.l.week && p.l.week<r.l.week)?0:1
        }));
        rules.get(r.c.id).push({target:r,need,options});
      }
    }
    return rules;
  }

  function propose(analysis,courses,strategy="keep",fixed=new Set()) {
    const rules=makeRules(analysis);
    const floor=new Map(courses.map(c=>[c.id,fixed instanceof Map && fixed.has(c.id)?fixed.get(c.id):strategy==="early" && !fixed.has(c.id)?1:c.term]));
    const terms=new Map(floor);
    const bound=rule=>rule.options.reduce((m,opt)=>Math.min(m,terms.get(opt.row.c.id)+opt.lag),Infinity);
    // Each update only moves a course later. Thirteen is outside the supported 12-term horizon.
    let changed=true;
    while(changed){
      changed=false;
      for(const c of courses){
        if(fixed.has(c.id))continue;
        let value=floor.get(c.id);
        for(const rule of rules.get(c.id)||[])value=Math.max(value,bound(rule));
        value=Math.min(13,value);
        if(value!==terms.get(c.id)){terms.set(c.id,value);changed=true;}
      }
    }
    const explanations=new Map(), blocked=new Map();
    for(const c of courses){
      const used=[];
      for(const rule of rules.get(c.id)||[]){
        const best=rule.options.reduce((chosen,opt)=>{
          const earliest=terms.get(opt.row.c.id)+opt.lag, previous=terms.get(chosen.row.c.id)+chosen.lag;
          if(earliest!==previous)return earliest<previous?opt:chosen;
          if(opt.row.c.term!==chosen.row.c.term)return opt.row.c.term<chosen.row.c.term?opt:chosen;
          return opt.row.i<chosen.row.i?opt:chosen;
        });
        used.push({name:rule.need.label,provider:best.row,target:rule.target,lag:best.lag});
        if(fixed.has(c.id)&&bound(rule)>terms.get(c.id))blocked.set(c.id,"锁定学期早于可用铺垫");
      }
      if(terms.get(c.id)>12)blocked.set(c.id,"12 学期内无法排开，请检查依赖循环或过长路径");
      explanations.set(c.id,used);
    }
    return {terms,explanations,blocked};
  }

  function compare(workspace, before, terms) {
    const courses=workspace.courses.map(c=>({...c,term:terms.get(c.id)}));
    const after=Curriculum.analyze(courses,workspace.aliases,workspace.foundations);
    const id=g=>JSON.stringify([g.k,g.n,g.required]);
    const oldGaps=new Map(before.gaps.map(g=>[id(g),g])),newGaps=new Map(after.gaps.map(g=>[id(g),g]));
    const loads=new Map();
    for(const c of courses){
      const entry=loads.get(c.term)||{term:c.term,credits:0,hours:0,courses:0};
      entry.credits=Math.round((entry.credits+c.credits)*100)/100;entry.hours+=c.hours;entry.courses++;
      loads.set(c.term,entry);
    }
    return {after,changes:workspace.courses.filter(c=>c.term!==terms.get(c.id)),
      resolved:before.gaps.filter(g=>!newGaps.has(id(g))),introduced:after.gaps.filter(g=>!oldGaps.has(id(g))),
      reclassified:after.gaps.filter(g=>oldGaps.has(id(g))&&oldGaps.get(id(g)).reason!==g.reason).map(g=>({prior:oldGaps.get(id(g)),now:g})),
      loads:[...loads.values()].sort((a,b)=>a.term-b.term)};
  }
  return {lessonHours,propose,compare};
})();