/* Atlas.mount(container, options) returns an instance with destroy().
   onEdge(from, to) opens course evidence. isLit(lessonId, concept) resolves an
   individual lesson occurrence. focusLessonId and focusConcept locate search results. */
(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const instances = new WeakMap();
  const colors = [
    ["#216c62", "#e5f2ec"], ["#586ab5", "#edf0fb"], ["#a26e26", "#fbf1dc"],
    ["#716496", "#f1edf7"], ["#4c788b", "#e9f2f4"], ["#a15e5b", "#faeeeb"]
  ];
  const glyphs = {
    layers: '<path d="m3 7.5 9-5 9 5-9 5zM3 12l9 5 9-5M3 16.5l9 5 9-5"/>',
    link: '<circle cx="5" cy="12" r="2.2"/><circle cx="18" cy="5" r="2.2"/><circle cx="18" cy="19" r="2.2"/><path d="m7 11 9-5M7 13l9 5"/>',
    points: '<path d="M3 18.5h18M5 16l4-7 4 4 6-9"/><circle cx="9" cy="9" r="1"/><circle cx="13" cy="13" r="1"/>',
    pulse: '<path d="M2 12h4l3-7 5 14 3-7h5"/>',
    book: '<path d="M12 6C9 4 5 4 2.5 5v13c3-1 6.5-.5 9.5 1.5 3-2 6.5-2.5 9.5-1.5V5c-3-1-6.5-.7-9.5 1zM12 6v13"/>',
    spark: '<path d="m12 2 1.9 6.2L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.8zM19 15l.8 2.3L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.7z"/>',
    check: '<path d="m5 12 4 4 10-10"/>',
    focus: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/><circle cx="12" cy="12" r="2"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M5 12h14M12 5v14"/>',
    left: '<path d="m14.5 6-6 6 6 6"/>',
    right: '<path d="m9.5 6 6 6-6 6"/>',
    pin: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/>'
  };

  const css = `
    .ka-root,.ka-root *{box-sizing:border-box}
    .ka-root{--ka-text:#213932;--ka-muted:#52675d;--ka-line:#d8e2d7;--ka-green:#146553;position:relative;width:100%;overflow:hidden;color:var(--ka-text);font:inherit;isolation:isolate;background:#f7f9f4}
    .ka-root button{font:inherit;cursor:pointer;touch-action:manipulation}
    .ka-root button:focus-visible,.ka-view:focus-visible{outline:3px solid #357bd0;outline-offset:2px;z-index:6}
    .ka-view{position:relative;isolation:isolate;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#bdcfc1 transparent;background-color:#f7f9f4;background-image:radial-gradient(#ccd8ca 0.9px,transparent 1px);background-size:15px 15px;cursor:grab}
    .ka-view.ka-drag{cursor:grabbing;user-select:none}
    .ka-canvas-wrap{position:relative;min-width:100%;overflow:hidden}
    .ka-stage{position:relative;transform-origin:left top}
    .ka-wire{position:absolute;inset:0;overflow:visible;pointer-events:none;z-index:1}
    .ka-wire .ka-edge-hit{fill:none;stroke:transparent;stroke-width:15;pointer-events:stroke;cursor:pointer}
    .ka-edge-action:hover .ka-edge-line,.ka-edge-action:focus-visible .ka-edge-line{stroke-width:4;opacity:1}
    .ka-edge-action:focus{outline:none}.ka-edge-action:focus-visible .ka-edge-halo{stroke:#e0ad49;stroke-width:8;opacity:.75}
    .ka-lane,.ka-lesson-box{position:absolute;z-index:0;pointer-events:none}
    .ka-lane{border-left:1px solid #c9d6c977}
    .ka-term{position:absolute;z-index:2;height:24px;display:flex;align-items:center;gap:7px;color:#40574b;font-size:13px;font-weight:650;letter-spacing:.04em;white-space:nowrap}
    .ka-term i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#7f9d88;box-shadow:0 0 0 3px #e2ebe0}
    .ka-root .ka-card,.ka-root .ka-skill,.ka-root .ka-lesson-head{position:absolute;z-index:3}
    .ka-card{display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:5px;padding:9px 10px;color:#20372d;background:#fff;box-shadow:0 2px 5px #3b594113;border:1px solid #c8d7cb;border-radius:11px;text-align:left}
    .ka-card:hover,.ka-skill:hover{border-color:#39806c;box-shadow:0 3px 10px #365e4524}
    .ka-card.ka-upstream{border-color:#7aa797}
    .ka-card.ka-downstream{border-color:#a4a2c1}
    .ka-card.ka-both{border-color:#668b80;border-right-color:#8f80a9}
    .ka-card.ka-picked{z-index:4;color:#fff;background:linear-gradient(115deg,#236957,#205343);border-color:#1e5a49;box-shadow:0 4px 10px #1c5a412e}
    .ka-card.ka-distant{border-color:#d5ddd5;background:#f8faf7;box-shadow:none}
    .ka-meta,.ka-name-row{display:flex;align-items:center;gap:7px;min-width:0}
    .ka-meta{height:17px;line-height:17px;justify-content:space-between}
    .ka-code{font:600 12px/1.3 ui-monospace,"Cascadia Mono",Consolas,monospace;letter-spacing:.04em;color:#637b6c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ka-picked .ka-code,.ka-picked .ka-count{color:#d3ecdb}
    .ka-count{font-size:12px;color:#546b5d;white-space:nowrap}
    .ka-role{font-size:12px;line-height:1.35;font-weight:600}
    .ka-upstream .ka-role{color:#24644f}.ka-downstream .ka-role{color:#635b8e}
    .ka-picked .ka-role{color:#d5f0d9}
    .ka-name-row{gap:7px}
    .ka-symbol{width:25px;height:25px;border-radius:7px;display:grid;place-items:center;flex:none;color:var(--ka-accent);background:var(--ka-tint)}
    .ka-picked .ka-symbol{color:#fff;background:#ffffff24}
    .ka-name{min-width:0;font-weight:680;font-size:15px;line-height:1.35;overflow-wrap:anywhere}
    .ka-tools,.ka-pager{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;background:#fbfcf9;color:#52665b}
    .ka-tools{border-top:1px solid var(--ka-line);font-size:12px;min-height:40px;flex-wrap:wrap}
    .ka-pager{border-bottom:1px solid var(--ka-line);font-size:13px;flex-wrap:wrap}
    .ka-scope{display:flex;align-items:center;flex-wrap:wrap;gap:5px;padding:8px 12px;background:#f8faf6;border-bottom:1px solid var(--ka-line)}
    .ka-scope button{font-size:13px;line-height:1.4;color:#45594c;background:transparent;border:1px solid transparent;border-radius:7px;padding:5px 9px;min-height:31px}
    .ka-scope button:hover{background:#e9f2e8}
    .ka-scope button[aria-pressed="true"]{color:#20573e;background:#e9f1e6;border-color:#b7cfba;font-weight:650}
    .ka-scope-label{font-size:13px;color:#4d6156;margin-right:5px}
    .ka-controls,.ka-pages,.ka-key{display:flex;align-items:center;gap:6px}
    .ka-key{gap:7px;flex-wrap:wrap}
    .ka-legend-item{display:inline-flex;align-items:center;gap:5px;font-size:13px;color:#3c5346;white-space:nowrap}
    .ka-key i{--ka-wire-color:#377d65;width:18px;height:0;border-top:2px solid var(--ka-wire-color);position:relative;margin-right:1px}
    .ka-key i.ka-legend-out{--ka-wire-color:#7864a0;border-top-style:dashed}
    .ka-key i.ka-legend-other{--ka-wire-color:#8c9d95}
    .ka-key i:after{content:"";position:absolute;right:-1px;top:-4px;border-top:3px solid transparent;border-bottom:3px solid transparent;border-left:4px solid var(--ka-wire-color)}
    .ka-key u{display:inline-block;margin:0 4px;width:1px;height:12px;background:#d2ddd3}
    .ka-ctrl,.ka-node-page{border:1px solid #d2dfd4;color:#3d584a;background:#fff;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;line-height:1}
    .ka-ctrl{width:31px;height:30px;padding:4px}
    .ka-node-page{padding:5px 8px;font-size:12px!important}
    .ka-ctrl:hover,.ka-node-page:hover{background:#e9f3ea}
    .ka-root button:disabled{opacity:.36;cursor:default}
    .ka-percent{min-width:37px;text-align:center;font:500 12px/1 ui-monospace,monospace;font-variant-numeric:tabular-nums}
    .ka-lesson-box{background:#ffffff80;border:1px dashed #bfcfc1;border-radius:12px}
    .ka-lesson-head{border:1px solid #ccdacd;border-radius:8px;background:#f0f5ed;padding:7px 10px;display:flex;flex-direction:column;justify-content:center;gap:3px;text-align:left}
    .ka-lesson-head b{font-size:14px;line-height:1.35;color:#264737;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
    .ka-lesson-head small,.ka-memo,.ka-page-info{color:#52675a;font-size:12px;line-height:1.4}
    .ka-skill{padding:7px 8px;display:flex;align-items:center;gap:7px;text-align:left;border:1px solid #c8d8ca;border-radius:8px;background:#fff;box-shadow:0 1px 3px #305a3611;color:#284737}
    .ka-skill.ka-lit{background:#e2f2e4;border-color:#75a988}
    .ka-skill.ka-target,.ka-lesson-head.ka-target,.ka-memo.ka-target{outline:2px solid #ae7529;outline-offset:2px;background:#fff4d8}
    .ka-orb{width:18px;height:18px;flex:none;display:grid;place-items:center;border:1.5px solid #a9bcad;border-radius:50%;color:white}
    .ka-lit .ka-orb{background:#357b58;border-color:#357b58}
    .ka-skill span:nth-child(2){font-size:14px;font-weight:630;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
    .ka-level{color:#587361;font-size:12px;margin-left:auto;white-space:nowrap}
    .ka-memo,.ka-more{position:absolute;z-index:2}
    .ka-memo{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .ka-more{display:flex;align-items:center;gap:6px}
    .ka-directory{padding:0 12px;background:#f8faf6;border-top:1px solid var(--ka-line);font-size:13px}
    .ka-directory summary{padding:9px 1px;min-height:32px;color:#3b5948;cursor:pointer;width:fit-content}
    .ka-directory summary:focus-visible{outline:3px solid #357bd0;outline-offset:1px}
    .ka-directory-body{display:grid;gap:5px;padding:2px 0 10px}
    .ka-root .ka-evidence{display:flex;justify-content:space-between;align-items:baseline;gap:8px;width:100%;border:1px solid #d6e1d6;border-radius:6px;padding:6px 9px;color:#264b3b;background:#fff;line-height:1.45;font-size:13px;text-align:left}
    .ka-evidence span{overflow-wrap:anywhere}
    .ka-evidence small{flex:none;color:#597060;font-size:12px}
    .ka-evidence:hover{border-color:#85a08d}
    .ka-empty{padding:44px 20px;text-align:center;font-size:14px;color:#577161}
    .ka-root svg.ka-icon{position:static;flex:none;display:block;width:16px;height:16px;overflow:visible}
    @media(max-width:530px){.ka-tools,.ka-scope{gap:5px;padding:7px 8px}.ka-key u{display:none}.ka-key{row-gap:5px}.ka-key span.ka-detail{width:100%;font-size:12px}.ka-card{padding:8px}.ka-ctrl{width:36px;height:34px}.ka-scope button{min-height:34px;padding:5px 7px}}
  `;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function vector(tag, attrs) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }
  function icon(name) {
    const v = vector("svg", { viewBox: "0 0 24 24", class: "ka-icon", fill: "none", stroke: "currentColor", "stroke-width": 1.65, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
    v.innerHTML = glyphs[name];
    return v;
  }
  function button(label, action, className = "ka-ctrl", symbol) {
    const b = el("button", className, symbol ? undefined : label);
    b.type = "button";
    b.title = label;
    b.setAttribute("aria-label", label);
    if (symbol) b.append(icon(symbol));
    b.addEventListener("click", action);
    return b;
  }
  function place(node, x, y, width, height) {
    Object.assign(node.style, {left: x + "px", top: y + "px", width: width + "px", height: height + "px"});
    return node;
  }
  function termLabel(term) {
    return /^\d+$/.test(String(term)) ? "第 " + term + " 学期" : String(term || "学期待定");
  }
  function termNumber(value) {
    return Number(String(value).match(/\d+/)?.[0] || 99);
  }
  function compareTerms(a,b) {
    return termNumber(a) - termNumber(b) || String(a).localeCompare(String(b),"zh");
  }
  function sourceLabel(s) {
    return typeof s === "string" ? s : "";
  }
  const wireColors = {
    incoming: "#267059", outgoing: "#77639c", other: "#899a91",
    active: "#367a63", muted: "#a8bdae"
  };
  let graphId = 0;

  function edgePath(x1, y1, x2, y2, index, rail, sameColumn) {
    if (sameColumn) {
      const gutter = Math.max(x1, x2) + 12 + (index % 4) * 4;
      return "M"+x1+" "+y1+" C"+gutter+" "+y1+","+gutter+" "+y2+","+x2+" "+y2;
    }
    const direction = Math.sign(x2 - x1) || 1;
    if (rail === undefined) {
      const bend = Math.min(90, Math.max(13, Math.abs(x2-x1)*.46)) * direction;
      return "M"+x1+" "+y1+" C"+(x1+bend)+" "+y1+","+(x2-bend)+" "+y2+","+x2+" "+y2;
    }
    const elbow = (12 + index % 3 * 2) * direction;
    const a = x1 + elbow, b = x2 - elbow;
    const toRail = Math.sign(rail-y1), fromRail = Math.sign(y2-rail);
    return [
      "M",x1,y1,"Q",a,y1,a,y1+toRail*6,
      "V",rail-toRail*6,"Q",a,rail,a+direction*6,rail,
      "H",b-direction*6,"Q",b,rail,b,rail+fromRail*6,
      "V",y2-fromRail*6,"Q",b,y2,x2,y2
    ].join(" ");
  }

  function makeWires(stage, width, height, interactive = false) {
    const svg = vector("svg", {class:"ka-wire", width, height});
    if (interactive) {
      svg.setAttribute("role","group");
      svg.setAttribute("aria-label","选择一条衔接查看知识依据");
    } else svg.setAttribute("aria-hidden","true");
    const defs = vector("defs", {});
    const prefix = "ka-arrow-" + (++graphId) + "-";
    for (const [key,color] of Object.entries(wireColors)) {
      const marker = vector("marker", {id:prefix+key,viewBox:"0 0 8 8",refX:"7.1",refY:"4",markerWidth:"5.5",markerHeight:"5.5",orient:"auto"});
      marker.append(vector("path",{d:"M1 1 L7 4 L1 7",fill:"none",stroke:color,"stroke-width":"1.4","stroke-linecap":"round","stroke-linejoin":"round"}));
      defs.append(marker);
    }
    svg.append(defs);
    stage.append(svg);
    return function draw({x1,y1,x2,y2,style,index=0,rail,sameColumn=false,label="",open}) {
      const d = edgePath(x1,y1,x2,y2,index,rail,sameColumn);
      const g = vector("g",{});
      const weight = style==="other" || style==="muted" ? 1.6 : 2.4;
      const path = vector("path",{class:"ka-edge-line",d,fill:"none",stroke:wireColors[style],"stroke-width":weight,"marker-end":"url(#"+prefix+style+")"});
      if (style==="outgoing") path.setAttribute("stroke-dasharray","6 4");
      if (label) {const title=vector("title",{});title.textContent=label;g.append(title);}
      if (open) {
        g.setAttribute("class","ka-edge-action");
        g.setAttribute("tabindex","0");
        g.setAttribute("role","button");
        g.setAttribute("aria-label",label+"，查看衔接证据");
        g.append(vector("path",{class:"ka-edge-halo",d,fill:"none",stroke:"transparent","stroke-width":8}));
        g.addEventListener("click",open);
        g.addEventListener("keydown",event=>{
          if(event.key==="Enter" || event.key===" "){event.preventDefault();open();}
        });
      }
      g.append(path);
      if(open) g.append(vector("path",{class:"ka-edge-hit",d,"aria-hidden":"true"}));
      svg.append(g);
    };
  }

  const relationshipScopes = [
    ["focus","上下游"], ["incoming","只看上游"], ["outgoing","只看下游"], ["all","全院连线"]
  ];
  function courseSelection(options) {
    const requested = options.selected?.id ?? options.selected;
    return options.courses.some(c=>c.id===requested) ? requested : options.courses[0]?.id;
  }
  function selectEdges(options, scope, selected) {
    return options.edges.filter(e=>{
      if (e.from===e.to) return false;
      if (scope==="all") return true;
      if (scope==="incoming") return e.to===selected;
      if (scope==="outgoing") return e.from===selected;
      return e.from===selected || e.to===selected;
    });
  }
  function bySemester(courses) {
    const terms = new Map();
    for (const course of courses) {
      if (!terms.has(course.term)) terms.set(course.term,[]);
      terms.get(course.term).push(course);
    }
    return [...terms.entries()].sort(([a],[b])=>compareTerms(a,b));
  }
  function coursePage(courses, selected, edges, state) {
    const total = courses.length;
    if (state.scope==="all") {
      if (total<=48) return {shown:courses,pages:1,total};
      const semesters = bySemester(courses);
      const batch = Math.max(1,Math.floor(48/semesters.length));
      const pages = Math.ceil(Math.max(...semesters.map(([,rows])=>rows.length))/batch);
      if (state.page===null) {
        const semester=semesters.find(([,rows])=>rows.some(c=>c.id===selected));
        const position=semester ? semester[1].findIndex(c=>c.id===selected) : 0;
        state.page=Math.floor(position/batch);
      }
      const start = state.page*batch;
      return {shown:semesters.flatMap(([,rows])=>rows.slice(start,start+batch)),pages,total};
    }
    if (total<=12) return {shown:courses,pages:1,total};
    const strength = new Map();
    for(const edge of edges){
      const neighbor=edge.from===selected?edge.to:edge.from;
      strength.set(neighbor,(strength.get(neighbor)||0)+edge.concepts.length);
    }
    const neighbors = courses.filter(c=>strength.has(c.id))
      .sort((a,b)=>strength.get(b.id)-strength.get(a.id)||compareTerms(a.term,b.term));
    const start=state.page*11;
    const focus=courses.find(c=>c.id===selected);
    return {shown:[focus,...neighbors.slice(start,start+11)],pages:Math.max(1,Math.ceil(neighbors.length/11)),total:1+neighbors.length};
  }

  const categoryIcons = ["layers","points","link","pulse","book","spark"];
  function drawCourseCard(stage,course,width,category,role,onSelect) {
    const picked = role==="本课";
    const card=button(course.name,()=>onSelect?.(course.id),"ka-card");
    if (picked) card.classList.add("ka-picked");
    else if (role==="上游") card.classList.add("ka-upstream");
    else if (role==="下游") card.classList.add("ka-downstream");
    else if (role==="双向") card.classList.add("ka-both");
    else if (!role) card.classList.add("ka-distant");
    card.setAttribute("aria-pressed",String(picked));
    const info=[course.name,termLabel(course.term),course.code,role,course.lessons.length+" 节课"].filter(Boolean).join(" · ");
    card.setAttribute("aria-label",info);
    card.title=info;
    card.style.width=width+"px";
    card.style.setProperty("--ka-accent",colors[category][0]);
    card.style.setProperty("--ka-tint",colors[category][1]);
    card.replaceChildren();
    const meta=el("div","ka-meta");
    meta.append(el("span","ka-code",course.code||String(course.id)),el("span","ka-count",course.lessons.length+"节"));
    if(role)meta.append(el("span","ka-role",role));
    const name=el("div","ka-name-row"),symbol=el("span","ka-symbol");
    symbol.append(icon(categoryIcons[category]));
    name.append(symbol,el("span","ka-name",course.name));
    card.append(meta,name);
    stage.append(card);
    return card;
  }

  function relationship(edge,selected) {
    return edge.to===selected?"incoming":edge.from===selected?"outgoing":"other";
  }
  function portOffsets(wires,anchors,end) {
    // Separate the landing points of nearby arrows, including opposite directions in the same semester.
    const bundles=new Map(), offsets=new Map();
    for(const edge of wires){
      const course=edge[end];
      if(!bundles.has(course))bundles.set(course,[]);
      bundles.get(course).push(edge);
    }
    const far=end==="from"?"to":"from";
    for(const [id,edges] of bundles){
      edges.sort((a,b)=>anchors.get(a[far]).cy-anchors.get(b[far]).cy || anchors.get(a[far]).x-anchors.get(b[far]).x);
      const spread=Math.min(anchors.get(id).h*.58,(edges.length-1)*10);
      edges.forEach((edge,i)=>offsets.set(edge,edges.length>1?i/(edges.length-1)*spread-spread/2:0));
    }
    return offsets;
  }

  function collegeLayout(stage,opts,page,available,state,allEdges,selected) {
    const visible=new Set(page.shown.map(c=>c.id));
    const wires=allEdges.filter(e=>visible.has(e.from)&&visible.has(e.to))
      .sort((a,b)=>Number(relationship(a,selected)!=="other")-Number(relationship(b,selected)!=="other"));
    const upstream=new Set(wires.filter(e=>e.to===selected).map(e=>e.from));
    const downstream=new Set(wires.filter(e=>e.from===selected).map(e=>e.to));
    const groups=bySemester(page.shown);
    const pad=21, rowGap=23, colGap=groups.length>4?39:49;
    const nodeW=Math.max(150,Math.min(205,(available-2*pad-colGap*(groups.length-1))/Math.max(1,groups.length)));
    const width=2*pad+nodeW*groups.length+colGap*Math.max(0,groups.length-1);
    const categories=[...new Set(opts.courses.map(c=>c.group))];
    const columns=groups.map(([term,courses])=>({
      term, cards:courses.map(course=>{
        const role=course.id===selected?"本课":upstream.has(course.id)&&downstream.has(course.id)?"双向":upstream.has(course.id)?"上游":downstream.has(course.id)?"下游":"";
        const category=categories.indexOf(course.group)%colors.length;
        return {course,element:drawCourseCard(stage,course,nodeW,category,role,opts.onSelect)};
      })
    }));
    // Measure after attaching all cards so long CJK titles and Latin acronyms can wrap naturally.
    for(const column of columns){
      column.cards.forEach(card=>card.h=Math.max(72,card.element.offsetHeight));
      column.h=column.cards.reduce((sum,card)=>sum+card.h,0)+rowGap*(column.cards.length-1);
    }
    const bodyH=Math.max(160,...columns.map(c=>c.h));
    const positions=new Map(groups.flatMap(([,courses],i)=>courses.map(c=>[c.id,i])));
    const longCount=wires.filter(e=>Math.abs(positions.get(e.from)-positions.get(e.to))>1).length;
    const channel=Math.min(30,Math.ceil(longCount/2)*4);
    const upper=54+channel, height=upper+bodyH+22+channel;
    const draw=makeWires(stage,width,height,Boolean(opts.onEdge));
    const anchors=new Map();
    columns.forEach((column,index)=>{
      const x=pad+index*(nodeW+colGap);
      let y=upper+(bodyH-column.h)/2;
      const label=place(el("div","ka-term"),x+2,12,nodeW,24);
      label.append(el("i"),el("span","",termLabel(column.term)));
      stage.append(label);
      if(index>0)stage.append(place(el("div","ka-lane"),x-colGap/2,16,1,height-32));
      for(const {course,element,h} of column.cards){
        place(element,x,y,nodeW,h);
        anchors.set(course.id,{x,y,w:nodeW,h,cy:y+h/2,col:index,name:course.name});
        y+=h+rowGap;
      }
    });
    const outgoingPorts=portOffsets(wires,anchors,"from"), incomingPorts=portOffsets(wires,anchors,"to");
    let above=0,below=0;
    wires.forEach((edge,i)=>{
      const a=anchors.get(edge.from),b=anchors.get(edge.to);
      const same=a.col===b.col, reverse=a.col>b.col;
      const y1=a.cy+outgoingPorts.get(edge),y2=b.cy+incomingPorts.get(edge);
      let rail;
      if(Math.abs(a.col-b.col)>1){
        const slots=Math.max(1,Math.floor(channel/4)+1);
        rail=y1+y2<height?41+4*(above++%slots):height-9-4*(below++%slots);
      }
      const style=relationship(edge,selected);
      const label=a.name+" → "+b.name+" · "+edge.concepts.join("、");
      draw({x1:reverse?a.x:a.x+a.w,y1,x2:same||reverse?b.x+b.w+2:b.x-2,y2,
        style,index:i,rail,sameColumn:same,label,open:opts.onEdge?()=>opts.onEdge(edge.from,edge.to):undefined});
    });
    let count=page.shown.length+" 门课程 · "+wires.length+" 条连线";
    if (wires.length!==allEdges.length) count+="（共 "+allEdges.length+" 条）";
    return {width,height,count,selectedAnchor:anchors.get(selected)};
  }

  const LESSONS_PER_PAGE=4, CONCEPTS_PER_LESSON=5;
  function lessonModel(opts) {
    const lessons=opts.course?.lessons || [];
    const canon=opts.canon || window.Curriculum?.canonical || (name=>name);
    const oldLit=new Set(Array.from(opts.lit || [],name=>canon(name)));
    const isLit=opts.isLit || ((lessonId,concept)=>oldLit.has(canon(concept.name)));
    const requiredEdges=new Map(), latest=new Map();
    for(const lesson of lessons){
      const levels=new Map();
      for(const [name,level] of Object.entries(lesson.needLevels||{})){
        const key=canon(name);
        levels.set(key,Math.max(levels.get(key)||1,level));
      }
      const requirements=new Map(lesson.needs.map(name=>[canon(name),name]));
      const inputs=[...requirements].map(([key,name])=>{
        const level=levels.get(key)||1;
        return {key,name,level,provider:latest.get(key)?.get(level)};
      });
      requiredEdges.set(lesson.id,inputs);
      for(const concept of lesson.teach){
        const key=canon(concept.name);
        if(!latest.has(key))latest.set(key,new Map());
        const byMinimum=latest.get(key);
        for(let level=1;level<=concept.level;level++){
          const last=byMinimum.get(level);
          if(last?.lessonId!==lesson.id || concept.level<last.concept.level){
            byMinimum.set(level,{lessonId:lesson.id,concept});
          }
        }
      }
    }
    return {lessons,canon,isLit,requiredEdges,levels:window.Curriculum?.levels||["","引入","应用","迁移"]};
  }

  function lessonTarget(opts,model) {
    const request=typeof opts.focusConcept==="string"?{name:opts.focusConcept}:opts.focusConcept;
    const name=request?.name?model.canon(request.name):"";
    let lessonIndex=model.lessons.findIndex(l=>l.id===opts.focusLessonId);
    const matches=concept=>model.canon(concept.name)===name && (request?.level==null || concept.level===request.level);
    if(lessonIndex<0 && name) {
      lessonIndex=model.lessons.findIndex(l=>l.teach.some(matches));
      if(lessonIndex<0)lessonIndex=model.lessons.findIndex(l=>l.needs.some(n=>model.canon(n)===name));
    }
    if(lessonIndex<0)return null;
    const lesson=model.lessons[lessonIndex];
    const conceptIndex=name?lesson.teach.findIndex(matches):-1;
    const need=conceptIndex<0 && name?lesson.needs.find(n=>model.canon(n)===name):undefined;
    return {lessonId:lesson.id,lessonIndex,conceptIndex,need};
  }

  function lessonLayout(stage,opts,page,available,state,refresh,model,target) {
    const lessons=page.shown, pad=16, gap=39;
    const cardW=Math.max(181,Math.min(229,(available-pad*2-gap*(lessons.length-1))/Math.max(lessons.length,1)));
    const width=2*pad+lessons.length*cardW+Math.max(0,lessons.length-1)*gap;
    const maxSlots=Math.max(1,...lessons.map(l=>Math.min(CONCEPTS_PER_LESSON,l.teach.length)));
    const firstRow=151, step=57;
    const height=firstRow+maxSlots*step+50;
    const draw=makeWires(stage,width,height);
    const anchors=new Map(),heads=new Map();
    let selectedAnchor,n=0;
    lessons.forEach((lesson,col)=>{
      const x=pad+col*(cardW+gap);
      const lessonIndex=state.page*LESSONS_PER_PAGE+col;
      const isTarget=target?.lessonId===lesson.id;
      const count=lesson.teach.length,batch=state.batches.get(lesson.id)||0;
      const start=batch*CONCEPTS_PER_LESSON;
      const entries=lesson.teach.slice(start,start+CONCEPTS_PER_LESSON);
      const box=place(el("div","ka-lesson-box"),x,43,cardW,height-63);
      const label=place(el("div","ka-term"),x+6,11,cardW-12,24);
      label.append(el("i"),el("span","","第 "+(lessonIndex+1)+" 节"));
      const head=button(lesson.title,()=>opts.onConcept?.("",lesson.id),"ka-lesson-head");
      head.replaceChildren();
      place(head,x+6,48,cardW-12,72);
      const source=sourceLabel(lesson.source);
      const material=source ? (opts.evidenceLabel?.(lesson)||"课次记录")+" · "+source : "依据待补录";
      const litCount=lesson.teach.filter(c=>model.isLit(lesson.id,c)).length;
      head.title=[lesson.title,source?material:"",lesson.needs.length?"需要 · "+lesson.needs.join("、"):""].filter(Boolean).join("\n");
      head.setAttribute("aria-label","第 "+(lessonIndex+1)+" 节 "+lesson.title+"，已点亮 "+litCount+" / "+count+"，查看课次依据");
      head.append(el("b","",lesson.title),el("small","","已点亮 "+litCount+" / "+count));
      stage.append(box,label,head);
      heads.set(lesson.id,{x:x+5,y:84});
      const inputs=model.requiredEdges.get(lesson.id);
      const needsText=inputs.map(r=>r.name+(r.level>1?"（"+model.levels[r.level]+"）":"")).join("、");
      const memo=place(el("span","ka-memo",needsText?"先修 · "+needsText:"起点课次"),x+10,126,cardW-20,19);
      memo.title=needsText?"需要 "+needsText:"该课次未标记先修知识";
      stage.append(memo);
      if(isTarget){
        selectedAnchor={x:x+6,y:48,w:cardW-12,h:72};
        if(target.need){
          memo.textContent="先修 · "+target.need;
          memo.classList.add("ka-target");
          selectedAnchor={x:x+10,y:126,w:cardW-20,h:19};
        } else if(target.conceptIndex<0)head.classList.add("ka-target");
      }
      const lessonAnchors=new Map();
      anchors.set(lesson.id,lessonAnchors);
      entries.forEach((concept,idx)=>{
        const lit=Boolean(model.isLit(lesson.id,concept));
        const y=firstRow+idx*step;
        const b=button(concept.name,()=>opts.onConcept?.(concept.name,lesson.id,concept),"ka-skill"+(lit?" ka-lit":""));
        b.replaceChildren();
        const details=[concept.name,model.levels[concept.level],lit?"已点亮":"待点亮",source?material:""].filter(Boolean).join(" · ");
        b.title=details;b.setAttribute("aria-label",details+"，查看课次证据");
        const orb=el("span","ka-orb");if(lit)orb.append(icon("check"));
        b.append(orb,el("span","",concept.name),el("small","ka-level",model.levels[concept.level]||""));
        if(isTarget && target.conceptIndex===start+idx){
          b.classList.add("ka-target");
          selectedAnchor={x:x+7,y,w:cardW-14,h:47};
        }
        stage.append(place(b,x+7,y,cardW-14,47));
        lessonAnchors.set(concept,{x:x+cardW-7,y:y+23.5,col,lit});
        n++;
      });
      const bottom=height-49;
      if(count>CONCEPTS_PER_LESSON){
        const more=place(el("div","ka-more"),x+9,bottom,cardW-18,25);
        const prev=button("上一组知识点",()=>{state.batches.set(lesson.id,batch-1);refresh(false);},"ka-node-page","left");
        const next=button("下一组知识点",()=>{state.batches.set(lesson.id,batch+1);refresh(false);},"ka-node-page","right");
        prev.disabled=batch===0;next.disabled=start+CONCEPTS_PER_LESSON>=count;
        more.append(prev,el("small","ka-page-info",(batch+1)+" / "+Math.ceil(count/CONCEPTS_PER_LESSON)),next);
        stage.append(more);
      } else {
        const src=place(el("span","ka-memo",material),x+10,bottom+3,cardW-20,19);
        src.title=source;stage.append(src);
      }
    });
    let connections=0;
    lessons.forEach((lesson,col)=>{
      for(const input of model.requiredEdges.get(lesson.id)){
        const provider=anchors.get(input.provider?.lessonId)?.get(input.provider.concept);
        if(!provider)continue;
        const head=heads.get(lesson.id);
        const rail=col-provider.col>1?height-11-connections%3*3:undefined;
        draw({x1:provider.x,y1:provider.y,x2:head.x,y2:head.y,style:provider.lit?"active":"muted",
          index:connections,rail,label:input.name+" 支撑 "+lesson.title});
        connections++;
      }
    });
    return {width,height,count:n+" 个可见知识点 · "+connections+" 条课次依赖",selectedAnchor};
  }

  function edgeDirectory(options,edges,coursesById) {
    const details=el("details","ka-directory");
    const summary=el("summary","","衔接证据清单 · "+edges.length+" 条");
    const body=el("div","ka-directory-body");
    details.append(summary,body);
    let page=0;
    function show(){
      body.replaceChildren();
      const start=page*8, pages=Math.ceil(edges.length/8);
      for(const edge of edges.slice(start,start+8)){
        const names=coursesById.get(edge.from).name+" → "+coursesById.get(edge.to).name;
        const b=button(names+"，查看 "+edge.concepts.length+" 个衔接知识点",()=>options.onEdge(edge.from,edge.to),"ka-evidence");
        b.replaceChildren(el("span","",names),el("small","",edge.concepts.length+" 个知识点"));
        body.append(b);
      }
      if(pages>1){
        const nav=el("div","ka-pages");
        const prev=button("上一页证据",()=>{page--;show();},"ka-ctrl","left");
        const next=button("下一页证据",()=>{page++;show();},"ka-ctrl","right");
        prev.disabled=page===0;next.disabled=page+1>=pages;
        nav.append(prev,el("span","ka-page-info",(page+1)+" / "+pages),next);
        body.append(nav);
      }
    }
    details.addEventListener("toggle",()=>{if(details.open && !body.childElementCount)show();});
    return details;
  }

  function legendItem(text,variant="") {
    const item=el("span","ka-legend-item");
    item.append(el("i",variant),el("span","",text));
    return item;
  }

  function mount(container, options) {
    instances.get(container)?.destroy();
    if (!document.getElementById("ka-styles")) {
      const sheet=el("style");sheet.id="ka-styles";sheet.textContent=css;document.head.append(sheet);
    }
    const opts={courses:[],edges:[],lit:[],...options};
    const courseMode=opts.mode==="course";
    const model=courseMode?lessonModel(opts):null;
    const target=courseMode?lessonTarget(opts,model):null;
    const selected=courseMode?undefined:courseSelection(opts);
    const coursesById=new Map(opts.courses.map(c=>[c.id,c]));
    const root=el("div","ka-root"), scopeBar=el("div","ka-scope"), pager=el("div","ka-pager");
    const view=el("div","ka-view");
    view.tabIndex=0;view.setAttribute("role","region");view.setAttribute("aria-label",courseMode?"可滚动的课次知识图谱":"可滚动的学院课程衔接图谱");
    const wrap=el("div","ka-canvas-wrap"),stage=el("div","ka-stage");
    wrap.append(stage);view.append(wrap);
    const tools=el("div","ka-tools"),key=el("div","ka-key"),summary=el("span","ka-detail");
    const neutralLegend=legendItem("其他课程","ka-legend-other");
    if(courseMode)key.append(legendItem("知识支撑课次"));
    else key.append(legendItem("上游 → 本课"),legendItem("本课 → 下游","ka-legend-out"),neutralLegend);
    key.append(el("u"),summary);
    const controls=el("div","ka-controls"),percent=el("span","ka-percent");
    const state={
      page:target?Math.floor(target.lessonIndex/LESSONS_PER_PAGE):0,
      scope:"focus",batches:new Map(),zoom:null,width:0,height:0,anchor:null
    };
    if(target && target.conceptIndex>=0)state.batches.set(target.lessonId,Math.floor(target.conceptIndex/CONCEPTS_PER_LESSON));
    const scopeButtons=new Map();
    let observer,directory,edgeSet=[];
    function setZoom(value,center=false){
      const old=state.zoom||1;
      const cx=(view.scrollLeft+view.clientWidth/2)/old,cy=(view.scrollTop+view.clientHeight/2)/old;
      state.zoom=Math.max(.8,Math.min(1.7,Math.round(value*100)/100));
      stage.style.transform="scale("+state.zoom+")";
      stage.style.left=Math.max(0,(view.clientWidth-state.width*state.zoom)/2)+"px";
      wrap.style.width=Math.ceil(state.width*state.zoom)+"px";
      wrap.style.height=Math.ceil(state.height*state.zoom)+"px";
      view.style.height=Math.min(Math.max(190,Math.ceil(state.height*state.zoom)),courseMode?465:455)+"px";
      percent.textContent=Math.round(state.zoom*100)+"%";
      down.disabled=state.zoom<=.8;up.disabled=state.zoom>=1.7;
      if(center)view.scrollTo(cx*state.zoom-view.clientWidth/2,cy*state.zoom-view.clientHeight/2);
    }
    function showAnchor(anchor){
      view.scrollTo(0,0);
      if(!anchor)return;
      const z=state.zoom,left=anchor.x*z,top=anchor.y*z;
      const right=left+anchor.w*z,bottom=top+anchor.h*z;
      if(right>view.clientWidth-8)view.scrollLeft=Math.max(0,(left+right-view.clientWidth)/2);
      if(bottom>view.clientHeight-8)view.scrollTop=Math.max(0,(top+bottom-view.clientHeight)/2);
    }
    const initialZoom=()=>Math.min(1,Math.max(.95,view.clientWidth/Math.max(1,state.width)));
    const down=button("缩小图谱",()=>setZoom(state.zoom-.1,true),"ka-ctrl","minus");
    const up=button("放大图谱",()=>setZoom(state.zoom+.1,true),"ka-ctrl","plus");
    const reset=button("复位至当前课程或课次",()=>{setZoom(initialZoom());showAnchor(state.anchor);},"ka-ctrl","focus");
    controls.append(down,percent,up,reset);tools.append(key,controls);
    if(!courseMode && opts.courses.length){
      scopeBar.setAttribute("role","group");scopeBar.setAttribute("aria-label","选择学院连线范围");
      scopeBar.append(el("span","ka-scope-label","连线"));
      for(const [scope,label] of relationshipScopes){
        const b=button(label,()=>{
          if(state.scope===scope)return;
          state.scope=scope;state.page=scope==="all"&&opts.courses.length>48?null:0;
          selectScope();draw();
        },"");
        scopeButtons.set(scope,b);scopeBar.append(b);
      }
      root.append(scopeBar);
    }
    root.append(pager,view,tools);container.replaceChildren(root);

    function selectScope(){
      for(const [scope,b] of scopeButtons)b.setAttribute("aria-pressed",String(scope===state.scope));
      neutralLegend.style.display=state.scope==="all"?"inline-flex":"none";
      edgeSet=selectEdges(opts,state.scope,selected);
      const wasOpen=directory?.open;
      directory?.remove();
      directory=null;
      if(opts.onEdge && edgeSet.length){
        directory=edgeDirectory(opts,edgeSet,coursesById);
        root.append(directory);
        if(wasOpen)directory.open=true;
      }
    }

    function drawPager(page){
      pager.replaceChildren();
      pager.style.display=page.pages>1?"flex":"none";
      if(page.pages<=1)return;
      const first=state.page*LESSONS_PER_PAGE+1,last=first+page.shown.length-1;
      const description=courseMode?"第 "+first+"–"+last+" 节，共 "+page.total+" 节"
        :(state.scope==="all"?"全院分批显示":"本课与直接关联课程")+" · 共 "+page.total+" 门";
      pager.append(el("span","",description));
      const buttons=el("div","ka-pages");
      const prev=button("上一页",()=>{state.page--;draw();},"ka-ctrl","left");
      const next=button("下一页",()=>{state.page++;draw();},"ka-ctrl","right");
      prev.disabled=state.page===0;next.disabled=state.page+1>=page.pages;
      buttons.append(prev,el("span","ka-page-info",(state.page+1)+" / "+page.pages),next);
      pager.append(buttons);
    }

    function draw(resetView=true) {
      const available=Math.max(240,container.clientWidth || 700);
      const horizontal=view.scrollLeft,vertical=view.scrollTop;
      stage.replaceChildren();
      const all=courseMode?model.lessons:opts.courses;
      if(!all.length){
        view.replaceChildren(el("div","ka-empty",courseMode?"添加课次后可查看知识图谱":"添加课程后可查看先修关系"));
        tools.style.display="none";pager.style.display="none";return;
      }
      const start=state.page*LESSONS_PER_PAGE;
      const page=courseMode?{
        shown:all.slice(start,start+LESSONS_PER_PAGE),pages:Math.ceil(all.length/LESSONS_PER_PAGE),total:all.length
      }:coursePage(all,selected,edgeSet,state);
      drawPager(page);
      const result=courseMode?lessonLayout(stage,opts,page,available,state,draw,model,target)
        :collegeLayout(stage,opts,page,available,state,edgeSet,selected);
      state.width=result.width;state.height=result.height;state.anchor=result.selectedAnchor;
      stage.style.width=result.width+"px";stage.style.height=result.height+"px";
      summary.textContent=result.count;
      setZoom(resetView || state.zoom===null ? initialZoom() : state.zoom);
      if(resetView)showAnchor(state.anchor);
      else view.scrollTo(horizontal,vertical);
    }

    // Touch scrolling stays native. Dragging a line or button should activate that control.
    let drag=null;
    view.addEventListener("pointerdown",ev=>{
      if(ev.button!==0 || ev.pointerType!=="mouse" || ev.target.closest('button,[role="button"]'))return;
      drag={x:ev.clientX,y:ev.clientY,left:view.scrollLeft,top:view.scrollTop,id:ev.pointerId};
      view.setPointerCapture(ev.pointerId);view.classList.add("ka-drag");
    });
    view.addEventListener("pointermove",ev=>{
      if(!drag || ev.pointerId!==drag.id)return;
      view.scrollTo(drag.left+drag.x-ev.clientX,drag.top+drag.y-ev.clientY);
    });
    const stop=()=>{drag=null;view.classList.remove("ka-drag");};
    view.addEventListener("pointerup",stop);view.addEventListener("lostpointercapture",stop);
    if(!courseMode)selectScope();
    draw();
    let lastWidth=container.clientWidth;
    if(typeof ResizeObserver==="function"){
      observer=new ResizeObserver(()=>{
        if(container.clientWidth && container.clientWidth!==lastWidth){
          const wasHidden=!lastWidth;lastWidth=container.clientWidth;draw(wasHidden);
        }
      });
      observer.observe(container);
    }
    const instance={destroy(){observer?.disconnect();root.remove();instances.delete(container);}};
    instances.set(container,instance);
    return instance;
  }
  window.Atlas={mount};
})();
