(()=>{
const demoBuildings = [
  { id:'demo-teaching-a', officialName:'教學大樓 A（示範）', aliases:['教學大樓A','教學 A'], buildingType:'教學空間・示範資料', shortDescription:'本項目僅用來展示地圖與搜尋操作，尚無核實建築介紹。', indoorStatus:'unavailable', published:true, source:'前端示範資料，非校方圖資', lastVerifiedAt:null, mapX:37, mapY:37, mapW:8.8, mapH:7.8 },
  { id:'demo-library', officialName:'圖書館（示範）', aliases:['圖書館','中央圖書館'], buildingType:'公共設施・示範資料', shortDescription:'本項目僅用來展示地圖與搜尋操作，尚無核實建築介紹。', indoorStatus:'unavailable', published:true, source:'前端示範資料，非校方圖資', lastVerifiedAt:null, mapX:60, mapY:29, mapW:8, mapH:8 },
  { id:'demo-admin', officialName:'行政大樓（示範）', aliases:['行政大樓','行政中心'], buildingType:'行政空間・示範資料', shortDescription:'本項目僅用來展示地圖與搜尋操作，尚無核實建築介紹。', indoorStatus:'unavailable', published:true, source:'前端示範資料，非校方圖資', lastVerifiedAt:null, mapX:51, mapY:56, mapW:9, mapH:7.5 },
  { id:'demo-science', officialName:'科學館（示範）', aliases:['科學館','理學院'], buildingType:'教學空間・示範資料', shortDescription:'本項目僅用來展示地圖與搜尋操作，尚無核實建築介紹。', indoorStatus:'unavailable', published:true, source:'前端示範資料，非校方圖資', lastVerifiedAt:null, mapX:72, mapY:57, mapW:8.5, mapH:7.7 },
  { id:'demo-arts', officialName:'人文大樓（示範）', aliases:['人文大樓','人文館'], buildingType:'教學空間・示範資料', shortDescription:'本項目僅用來展示地圖與搜尋操作，尚無核實建築介紹。', indoorStatus:'unavailable', published:true, source:'前端示範資料，非校方圖資', lastVerifiedAt:null, mapX:27, mapY:63, mapW:9, mapH:8 },
  { id:'demo-sports', officialName:'體育館（示範）', aliases:['體育館','運動中心'], buildingType:'運動設施・示範資料', shortDescription:'本項目僅用來展示地圖與搜尋操作，尚無核實建築介紹。', indoorStatus:'unavailable', published:true, source:'前端示範資料，非校方圖資', lastVerifiedAt:null, mapX:78, mapY:34, mapW:8, mapH:7.3 }
];

const demoAccount = { email:'student@demo.local', label:'示範使用者', role:'user' };
const demoAdmin = { email:'admin@demo.local', label:'示範管理員', role:'admin' };

const mapFeatures = [
  {id:'road-west',d:'M45 35 C175 45 220 140 344 193 S535 283 630 270 S830 232 1025 315',w:20},
  {id:'road-main',d:'M90 581 C240 503 304 463 415 398 S592 295 694 182 S827 81 978 36',w:15},
  {id:'road-east',d:'M83 192 C210 230 299 284 393 300 S582 335 666 411 S817 510 981 587',w:12},
  {id:'walk-1',d:'M192 111 C275 176 357 232 441 270 S624 335 775 403',w:5},
  {id:'walk-2',d:'M294 594 C360 512 431 452 511 382 S682 245 810 156',w:5}
];

window.DemoData = { demoBuildings, demoAccount, demoAdmin, mapFeatures };

})();
