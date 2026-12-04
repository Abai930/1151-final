(()=>{
const { demoBuildings, demoAccount, demoAdmin } = window.DemoData;

const DB_KEY = 'ncu-map-demo-v1';
const SESSION_KEY = 'ncu-map-demo-session-v1';
const ADMIN_EMAILS = new Set([demoAdmin.email]);
function safeStorage(area){const fallback=new Map();return {getItem(key){try{return window[area].getItem(key);}catch{return fallback.get(key)??null;}},setItem(key,value){try{window[area].setItem(key,String(value));}catch{fallback.set(key,String(value));}},removeItem(key){try{window[area].removeItem(key);}catch{fallback.delete(key);}}};}
const localStore=safeStorage('localStorage');
const sessionStore=safeStorage('sessionStorage');

function initialDb(){return {buildings:structuredClone(demoBuildings),floors:[],places:[],submissions:[],logs:[]};}
function loadDb(){
  try{const raw=localStore.getItem(DB_KEY);if(!raw)return initialDb();const db=JSON.parse(raw);return {buildings:Array.isArray(db.buildings)?db.buildings:[],floors:Array.isArray(db.floors)?db.floors:[],places:Array.isArray(db.places)?db.places:[],submissions:Array.isArray(db.submissions)?db.submissions:[],logs:Array.isArray(db.logs)?db.logs:[]};}
  catch{return initialDb();}
}
let db=loadDb();
function save(){localStore.setItem(DB_KEY,JSON.stringify(db));}
function now(){return new Date().toISOString();}
function requireAuth(){const user=service.currentUser();if(!user)throw new Error('請先登入後再使用系統。');return user;}
function requireAdmin(){const user=requireAuth();if(user.role!=='admin'||!ADMIN_EMAILS.has(user.email))throw new Error('此示範帳號沒有管理員白名單權限。');return user;}
function appendLog(action,entityType,entityId,summary){requireAdmin();db.logs.unshift({id:crypto.randomUUID(),entityType,entityId,action,adminUid:'demo-admin-uid',timestamp:now(),summary});save();}

const service={
  currentUser(){try{return JSON.parse(sessionStore.getItem(SESSION_KEY)||'null');}catch{return null;}},
  signIn(role='user'){const account=role==='admin'?demoAdmin:demoAccount;const user={email:account.email,label:account.label,role:account.role};if(user.role==='admin'&&!ADMIN_EMAILS.has(user.email))throw new Error('管理員帳號不在模擬白名單中。');sessionStore.setItem(SESSION_KEY,JSON.stringify(user));return user;},
  signOut(){sessionStore.removeItem(SESSION_KEY);},
  getBuildings(){requireAuth();return db.buildings.filter(x=>x.published);},
  getAllBuildings(){requireAdmin();return structuredClone(db.buildings);},
  getBuilding(id){requireAuth();return db.buildings.find(x=>x.id===id&&x.published)||null;},
  getFloors(buildingId){requireAuth();return db.floors.filter(x=>x.buildingId===buildingId&&x.published&&db.buildings.some(b=>b.id===buildingId&&b.published));},
  getPlaces(buildingId){requireAuth();return db.places.filter(x=>x.buildingId===buildingId&&x.published&&db.buildings.some(b=>b.id===buildingId&&b.published)&&db.floors.some(f=>f.id===x.floorId&&f.published));},
  search(query){
    requireAuth();const q=query.trim().toLocaleLowerCase();if(!q)return [];
    const result=[];
    for(const b of db.buildings.filter(x=>x.published)){
      const bText=[b.officialName,...(b.aliases||[])].join(' ').toLocaleLowerCase();
      if(bText.includes(q))result.push({type:'building',buildingId:b.id,name:b.officialName,building:b.officialName,floor:'戶外建築',status:'室內資料尚未提供'});
      for(const p of db.places.filter(x=>x.buildingId===b.id&&x.published&&db.floors.some(f=>f.id===x.floorId&&f.published))){
        const f=db.floors.find(x=>x.id===p.floorId);
        const text=[p.displayName,p.roomCode,...(p.aliases||[])].join(' ').toLocaleLowerCase();
        if(text.includes(q))result.push({type:'place',placeId:p.id,buildingId:b.id,name:p.displayName||p.roomCode,building:b.officialName,floor:f?.displayName||f?.floorCode||'樓層未標示',status:'樓層資料已上架'});
      }
    }
    return result;
  },
  createSubmission({buildingId,floorId,placeId,category,message}){
    requireAuth();const b=db.buildings.find(x=>x.id===buildingId&&x.published);if(!b)throw new Error('請選擇有效的回報對象。');
    if(!category||!message?.trim())throw new Error('請選擇錯誤類型並填寫說明。');if(message.trim().length>500)throw new Error('說明不可超過 500 字。');
    if(floorId&&!db.floors.some(x=>x.id===floorId&&x.buildingId===buildingId&&x.published))throw new Error('樓層資料無效。');
    if(placeId&&!db.places.some(x=>x.id===placeId&&x.buildingId===buildingId&&x.published))throw new Error('地點資料無效。');
    const record={id:crypto.randomUUID(),buildingId,floorId:floorId||null,placeId:placeId||null,category,message:message.trim(),createdAt:now(),status:'pending',processedAt:null,resolutionNote:null};
    db.submissions.unshift(record);save();return record;
  },
  getSubmissions(status='all'){requireAdmin();return db.submissions.filter(x=>status==='all'||x.status===status).map(x=>({...x,buildingName:db.buildings.find(b=>b.id===x.buildingId)?.officialName||'建築已移除'}));},
  reviewSubmission(id,status,resolutionNote=''){
    requireAdmin();if(!['accepted','rejected'].includes(status))throw new Error('無效的審核狀態。');const s=db.submissions.find(x=>x.id===id);if(!s)throw new Error('找不到此回報。');
    s.status=status;s.processedAt=now();s.resolutionNote=resolutionNote.trim()|| (status==='accepted'?'已核實並列入資料更新。':'經核實後未採用。');save();appendLog(status,'submission',id,`${s.category}：${s.resolutionNote}`);return s;
  },
  getFloorsAdmin(buildingId){requireAdmin();return db.floors.filter(x=>!buildingId||x.buildingId===buildingId);},
  getPlacesAdmin(buildingId){requireAdmin();return db.places.filter(x=>!buildingId||x.buildingId===buildingId);},
  saveBuilding(value){
    requireAdmin();const name=value.officialName?.trim();if(!name)throw new Error('請輸入建築正式名稱。');if(!value.buildingType?.trim())throw new Error('請輸入建築類型。');if(!value.source?.trim())throw new Error('請提供建築資料來源與授權。');const id=value.id||`building-${crypto.randomUUID()}`;const old=db.buildings.find(x=>x.id===id);
    const item={...(old||{}),...value,id,officialName:name,aliases:Array.isArray(value.aliases)?value.aliases:String(value.aliases||'').split(/[,，、]/).map(x=>x.trim()).filter(Boolean),buildingType:value.buildingType?.trim()||'',shortDescription:value.shortDescription?.trim()||'',source:value.source?.trim()||'',indoorStatus:value.indoorStatus||'unavailable',published:Boolean(value.published),mapX:Number(value.mapX)||50,mapY:Number(value.mapY)||50,mapW:Number(value.mapW)||9,mapH:Number(value.mapH)||8};
    item.lastVerifiedAt=item.published?now():null;if(old)Object.assign(old,item);else db.buildings.push(item);save();appendLog(old?'update':'create','building',id,`${old?'更新':'新增'}建築：${name}`);return item;
  },
  setBuildingPublished(id,published){requireAdmin();const b=db.buildings.find(x=>x.id===id);if(!b)throw new Error('找不到建築。');if(published&&(!b.source?.trim()||!b.buildingType?.trim()))throw new Error('發布前須補齊建築類型、資料來源與授權。');b.published=Boolean(published);b.lastVerifiedAt=published?now():null;save();appendLog(published?'publish':'unpublish','building',id,`${published?'發布':'撤下'}建築：${b.officialName}`);},
  saveFloor(value){
    requireAdmin();const parent=db.buildings.find(x=>x.id===value.buildingId);if(!parent)throw new Error('請選擇建築。');if(!value.floorCode?.trim()||!value.displayName?.trim())throw new Error('樓層代碼與顯示名稱為必填。');if(!value.source?.trim())throw new Error('請填寫圖資來源與授權說明。');if(value.published&&!parent.published)throw new Error('請先發布建築，再發布樓層。');if(value.published&&!/^data:image\/(png|jpeg|webp);base64,/.test(value.planData||''))throw new Error('發布樓層前，請先上傳並核實 PNG、JPG 或 WebP 樓層圖。');if((value.planData||'').length>1400000)throw new Error('樓層圖資料超過示範儲存上限。');
    const id=value.id||`floor-${crypto.randomUUID()}`;const old=db.floors.find(x=>x.id===id);const item={...(old||{}),...value,id,floorCode:value.floorCode.trim(),displayName:value.displayName.trim(),published:Boolean(value.published),planWidth:Number(value.planWidth)||1000,planHeight:Number(value.planHeight)||700,lastVerifiedAt:value.published?now():value.lastVerifiedAt||null};if(old)Object.assign(old,item);else db.floors.push(item);
    const building=db.buildings.find(x=>x.id===value.buildingId);if(item.published){building.indoorStatus='available';building.lastVerifiedAt=now();}save();appendLog(old?'update':'create','floor',id,`${old?'更新':'新增'}樓層：${item.displayName}／${building.officialName}`);return item;
  },
  savePlace(value){
    requireAdmin();const floor=db.floors.find(x=>x.id===value.floorId);if(!floor)throw new Error('請選擇有效樓層。');if(value.published&&(!floor.published||!floor.planData||!db.buildings.some(b=>b.id===floor.buildingId&&b.published)))throw new Error('請先發布含已核實樓層圖的建築樓層，再發布房間地點。');if(!value.displayName?.trim()&&!value.roomCode?.trim())throw new Error('請輸入地點名稱或房間編號。');if(!value.placeType?.trim())throw new Error('請輸入地點類型。');for(const n of ['xNorm','yNorm'])if(!Number.isFinite(Number(value[n]))||Number(value[n])<0||Number(value[n])>1)throw new Error('圖上位置需為 0 到 1 的正規化座標。');if(!value.source?.trim())throw new Error('請填寫資料來源與授權說明。');
    const id=value.id||`place-${crypto.randomUUID()}`;const old=db.places.find(x=>x.id===id);const item={...(old||{}),...value,id,buildingId:floor.buildingId,displayName:value.displayName.trim(),roomCode:value.roomCode?.trim()||'',aliases:Array.isArray(value.aliases)?value.aliases:String(value.aliases||'').split(/[,，、]/).map(x=>x.trim()).filter(Boolean),published:Boolean(value.published),lastVerifiedAt:value.published?now():null};if(old)Object.assign(old,item);else db.places.push(item);save();appendLog(old?'update':'create','place',id,`${old?'更新':'新增'}地點：${item.displayName||item.roomCode}`);return item;
  },
  setPublished(type,id,published){requireAdmin();const list=type==='floor'?db.floors:db.places;const item=list.find(x=>x.id===id);if(!item)throw new Error('找不到資料。');if(published&&type==='floor'&&(!item.planData||!db.buildings.some(b=>b.id===item.buildingId&&b.published)))throw new Error('發布樓層前，須有已發布建築與核實樓層圖。');if(published&&type==='place'){const floor=db.floors.find(f=>f.id===item.floorId);if(!floor?.published||!floor.planData||!db.buildings.some(b=>b.id===floor.buildingId&&b.published))throw new Error('發布地點前，須有已發布建築、樓層與核實樓層圖。');}item.published=Boolean(published);item.lastVerifiedAt=published?now():null;if(type==='floor'){const building=db.buildings.find(b=>b.id===item.buildingId);if(building){building.indoorStatus=published?'available':db.floors.some(f=>f.buildingId===building.id&&f.published&&f.id!==item.id)?'available':'unavailable';if(published)building.lastVerifiedAt=now();}}save();appendLog(published?'publish':'unpublish',type,id,`${published?'發布':'撤下'}${type==='floor'?'樓層':'地點'}：${item.displayName||item.floorCode||item.roomCode}`);},
  importBatch(payload){
    requireAdmin();if(!payload||typeof payload!=='object')throw new Error('請提供 JSON 物件。');const stats={buildings:0,floors:0,places:0,errors:[]};
    for(const [kind,key] of [['building','buildings'],['floor','floors'],['place','places']])for(const [index,item] of (Array.isArray(payload[key])?payload[key]:[]).entries()){
      try{if(kind==='building')this.saveBuilding({...item,published:Boolean(item.published)});if(kind==='floor')this.saveFloor({...item,published:Boolean(item.published)});if(kind==='place')this.savePlace({...item,published:Boolean(item.published)});stats[key]++;}
      catch(error){stats.errors.push(`${key}[${index}]: ${error.message}`);}
    }
    return stats;
  },
  getLogs(){requireAdmin();return structuredClone(db.logs);},
  resetDemo(){requireAdmin();db=initialDb();save();}
};

window.DemoService = { service };

})();
