window.Workspace = (() => {
  const defaultSchool = "北京语言大学";
  const defaultCollege = "心理与认知科学学院";
  const kinds = ["必修","选修","未标注"];
  const demoMappings=[["ordinary","education","language"],["stats","experiment","methods"],["neuro","classics"]];
  const demoKind=id=>["methods","classics"].includes(id)?"选修":"必修";
  const dictionary = x => x != null && typeof x === "object" && !Array.isArray(x);
  const identifier = x => typeof x === "string" && x.trim() && !/[\/|\x00-\x1f]/.test(x);
  const text = (x, fallback="") => typeof x === "string" ? x.trim() : fallback;

  function normalizeCourse(c) {
    if (!Curriculum.validCourse(c) || !identifier(c.id)) throw Error("课程缺少名称、学期或有效的课次知识点。");
    const label = c.name.trim();
    if (c.sourceUrl && !/^https?:\/\//i.test(c.sourceUrl)) throw Error(label + " 的资料网址需要以 http 或 https 开头。");
    const credits = Number(c.credits ?? 0), hours = Number(c.hours ?? c.lessons.length * 2);
    if (!Number.isFinite(credits) || credits<0 || !Number.isInteger(hours) || hours<1) throw Error(label + " 的学分或学时无效。");
    const lessons = c.lessons.map((l,i) => {
      if (!identifier(l.id)) throw Error(label + "第 " + (i+1) + " 课的标识无效。");
      const week = l.week === undefined || l.week === null || l.week === "" ? null : Number(l.week);
      if (week !== null && (!Number.isInteger(week) || week < 1 || week > 52)) throw Error(label + " 的教学周需为 1–52。");
      const hours=l.hours==null||l.hours===""?null:Number(l.hours);
      if(hours!==null&&(!Number.isFinite(hours)||hours<=0))throw Error(label+" 的课次学时需要大于零。");
      const revisions=Array.isArray(l.revisions)?l.revisions.filter(x=>x&&text(x.note)).map(x=>({...x,note:text(x.note)})):[];
      const needLevels = Object.create(null);
      for (const n of l.needs) {
        const level = Number(l.needLevels?.[n] ?? 1);
        if (![1,2,3].includes(level)) throw Error(label + " 的先修层级需为 1、2 或 3。");
        needLevels[n.trim()] = level;
      }
      return {...l, week,hours,revisions, title:l.title.trim(), teach:l.teach.map(t=>({name:t.name.trim(),level:t.level})),
        needs:Curriculum.unique(l.needs.map(n=>n.trim())), needLevels,
        source:text(l.source), activity:text(l.activity), assessment:text(l.assessment)};
    });
    return {...c, name:label, code:text(c.code,c.id), kind:kinds.includes(c.kind)?c.kind:"未标注",
      group:text(c.group)||"专业课程", credits,hours,goal:text(c.goal),sourceUrl:text(c.sourceUrl),
      sourceNote:text(c.sourceNote),lessons};
  }

  function normalizeProgress(records) {
    if (!dictionary(records)) throw Error("授课或学习记录的格式有误。");
    const clean = Object.create(null);
    for (const [k,v] of Object.entries(records)) {
      if (!v || !["lit","absent"].includes(v.status) || !Array.isArray(v.points) ||
          !v.points.every(n=>typeof n==="string")) throw Error("无法读取课次记录 " + k);
      const levels = Object.fromEntries(v.points.map(n=>[n,Number(v.levels?.[n] || 1)]));
      if (Object.values(levels).some(n=>![1,2,3].includes(n))) throw Error("课次记录的教学层级无效。");
      clean[k] = {...v,levels};
    }
    return clean;
  }

  function load(value) {
    if (!dictionary(value) || !text(value.program) || !Array.isArray(value.courses) || !value.courses.length ||
        !Array.isArray(value.goals)) throw Error("请选择课脉导出的学院方案 JSON。");
    if (Number(value.schemaVersion)>2) throw Error("这个文件来自更新的课脉版本，请使用相同或更新版本。");
    const legacyDemo=new Set();
    if((value.schemaVersion||1)<2)for(const c of value.courses){
      const sample=SEED.courses.find(s=>s.id===c?.id&&s.name===c.name&&s.sourceUrl===c.sourceUrl&&s.sourceNote===c.sourceNote);
      if(sample)legacyDemo.add(c.id);
    }
    const courses=value.courses.map(c=>normalizeCourse(legacyDemo.has(c.id)&&!c.kind?{...c,kind:demoKind(c.id)}:c)),ids=new Set(courses.map(c=>c.id));
    if (ids.size!==courses.length) throw Error("方案中存在重复的课程标识。");
    const goals=value.goals.map((g,i)=>{
      if(typeof g==="string"){
        const seedGoal=SEED.goals.indexOf(g);
        return {id:"goal-"+(i+1),text:g,courses:(demoMappings[seedGoal]||[]).filter(id=>legacyDemo.has(id))};
      }
      if(!g || !identifier(g.id) || !text(g.text) || !Array.isArray(g.courses)) throw Error("培养目标记录不完整。");
      return {id:g.id,text:g.text.trim(),courses:Curriculum.unique(g.courses.filter(id=>ids.has(id)))};
    });
    if(new Set(goals.map(g=>g.id)).size!==goals.length)throw Error("培养目标标识重复。");
    const aliases=Object.create(null);
    for(const [k,v] of Object.entries(value.aliases||{})){
      if(typeof v!=="string" || !k.trim() || !v.trim())throw Error("术语对齐表含有空词条。");
      aliases[Curriculum.norm(k)]=Curriculum.norm(v);
    }
    const foundations=value.foundations||[];
    if(!Array.isArray(foundations)||foundations.some(f=>!f||!text(f.name)||![1,2,3].includes(f.level)||!text(f.evidence)))
      throw Error("入学基础需包含概念、层级与认定依据。");
    return {schemaVersion:2, school:text(value.school)||defaultSchool, college:text(value.college)||defaultCollege,
      program:value.program.trim(),goals,courses,aliases,foundations:foundations.map(f=>({...f})),
      reviews:Object.fromEntries(Object.entries(value.reviews||{}).filter(([,v])=>v===true)),
      reviewNotes:Object.fromEntries(Object.entries(value.reviewNotes||{}).filter(([,v])=>v&&typeof v.note==="string"&&typeof v.signature==="string")),
      taught:normalizeProgress(value.taught||{})};
  }

  function sample() {
    const seed=structuredClone(SEED);
    seed.goals=seed.goals.map((text,i)=>({id:"goal-"+(i+1),text,courses:demoMappings[i]||[]}));
    seed.courses.forEach(c=>{c.kind=demoKind(c.id);});
    return load(seed);
  }
  return {load,sample,normalizeProgress,kinds};
})();