// Course drafts include uncommitted text exactly as typed, including incomplete rows.
window.DraftStore = (() => {
  let opening;
  function database(){
    if(!opening)opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open("kemai-course-drafts",1);
      request.onupgradeneeded=()=>{
        const store=request.result.createObjectStore("drafts",{keyPath:"id"});
        store.createIndex("scope","scope");
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    return opening;
  }
  async function run(mode,fn){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("drafts",mode),result=fn(tx.objectStore("drafts"));
      tx.oncomplete=()=>resolve(result.result);
      tx.onerror=()=>reject(tx.error);
      tx.onabort=()=>reject(tx.error||Error("草案保存已中断"));
    });
  }
  const list=async scope=>(await run("readonly",s=>s.index("scope").getAll(scope))).sort((a,b)=>b.updated-a.updated);
  return {list,read:id=>run("readonly",s=>s.get(id)),put:draft=>run("readwrite",s=>s.put(draft)),remove:id=>run("readwrite",s=>s.delete(id))};
})();