import { auth, db, googleProvider } from './firebase.js';
import { onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const MAX_PLAN_DATA_LENGTH = 780000;
const cache = { buildings: [], floors: [], places: [], submissions: [], changeLogs: [] };
let user = null;
let ready = false;
let changeHandler = () => {};
let connectionError = null;
let authUnsubscribe = null;
const listeners = [];

function notifyChange() { changeHandler(); }
function clearListeners() { while (listeners.length) listeners.pop()(); }
function clearCache() { for (const key of Object.keys(cache)) cache[key] = []; }
function clone(value) { return structuredClone(value); }
function aliasesFrom(value) {
  if (Array.isArray(value)) return value;
  try { const parsed = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}
function fromSnapshot(snapshot) {
  const value = snapshot.data();
  for (const key of ['createdAt', 'processedAt', 'timestamp']) {
    if (value[key] && typeof value[key].toDate === 'function') value[key] = value[key].toDate().toISOString();
  }
  const aliases = Array.isArray(value.aliases) ? value.aliases : aliasesFrom(value.aliasesJson);
  delete value.aliasesJson;
  delete value.aliases;
  return { ...value, id: snapshot.id, aliases };
}
function toDocument(value) {
  const { id, aliases, ...fields } = value;
  if (Object.hasOwn(value, 'aliases')) fields.aliases = Array.isArray(aliases) ? aliases : aliasesFrom(aliases);
  else delete fields.aliases;
  delete fields.aliasesJson;
  return fields;
}
function replaceCached(collectionName, id, value) {
  const rows = cache[collectionName];
  const index = rows.findIndex(row => row.id === id);
  if (index < 0) rows.unshift(clone(value)); else rows[index] = clone(value);
}
function requireAuth() {
  if (!user) throw new Error('請先使用 Google 帳號登入。');
  return user;
}
function requireAdmin() {
  const current = requireAuth();
  if (current.role !== 'admin') throw new Error('此帳號尚未獲得管理員權限，請聯絡 Firebase 專案管理員。');
  return current;
}
function appendLog(batch, action, entityType, entityId, summary, admin) {
  const logRef = doc(collection(db, 'changeLogs'));
  batch.set(logRef, {
    entityType, entityId, action, adminUid: admin.uid,
      timestamp: serverTimestamp(), summary: String(summary).slice(0, 300)
  });
  return { id: logRef.id, entityType, entityId, action, adminUid: admin.uid, timestamp: new Date().toISOString(), summary: String(summary).slice(0, 300) };
}
async function commitAdminWrites(writes, log) {
  const admin = requireAdmin();
  if (writes.length > 499) throw new Error('此操作涉及的資料超過 Firestore 單次批次上限，請分批撤下。');
  const batch = writeBatch(db);
  for (const write of writes) {
    const ref = doc(db, write.collection, write.id);
    if (write.update) batch.update(ref, write.data);
    else batch.set(ref, write.collection === 'buildings' || write.collection === 'floors' || write.collection === 'places' ? toDocument(write.data) : write.data);
  }
  const savedLog = appendLog(batch, log.action, log.entityType, log.entityId, log.summary, admin);
  await batch.commit();
  for (const write of writes) {
    if (write.remove) cache[write.collection] = cache[write.collection].filter(row => row.id !== write.id);
    else if (!write.update) replaceCached(write.collection, write.id, write.data);
    else {
      const row = cache[write.collection].find(item => item.id === write.id);
      if (row) Object.assign(row, clone(write.cacheData || write.data));
    }
  }
  cache.changeLogs.unshift(savedLog);
  connectionError = null;
  notifyChange();
}
function listenTo(collectionName, publicOnly = false) {
  const source = collection(db, collectionName);
  const target = publicOnly ? query(source, where('published', '==', true)) : source;
  listeners.push(onSnapshot(target, snapshot => {
    cache[collectionName] = snapshot.docs.map(fromSnapshot);
    connectionError = null;
    notifyChange();
  }, error => {
    connectionError = error;
    notifyChange();
  }));
}
function startDataListeners() {
  clearListeners();
  clearCache();
  const admin = user?.role === 'admin';
  listenTo('buildings', !admin);
  listenTo('floors', !admin);
  listenTo('places', !admin);
  if (admin) {
    listenTo('submissions');
    listenTo('changeLogs');
  }
}

const service = {
  init(onChange = () => {}) {
    changeHandler = onChange;
    if (authUnsubscribe) return;
    authUnsubscribe = onAuthStateChanged(auth, async firebaseUser => {
      clearListeners();
      clearCache();
      user = null;
      ready = false;
      connectionError = null;
      notifyChange();
      if (!firebaseUser) {
        ready = true;
        notifyChange();
        return;
      }
      let role = 'user';
      try {
        const adminSnapshot = await getDoc(doc(db, 'adminUsers', firebaseUser.uid));
        if (adminSnapshot.exists() && adminSnapshot.data().role === 'admin' && adminSnapshot.data().enabled === true) role = 'admin';
      } catch (error) {
        connectionError = error;
      }
      user = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        label: firebaseUser.displayName || firebaseUser.email || '使用者',
        photoURL: firebaseUser.photoURL || '',
        role
      };
      ready = true;
      startDataListeners();
      notifyChange();
    }, error => {
      connectionError = error;
      ready = true;
      notifyChange();
    });
  },
  isReady() { return ready; },
  currentUser() { return user; },
  lastError() { return connectionError; },
  async signIn() { await signInWithPopup(auth, googleProvider); return true; },
  async signOut() { await signOut(auth); return true; },
  getBuildings() { requireAuth(); return clone(cache.buildings.filter(item => item.published)); },
  getAllBuildings() { requireAdmin(); return clone(cache.buildings); },
  getBuilding(id) { requireAuth(); return clone(cache.buildings.find(item => item.id === id && item.published) || null); },
  getFloors(buildingId) {
    requireAuth();
    return clone(cache.floors.filter(item => item.buildingId === buildingId && item.published && cache.buildings.some(b => b.id === buildingId && b.published)));
  },
  getPlaces(buildingId) {
    requireAuth();
    return clone(cache.places.filter(item => item.buildingId === buildingId && item.published && cache.floors.some(f => f.id === item.floorId && f.published)));
  },
  search(queryText) {
    requireAuth();
    const term = queryText.trim().toLocaleLowerCase();
    const results = [];
    for (const building of cache.buildings.filter(item => item.published)) {
      const buildingText = [building.officialName, ...(building.aliases || [])].join(' ').toLocaleLowerCase();
      if (buildingText.includes(term)) results.push({ type: 'building', buildingId: building.id, name: building.officialName, building: building.officialName, floor: '戶外建築', status: '室內資料尚未提供' });
      for (const place of cache.places.filter(item => item.buildingId === building.id && item.published && cache.floors.some(f => f.id === item.floorId && f.published))) {
        const floor = cache.floors.find(item => item.id === place.floorId);
        const placeText = [place.displayName, place.roomCode, ...(place.aliases || [])].join(' ').toLocaleLowerCase();
        if (placeText.includes(term)) results.push({ type: 'place', placeId: place.id, buildingId: building.id, name: place.displayName || place.roomCode, building: building.officialName, floor: floor?.displayName || floor?.floorCode || '樓層未標示', status: '樓層資料已上架' });
      }
    }
    return results;
  },
  async createSubmission({ buildingId, floorId, placeId, category, message }) {
    requireAuth();
    const building = cache.buildings.find(item => item.id === buildingId && item.published);
    if (!building) throw new Error('請選擇有效的回報對象。');
    if (!category || !message?.trim()) throw new Error('請選擇錯誤類型並填寫說明。');
    if (message.trim().length > 500) throw new Error('說明不可超過 500 字。');
    if (floorId && !cache.floors.some(item => item.id === floorId && item.buildingId === buildingId && item.published)) throw new Error('樓層資料無效。');
    if (placeId && !cache.places.some(item => item.id === placeId && item.buildingId === buildingId && item.published)) throw new Error('地點資料無效。');
    const ref = doc(collection(db, 'submissions'));
    const record = { buildingId, floorId: floorId || null, placeId: placeId || null, category, message: message.trim(), createdAt: new Date().toISOString(), status: 'pending', processedAt: null, resolutionNote: '' };
    await setDoc(ref, { ...record, createdAt: serverTimestamp() });
    cache.submissions.unshift({ ...record, id: ref.id });
    notifyChange();
    return { ...record, id: ref.id };
  },
  getSubmissions(status = 'all') {
    requireAdmin();
    return clone(cache.submissions.filter(item => status === 'all' || item.status === status).map(item => ({ ...item, buildingName: cache.buildings.find(b => b.id === item.buildingId)?.officialName || '建築已移除' })));
  },
  async reviewSubmission(id, status, resolutionNote = '') {
    const submission = cache.submissions.find(item => item.id === id);
    if (!submission) throw new Error('找不到此回報。');
    if (!['accepted', 'rejected'].includes(status)) throw new Error('無效的審核狀態。');
    const note = resolutionNote.trim() || (status === 'accepted' ? '已核實並列入資料更新。' : '經核實後未採用。');
    const updated = { ...submission, status, processedAt: new Date().toISOString(), resolutionNote: note };
    await commitAdminWrites([{ collection: 'submissions', id, update: true, data: { status, processedAt: serverTimestamp(), resolutionNote: note }, cacheData: { status, processedAt: updated.processedAt, resolutionNote: note } }], { action: status, entityType: 'submission', entityId: id, summary: `${submission.category}：${note}` });
    Object.assign(submission, updated);
    return clone(updated);
  },
  getFloorsAdmin(buildingId) { requireAdmin(); return clone(cache.floors.filter(item => !buildingId || item.buildingId === buildingId)); },
  getPlacesAdmin(buildingId) { requireAdmin(); return clone(cache.places.filter(item => !buildingId || item.buildingId === buildingId)); },
  async saveBuilding(value) {
    requireAdmin();
    const name = value.officialName?.trim();
    if (!name) throw new Error('請輸入建築正式名稱。');
    if (!value.buildingType?.trim()) throw new Error('請輸入建築類型。');
    if (!value.source?.trim()) throw new Error('請提供建築資料來源與授權。');
    const id = value.id || `building-${crypto.randomUUID()}`;
    const old = cache.buildings.find(item => item.id === id);
    const aliases = Array.isArray(value.aliases) ? value.aliases : String(value.aliases || '').split(/[,，、]/).map(x => x.trim()).filter(Boolean);
    const item = { ...(old || {}), ...value, id, officialName: name, aliases, buildingType: value.buildingType.trim(), shortDescription: value.shortDescription?.trim() || '', source: value.source.trim(), geoJsonFeatureId: value.geoJsonFeatureId || null, indoorStatus: value.indoorStatus || old?.indoorStatus || 'unavailable', published: Boolean(value.published), lastVerifiedAt: value.published ? new Date().toISOString() : null };
    await commitAdminWrites([{ collection: 'buildings', id, data: item }], { action: old ? 'update' : 'create', entityType: 'building', entityId: id, summary: `${old ? '更新' : '新增'}建築：${name}` });
    return clone(item);
  },
  async setBuildingPublished(id, published) {
    requireAdmin();
    const building = cache.buildings.find(item => item.id === id);
    if (!building) throw new Error('找不到建築。');
    if (published && (!building.source?.trim() || !building.buildingType?.trim())) throw new Error('發布前須補齊建築類型、資料來源與授權。');
    const updated = { ...building, published: Boolean(published), lastVerifiedAt: published ? new Date().toISOString() : null };
    if (!published) updated.indoorStatus = 'unavailable';
    const writes = [{ collection: 'buildings', id, data: updated }];
    if (!published) {
      for (const floor of cache.floors.filter(item => item.buildingId === id && item.published)) writes.push({ collection: 'floors', id: floor.id, data: { ...floor, published: false, lastVerifiedAt: null } });
      for (const place of cache.places.filter(item => item.buildingId === id && item.published)) writes.push({ collection: 'places', id: place.id, data: { ...place, published: false, lastVerifiedAt: null } });
    }
    await commitAdminWrites(writes, { action: published ? 'publish' : 'unpublish', entityType: 'building', entityId: id, summary: `${published ? '發布' : '撤下'}建築：${building.officialName}` });
  },
  async saveFloor(value) {
    requireAdmin();
    const parent = cache.buildings.find(item => item.id === value.buildingId);
    if (!parent) throw new Error('請選擇建築。');
    if (!value.floorCode?.trim() || !value.displayName?.trim()) throw new Error('樓層代碼與顯示名稱為必填。');
    if (!value.source?.trim()) throw new Error('請填寫圖資來源與授權說明。');
    if (value.published && !parent.published) throw new Error('請先發布建築，再發布樓層。');
    if (value.published && !/^data:image\/(png|jpeg|webp);base64,/.test(value.planData || '')) throw new Error('發布樓層前，請先上傳並核實 PNG、JPG 或 WebP 樓層圖。');
    if ((value.planData || '').length > MAX_PLAN_DATA_LENGTH) throw new Error('樓層圖太大；目前 Firestore 暫存上限為 550 KB，啟用 Storage 後即可支援較大圖檔。');
    const id = value.id || `floor-${crypto.randomUUID()}`;
    const old = cache.floors.find(item => item.id === id);
    const item = { ...(old || {}), ...value, id, floorCode: value.floorCode.trim(), displayName: value.displayName.trim(), source: value.source.trim(), published: Boolean(value.published), planWidth: Number(value.planWidth) || 1000, planHeight: Number(value.planHeight) || 700, planData: value.planData || '', planName: value.planName || old?.planName || '', lastVerifiedAt: value.published ? new Date().toISOString() : value.lastVerifiedAt || null };
    const writes = [{ collection: 'floors', id, data: item }];
    if (item.published) writes.push({ collection: 'buildings', id: parent.id, data: { ...parent, indoorStatus: 'available', lastVerifiedAt: new Date().toISOString() } });
    await commitAdminWrites(writes, { action: old ? 'update' : 'create', entityType: 'floor', entityId: id, summary: `${old ? '更新' : '新增'}樓層：${item.displayName}／${parent.officialName}` });
    return clone(item);
  },
  async savePlace(value) {
    requireAdmin();
    const floor = cache.floors.find(item => item.id === value.floorId);
    if (!floor) throw new Error('請選擇有效樓層。');
    if (value.published && (!floor.published || !floor.planData || !cache.buildings.some(item => item.id === floor.buildingId && item.published))) throw new Error('請先發布含已核實樓層圖的建築樓層，再發布房間地點。');
    if (!value.displayName?.trim() && !value.roomCode?.trim()) throw new Error('請輸入地點名稱或房間編號。');
    if (!value.placeType?.trim()) throw new Error('請輸入地點類型。');
    for (const key of ['xNorm', 'yNorm']) if (!Number.isFinite(Number(value[key])) || Number(value[key]) < 0 || Number(value[key]) > 1) throw new Error('圖上位置需為 0 到 1 的正規化座標。');
    if (!value.source?.trim()) throw new Error('請填寫資料來源與授權說明。');
    const id = value.id || `place-${crypto.randomUUID()}`;
    const old = cache.places.find(item => item.id === id);
    const aliases = Array.isArray(value.aliases) ? value.aliases : String(value.aliases || '').split(/[,，、]/).map(x => x.trim()).filter(Boolean);
    const item = { ...(old || {}), ...value, id, buildingId: floor.buildingId, displayName: String(value.displayName || '').trim(), roomCode: value.roomCode?.trim() || '', aliases, placeType: value.placeType.trim(), xNorm: Number(value.xNorm), yNorm: Number(value.yNorm), source: value.source.trim(), published: Boolean(value.published), lastVerifiedAt: value.published ? new Date().toISOString() : null };
    await commitAdminWrites([{ collection: 'places', id, data: item }], { action: old ? 'update' : 'create', entityType: 'place', entityId: id, summary: `${old ? '更新' : '新增'}地點：${item.displayName || item.roomCode}` });
    return clone(item);
  },
  async setPublished(type, id, published) {
    requireAdmin();
    const collectionName = type === 'floor' ? 'floors' : 'places';
    const item = cache[collectionName].find(row => row.id === id);
    if (!item) throw new Error('找不到資料。');
    if (published && type === 'floor' && (!item.planData || !cache.buildings.some(building => building.id === item.buildingId && building.published))) throw new Error('發布樓層前，須有已發布建築與核實樓層圖。');
    if (published && type === 'place') {
      const floor = cache.floors.find(row => row.id === item.floorId);
      if (!floor?.published || !floor.planData || !cache.buildings.some(building => building.id === floor.buildingId && building.published)) throw new Error('發布地點前，須有已發布建築、樓層與核實樓層圖。');
    }
    const updated = { ...item, published: Boolean(published), lastVerifiedAt: published ? new Date().toISOString() : null };
    const writes = [{ collection: collectionName, id, data: updated }];
    if (type === 'floor') {
      const building = cache.buildings.find(row => row.id === item.buildingId);
      if (building) {
        const anotherPublishedFloor = cache.floors.some(row => row.buildingId === building.id && row.published && row.id !== id);
        writes.push({ collection: 'buildings', id: building.id, data: { ...building, indoorStatus: published || anotherPublishedFloor ? 'available' : 'unavailable', lastVerifiedAt: published ? new Date().toISOString() : building.lastVerifiedAt } });
      }
      if (!published) for (const place of cache.places.filter(row => row.floorId === id && row.published)) writes.push({ collection: 'places', id: place.id, data: { ...place, published: false, lastVerifiedAt: null } });
    }
    await commitAdminWrites(writes, { action: published ? 'publish' : 'unpublish', entityType: type, entityId: id, summary: `${published ? '發布' : '撤下'}${type === 'floor' ? '樓層' : '地點'}：${item.displayName || item.floorCode || item.roomCode}` });
  },
  async importBatch(payload) {
    requireAdmin();
    if (!payload || typeof payload !== 'object') throw new Error('請提供 JSON 物件。');
    const stats = { buildings: 0, floors: 0, places: 0, errors: [] };
    for (const [key, method] of [['buildings', this.saveBuilding], ['floors', this.saveFloor], ['places', this.savePlace]]) {
      for (const [index, item] of (Array.isArray(payload[key]) ? payload[key] : []).entries()) {
        try { await method.call(this, { ...item, published: Boolean(item.published) }); stats[key]++; }
        catch (error) { stats.errors.push(`${key}[${index}]: ${error.message}`); }
      }
    }
    return stats;
  },
  getLogs() { requireAdmin(); return clone(cache.changeLogs); }
};

export { service };
