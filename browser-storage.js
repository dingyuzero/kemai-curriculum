// IndexedDB owns the independent browser workspace. First use reads the legacy JSON keys.
window.BrowserStore=(()=>{
  let opening,channel;
  const legacy=key=>{const value=localStorage.getItem(key);return value?JSON.parse(value):null};
  function database(){
    if(!opening)opening=new Promise(resolve=>{
      if(!globalThis.indexedDB){resolve(null);return;}
      const req=indexedDB.open("kemai-browser-workspace",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("saved");
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null);
    });
    return opening;
  }
  async function read(key){
    const db=await database();if(!db)return legacy(key);
    return new Promise((resolve,reject)=>{
      const req=db.transaction("saved").objectStore("saved").get(key);
      req.onsuccess=()=>{try{resolve(req.result??legacy(key))}catch(error){reject(error)}};
      req.onerror=()=>reject(req.error);
    });
  }
  async function save(key,base,ours,normalize){
    const db=await database();
    const combine=current=>current?mergeChanges(base,ours,normalize(current)):ours;
    if(!db){const merged=combine(legacy(key));localStorage.setItem(key,JSON.stringify(merged));return merged;}
    const result=await new Promise((resolve,reject)=>{
      const tx=db.transaction("saved","readwrite"),store=tx.objectStore("saved"),req=store.get(key);
      let merged,error;
      req.onsuccess=()=>{
        try{merged=combine(req.result??legacy(key));store.put(merged,key);}
        catch(cause){error=cause;tx.abort();}
      };
      tx.oncomplete=()=>resolve(merged);tx.onabort=()=>reject(error||tx.error);
    });
    if(channel)channel.postMessage(key);
    return result;
  }
  function subscribe(listener){
    if(globalThis.BroadcastChannel){
      channel=new BroadcastChannel("kemai-workspace-changes");
      channel.onmessage=e=>listener(e.data);
    }
    window.addEventListener("storage",e=>listener(e.key));
  }
  return {read,save,subscribe};
})();