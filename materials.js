window.Materials=(()=>{
  const unique=Curriculum.unique;
  const uid=()=>globalThis.crypto?.randomUUID?.() || "p"+Date.now().toString(36)+Math.random().toString(36).slice(2);
  const xmlEscape=s=>String(s).replace(/[<>&"']/g,ch=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&apos;"}[ch]));
  const splitList=s=>unique(String(s||"").split(/[、，,；;／/\n]+/).map(x=>x.trim()).filter(Boolean));
  const pageMark=/^【PDF 第 (\d+) 页】$/;
  const lessonHeading=/^(?:#{1,6}\s+|第\s*[一二三四五六七八九十百零〇\d]+\s*(?:教学单元|单元|课时|章|讲|课|节)[\s　：:、.]*|\d+(?:\.\d+){1,3}(?:[.、]|\s)+|\d+[.、）)]\s*|(?:chapter|lesson|lecture|unit)\s+\d+[.:\s-]*)/i;
  const fieldNames="先修知识|先修|预备知识|前置知识|依赖|教学重点|知识点|重点|教学活动|课堂活动|活动|评价任务|考核方式|评价|考核|作业";
  const fieldStart=new RegExp("^("+fieldNames+")[：:]\\s*(.*)$");
  async function read(file) {
    const ext=file.name.split(".").pop().toLowerCase();
    if(["txt","md"].includes(ext))return file.text();
    if(ext==="docx"){
      const archive=await JSZip.loadAsync(file),part=archive.file("word/document.xml");
      if(!part)throw Error("文件中找不到 Word 正文。请使用 .docx 文档。");
      const doc=new DOMParser().parseFromString(await part.async("string"),"application/xml");
      const ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
      return [...doc.getElementsByTagNameNS(ns,"p")].map(p=>{
        const str=[...p.getElementsByTagNameNS(ns,"*")].map(node=>{
          if(node.localName==="t")return node.textContent;
          if(node.localName==="br")return "\n";
          return node.localName==="tab"?"\t":"";
        }).join("");
        const style=p.getElementsByTagNameNS(ns,"pStyle")[0]?.getAttributeNS(ns,"val")||"";
        const heading=/^(?:Heading|标题)\s*([1-6])$/i.exec(style);
        return heading && !lessonHeading.test(str)?"#".repeat(Number(heading[1]))+" "+str:str;
      }).join("\n");
    }
    if(ext==="pdf"){
      const pdf=await import("./lib/pdf.min.mjs");
      pdf.GlobalWorkerOptions.workerSrc=new URL("lib/pdf.worker.min.mjs",location.href).href;
      const doc=await pdf.getDocument({data:await file.arrayBuffer(),cMapUrl:new URL("lib/cmaps/",location.href).href,cMapPacked:true}).promise;
      try{
        const pages=[];
        for(let i=1;i<=doc.numPages;i++){
          const page=await doc.getPage(i),content=await page.getTextContent();
          const lines=content.items.map(x=>(x.str||"")+(x.hasEOL?"\n":" ")).join("").trim();
          if(lines)pages.push("【PDF 第 "+i+" 页】\n"+lines);
          page.cleanup();
        }
        return pages.join("\n\n");
      }finally{await doc.destroy()}
    }
    throw Error("请选择 TXT、Markdown、DOCX 或文字版 PDF。");
  }
  function sections(text){
    let page=null;
    const lines=[];
    text.replace(/\r/g,"").split("\n").forEach((raw,i)=>{
      const value=raw.trim(),m=pageMark.exec(value);
      if(m){page=Number(m[1]);return;}
      lines.push({value,no:i+1,page});
    });
    const nonempty=lines.filter(line=>line.value);
    const hasHeadings=nonempty.some(l=>lessonHeading.test(l.value));
    const outline=!hasHeadings && nonempty.length>1 && nonempty.every(l=>l.value.length<=38 && !/[，。；：:!?！？]/.test(l.value));
    const groups=[];
    let group=[],seenHeading=false;
    const finish=()=>{if(group.length){groups.push(group);group=[];}};
    for(const line of lines){
      const heading=lessonHeading.test(line.value);
      if(hasHeadings){
        if(heading){finish();seenHeading=true;}
        if(seenHeading && line.value)group.push(line);
      }else{
        if(!line.value){finish();continue;}
        if(outline)finish();
        group.push(line);
      }
    }
    finish();
    // A title-only chapter immediately followed by a section is a container.
    return groups.filter((g,i)=>{
      if(g.length!==1 || i+1===groups.length)return true;
      const a=g[0].value,b=groups[i+1][0].value;
      const depth=s=>(s.match(/^#+/)||[""])[0].length;
      return !( (/^第.+章/.test(a)&&/^第.+节/.test(b)) || (depth(a)>0 && depth(b)>depth(a)) );
    });
  }
  function locationOf(lines, filename=""){
    const pages=unique(lines.map(l=>l.page).filter(v=>v!=null));
    const loc=pages.length?"PDF 第 "+pages[0]+(pages.at(-1)!==pages[0]?"–"+pages.at(-1):"")+" 页":
      "材料第 "+lines[0].no+(lines.at(-1).no!==lines[0].no?"–"+lines.at(-1).no:"")+" 行";
    return [filename,loc].filter(Boolean).join(" · ");
  }
  function typedNames(value){
    return splitList(value).map(token=>{
      const m=/^(.+?)(?:\s*[|｜]\s*([123])|\s*[（(](引入|应用|迁移)[）)])$/.exec(token);
      return m?{name:m[1].trim(),level:Number(m[2])||Curriculum.levels.indexOf(m[3])}:{name:token,level:1};
    }).filter(p=>p.name);
  }
  function extract(text,vocabulary,filename="") {
    return sections(text).map(lines=>{
      const first=lines[0].value;
      const title=(first.replace(lessonHeading,"").split(/[。！？：:]/)[0]||first).trim().slice(0,70);
      const fields={teach:[],needs:[],activity:[],assessment:[]},descriptive=[];
      const all=lines.map(l=>l.value).join("\n");
      const parts=all.replace(new RegExp("[；;](?=\\s*(?:"+fieldNames+")[：:])","g"),"\n").split("\n");
      for (const part of parts) {
        const m=fieldStart.exec(part.trim());
        if(!m){descriptive.push(part);continue;}
        const field=/先修|预备|前置|依赖/.test(m[1])?"needs":/重点|知识点/.test(m[1])?"teach":/活动/.test(m[1])?"activity":"assessment";
        fields[field].push(m[2]);
      }
      const required=fields.needs.flatMap(typedNames);
      let points=fields.teach.flatMap(typedNames);
      if(!points.length){
        const scope=descriptive.join("\n"),lower=scope.toLowerCase();
        const matched=[...vocabulary].filter(n=>lower.includes(n.toLowerCase())).sort((a,b)=>b.length-a.length);
        const quoted=[...scope.matchAll(/[“「]([^”」\n]{2,24})[”」]/g)].map(m=>m[1]);
        let names=unique([...matched,...quoted]);
        if(!names.length)names=splitList(title.replace(/以及|与/g,"、")).slice(0,3);
        points=names.map(name=>({name,level:1}));
      }
      const distinct=new Map();
      for(const p of points)if(!distinct.has(p.name)||distinct.get(p.name).level<p.level)distinct.set(p.name,p);
      const hourMatch=all.match(/(\d+(?:\.\d+)?)\s*学时/);
      const weekMatch=all.match(/第\s*(\d+)\s*(?:教学)?周/);
      return {id:uid(),title,teach:[...distinct.values()],needs:unique(required.map(p=>p.name)),
        needLevels:Object.fromEntries(required.map(p=>[p.name,p.level])),
        hours:hourMatch?Number(hourMatch[1]):null,week:weekMatch?Number(weekMatch[1]):null,
        source:all.slice(0,500),origin:locationOf(lines,filename),evidenceKind:"quote",
        activity:fields.activity.join("；"),assessment:fields.assessment.join("；")};
    });
  }
  function design(topics,depth,intent){
    const names=splitList(topics);
    if(!names.length)throw Error("请写下准备讲授的主题，用顿号或换行分隔。");
    const lessons=[];
    for(let level=1;level<=depth;level++)for(const name of names){
      const activity=["","用一个正例和一个容易混淆的反例讨论“"+name+"”，让学生写出识别判据。",
        "给出一个新案例，学生选用“"+name+"”分析问题，说明每一步的依据。",
        "更换任务情境，学生独立判断“"+name+"”是否适用，并比较另一种解释。"][level];
      const assessment=["","学生独立分类一个新例子，并解释采用的判据。","提交案例分析，标明使用概念的步骤及相应证据。","提交迁移案例，说明适用边界，并用一个反例修订结论。"][level];
      lessons.push({id:uid(),title:name+["","的辨认与界定","的案例应用","的跨情境迁移"][level],
        teach:[{name,level}],needs:level>1?[name]:[],needLevels:level>1?{[name]:level-1}:{},week:null,hours:null,
        evidenceKind:"proposal",source:intent||"教师指定教学主题",origin:"自定义主题编排",activity,assessment});
    }
    return lessons;
  }
  function sourceIndex(material,filename,offset=0,knownPage=null){
    let compact="",page=knownPage;
    const ranges=[];
    material.replace(/\r/g,"").split("\n").forEach((value,i)=>{
      const marker=pageMark.exec(value.trim());
      if(marker){page=Number(marker[1]);return;}
      const s=value.replace(/\s/g,"");if(!s)return;
      ranges.push({start:compact.length,no:offset+i+1,page});
      compact+=s;
    });
    return quote=>{
      const needle=String(quote||"").replace(/\s/g,"");if(!needle)return "";
      const i=compact.indexOf(needle);if(i<0)return "";
      const start=ranges.findLast(r=>r.start<=i),end=ranges.findLast(r=>r.start<=i+needle.length-1);
      return locationOf([start,end],filename);
    };
  }
  function fromAgent(value,material,options={}) {
    if(!Array.isArray(value?.lessons)||!value.lessons.length)throw Error("模型结果需要含有非空的 lessons 数组。");
    const find=sourceIndex(material||"",options.filename||"",options.offset||0,options.page||null);
    const spans=sections(material||"").map(lines=>({lines,text:lines.map(x=>x.value).join("\n"),key:lines.map(x=>x.value).join("").replace(/\s/g,"")}));
    const activityText=value=>{
      if(value==null)return "";
      if(typeof value==="string")return value.trim();
      if(Array.isArray(value))return value.map(activityText).filter(Boolean).join("；");
      if(typeof value.description==="string")return value.description.trim();
      throw Error("课堂活动与评价请写成可阅读的文字。");
    };
    return value.lessons.map((l,i)=>{
      if(!l||typeof l.title!=="string"||!l.title.trim()||!Array.isArray(l.teach)||!l.teach.length||!Array.isArray(l.needs))
        throw Error("第 "+(i+1)+" 课缺少课名、知识点或先修数组。");
      if(l.teach.some(t=>typeof t?.name!=="string"||!t.name.trim()||![1,2,3].includes(Number(t.level))))
        throw Error("第 "+(i+1)+" 课的教学层级有误。");
      const req=l.needs.map(n=>typeof n==="string"?{name:n,level:Number(l.needLevels?.[n]||1)}:n);
      if(req.some(n=>typeof n?.name!=="string"||![1,2,3].includes(Number(n.level))))throw Error("先修知识需要名称和有效的层级。");
      const source=String(l.source||"").trim(),design=options.purpose==="design",origin=design?"":find(source);
      const span=origin?spans.find(x=>x.key.includes(source.replace(/\s/g,""))):null;
      const week=design?Number(l.week):Number(span?.text.match(/第\s*(\d+)\s*(?:教学)?周/)?.[1]);
      const hours=design?Number(l.hours):Number(span?.text.match(/(\d+(?:\.\d+)?)\s*学时/)?.[1]);
      const heading=origin&&lessonHeading.test(source)&&span?.lines.some(line=>line.value===source);
      return {id:uid(),title:l.title.trim(),teach:l.teach.map(t=>({name:t.name.trim(),level:Number(t.level)})),
        needs:unique(req.map(n=>n.name.trim()).filter(Boolean)),needLevels:Object.fromEntries(req.map(n=>[n.name.trim(),Number(n.level)])),
        week:Number.isInteger(week)&&week>=1&&week<=52?week:null,hours:Number.isFinite(hours)&&hours>0?hours:null,
        source,origin:origin||options.filename||"",evidenceKind:design?"proposal":heading?"heading":origin?"quote":"unmatched",
        activity:activityText(l.activity),assessment:activityText(l.assessment)};
    });
  }
  function batches(text,limit=3000){
    const result=[];let current=[],size=0,offset=0,page=null,startPage=null;
    const flush=()=>{if(current.some(line=>line.trim()))result.push({text:current.join("\n"),offset,page:startPage});current=[];size=0;};
    const lines=text.replace(/\r/g,"").split("\n");
    for(let i=0;i<lines.length;i++){
      const line=lines[i],marker=pageMark.exec(line.trim());
      if(current.length && (size+line.length+1>limit || (size>limit*.65 && lessonHeading.test(line))))flush();
      if(marker)page=Number(marker[1]);
      if(line.length>limit){
        flush();
        for(let j=0;j<line.length;j+=limit)result.push({text:line.slice(j,j+limit),offset:i,page});
      }else{
        if(!current.length){offset=i;startPage=page;}
        current.push(line);size+=line.length+1;
      }
    }
    flush();return result;
  }
  function download(content,name,type) {
    const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}));
    const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  async function word(title,blocks){
    const zip=new JSZip(),ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const relationship=(id,type,target)=>`<Relationship Id="${id}" Type="${rel}/${type}" Target="${target}"/>`;
    const rels=items=>xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items+'</Relationships>';
    const para=(s,style="Normal")=>{
      const runs=String(s).split("\n").map((line,i)=>(i?"<w:br/>":"")+'<w:t xml:space="preserve">'+xmlEscape(line)+'</w:t>').join("");
      return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r>${runs}</w:r></w:p>`;
    };
    const table=block=>{
      const widths=block.widths||block.headers.map(()=>Math.floor(9300/block.headers.length));
      const row=(cells,head=false)=>'<w:tr>'+(head?'<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>':'<w:trPr><w:cantSplit/></w:trPr>')+cells.map((cell,i)=>
        `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${head?'<w:shd w:val="clear" w:fill="E6F0EA"/>':""}</w:tcPr>${para(cell,head?"TableHeader":"TableText")}</w:tc>`).join("")+'</w:tr>';
      const borders=["top","left","bottom","right","insideH","insideV"].map(side=>`<w:${side} w:val="single" w:sz="4" w:color="D7E2DA"/>`).join("");
      return `<w:tbl><w:tblPr><w:tblW w:type="pct" w:w="5000"/><w:tblBorders>${borders}</w:tblBorders><w:tblCellMar><w:top w:w="65" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w=>`<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${row(block.headers,true)}${block.rows.map(cells=>row(cells)).join("")}</w:tbl>`;
    };
    const style=(id,name,size,color,properties="",bold=false)=>`<w:style w:type="paragraph" w:styleId="${id}"${id==="Normal"?' w:default="1"':""}><w:name w:val="${name}"/>${id==="Normal"?"":'<w:basedOn w:val="Normal"/>'}<w:pPr>${properties}</w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="微软雅黑"/>${bold?"<w:b/>":""}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
    const styles=style("Normal","Normal",21,"253830",'<w:spacing w:after="100" w:line="310" w:lineRule="auto"/>')+
      style("Title","Title",38,"173F35",'<w:keepNext/><w:spacing w:after="200"/>',true)+
      style("Heading1","heading 1",27,"215D47",'<w:keepNext/><w:keepLines/><w:spacing w:before="250" w:after="90"/><w:outlineLvl w:val="0"/>',true)+
      style("Heading2","heading 2",23,"284B3C",'<w:keepNext/><w:keepLines/><w:spacing w:before="175" w:after="65"/><w:outlineLvl w:val="1"/>',true)+
      style("TableHeader","Table Header",19,"244737",'<w:spacing w:after="0"/>',true)+style("TableText","Table Text",19,"26392E",'<w:spacing w:after="0"/>');
    zip.file("[Content_Types].xml",xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
    zip.file("_rels/.rels",rels(relationship("rId1","officeDocument","word/document.xml")));
    zip.file("word/_rels/document.xml.rels",rels(relationship("rId1","styles","styles.xml")));
    zip.file("word/styles.xml",xml+`<w:styles xmlns:w="${ns}">${styles}</w:styles>`);
    const body=blocks.map(b=>b.rows?table(b):para(b.text,b.subhead?"Heading2":b.heading?"Heading1":"Normal")).join("");
    zip.file("word/document.xml",xml+`<w:document xmlns:w="${ns}"><w:body>${para(title,"Title")}${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1050" w:bottom="1080" w:left="1247" w:right="1247"/></w:sectPr></w:body></w:document>`);
    download(await zip.generateAsync({type:"blob",compression:"DEFLATE"}),title+".docx");
  }
  return {read,splitList,sections,extract,design,fromAgent,sourceIndex,batches,uid,word,download};
})();
