// Keep completed videos on the device and remove expired entries when the app opens.
const videoHistory = (() => {
  const retention = 30 * 24 * 60 * 60 * 1000;
  let database;

  function open() {
    if (!database) {
      database = new Promise((resolve,reject) => {
        const request = indexedDB.open('tabi-cinema-history',1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('videos',{keyPath:'id'});
          request.result.createObjectStore('entries',{keyPath:'id'}).createIndex('createdAt','createdAt');
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); database = undefined; };
          resolve(db);
        };
        request.onerror = () => reject(request.error);
      }).catch(error => { database = undefined; throw error; });
    }
    return database;
  }

  async function transaction(mode,run) {
    const db = await open();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(['videos','entries'],mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('履歴の処理を完了できませんでした。'));
      try {
        run(tx.objectStore('entries'),tx.objectStore('videos'),value => { result = value; });
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  }

  function prune() {
    return transaction('readwrite',(entries,videos) => {
      const expired = entries.index('createdAt').openCursor(IDBKeyRange.upperBound(Date.now()-retention));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (!cursor) return;
        videos.delete(cursor.primaryKey);
        cursor.delete();
        cursor.continue();
      };
    });
  }

  async function add(metadata,blob) {
    await prune();
    return transaction('readwrite',(entries,videos) => {
      entries.add(metadata);
      videos.add({id:metadata.id,blob});
    });
  }

  function remove(id) {
    return transaction('readwrite',(entries,videos) => {
      entries.delete(id);
      videos.delete(id);
    });
  }

  async function list() {
    await prune();
    return transaction('readonly',(entries,videos,setResult) => {
      const request = entries.index('createdAt').getAll();
      request.onsuccess = () => setResult(request.result.reverse());
    });
  }

  function has(id) {
    return transaction('readonly',(entries,videos,setResult) => {
      const request = entries.get(id);
      request.onsuccess = () => setResult(request.result?.createdAt > Date.now()-retention);
    });
  }

  function get(id) {
    return transaction('readonly',(entries,videos,setResult) => {
      const entry = entries.get(id);
      entry.onsuccess = () => {
        if (!entry.result || entry.result.createdAt <= Date.now()-retention) return;
        const video = videos.get(id);
        video.onsuccess = () => {
          if (video.result) setResult({...entry.result,blob:video.result.blob});
        };
      };
    });
  }

  return {add,remove,list,has,get,prune};
})();
