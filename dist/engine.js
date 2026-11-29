/* The curriculum is the source of truth. Derived links retain their lesson evidence. */
window.Curriculum = (() => {
  const levels = ["", "引入", "应用", "迁移"];
  const unique = values => [...new Set(values)];
  const key = (course, lesson) => course.id + "/" + lesson.id;
  const norm = value => value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const standardNames = new Map(Object.entries({
    "统计检验力":"统计功效", "统计效能":"统计功效", "检验力":"统计功效",
    "反应时间":"反应时", "自變量":"自变量", "因變量":"因变量"
  }));

  function canonical(name, custom = {}) {
    let current = norm(name);
    const visited = new Set();
    while (!visited.has(current)) {
      visited.add(current);
      const next = Object.hasOwn(custom, current) ? custom[current] : standardNames.get(current);
      if (!next || norm(next) === current) return current;
      current = norm(next);
    }
    // A historical alias cycle resolves to the same concept from any member.
    return [...visited].slice([...visited].indexOf(current)).sort()[0];
  }

  function before(a, b) {
    if (a.c.id === b.c.id) return a.i < b.i;
    if (a.c.term !== b.c.term) return a.c.term < b.c.term;
    return Boolean(a.l.week && b.l.week && a.l.week < b.l.week);
  }

  function requirements(lesson, canon) {
    const entries = new Map();
    for (const label of lesson.needs) {
      const name = canon(label);
      const level = lesson.needLevels?.[label] || 1;
      const previous = entries.get(name);
      if (!previous || previous.level < level) entries.set(name, {name, label, level});
    }
    return [...entries.values()];
  }

  function overlapRecords(taught) {
    const records = [];
    for (const [n, providers] of taught) {
      const byCourse = new Map();
      for (const record of providers) {
        if (!byCourse.has(record.c.id)) byCourse.set(record.c.id, []);
        byCourse.get(record.c.id).push(record);
      }
      const groups = [...byCourse.values()];
      for (let i = 0; i < groups.length; i++) {
        const a = groups[i];
        const aLevels = new Set(a.map(x => x.level));
        for (const b of groups.slice(i + 1)) {
          const same = b.some(x => aLevels.has(x.level));
          const advances = (first, last) => first.every(x => last.every(y => before(x, y) && x.level < y.level));
          const kind = same ? "同层重叠" : advances(a,b) || advances(b,a) ? "递进复现" : "异层复现";
          const sig = [n, ...[...a,...b].map(x => x.k + "@" + x.level).sort()].join("|");
          records.push({n, a, b, kind, sig});
        }
      }
    }
    return records;
  }

  function analyze(courses, custom = {}, foundations = []) {
    const cache = new Map();
    const canon = label => {
      if (!cache.has(label)) cache.set(label, canonical(label, custom));
      return cache.get(label);
    };
    const rows = courses.flatMap(c => c.lessons.map((l, i) => ({c,l,i,k:key(c,l)})));
    const rowMap = new Map(rows.map(row => [row.k,row]));
    const taught = new Map(), names = new Set(), base = new Map();
    for (const item of foundations) {
      const n = canon(item.name);
      if (!base.has(n) || base.get(n).level < item.level) base.set(n,item);
    }
    for (const row of rows) {
      for (const t of row.l.teach) {
        const n = canon(t.name);
        names.add(n);
        if (!taught.has(n)) taught.set(n, []);
        taught.get(n).push({...row, level:t.level, label:t.name});
      }
      row.l.needs.forEach(n => names.add(canon(n)));
    }
    const gaps = [], links = new Map(), next = new Map(), needsByRow = new Map(),needsIndex=new Map();
    for (const r of rows) {
      const assessed = [];
      for (const need of requirements(r.l, canon)) {
        const {name:n, level:required} = need;
        const sources = taught.get(n) || [];
        const prior = sources.filter(p => before(p,r));
        const eligible = prior.filter(p => p.level >= required);
        const entry = base.get(n);
        const baseline = entry && entry.level >= required ? entry : null;
        const universal = eligible.some(p => p.c.id === r.c.id || p.c.kind === "必修");
        let reason = "";
        if (!baseline && !universal) {
          const unordered = sources.some(p => p.c.term === r.c.term && p.c.id !== r.c.id &&
            (!p.l.week || !r.l.week || p.l.week === r.l.week) && p.level >= required);
          if (eligible.length) reason = eligible.some(p=>p.c.kind!=="选修") ? "修读性质待核" : "仅选修课覆盖";
          else if (unordered) reason = "同学期待核时序";
          else if (prior.length || (sources.length && sources.every(p=>p.level<required))) reason = "先修层级不足";
          else reason = sources.length ? "铺垫过晚" : "缺少铺垫";
          gaps.push({...r, n, label:need.label, required, reason, sources});
        }
        assessed.push({...need, sources, eligible, baseline, reason});
        if(!needsIndex.has(n))needsIndex.set(n,[]);
        needsIndex.get(n).push({r,need,reason});
        for (const p of eligible) {
          if (!next.has(p.k)) next.set(p.k, []);
          next.get(p.k).push({r,n,required,baseline});
          if (p.c.id === r.c.id) continue;
          const id = p.c.id + "/" + r.c.id;
          if (!links.has(id)) links.set(id, {from:p.c.id,to:r.c.id,concepts:[],evidence:[]});
          const link = links.get(id);
          if (!link.concepts.includes(n)) link.concepts.push(n);
          link.evidence.push({n,p,r,required});
        }
      }
      needsByRow.set(r.k, assessed);
    }
    return {rows,rowMap,taught,gaps,edges:[...links.values()],links,overlaps:overlapRecords(taught),
      next,names,before,canon,needsByRow,needsIndex,base};
  }

  function recordedLevels(record, canon) {
    const result = new Map();
    if (record?.status !== "lit") return result;
    for (const label of record.points) {
      const name = canon(label);
      result.set(name, Math.max(result.get(name) || 0, record.levels?.[label] || 1));
    }
    return result;
  }

  function lessonProgress(lesson, record, canon) {
    const points = recordedLevels(record,canon);
    const covers = point => (points.get(canon(point.name)) || 0) >= point.level;
    const count = lesson.teach.filter(covers).length;
    const status = record?.status === "lit" && count < lesson.teach.length ? "partial" : record?.status || "todo";
    return {status,count,covers};
  }

  function learnedLevels(analysis, records, exclude) {
    const result = new Map();
    for (const [k, record] of Object.entries(records)) {
      if (k === exclude || !analysis.rowMap.has(k)) continue;
      for (const [name,level] of recordedLevels(record,analysis.canon)) {
        result.set(name,Math.max(result.get(name) || 0,level));
      }
    }
    return result;
  }

  function impact(analysis, lessonKey, learned = new Map(), records = {}) {
    const queue = [lessonKey], visited = new Set(queue), findings = new Map();
    for (let i = 0; i < queue.length; i++) {
      const from = queue[i];
      for (const {r,n,required,baseline} of analysis.next.get(from) || []) {
        const covered = learned instanceof Map ? (learned.get(n)||0) >= required : learned.has(n);
        if (r.k === lessonKey || covered || baseline) continue;
        if (records[r.k] && lessonProgress(r.l,records[r.k],analysis.canon).status === "lit") continue;
        let finding = findings.get(r.k);
        if (!finding) {
          finding = {r,n,direct:from === lessonKey,via:from,reasons:[],depth:from===lessonKey ? 1 : findings.get(from).depth+1};
          findings.set(r.k,finding);
        }
        if (!finding.reasons.some(x => x.n === n && x.via === from)) finding.reasons.push({n,required,via:from});
        if (!visited.has(r.k)) {visited.add(r.k);queue.push(r.k);}
      }
    }
    return [...findings.values()];
  }

  function validCourse(c) {
    return c && typeof c.id==="string" && typeof c.name==="string" && c.name.trim() &&
      Number.isInteger(c.term) && c.term>0 && c.term<=12 && Array.isArray(c.lessons) && c.lessons.length &&
      new Set(c.lessons.map(l=>l?.id)).size===c.lessons.length && c.lessons.every(l=>l &&
      typeof l.id==="string" && typeof l.title==="string" && l.title.trim() && Array.isArray(l.teach) &&
      l.teach.length && l.teach.every(t=>typeof t?.name==="string" && t.name.trim() && [1,2,3].includes(t.level)) &&
      Array.isArray(l.needs) && l.needs.every(n=>typeof n==="string" && n.trim()));
  }
  return {levels,unique,key,norm,canonical,requirements,analyze,impact,recordedLevels,lessonProgress,learnedLevels,validCourse};
})();
