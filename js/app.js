import { service } from './service.js';
import * as maplibregl from 'https://unpkg.com/maplibre-gl@6.22.0/dist/maplibre-gl.mjs';
import earcut from 'https://unpkg.com/earcut@3.2.4/src/earcut.js';

const root=document.querySelector('#app');
const toastRegion=document.querySelector('#toast-region');
const state={user:service.currentUser(),view:'map',adminTab:'reports',query:'',selectedBuildingId:null,selectedFeatureId:null,selectedPlaceId:null,activeFloorId:null,modal:null,filter:'all',gps:null,locationMessage:'',mobileSection:'list',viewMode:'3d',geoFeatures:[],modelFeatures:[],geoError:'',connectionError:'',screwTurns:0,screwFalling:false,screwDetached:false,screwFallen:false};
let searchCompositionActive=false, searchCompositionPending=false;
let campusMap=null, gpsMarker=null, geoLoadPromise=null, modelGeoLoadPromise=null, boundaryLoadPromise=null, outsideGeoLoadPromise=null;
const CAMPUS_CENTER=[121.19081,24.96839];
const CAMPUS_FRONT_GATE=[121.1980231,24.9683446];
const CAMPUS_BOUNDS=[[121.1828,24.9631],[CAMPUS_FRONT_GATE[0]+0.00323,24.9737]];
const CAMPUS_LIGHT_AZIMUTH=158;
const CAMPUS_LIGHT_POLAR=60;
const CAMPUS_LIGHT_INTENSITY=1.0;
const CAMPUS_SHADOW_AZIMUTH=(CAMPUS_LIGHT_AZIMUTH+180)%360;
const CAMPUS_SHADOW_LENGTH_SCALE=1.25;
const CAMPUS_ROOF_BRIGHTNESS=0.88;
// Campus footprints with sustained shallow turns, marking curved façades.
const CURVED_WALL_BUILDINGS=new Set(['大禮堂','男九舍','教學研究綜合大樓','工程五館','管理學院二館','據德樓']);
const CURVED_WALL_SUBDIVISIONS=32;
const PRIMARY_BUILDING_LABELS=new Set(['總圖書館','行政大樓','教學研究綜合大樓','大講堂','大禮堂','文學一館','文學二館','人文社會科學大樓','理學院教學館(普化實驗大樓)','科學二館(理學院大樓)','工程一館','工程三館(機械館)','工程五館','志希館','志道樓','鴻經館','依仁堂','松苑餐廳','客家學院','健雄館','管理學院二館','綜教館(語言中心)','第二行政中心','地球科學院','國鼎圖書資料館','遊藝館','松果館(育成中心)']);
// The mechanical building's courtyard footprint places more than one area label; use a single point anchor.
const BUILDING_LABEL_ANCHORS=new Map([['工程三館(機械館)',[121.1885184,24.9677018]]]);
const BUILDING_FOCUS_ZOOM=18, BUILDING_FOCUS_EXIT_ZOOM=17.4;
const campusOverviewZoom=()=>window.innerWidth<700?16.35:17;
const campusMinimumZoom=()=>window.innerWidth<700?16.05:16.15;
const parkedMap=document.createElement('div');parkedMap.className='map-parking';parkedMap.setAttribute('aria-hidden','true');document.body.append(parkedMap);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,cls='')=>{const paths={search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',building:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 7h2m2 0h2M9 11h2m2 0h2M9 15h2m2 0h2M10 21v-3h4v3"/>',chevron:'<path d="m9 18 6-6-6-6"/>',close:'<path d="m18 6-12 12M6 6l12 12"/>',plus:'<path d="M12 5v14M5 12h14"/>',home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',report:'<path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 2 18.1A2 2 0 0 0 3.7 21h16.6a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.8-2L20 12M4 12l2.6 5a7 7 0 0 0 11.8-2"/>',locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',zoomIn:'<circle cx="11" cy="11" r="7"/><path d="M11 8v6m-3-3h6m5 8-4-4"/>',zoomOut:'<circle cx="11" cy="11" r="7"/><path d="M8 11h6m5 8-4-4"/>',logout:'<path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',check:'<path d="m5 12 4 4L19 6"/>',upload:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5m5-5v12"/>',layers:'<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5m-18 5 9 5 9-5"/>',clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15m6-12v15"/>',arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>'};return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||''}</svg>`;};
function notify(message,type=''){const node=document.createElement('div');node.className=`toast ${type}`;node.textContent=message;toastRegion.append(node);setTimeout(()=>node.remove(),3300);}
function run(fn){try{return fn();}catch(err){notify(err.message||'操作失敗，請稍後重試。','error');return null;}}
async function runAsync(fn){try{const result=await fn();return result??true;}catch(err){notify(err.message||'操作失敗，請稍後重試。','error');return null;}}
function buildings(){return run(()=>service.getBuildings())||[];}
function selectedBuilding(){return state.selectedBuildingId?buildings().find(b=>b.id===state.selectedBuildingId):null;}
function render(){
  const oldMap=root.querySelector('#campus-map');
  if(!service.isReady()){root.innerHTML='<main class="login-screen"><section class="login-card"><span class="eyebrow">NCU CAMPUS ATLAS</span><h1>正在連線…</h1><p>正在確認登入狀態。</p></section></main>';if(oldMap)parkedMap.append(oldMap);return;}
  state.user=service.currentUser();
  root.innerHTML=state.user?state.view==='admin'&&state.user.role==='admin'?renderAdmin():renderMap():renderLogin();
  const sidePanel=root.querySelector('.side-panel');
  if(sidePanel&&state.screwDetached){
    sidePanel.classList.add('screw-detached');
    if(state.screwFallen)sidePanel.classList.add('screw-gone');
    else sidePanel.addEventListener('animationend',event=>{
      if(event.target!==sidePanel||event.animationName!=='panel-fall-away')return;
      state.screwFallen=true;sidePanel.classList.add('screw-gone');
    });
  }
  if(sidePanel&&state.screwFalling)sidePanel.classList.add('screw-shaking');
  const screwHeading=root.querySelector('.side-heading');
  if(screwHeading&&!state.screwDetached){
    const screw=document.createElement('button');
    screw.type='button';screw.className=`decorative-screw${state.screwFalling?' is-falling':''}`;screw.dataset.action='turn-screw';
    screw.style.setProperty('--screw-turn',`${state.screwTurns*120}deg`);
    screw.setAttribute('aria-label',state.screwFalling?'裝飾螺絲正在脫落':`旋轉裝飾螺絲，已轉 ${state.screwTurns} 次`);
    screw.title='點按旋轉螺絲；旋轉三次後會脫落';
    const slot=document.createElement('span');slot.className='screw-slot';slot.setAttribute('aria-hidden','true');screw.append(slot);screwHeading.append(screw);
  }
  const mapHost=root.querySelector('.map-canvas-host');
  if(oldMap){if(mapHost)mapHost.replaceWith(oldMap);else parkedMap.append(oldMap);}
  bind();
  if(state.user&&state.view==='map')ensureCampusMap();
  if(state.modal?.type==='report'&&!buildings().length)root.querySelector('[data-action="modal-submit"]')?.setAttribute('disabled','');
  const error=service.lastError(),message=error?.message||'';
  if(message&&message!==state.connectionError){state.connectionError=message;notify(`Firebase 連線問題：${message}`,'error');}
  if(!message)state.connectionError='';
}
function featureById(id){return state.geoFeatures.find(f=>String(f.properties?.osm_id||f.id)===String(id))||null;}
function linkedBuilding(featureId){return buildings().find(b=>b.geoJsonFeatureId===featureId)||null;}
function selectedFeature(){return state.selectedFeatureId?featureById(state.selectedFeatureId):null;}
function selectedModelFeature(){
  const feature=selectedFeature();if(!feature)return null;
  const id=String(feature.properties?.osm_id||feature.id);
  return state.modelFeatures.find(model=>model.properties?.source_ids?.includes(id))||feature;
}
function styleCampusBasemap(){
  for(const layer of campusMap.getStyle()?.layers||[]){
    const id=layer.id;
    if(id==='background')campusMap.setPaintProperty(id,'background-color','#f8f9fa');
    else if(id==='natural_earth')campusMap.setPaintProperty(id,'raster-opacity',0.015);
    else if(id==='water')campusMap.setPaintProperty(id,'fill-color','#d9e6eb');
    else if(id==='park'||id==='park_outline')campusMap.setPaintProperty(id,layer.type==='fill'?'fill-color':'line-color','#eef0f1');
    else if(id==='landcover_wood')campusMap.setPaintProperty(id,'fill-color','#eceff0');
    else if(id==='landcover_grass'||id==='landuse_pitch'||id==='landuse_track')campusMap.setPaintProperty(id,'fill-color','#f1f2f3');
    else if(id==='landuse_residential')campusMap.setPaintProperty(id,'fill-color','#f5f6f7');
    else if(id==='landuse_school')campusMap.setPaintProperty(id,'fill-color','#f3f5f6');
    else if(id==='building'||id==='building-3d'){
      campusMap.setLayoutProperty(id,'visibility','none');
    }else if(layer.type==='symbol'&&/^poi_/.test(id)){
      campusMap.setLayoutProperty(id,'text-field','');
    }else if(layer.type==='line'&&/^(road_|bridge_|tunnel_)/.test(id)){
      const casing=id.includes('casing');
      const mainRoad=/secondary_tertiary|trunk_primary|motorway/.test(id);
      campusMap.setPaintProperty(id,'line-color',casing?'#727982':mainRoad?'#ff7544':id.includes('path')?'#8b8f94':'#ffffff');
    }else if(layer.type==='symbol'&&campusMap.getPaintProperty(id,'text-color')!==undefined){
      campusMap.setPaintProperty(id,'text-color','#424951');
      campusMap.setPaintProperty(id,'text-halo-color','#ffffff');
      campusMap.setPaintProperty(id,'text-halo-width',2);
    }
  }
  try{if(typeof campusMap.setLight==='function')campusMap.setLight({anchor:'map',color:'#ffffff',intensity:CAMPUS_LIGHT_INTENSITY,position:[1.2,CAMPUS_LIGHT_AZIMUTH,CAMPUS_LIGHT_POLAR]});}catch(error){console.warn('Campus map lighting:',error.message);}
}
function buildingHeight(feature){
  const props=feature?.properties||{};
  const taggedHeight=Number.parseFloat(props.height||props.render_height);
  if(Number.isFinite(taggedHeight)&&taggedHeight>0)return Math.min(taggedHeight,120);
  const levels=Number.parseFloat(props['building:levels']||props.levels);
  if(Number.isFinite(levels)&&levels>0)return Math.min(levels*3.4,120);
  const type=String(props.building||'').toLowerCase();
  if(type.includes('dormitory')||type.includes('residential'))return 22;
  return 14;
}
function shadowConvexHull(points){
  const latitude=points.reduce((sum,point)=>sum+point[1]/points.length,0),longitudeScale=Math.cos(latitude*Math.PI/180);
  const unique=new Map(points.map(([lng,lat])=>[`${lng},${lat}`,[lng*longitudeScale,lat]]));
  const sorted=[...unique.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  if(sorted.length<3)return [];
  const cross=(origin,a,b)=>(a[0]-origin[0])*(b[1]-origin[1])-(a[1]-origin[1])*(b[0]-origin[0]);
  const lower=[],upper=[];
  for(const point of sorted){while(lower.length>1&&cross(lower.at(-2),lower.at(-1),point)<=0)lower.pop();lower.push(point);}
  for(const point of [...sorted].reverse()){while(upper.length>1&&cross(upper.at(-2),upper.at(-1),point)<=0)upper.pop();upper.push(point);}
  return [...lower.slice(0,-1),...upper.slice(0,-1)].map(([lng,lat])=>[lng/longitudeScale,lat]);
}
function metersFromOsmHeight(value){
  const text=String(value??'').trim().toLowerCase();
  const amount=Number.parseFloat(text);
  if(!Number.isFinite(amount)||amount<=0)return 0;
  return /\bft\b|feet|foot/.test(text)?amount*0.3048:amount;
}
function outsideBuildingHeight(feature){
  const props=feature?.properties||{};
  const taggedHeight=metersFromOsmHeight(props.height||props['building:height']);
  if(taggedHeight>0)return Math.min(taggedHeight,80);
  const levels=Number.parseFloat(props['building:levels']||props.levels);
  if(Number.isFinite(levels)&&levels>0)return Math.min(levels*3.2,60);
  // OSM has no surveyed height for most neighboring buildings; keep the requested shallow massing.
  return 3.2;
}
function enrichOutsideBuildings(collection){
  return {...collection,features:(collection.features||[]).map(feature=>{
    const props=feature.properties||{},taggedBase=metersFromOsmHeight(props.min_height||props['building:min_height']);
    const base=taggedBase||Math.max(0,Number.parseFloat(props['building:min_level']||0)*3.2);
    return {...feature,geometry:normalizeBuildingGeometry(feature.geometry),properties:{...props,render_min_height:base,render_height:Math.max(base+0.5,outsideBuildingHeight(feature))}};
  })};
}
function signedRingArea(ring){
  // Normalize OSM rings before MapLibre triangulates their 3D faces.
  let area=0;
  for(let i=0;i<ring.length-1;i++)area+=ring[i][0]*ring[i+1][1]-ring[i+1][0]*ring[i][1];
  return area/2;
}
function normalizeLinearRing(ring,counterClockwise){
  if(!Array.isArray(ring)||ring.length<4)return null;
  const points=[];
  for(const point of ring){
    if(!Array.isArray(point)||point.length<2||!Number.isFinite(point[0])||!Number.isFinite(point[1]))return null;
    const previous=points.at(-1);
    if(!previous||previous[0]!==point[0]||previous[1]!==point[1])points.push(point);
  }
  if(points.length>1&&points[0][0]===points.at(-1)[0]&&points[0][1]===points.at(-1)[1])points.pop();
  if(points.length<3)return null;
  points.push(points[0]);
  const area=signedRingArea(points);
  if(Math.abs(area)<1e-12)return null;
  if((area>0)!==counterClockwise)points.reverse();
  return points;
}
function normalizeBuildingGeometry(geometry){
  const normalizePolygon=polygon=>{
    if(!Array.isArray(polygon)||!polygon.length)return null;
    const outer=normalizeLinearRing(polygon[0],true);
    if(!outer)return null;
    const holes=polygon.slice(1).map(ring=>normalizeLinearRing(ring,false)).filter(Boolean);
    return [outer,...holes];
  };
  if(geometry?.type==='Polygon'){
    const polygon=normalizePolygon(geometry.coordinates);
    return polygon?{...geometry,coordinates:polygon}:geometry;
  }
  if(geometry?.type==='MultiPolygon'){
    const polygons=geometry.coordinates.map(normalizePolygon).filter(Boolean);
    return polygons.length?{...geometry,coordinates:polygons}:geometry;
  }
  return geometry;
}
function smoothCurvedRing(ring,subdivisions=CURVED_WALL_SUBDIVISIONS){
  const points=ring.slice(0,-1),latitude=points.reduce((sum,point)=>sum+point[1]/points.length,0),longitudeScale=Math.cos(latitude*Math.PI/180);
  if(points.length<8)return ring;
  const local=points.map(([lng,lat])=>[lng*longitudeScale,lat]),smoothed=[];
  for(let i=0;i<local.length;i++){
    const p0=local[(i-1+local.length)%local.length],p1=local[i],p2=local[(i+1)%local.length],p3=local[(i+2)%local.length];
    for(let step=0;step<subdivisions;step++){
      const t=step/subdivisions,t2=t*t,t3=t2*t;
      const interpolate=axis=>0.5*((2*p1[axis])+(-p0[axis]+p2[axis])*t+(2*p0[axis]-5*p1[axis]+4*p2[axis]-p3[axis])*t2+(-p0[axis]+3*p1[axis]-3*p2[axis]+p3[axis])*t3);
      smoothed.push([interpolate(0)/longitudeScale,interpolate(1)]);
    }
  }
  smoothed.push(smoothed[0]);
  return smoothed;
}
function smoothCurvedBuildingGeometry(geometry,name){
  if(!CURVED_WALL_BUILDINGS.has(name))return geometry;
  const smoothPolygon=polygon=>polygon.map(ring=>smoothCurvedRing(ring));
  if(geometry?.type==='Polygon')return {...geometry,coordinates:smoothPolygon(geometry.coordinates)};
  if(geometry?.type==='MultiPolygon')return {...geometry,coordinates:geometry.coordinates.map(smoothPolygon)};
  return geometry;
}
function enrichCampusBuildings(collection){
  return {...collection,features:(collection.features||[]).map(feature=>{const name=String(feature.properties?.name||'');return {...feature,geometry:normalizeBuildingGeometry(smoothCurvedBuildingGeometry(feature.geometry,name)),properties:{...feature.properties,render_height:buildingHeight(feature),map_label_priority:BUILDING_LABEL_ANCHORS.has(name)?'none':PRIMARY_BUILDING_LABELS.has(name)?'primary':name?'standard':'none'}};})};
}
function campusBuildingPointLabels(collection){
  return {type:'FeatureCollection',features:(collection.features||[]).flatMap(feature=>{
    const name=String(feature.properties?.name||''),coordinates=BUILDING_LABEL_ANCHORS.get(name);
    return coordinates?[{type:'Feature',id:`label-${feature.id||name}`,geometry:{type:'Point',coordinates},properties:{name,map_label_priority:'primary'}}]:[];
  })};
}
function campusShadowFeature(feature){
  const geometry=feature.geometry,polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:[];
  const height=buildingHeight(feature),shadowPolygons=[];
  for(const polygon of polygons){
    const footprint=polygon[0];if(!footprint?.length)continue;
    const offsetMeters=Math.min(32,Math.max(6,height/Math.tan((90-CAMPUS_LIGHT_POLAR)*Math.PI/180)*CAMPUS_SHADOW_LENGTH_SCALE)),shadowAzimuth=CAMPUS_SHADOW_AZIMUTH,east=offsetMeters*Math.sin(shadowAzimuth*Math.PI/180),north=offsetMeters*Math.cos(shadowAzimuth*Math.PI/180);
    const shifted=footprint.slice(0,-1).map(([lng,lat])=>[lng+east/(111320*Math.cos(lat*Math.PI/180)),lat+north/111320]);
    // Use one solid projected footprint. A GeoJSON polygon-with-hole here can
    // fail MapLibre's fill triangulation and drop the whole ground shadow.
    // The extruded building is rendered above this layer and covers its own base.
    const outer=normalizeLinearRing(shadowConvexHull([...footprint.slice(0,-1),...shifted]),true);
    if(outer)shadowPolygons.push([outer]);
  }
  if(!shadowPolygons.length)return null;
  return {type:'Feature',id:feature.id,properties:{osm_id:feature.properties?.osm_id,building:feature.properties?.building,render_height:height},geometry:{type:'MultiPolygon',coordinates:shadowPolygons}};
}
function campusShadows(collection){return {type:'FeatureCollection',features:(collection.features||[]).map(campusShadowFeature).filter(Boolean)};}
function campusCurvedWallLayer(collection){
  const origin=maplibregl.MercatorCoordinate.fromLngLat(CAMPUS_CENTER),vertices=[];
  const pushVertex=(point,normal)=>vertices.push(point.x-origin.x,point.y-origin.y,point.z-origin.z,normal[0],normal[1],normal[2]);
  for(const feature of collection.features||[]){
    if(!CURVED_WALL_BUILDINGS.has(String(feature.properties?.name||'')))continue;
    const height=buildingHeight(feature),geometry=feature.geometry,polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:[];
    for(const polygon of polygons){
      for(const [ringIndex,ring] of polygon.entries()){
        const points=ring.slice(0,-1),base=points.map(point=>maplibregl.MercatorCoordinate.fromLngLat(point,0)),top=points.map(point=>maplibregl.MercatorCoordinate.fromLngLat(point,height));
        if(points.length<3)continue;
        let area=0;
        for(let i=0;i<base.length;i++){const next=base[(i+1)%base.length];area+=base[i].x*next.y-next.x*base[i].y;}
        const winding=(area>=0?1:-1)*(ringIndex?-1:1),normals=base.map((point,i)=>{
          const previous=base[(i-1+base.length)%base.length],next=base[(i+1)%base.length],dx=next.x-previous.x,dy=next.y-previous.y,length=Math.hypot(dx,dy)||1;
          return [winding*dy/length,-winding*dx/length,0];
        });
        for(let i=0;i<points.length;i++){
          const next=(i+1)%points.length;
          pushVertex(base[i],normals[i]);pushVertex(base[next],normals[next]);pushVertex(top[next],normals[next]);
          pushVertex(base[i],normals[i]);pushVertex(top[next],normals[next]);pushVertex(top[i],normals[i]);
        }
      }
    }
  }
  if(!vertices.length)return null;
  return {
    id:'campus-round-building-walls',type:'custom',renderingMode:'3d',
    onAdd(map,gl){
      this.map=map;this.disabled=false;
      const isWebGL2=typeof gl.createVertexArray==='function',vaoExtension=isWebGL2?null:gl.getExtension('OES_vertex_array_object');
      if(!isWebGL2&&!vaoExtension){this.disabled=true;console.warn('Campus rounded walls: vertex arrays are unavailable.');return;}
      this.vaoApi=isWebGL2?{create:()=>gl.createVertexArray(),bind:value=>gl.bindVertexArray(value),binding:gl.VERTEX_ARRAY_BINDING}:{create:()=>vaoExtension.createVertexArrayOES(),bind:value=>vaoExtension.bindVertexArrayOES(value),binding:vaoExtension.VERTEX_ARRAY_BINDING_OES};
      const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'Rounded wall shader compilation failed');return shader;};
      try{
        const vertexSource=isWebGL2?'#version 300 es\nin vec3 a_position;in vec3 a_normal;uniform mat4 u_matrix;out vec3 v_normal;void main(){v_normal=a_normal;gl_Position=u_matrix*vec4(a_position,1.0);}':'attribute vec3 a_position;attribute vec3 a_normal;uniform mat4 u_matrix;varying vec3 v_normal;void main(){v_normal=a_normal;gl_Position=u_matrix*vec4(a_position,1.0);}';
        const fragmentSource=isWebGL2?'#version 300 es\nprecision mediump float;in vec3 v_normal;uniform vec3 u_light;out vec4 outColor;void main(){float diffuse=max(dot(normalize(v_normal),normalize(u_light)),0.0);float tone=0.04+0.96*pow(diffuse,1.5);float sunlit=smoothstep(0.45,0.85,diffuse);tone=min(1.0,tone+0.24*sunlit);outColor=vec4(vec3(tone),1.0);}':'precision mediump float;varying vec3 v_normal;uniform vec3 u_light;void main(){float diffuse=max(dot(normalize(v_normal),normalize(u_light)),0.0);float tone=0.04+0.96*pow(diffuse,1.5);float sunlit=smoothstep(0.45,0.85,diffuse);tone=min(1.0,tone+0.24*sunlit);gl_FragColor=vec4(vec3(tone),1.0);}';
        const vertexShader=compile(gl.VERTEX_SHADER,vertexSource),fragmentShader=compile(gl.FRAGMENT_SHADER,fragmentSource),program=gl.createProgram();
        gl.attachShader(program,vertexShader);gl.attachShader(program,fragmentShader);gl.linkProgram(program);
        if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Rounded wall shader linking failed');
        this.program=program;this.matrixLocation=gl.getUniformLocation(program,'u_matrix');this.lightLocation=gl.getUniformLocation(program,'u_light');this.positionLocation=gl.getAttribLocation(program,'a_position');this.normalLocation=gl.getAttribLocation(program,'a_normal');this.origin=origin;this.vertexCount=vertices.length/6;
        this.vertexArray=this.vaoApi.create();this.buffer=gl.createBuffer();
        const previousArray=gl.getParameter(gl.ARRAY_BUFFER_BINDING),previousVertexArray=gl.getParameter(this.vaoApi.binding);
        this.vaoApi.bind(this.vertexArray);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
        gl.enableVertexAttribArray(this.positionLocation);gl.vertexAttribPointer(this.positionLocation,3,gl.FLOAT,false,24,0);
        gl.enableVertexAttribArray(this.normalLocation);gl.vertexAttribPointer(this.normalLocation,3,gl.FLOAT,false,24,12);
        gl.bindBuffer(gl.ARRAY_BUFFER,previousArray);this.vaoApi.bind(previousVertexArray);gl.deleteShader(vertexShader);gl.deleteShader(fragmentShader);
      }catch(error){this.disabled=true;console.warn('Campus rounded walls:',error.message);}
    },
    render(gl,args){
      if(this.disabled||!this.program)return;
      const matrix=args?.defaultProjectionData?.mainMatrix||args?.modelViewProjectionMatrix||args;
      if(!matrix||matrix.length!==16)return;
      const previousProgram=gl.getParameter(gl.CURRENT_PROGRAM),previousVertexArray=gl.getParameter(this.vaoApi.binding),previousDepthEnabled=gl.isEnabled(gl.DEPTH_TEST),previousDepthMask=gl.getParameter(gl.DEPTH_WRITEMASK),previousDepthFunc=gl.getParameter(gl.DEPTH_FUNC),previousBlendEnabled=gl.isEnabled(gl.BLEND),previousCullEnabled=gl.isEnabled(gl.CULL_FACE),previousPolygonOffsetEnabled=gl.isEnabled(gl.POLYGON_OFFSET_FILL);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.POLYGON_OFFSET_FILL);
      const lightAzimuth=CAMPUS_LIGHT_AZIMUTH*Math.PI/180,lightPolar=CAMPUS_LIGHT_POLAR*Math.PI/180,light=[Math.sin(lightPolar)*Math.sin(lightAzimuth),-Math.sin(lightPolar)*Math.cos(lightAzimuth),Math.cos(lightPolar)],rebasedMatrix=new Float32Array(matrix),origin=this.origin;
      for(let row=0;row<4;row++)rebasedMatrix[12+row]=matrix[row]*origin.x+matrix[4+row]*origin.y+matrix[8+row]*origin.z+matrix[12+row];
      gl.useProgram(this.program);this.vaoApi.bind(this.vertexArray);gl.uniformMatrix4fv(this.matrixLocation,false,rebasedMatrix);gl.uniform3fv(this.lightLocation,light);gl.drawArrays(gl.TRIANGLES,0,this.vertexCount);
      this.vaoApi.bind(previousVertexArray);gl.useProgram(previousProgram);gl.depthMask(previousDepthMask);gl.depthFunc(previousDepthFunc);
      if(!previousDepthEnabled)gl.disable(gl.DEPTH_TEST);if(previousBlendEnabled)gl.enable(gl.BLEND);if(previousCullEnabled)gl.enable(gl.CULL_FACE);if(previousPolygonOffsetEnabled)gl.enable(gl.POLYGON_OFFSET_FILL);
    },
    onRemove(map,gl){if(this.buffer)gl.deleteBuffer(this.buffer);if(this.vertexArray)this.vaoApi?.bind(null);if(this.vertexArray){if(typeof gl.deleteVertexArray==='function')gl.deleteVertexArray(this.vertexArray);else gl.getExtension('OES_vertex_array_object')?.deleteVertexArrayOES(this.vertexArray);}if(this.program)gl.deleteProgram(this.program);}
  };
}
function campusRoofBrighteningLayer(collection){
  const origin=maplibregl.MercatorCoordinate.fromLngLat(CAMPUS_CENTER),positions=[];
  for(const feature of collection.features||[]){
    const geometry=feature.geometry,polygons=geometry?.type==='Polygon'?[geometry.coordinates]:geometry?.type==='MultiPolygon'?geometry.coordinates:[],roofHeight=buildingHeight(feature);
    for(const polygon of polygons){
      const flat=[],holes=[];
      for(const [ringIndex,ring] of polygon.entries()){
        if(ringIndex)holes.push(flat.length/2);
        for(const [lng,lat] of ring.slice(0,-1))flat.push(lng,lat);
      }
      for(const index of earcut(flat,holes,2)){
        const coordinate=maplibregl.MercatorCoordinate.fromLngLat([flat[index*2],flat[index*2+1]],roofHeight);
        positions.push(coordinate.x-origin.x,coordinate.y-origin.y,coordinate.z-origin.z);
      }
    }
  }
  if(!positions.length)return null;
  return {
    id:'campus-roof-brightness',type:'custom',renderingMode:'3d',
    onAdd(map,gl){
      this.map=map;this.disabled=false;
      const isWebGL2=typeof gl.createVertexArray==='function',vaoExtension=isWebGL2?null:gl.getExtension('OES_vertex_array_object');
      if(!isWebGL2&&!vaoExtension){this.disabled=true;console.warn('Campus roof lighting: vertex arrays are unavailable.');return;}
      this.vaoApi=isWebGL2?{create:()=>gl.createVertexArray(),bind:value=>gl.bindVertexArray(value),binding:gl.VERTEX_ARRAY_BINDING}:{create:()=>vaoExtension.createVertexArrayOES(),bind:value=>vaoExtension.bindVertexArrayOES(value),binding:vaoExtension.VERTEX_ARRAY_BINDING_OES};
      const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'Campus roof shader compilation failed');return shader;};
      try{
        const vertexSource=isWebGL2?'#version 300 es\nin vec3 a_position;uniform mat4 u_matrix;void main(){gl_Position=u_matrix*vec4(a_position,1.0);}':'attribute vec3 a_position;uniform mat4 u_matrix;void main(){gl_Position=u_matrix*vec4(a_position,1.0);}';
        const fragmentSource=isWebGL2?`#version 300 es\nprecision mediump float;out vec4 outColor;void main(){outColor=vec4(${CAMPUS_ROOF_BRIGHTNESS},${CAMPUS_ROOF_BRIGHTNESS},${CAMPUS_ROOF_BRIGHTNESS},1.0);}`:`precision mediump float;void main(){gl_FragColor=vec4(${CAMPUS_ROOF_BRIGHTNESS},${CAMPUS_ROOF_BRIGHTNESS},${CAMPUS_ROOF_BRIGHTNESS},1.0);}`;
        const vertexShader=compile(gl.VERTEX_SHADER,vertexSource),fragmentShader=compile(gl.FRAGMENT_SHADER,fragmentSource),program=gl.createProgram();
        gl.attachShader(program,vertexShader);gl.attachShader(program,fragmentShader);gl.linkProgram(program);
        if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Campus roof shader linking failed');
        this.program=program;this.matrixLocation=gl.getUniformLocation(program,'u_matrix');this.positionLocation=gl.getAttribLocation(program,'a_position');this.origin=origin;
        this.vertexCount=positions.length/3;this.vertexArray=this.vaoApi.create();this.buffer=gl.createBuffer();
        const previousArray=gl.getParameter(gl.ARRAY_BUFFER_BINDING),previousVertexArray=gl.getParameter(this.vaoApi.binding);
        this.vaoApi.bind(this.vertexArray);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),gl.STATIC_DRAW);gl.enableVertexAttribArray(this.positionLocation);gl.vertexAttribPointer(this.positionLocation,3,gl.FLOAT,false,0,0);
        gl.bindBuffer(gl.ARRAY_BUFFER,previousArray);this.vaoApi.bind(previousVertexArray);
        gl.deleteShader(vertexShader);gl.deleteShader(fragmentShader);
      }catch(error){this.disabled=true;console.warn('Campus roof lighting:',error.message);}
    },
    render(gl,args){
      if(this.disabled||!this.program)return;
      const matrix=args?.defaultProjectionData?.mainMatrix||args?.modelViewProjectionMatrix||args;
      if(!matrix||matrix.length!==16){
        if(!this.warnedAboutMatrix){this.warnedAboutMatrix=true;console.warn('Campus roof lighting: MapLibre did not provide a 4×4 render matrix.');}
        return;
      }
      const previousProgram=gl.getParameter(gl.CURRENT_PROGRAM),previousVertexArray=gl.getParameter(this.vaoApi.binding),previousDepthEnabled=gl.isEnabled(gl.DEPTH_TEST),previousDepthMask=gl.getParameter(gl.DEPTH_WRITEMASK),previousDepthFunc=gl.getParameter(gl.DEPTH_FUNC),previousBlendEnabled=gl.isEnabled(gl.BLEND),previousBlendSrcRgb=gl.getParameter(gl.BLEND_SRC_RGB),previousBlendDstRgb=gl.getParameter(gl.BLEND_DST_RGB),previousBlendSrcAlpha=gl.getParameter(gl.BLEND_SRC_ALPHA),previousBlendDstAlpha=gl.getParameter(gl.BLEND_DST_ALPHA),previousBlendEquationRgb=gl.getParameter(gl.BLEND_EQUATION_RGB),previousBlendEquationAlpha=gl.getParameter(gl.BLEND_EQUATION_ALPHA),previousCullEnabled=gl.isEnabled(gl.CULL_FACE),previousPolygonOffsetEnabled=gl.isEnabled(gl.POLYGON_OFFSET_FILL),previousPolygonOffsetFactor=gl.getParameter(gl.POLYGON_OFFSET_FACTOR),previousPolygonOffsetUnits=gl.getParameter(gl.POLYGON_OFFSET_UNITS);
      // Keep the bright roof coplanar with the extrusion; a small depth bias
      // resolves z-fighting without lifting the roof above its walls.
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-1,-1);
      const rebasedMatrix=new Float32Array(matrix),origin=this.origin;
      for(let row=0;row<4;row++)rebasedMatrix[12+row]=matrix[row]*origin.x+matrix[4+row]*origin.y+matrix[8+row]*origin.z+matrix[12+row];
      gl.useProgram(this.program);this.vaoApi.bind(this.vertexArray);gl.uniformMatrix4fv(this.matrixLocation,false,rebasedMatrix);gl.drawArrays(gl.TRIANGLES,0,this.vertexCount);
      this.vaoApi.bind(previousVertexArray);gl.useProgram(previousProgram);gl.depthMask(previousDepthMask);gl.depthFunc(previousDepthFunc);gl.blendFuncSeparate(previousBlendSrcRgb,previousBlendDstRgb,previousBlendSrcAlpha,previousBlendDstAlpha);gl.blendEquationSeparate(previousBlendEquationRgb,previousBlendEquationAlpha);
      gl.polygonOffset(previousPolygonOffsetFactor,previousPolygonOffsetUnits);
      if(!previousDepthEnabled)gl.disable(gl.DEPTH_TEST);if(previousBlendEnabled)gl.enable(gl.BLEND);if(previousCullEnabled)gl.enable(gl.CULL_FACE);if(previousPolygonOffsetEnabled)gl.enable(gl.POLYGON_OFFSET_FILL);else gl.disable(gl.POLYGON_OFFSET_FILL);
    },
    onRemove(map,gl){if(this.buffer)gl.deleteBuffer(this.buffer);if(this.vertexArray)this.vaoApi?.bind(null);if(this.vertexArray){if(typeof gl.deleteVertexArray==='function')gl.deleteVertexArray(this.vertexArray);else gl.getExtension('OES_vertex_array_object')?.deleteVertexArrayOES(this.vertexArray);}if(this.program)gl.deleteProgram(this.program);}
  };
}
function campusShadowHalos(collection){
  return {type:'FeatureCollection',features:campusShadows(collection).features.map(feature=>({...feature,geometry:{type:'MultiPolygon',coordinates:feature.geometry.coordinates.map(polygon=>[polygon[0]])}}))};
}
function expandBuildingFeature(feature,scale=1.055){
  if(!feature)return null;
  const scalePolygon=polygon=>{
    const outer=polygon[0]||[],points=outer.slice(0,-1);
    if(!points.length)return polygon;
    const center=points.reduce((sum,point)=>[sum[0]+point[0]/points.length,sum[1]+point[1]/points.length],[0,0]);
    return polygon.map(ring=>ring.map(point=>[center[0]+(point[0]-center[0])*scale,center[1]+(point[1]-center[1])*scale]));
  };
  const geometry=feature.geometry?.type==='Polygon'?{...feature.geometry,coordinates:scalePolygon(feature.geometry.coordinates)}:feature.geometry?.type==='MultiPolygon'?{...feature.geometry,coordinates:feature.geometry.coordinates.map(scalePolygon)}:feature.geometry;
  return {...feature,geometry};
}
function outsideCampusMask(boundary){
  const outer=[[121.14,24.92],[121.24,24.92],[121.24,25.02],[121.14,25.02],[121.14,24.92]];
  const campusPolygons=(boundary?.features||[]).flatMap(feature=>{
    const geometry=feature.geometry;
    if(geometry?.type==='Polygon')return [geometry.coordinates];
    if(geometry?.type==='MultiPolygon')return geometry.coordinates;
    return [];
  });
  const campusOuters=campusPolygons.map(rings=>rings[0]?.slice().reverse()).filter(ring=>Array.isArray(ring)&&ring.length>3);
  return {type:'Feature',properties:{name:'Outside National Central University'},geometry:{type:'Polygon',coordinates:[outer,...campusOuters]}};
}
function campusBoundaryGeometry(boundary){
  const polygons=(boundary?.features||[]).flatMap(feature=>{
    const geometry=feature.geometry;
    if(geometry?.type==='Polygon')return [geometry.coordinates];
    if(geometry?.type==='MultiPolygon')return geometry.coordinates;
    return [];
  });
  return polygons.length?{type:'MultiPolygon',coordinates:polygons}:null;
}
function removeCampusModelDuplicates(collection){
  const campusSourceIds=new Set((state.modelFeatures||[]).flatMap(feature=>feature.properties?.source_ids||[]).map(String));
  if(!campusSourceIds.size)return collection;
  return {...collection,features:(collection.features||[]).filter(feature=>!campusSourceIds.has(String(feature.id??feature.properties?.osm_id??'')))};
}
function addOutsideCampusBuildings(boundary,collection){
  const campusGeometry=campusBoundaryGeometry(boundary);
  if(!campusGeometry||!collection?.features?.length)return;
  collection=removeCampusModelDuplicates(collection);
  if(!collection.features.length)return;
  campusMap.addSource('campus-outside-building-models-source',{type:'geojson',data:collection});
  const outsideFilter=['all',['has','building'],['!', ['within',campusGeometry]]];
  campusMap.addSource('campus-outside-building-shadows-source',{type:'geojson',data:campusShadows(collection)});
  campusMap.addSource('campus-outside-building-shadow-halos-source',{type:'geojson',data:campusShadowHalos(collection)});
  campusMap.addLayer({
    id:'campus-outside-building-ground-shadows',type:'fill-extrusion',source:'campus-outside-building-shadows-source',minzoom:16,filter:outsideFilter,
    paint:{'fill-extrusion-color':'#89949d','fill-extrusion-base':0,'fill-extrusion-height':0.08,'fill-extrusion-opacity':0.13,'fill-extrusion-vertical-gradient':false}
  });
  campusMap.addLayer({
    id:'campus-outside-building-shadow-soft-edge',type:'line',source:'campus-outside-building-shadow-halos-source',minzoom:16,
    filter:outsideFilter,layout:{'line-cap':'round','line-join':'round'},
    paint:{'line-color':'#9ba4ab','line-width':['interpolate',['linear'],['zoom'],16,8,18,13],'line-blur':['interpolate',['linear'],['zoom'],16,6,18,9],'line-opacity':0.16}
  });
  campusMap.addLayer({
    id:'campus-outside-building-soft-focus',type:'line',source:'campus-outside-building-models-source',minzoom:16,
    filter:outsideFilter,layout:{'line-cap':'round','line-join':'round'},
    paint:{'line-color':'#f4f6f7','line-width':['interpolate',['linear'],['zoom'],16,12,18,18],'line-blur':['interpolate',['linear'],['zoom'],16,8,18,12],'line-opacity':0.14}
  });
  campusMap.addLayer({
    id:'campus-outside-building-models',type:'fill-extrusion',source:'campus-outside-building-models-source',minzoom:16,
    filter:outsideFilter,
    paint:{'fill-extrusion-color':'#cbd2d7','fill-extrusion-base':['get','render_min_height'],'fill-extrusion-height':['get','render_height'],'fill-extrusion-opacity':0.14,'fill-extrusion-vertical-gradient':false}
  });
}
function syncSelectedBuildingHighlight(){
  const source=campusMap?.getSource('selected-campus-building');if(!source)return;
  const feature=selectedModelFeature();source.setData({type:'FeatureCollection',features:feature?[feature]:[]});
  campusMap.getSource('selected-campus-building-halo')?.setData({type:'FeatureCollection',features:feature?[expandBuildingFeature(feature)]:[]});
}
function ensureCampusMap(){
  const container=root.querySelector('#campus-map');if(!container)return;
  if(!maplibregl?.Map){state.geoError='地圖程式載入失敗，請確認網路連線後重新整理。';return;}
  if(!campusMap){
    campusMap=new maplibregl.Map({container,style:'https://tiles.openfreemap.org/styles/liberty',center:CAMPUS_CENTER,zoom:campusOverviewZoom(),minZoom:campusMinimumZoom(),maxZoom:19.5,maxBounds:CAMPUS_BOUNDS,pitch:state.viewMode==='3d'?70:0,bearing:-22,antialias:true,attributionControl:false,scrollZoom:true,cooperativeGestures:false});
    campusMap.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'© OpenFreeMap'}),'bottom-right');
    campusMap.on('zoomend',()=>{
      if(!state.selectedFeatureId||campusMap.getZoom()>=BUILDING_FOCUS_EXIT_ZOOM)return;
      const featureId=state.selectedFeatureId;
      if(campusMap.getSource('campus-buildings'))campusMap.setFeatureState({source:'campus-buildings',id:featureId},{selected:false});
      state.selectedFeatureId=null;state.selectedBuildingId=null;state.selectedPlaceId=null;state.activeFloorId=null;syncSelectedBuildingHighlight();render();
    });
    campusMap.on('load',async()=>{
      try{
        if(!geoLoadPromise)geoLoadPromise=fetch('data/campus-buildings.geojson').then(r=>{if(!r.ok)throw Error('校園 GeoJSON 載入失敗');return r.json();}).then(enrichCampusBuildings);
        if(!modelGeoLoadPromise)modelGeoLoadPromise=fetch('data/campus-building-models.geojson').then(r=>{if(!r.ok)throw Error('校園建築模型 GeoJSON 載入失敗');return r.json();}).then(enrichCampusBuildings);
        if(!boundaryLoadPromise)boundaryLoadPromise=fetch('data/campus-boundary.geojson').then(r=>{if(!r.ok)throw Error('校園邊界 GeoJSON 載入失敗');return r.json();}).catch(error=>{console.warn(error.message);return null;});
        if(!outsideGeoLoadPromise)outsideGeoLoadPromise=fetch('data/outside-buildings.geojson').then(r=>{if(!r.ok)throw Error('校外建物 GeoJSON 載入失敗');return r.json();}).then(enrichOutsideBuildings).catch(error=>{console.warn(error.message);return {type:'FeatureCollection',features:[]};});
        const [geo,modelGeo,boundary,outsideGeo]=await Promise.all([geoLoadPromise,modelGeoLoadPromise,boundaryLoadPromise,outsideGeoLoadPromise]);state.geoFeatures=geo.features||[];state.modelFeatures=modelGeo.features||[];
        if(!campusMap||!campusMap.isStyleLoaded())return;
        styleCampusBasemap();
        campusMap.addSource('campus-building-shadows',{type:'geojson',data:campusShadows(modelGeo)});
        campusMap.addSource('campus-building-shadow-halos',{type:'geojson',data:campusShadowHalos(modelGeo)});
        if(boundary){
          campusMap.addSource('campus-outside-mask',{type:'geojson',data:outsideCampusMask(boundary)});
          campusMap.addLayer({id:'campus-outside-mask',type:'fill',source:'campus-outside-mask',paint:{'fill-color':'#ffffff','fill-opacity':0.94,'fill-antialias':false}});
          addOutsideCampusBuildings(boundary,outsideGeo);
        }
        campusMap.addLayer({id:'campus-shadow-soft-edge',type:'line',source:'campus-building-shadow-halos',paint:{'line-color':'#87929b','line-width':['interpolate',['linear'],['zoom'],15,12,18,22],'line-blur':['interpolate',['linear'],['zoom'],15,8,18,14],'line-opacity':0.34}});
        // A thin extrusion stays in MapLibre's 3D render pass, above the ground
        // surface and below the building models, so the cast shadows are visible.
        campusMap.addLayer({id:'campus-ground-shadows',type:'fill-extrusion',source:'campus-building-shadows',paint:{'fill-extrusion-color':'#6f7b85','fill-extrusion-base':0,'fill-extrusion-height':0.22,'fill-extrusion-opacity':['interpolate',['linear'],['get','render_height'],0,0.55,40,0.63,90,0.68],'fill-extrusion-vertical-gradient':false}});
        campusMap.addSource('campus-buildings',{type:'geojson',data:geo,promoteId:'osm_id'});
        campusMap.addSource('campus-building-models-source',{type:'geojson',data:{...modelGeo,features:modelGeo.features.filter(feature=>!CURVED_WALL_BUILDINGS.has(String(feature.properties?.name||'')))}});
        campusMap.addLayer({id:'campus-building-hit-areas',type:'fill',source:'campus-buildings',paint:{'fill-color':'#ffffff','fill-opacity':0.001}});
        campusMap.addLayer({id:'campus-building-models',type:'fill-extrusion',source:'campus-building-models-source',paint:{'fill-extrusion-color':'#ffffff','fill-extrusion-base':0,'fill-extrusion-height':['get','render_height'],'fill-extrusion-opacity':1,'fill-extrusion-vertical-gradient':false}});
        const curvedWallLayer=campusCurvedWallLayer(modelGeo);if(curvedWallLayer)campusMap.addLayer(curvedWallLayer);
        const roofLightLayer=campusRoofBrighteningLayer(modelGeo);if(roofLightLayer)campusMap.addLayer(roofLightLayer);
        campusMap.addLayer({id:'campus-building-labels-secondary',type:'symbol',source:'campus-buildings',minzoom:18,filter:['==',['get','map_label_priority'],'standard'],layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],18,10,19,12],'text-anchor':'center','text-allow-overlap':false,'text-ignore-placement':false},paint:{'text-color':'#34404b','text-halo-color':'#ffffff','text-halo-width':2.5,'text-halo-blur':0.4}});
        campusMap.addLayer({id:'campus-building-labels',type:'symbol',source:'campus-buildings',minzoom:16.35,filter:['==',['get','map_label_priority'],'primary'],layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],16.35,11,18,14],'text-anchor':'center','text-allow-overlap':false,'text-ignore-placement':false},paint:{'text-color':'#27323d','text-halo-color':'#ffffff','text-halo-width':3,'text-halo-blur':0.45}});
        const buildingPointLabels=campusBuildingPointLabels(geo);
        if(buildingPointLabels.features.length){campusMap.addSource('campus-building-label-anchors',{type:'geojson',data:buildingPointLabels});campusMap.addLayer({id:'campus-building-anchor-labels',type:'symbol',source:'campus-building-label-anchors',minzoom:16.35,layout:{'text-field':['get','name'],'text-font':['Noto Sans Regular'],'text-size':['interpolate',['linear'],['zoom'],16.35,11,18,14],'text-anchor':'center','symbol-placement':'point','text-allow-overlap':false,'text-ignore-placement':false},paint:{'text-color':'#27323d','text-halo-color':'#ffffff','text-halo-width':3,'text-halo-blur':0.45}});}
        campusMap.addSource('selected-campus-building',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
        campusMap.addSource('selected-campus-building-halo',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
        campusMap.addLayer({id:'selected-campus-building-glow',type:'fill-extrusion',source:'selected-campus-building-halo',paint:{'fill-extrusion-color':'#ff6a2e','fill-extrusion-base':0.6,'fill-extrusion-height':['+', ['coalesce',['get','render_height'],14],0.8],'fill-extrusion-opacity':0.46,'fill-extrusion-vertical-gradient':true}},'campus-building-labels-secondary');
        campusMap.addLayer({id:'selected-campus-building-fill',type:'fill-extrusion',source:'selected-campus-building',paint:{'fill-extrusion-color':'#fffaf6','fill-extrusion-height':['+', ['coalesce',['get','render_height'],14],0.3],'fill-extrusion-opacity':1,'fill-extrusion-vertical-gradient':false}},'campus-building-labels-secondary');
        campusMap.on('mouseenter','campus-building-hit-areas',()=>campusMap.getCanvas().style.cursor='pointer');
        campusMap.on('mouseleave','campus-building-hit-areas',()=>campusMap.getCanvas().style.cursor='');
        campusMap.on('click','campus-building-hit-areas',event=>{const id=event.features?.[0]?.properties?.osm_id;if(!id)return;chooseFeature(id);render();});
        if(state.selectedFeatureId)campusMap.setFeatureState({source:'campus-buildings',id:state.selectedFeatureId},{selected:true});
        syncSelectedBuildingHighlight();
        render();
      }catch(error){state.geoError='校園建物資料載入失敗；可先使用建築清單。';notify(error.message,'error');render();}
    });
    campusMap.on('error',event=>{if(event?.error?.message)console.warn('MapLibre:',event.error.message);});
  }else{
    if(campusMap.getContainer()!==container)container.append(campusMap.getContainer());
    requestAnimationFrame(()=>campusMap?.resize());
    if(state.selectedFeatureId&&campusMap.getSource('campus-buildings'))campusMap.setFeatureState({source:'campus-buildings',id:state.selectedFeatureId},{selected:true});
  }
}
function chooseFeature(id){
  if(campusMap&&state.selectedFeatureId&&campusMap.getSource('campus-buildings'))campusMap.setFeatureState({source:'campus-buildings',id:state.selectedFeatureId},{selected:false});
  state.selectedFeatureId=String(id);state.selectedBuildingId=linkedBuilding(state.selectedFeatureId)?.id||null;state.selectedPlaceId=null;state.activeFloorId=null;state.mobileSection='details';
  if(campusMap?.getSource('campus-buildings'))campusMap.setFeatureState({source:'campus-buildings',id:state.selectedFeatureId},{selected:true});
  syncSelectedBuildingHighlight();
}
function featureCenter(feature){const coords=feature?.geometry?.coordinates?.[0]||[];const points=coords.slice(0,-1);if(!points.length)return CAMPUS_CENTER;return points.reduce((a,p)=>[a[0]+p[0]/points.length,a[1]+p[1]/points.length],[0,0]);}
function moveToFeature(featureId,zoom=BUILDING_FOCUS_ZOOM){const feature=featureById(featureId);if(!feature){notify('此建築尚未連結校園地圖圖形。','error');return;}chooseFeature(featureId);campusMap?.flyTo({center:featureCenter(feature),zoom,pitch:state.viewMode==='3d'?70:0,bearing:-22,duration:850});}

function renderLogin(){return `<main class="login-screen"><section class="login-card"><div class="login-brand"><span class="brand-mark">N</span><div><div class="brand-name">中大校園圖譜</div><span class="brand-caption">NATIONAL CENTRAL UNIVERSITY · CAMPUS ATLAS</span></div></div><span class="eyebrow">NCU · TAOYUAN</span><h1>校園裡，<br>去哪裡？</h1><p>登入後即可瀏覽 3D 校園圖、搜尋建築與室內地點，並回報需要核實的資料。</p><button class="google-button" data-action="login"><span class="google-g">G</span>使用 Google 帳號登入</button><p class="login-note">室內位置只會顯示已取得授權並完成核實的資料。</p></section></main>`;}

function renderHeader(){return `<header class="topbar"><a class="brand" href="#" data-action="focus-map" aria-label="回到中央大學校園地圖"><span class="brand-mark">N</span><span class="brand-words"><span class="brand-name">中大校園圖譜</span><span class="brand-caption">NATIONAL CENTRAL UNIVERSITY · CAMPUS ATLAS</span></span></a><label class="top-search">${icon('search')}<input data-search value="${esc(state.query)}" placeholder="搜尋建築、教室或房間編號" autocomplete="off"></label><span class="topbar-spacer"></span>${state.user.role==='admin'?`<button class="soft-button" data-action="admin">資料管理</button>`:''}<button class="account-button" data-action="account-menu" title="登出"><span class="avatar">${esc((state.user.label||'使').slice(0,1))}</span><span class="account-copy">${esc(state.user.label)}<small>${esc(state.user.email)}</small></span>${icon('logout')}</button></header>`;}

function resultList(){
  const term=state.query.trim().toLocaleLowerCase();
  const live=run(()=>service.search(term))||[];
  const published=buildings();
  const linkedIds=new Set(published.map(b=>b.geoJsonFeatureId).filter(Boolean));
  const directory=live;
  const rooms=directory.filter(x=>x.type==='place');
  const mapFeatures=state.geoFeatures.filter(f=>{const id=String(f.properties?.osm_id||f.id);if(linkedIds.has(id))return false;const name=String(f.properties?.name||'');return !term||name.toLocaleLowerCase().includes(term)||id.toLocaleLowerCase().includes(term);}).map(f=>({type:'mapBuilding',featureId:String(f.properties?.osm_id||f.id),name:f.properties?.name||'未命名建物',building:f.properties?.name||'校園建物',floor:'戶外建築',status:'OSM 圖形 · 尚未校方核實'})).sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant'));
  const linked=directory.filter(x=>x.type==='building').map(x=>({...x,featureId:published.find(b=>b.id===x.buildingId)?.geoJsonFeatureId||''}));
  let rows=state.filter==='indoor'?rooms:[...linked,...rooms,...mapFeatures];

  const label=term?`搜尋結果 ${rows.length} 筆`:state.filter==='indoor'?`室內地點 ${rows.length} 筆`:`校園建物 ${rows.length} 筆`;
  const emptyTitle=term?'找不到相符地點':state.filter==='indoor'?'目前沒有已發布的室內資料':'校園建物資料載入中';
  const emptyCopy=term?'試試建築名稱、別名，或簡短的房間編號。':state.filter==='indoor'?'管理員發布樓層與室內地點後，搜尋結果會顯示在這裡。':state.geoError||'正在載入中央大學校園建物。';
  return `<div class="result-meta"><strong>${label}</strong><span>${state.filter==='indoor'?'已核實資料':term?'校園建物與已發布室內資料':'OpenStreetMap 校園建物'}</span></div><div class="results-list">${rows.length?rows.slice(0,180).map(item=>`<button class="result-card ${state.selectedFeatureId===item.featureId||state.selectedBuildingId===item.buildingId?'selected':''}" data-result-building="${esc(item.buildingId||'')}" data-result-feature="${esc(item.featureId||'')}" data-place="${esc(item.placeId||'')}"><span class="result-index">${item.type==='place'?'室':'建'}</span><span class="result-main"><span class="result-title">${esc(item.name)}</span><span class="result-sub">${esc(item.building)} · ${esc(item.floor)}</span></span><span class="result-status">${esc(item.status)}</span></button>`).join(''):`<div class="empty-state"><strong>${emptyTitle}</strong>${emptyCopy}</div>`}</div>`;
}

function indoorContent(b){const floors=run(()=>service.getFloors(b.id))||[];const rooms=run(()=>service.getPlaces(b.id))||[];if(!floors.length)return `<div class="floor-section"><div class="floor-head"><span>樓層與室內位置</span><span class="muted">0 樓層</span></div><div class="no-plan"><strong>室內資料尚未提供</strong><br>此建築目前沒有已核實並發布的樓層圖或房間標記，無法確認樓層與室內位置。</div></div>`;const chosen=floors.find(x=>x.id===(state.activeFloorId||''))||floors[0];state.activeFloorId=chosen.id;const floorRooms=rooms.filter(x=>x.floorId===chosen.id);return `<div class="floor-section"><div class="floor-head"><span>樓層與室內位置</span><span>${floors.length} 個樓層</span></div><select class="floor-select" data-floor-select>${floors.map(f=>`<option value="${esc(f.id)}" ${f.id===chosen.id?'selected':''}>${esc(f.displayName||f.floorCode)}</option>`).join('')}</select><div class="floor-visual">${chosen.planData?`<img src="${esc(chosen.planData)}" alt="${esc(chosen.displayName)}樓層圖">`:''}${floorRooms.map(r=>`<button class="room-pin" style="left:${Number(r.xNorm)*100}%;top:${Number(r.yNorm)*100}%" data-room="${esc(r.id)}" aria-label="${esc(r.displayName||r.roomCode)}">${esc(r.roomCode||r.displayName)}</button>`).join('')}${floorRooms.length?'':`<span class="plan-empty-label">尚無已發布地點標記</span>`}</div>${floorRooms.length?`<div class="room-list">${floorRooms.map(r=>`<button class="room-item" data-room="${esc(r.id)}">${icon('pin')}<span>${esc(r.displayName||r.roomCode)} <small>${esc(r.roomCode)}</small></span>${icon('chevron')}</button>`).join('')}</div>`:''}</div>`;}
function detailCard(b,feature){
  if(!b&&!feature)return '';
  const props=feature?.properties||{};const name=b?.officialName||props.name||'校園建物';
  const verified=b?.lastVerifiedAt?new Date(b.lastVerifiedAt).toLocaleDateString('zh-TW'):'';
  const report=b?`<button class="secondary-button" data-action="report" data-building="${esc(b.id)}">${icon('report')} 回報資料問題</button>`:'';
  return `<article class="detail-card"><div class="detail-cover"><span class="detail-kicker">${b?'已發布校園資料':'OPENSTREETMAP · MAP REFERENCE'}</span><button class="icon-button detail-close" data-action="close-detail" aria-label="關閉">${icon('close')}</button></div><div class="detail-content"><h2>${esc(name)}</h2><div class="detail-type">${esc(b?.buildingType||props.building||'校園建物輪廓')}</div><div class="detail-description">${esc(b?.shortDescription||'此名稱與建物輪廓來自 OpenStreetMap 社群圖資，尚未由校方核實。樓層、用途與室內位置以已發布的校園資料為準。')}</div>${b?`<div class="detail-info"><span>資料核實</span><span>${verified?`最後核實 ${esc(verified)}`:'已發布資料'} · ${esc(b.source||'')}</span></div>`:`<div class="detail-info"><span>圖資來源</span><span>OpenStreetMap ${esc(props.osm_id||'')} · ODbL 1.0</span></div>`}<div class="detail-actions">${report}<button class="secondary-button" data-action="focus-map">${icon('map')} 校區全景</button></div>${b?indoorContent(b):`<div class="floor-section"><div class="floor-head"><span>室內位置</span><span class="muted">未上架</span></div><div class="no-plan"><strong>室內資料尚未提供</strong><br>此建築沒有已核實並發布的樓層圖與房間標記。</div></div>`}</div></article>`;
}
function renderMap(){
  const b=selectedBuilding(),feature=selectedFeature();
  return `${renderHeader()}<main class="app-main ${state.mobileSection==='map'?'map-only':''}"><aside class="side-panel"><div class="side-heading"><span class="eyebrow">NCU · TAOYUAN</span><h1>校園裡，去哪裡？</h1><p>搜尋建築與室內地點，從 3D 校園圖找到方向。</p></div><div class="search-label">地點搜尋</div><div class="search-wrap">${icon('search')}<input data-search value="${esc(state.query)}" placeholder="圖書館、科學二館、101…" autocomplete="off"><button class="clear-search ${state.query?'':'hidden'}" data-action="clear-search" aria-label="清除搜尋">×</button></div><div class="quick-filters"><button class="filter-chip ${state.filter==='all'?'active':''}" data-filter="all">戶外建物</button><button class="filter-chip ${state.filter==='indoor'?'active':''}" data-filter="indoor">室內資料</button></div>${resultList()}<div class="side-footer"><button class="secondary-button wide" data-action="locate">${icon('locate')} 定位我的位置</button><button class="secondary-button wide" data-action="report" data-building="${esc(b?.id||'')}" ${b?'':'disabled'}>${icon('report')} 回報資料問題</button><p class="location-message" aria-live="polite">${esc(state.locationMessage||'定位只在你按下按鈕後啟動，不會儲存。')}</p></div></aside><section class="map-stage"><div id="campus-map" class="map-canvas-host" role="application" aria-label="中央大學互動校園地圖"></div><div class="map-topline"><div class="map-breadcrumb"><strong>中央大學</strong><span>桃園 · 中壢</span></div><div class="map-status"><i></i>${state.viewMode==='3d'?'3D 校園圖':'2D 平面圖'}</div></div><div class="map-controls"><button class="map-control" data-action="focus-map" title="校區全景">${icon('home')}</button><button class="map-control" data-action="zoom-in" title="放大">${icon('zoomIn')}</button><button class="map-control" data-action="zoom-out" title="縮小">${icon('zoomOut')}</button><button class="map-control" data-action="toggle-view" title="切換 2D／3D">${icon('layers')}</button><button class="map-control" data-action="locate" title="我的位置">${icon('locate')}</button></div>${b||feature?detailCard(b,feature):''}<div class="map-credit">© OpenStreetMap contributors · OpenFreeMap</div></section></main><nav class="mobile-nav"><button data-action="mobile-map" class="${state.mobileSection==='map'?'active':''}">${icon('map')}地圖</button><button data-action="mobile-list" class="${state.mobileSection!=='map'?'active':''}">${icon('list')}搜尋</button><button data-action="locate">${icon('locate')}定位</button><button data-action="report" data-building="${esc(b?.id||'')}" ${b?'':'disabled'}>${icon('report')}回報</button>${state.user.role==='admin'?`<button data-action="admin">${icon('shield')}管理</button>`:''}</nav>${renderModal()}`;
}

function renderModal(){if(!state.modal)return '';const m=state.modal;let body='',title='',subtitle='',submit='確認';
  if(m.type==='report'&&!buildings().length){
    title='回報資料問題';subtitle='回報會由管理員核實，不會直接修改正式資料。';body='<div class="empty-state"><strong>目前沒有可回報的建築</strong>新專案尚無已發布建築資料；管理員匯入並發布已核實資料後，才能送出回報。</div>';submit='暫無可送出的回報';
  }else if(m.type==='report'){
    title='回報資料問題';subtitle='你的回報會進入管理員審核佇列，不會公開或直接修改地圖資料。';const bs=buildings();const floors=m.buildingId?run(()=>service.getFloors(m.buildingId))||[]:[];const places=m.buildingId?run(()=>service.getPlaces(m.buildingId))||[]:[];
    body=`<form id="report-form"><div class="form-grid"><div class="field full"><label for="report-building">回報對象 <span aria-hidden="true">*</span></label><select name="buildingId" id="report-building" required><option value="">選擇建築</option>${bs.map(b=>`<option value="${esc(b.id)}" ${m.buildingId===b.id?'selected':''}>${esc(b.officialName)}</option>`).join('')}</select></div><div class="field"><label for="report-floor">樓層（選填）</label><select name="floorId" id="report-floor"><option value="">未指定</option>${floors.map(f=>`<option value="${esc(f.id)}">${esc(f.displayName||f.floorCode)}</option>`).join('')}</select></div><div class="field"><label for="report-place">地點（選填）</label><select name="placeId" id="report-place"><option value="">未指定</option>${places.map(p=>`<option value="${esc(p.id)}">${esc(p.displayName||p.roomCode)}</option>`).join('')}</select></div><div class="field full"><label for="report-category">錯誤類型 <span aria-hidden="true">*</span></label><select name="category" id="report-category" required><option value="">請選擇</option><option>建築位置有誤</option><option>建築資訊不正確</option><option>樓層或房間資訊有誤</option><option>缺少建築或地點</option><option>其他資料問題</option></select></div><div class="field full"><label for="report-message">問題說明 <span aria-hidden="true">*</span></label><textarea id="report-message" name="message" maxlength="500" required placeholder="請描述需要核實或修正的資料（最多 500 字）"></textarea><span class="counter" data-counter>0 / 500</span></div><div class="field full"><div class="hint-box">此表單只收文字。請勿輸入姓名、學號、電子郵件或其他個人資料；不提供附件上傳。</div></div></div></form>`;submit='送出回報';
  }else if(m.type==='building'){
    title=m.id?'編輯建築資料':'新增建築';subtitle='只發布來源與授權均已核實的正式資料。';const b=m.id?service.getAllBuildings().find(x=>x.id===m.id):{};body=`<form id="building-form"><input type="hidden" name="id" value="${esc(b?.id||'')}"><div class="form-grid"><div class="field full"><label>正式名稱 *</label><input name="officialName" required maxlength="80" value="${esc(b?.officialName||'')}" placeholder="建築名稱"></div><div class="field"><label>別名（逗號分隔）</label><input name="aliases" value="${esc((b?.aliases||[]).join('、'))}" placeholder="搜尋時可使用的別名"></div><div class="field"><label>建築類型</label><input name="buildingType" required value="${esc(b?.buildingType||'')}"></div><div class="field full"><label>簡短介紹</label><textarea name="shortDescription" maxlength="500" placeholder="僅填已核實內容">${esc(b?.shortDescription||'')}</textarea></div><div class="field full"><label>資料來源與授權 *</label><input name="source" required value="${esc(b?.source||'')}" placeholder="校方來源與圖資授權"></div><div class="field full"><label>校園 GeoJSON 圖徵 *</label><select name="geoJsonFeatureId" required><option value="">選擇圖面上的建物</option>${state.geoFeatures.map(f=>{const id=String(f.properties?.osm_id||f.id);return `<option value="${esc(id)}" ${b?.geoJsonFeatureId===id?'selected':''}>${esc(f.properties?.name||id)} · ${esc(id)}</option>`;}).join('')}</select><small>圖徵來源為 OpenStreetMap；請確認建物對應無誤後再發布。</small></div><label class="check-line field full"><input type="checkbox" name="published" ${b?.published?'checked':''}> 核實後發布供一般使用者查看</label></div></form>`;submit='儲存資料';
  }else if(m.type==='floor'){
    title=m.id?'編輯樓層資料':'新增樓層與樓層圖';subtitle='圖面須具有使用授權；房間座標依這個圖檔版本核實。';const floor=m.id?service.getFloorsAdmin().find(x=>x.id===m.id):{};const bs=service.getAllBuildings();body=`<form id="floor-form"><input type="hidden" name="id" value="${esc(floor?.id||'')}"><input type="hidden" name="existingPlanData" value="${esc(floor?.planData||'')}"><div class="form-grid"><div class="field full"><label>建築 *</label><select name="buildingId" required>${bs.map(b=>`<option value="${esc(b.id)}" ${floor?.buildingId===b.id?'selected':''}>${esc(b.officialName)}</option>`).join('')}</select></div><div class="field"><label>樓層代碼 *</label><input name="floorCode" required value="${esc(floor?.floorCode||'')}" placeholder="例如 1F / B1"></div><div class="field"><label>顯示名稱 *</label><input name="displayName" required value="${esc(floor?.displayName||'')}" placeholder="例如 一樓"></div><div class="field full"><label>樓層圖檔（PNG / JPG / WebP，限 550 KB）</label><input type="file" name="planFile" accept="image/png,image/jpeg,image/webp"><small>${floor?.planName?`目前圖檔：${esc(floor.planName)}`:'樓層圖會隨資料存入 Firestore；目前尚未啟用 Firebase Storage。'}</small></div><div class="field"><label>圖面寬度（px）</label><input type="number" name="planWidth" min="1" value="${esc(floor?.planWidth||1200)}"></div><div class="field"><label>圖面高度（px）</label><input type="number" name="planHeight" min="1" value="${esc(floor?.planHeight||800)}"></div><div class="field full"><label>圖資來源與授權 *</label><input name="source" required value="${esc(floor?.source||'')}" placeholder="提供單位、授權及版本"></div><label class="check-line field full"><input type="checkbox" name="published" ${floor?.published?'checked':''}> 完成核實後發布樓層與圖檔</label></div></form>`;submit='儲存樓層';
  }else if(m.type==='place'){
    title=m.id?'編輯房間／地點':'新增房間／地點';subtitle='座標需依已核實的樓層圖版本填寫，並以 0–1 正規化。';const p=m.id?service.getPlacesAdmin().find(x=>x.id===m.id):{};const bs=service.getAllBuildings();const allFloors=service.getFloorsAdmin();body=`<form id="place-form"><input type="hidden" name="id" value="${esc(p?.id||'')}"><div class="form-grid"><div class="field full"><label>建築與樓層 *</label><select name="floorId" required>${allFloors.map(f=>`<option value="${esc(f.id)}" ${p?.floorId===f.id?'selected':''}>${esc(bs.find(b=>b.id===f.buildingId)?.officialName||'')} · ${esc(f.displayName||f.floorCode)}</option>`).join('')}</select>${allFloors.length?'':'<small>先新增並發布樓層資料。</small>'}</div><div class="field"><label>房間編號</label><input name="roomCode" value="${esc(p?.roomCode||'')}" placeholder="例如 101"></div><div class="field"><label>地點名稱 *</label><input name="displayName" value="${esc(p?.displayName||'')}" placeholder="教室、辦公室或地點"></div><div class="field"><label>別名（逗號分隔）</label><input name="aliases" value="${esc((p?.aliases||[]).join('、'))}"></div><div class="field"><label>地點類型</label><input name="placeType" required value="${esc(p?.placeType||'')}" placeholder="教室／辦公室"></div><div class="field"><label>圖面 X 座標（0–1） *</label><input type="number" name="xNorm" min="0" max="1" step="0.001" required value="${esc(p?.xNorm??0.5)}"></div><div class="field"><label>圖面 Y 座標（0–1） *</label><input type="number" name="yNorm" min="0" max="1" step="0.001" required value="${esc(p?.yNorm??0.5)}"></div><div class="field full"><label>資料來源與授權 *</label><input name="source" required value="${esc(p?.source||'')}"></div><label class="check-line field full"><input type="checkbox" name="published" ${p?.published?'checked':''}> 核實後發布</label></div></form>`;submit='儲存地點';
  }else if(m.type==='review'){
    title=m.status==='accepted'?'接受並完成核實':'駁回此回報';subtitle='請記錄處理結果；此回報不會直接改動正式資料。';body=`<form id="review-form"><input type="hidden" name="id" value="${esc(m.id)}"><input type="hidden" name="status" value="${esc(m.status)}"><div class="field"><label>處理結果 *</label><textarea name="resolutionNote" maxlength="300" required placeholder="${m.status==='accepted'?'說明核實結果，及後續正式資料更新安排':'說明未採納原因'}"></textarea></div></form>`;submit=m.status==='accepted'?'記錄核實結果':'確認駁回';
  }
  return `<div class="modal-backdrop" data-action="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-header"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="modal-close" data-action="close-modal" aria-label="關閉">×</button></div>${body}<div class="modal-actions"><button class="secondary-button" data-action="close-modal">取消</button><button class="primary-button" data-action="modal-submit">${esc(submit)}</button></div></section></div>`;
}
function adminHeader(){return `${renderHeader()}<main class="admin-screen"><div class="admin-heading"><div><span class="eyebrow">ADMIN WORKSPACE · FIREBASE AUTH</span><h1>資料管理與審核</h1><p>管理權限由 adminUsers 白名單控制；資料庫規則會在伺服器端驗證每項操作。</p></div><button class="secondary-button" data-action="back-map">${icon('map')} 返回地圖</button></div><nav class="admin-tabs">${[['reports','回報審核'],['buildings','建築資料'],['indoor','樓層與地點'],['import','批次匯入'],['logs','更新紀錄']].map(([id,label])=>`<button class="admin-tab ${state.adminTab===id?'active':''}" data-admin-tab="${id}">${label}</button>`).join('')}</nav>${adminContent()}</main>${renderModal()}`;}
function renderAdmin(){if(state.user?.role!=='admin'){state.view='map';return renderMap();}return adminHeader();}
function adminContent(){const submissions=run(()=>service.getSubmissions(state.filter))||[],allSubmissions=run(()=>service.getSubmissions('all'))||[],bs=run(()=>service.getAllBuildings())||[],floors=run(()=>service.getFloorsAdmin())||[],places=run(()=>service.getPlacesAdmin())||[];
  if(state.adminTab==='reports')return `<div class="metric-row"><div class="metric"><div class="metric-label">待審核回報</div><div class="metric-value">${allSubmissions.filter(x=>x.status==='pending').length}</div><div class="metric-note">需要管理員核實</div></div><div class="metric"><div class="metric-label">建築資料</div><div class="metric-value">${bs.length}</div><div class="metric-note">${bs.filter(x=>x.published).length} 筆已發布</div></div><div class="metric"><div class="metric-label">室內地點資料</div><div class="metric-value">${floors.length+places.length}</div><div class="metric-note">${floors.length} 樓層 · ${places.length} 地點</div></div></div><section class="admin-card"><h2>資料問題回報</h2><p>回報僅管理員可讀取。每筆回報均須獨立核實，接受不會自動修改正式資料。</p><div class="admin-toolbar"><select class="admin-filter" data-report-filter><option value="pending" ${state.filter==='pending'?'selected':''}>待審核</option><option value="accepted" ${state.filter==='accepted'?'selected':''}>已接受</option><option value="rejected" ${state.filter==='rejected'?'selected':''}>已駁回</option><option value="all" ${state.filter==='all'?'selected':''}>全部狀態</option></select><span class="muted" style="font-size:10px">${submissions.length} 筆</span></div><div class="submission-list">${submissions.length?submissions.map(s=>`<article class="submission-card"><div><div class="submission-title">${esc(s.buildingName)} · ${esc(s.category)}</div><div class="submission-copy">${esc(s.message)}</div><div class="submission-meta">送出時間：${new Date(s.createdAt).toLocaleString('zh-TW')}　${s.floorId?`· 樓層 ${esc(floors.find(f=>f.id===s.floorId)?.displayName||'')}`:''}</div>${s.resolutionNote?`<div class="submission-meta">處理結果：${esc(s.resolutionNote)}</div>`:''}</div><span class="status-badge ${esc(s.status)}">${s.status==='pending'?'待審核':s.status==='accepted'?'已接受':'已駁回'}</span>${s.status==='pending'?`<div class="submission-actions"><button class="soft-button" data-action="review" data-id="${esc(s.id)}" data-status="accepted">${icon('check')} 已核實，接受回報</button><button class="danger-button" data-action="review" data-id="${esc(s.id)}" data-status="rejected">駁回回報</button></div>`:''}</article>`).join(''):`<div class="empty-state"><strong>目前沒有符合條件的回報</strong>使用者的文字回報會顯示在這裡。</div>`}</div></section>`;
  if(state.adminTab==='buildings')return `<section class="admin-card"><div class="admin-toolbar" style="margin-top:0"><div><h2>建築資料</h2><p>正式名稱、介紹、圖資來源與地圖位置。只有已核實資料才應發布。</p></div><button class="primary-button" data-action="new-building">${icon('plus')} 新增建築</button></div><div class="table-wrap"><table><thead><tr><th>建築</th><th>資料來源</th><th>狀態</th><th>操作</th></tr></thead><tbody>${bs.map(b=>`<tr><td><strong>${esc(b.officialName)}</strong><br><span class="muted">${esc(b.buildingType||'尚無類型')}</span></td><td>${esc(b.source||'未填來源')}</td><td><span class="status-badge ${b.published?'accepted':'pending'}">${b.published?'已發布':'未發布'}</span></td><td><div class="table-actions"><button data-action="edit-building" data-id="${esc(b.id)}">編輯</button><button class="publish" data-action="toggle-building" data-id="${esc(b.id)}" data-published="${!b.published}">${b.published?'撤下':'發布'}</button></div></td></tr>`).join('')}</tbody></table></div></section>`;
  if(state.adminTab==='indoor')return `<div class="admin-split"><section class="admin-card"><div class="admin-toolbar" style="margin-top:0"><div><h2>樓層與樓層圖</h2><p>記錄授權來源及版本；未發布圖資不會出現在一般搜尋。</p></div><button class="primary-button" data-action="new-floor" ${!bs.length?'disabled':''}>${icon('plus')} 新增樓層</button></div>${floors.length?`<div class="table-wrap"><table><thead><tr><th>建築／樓層</th><th>圖檔</th><th>狀態</th><th>操作</th></tr></thead><tbody>${floors.map(f=>`<tr><td>${esc(bs.find(b=>b.id===f.buildingId)?.officialName||'')}<br><strong>${esc(f.displayName||f.floorCode)}</strong></td><td>${esc(f.planName||'尚未上傳')}</td><td>${f.published?'已發布':'未發布'}</td><td><div class="table-actions"><button data-action="edit-floor" data-id="${esc(f.id)}">編輯</button><button class="publish" data-action="toggle-floor" data-id="${esc(f.id)}" data-published="${!f.published}">${f.published?'撤下':'發布'}</button></div></td></tr>`).join('')}</tbody></table></div>`:`<div class="empty-state"><strong>尚無樓層圖資</strong>取得並核實授權圖資後，再新增樓層。</div>`}</section><section class="admin-card"><div class="admin-toolbar" style="margin-top:0"><div><h2>房間與地點</h2><p>以樓層圖為基準記錄正規化座標。</p></div><button class="primary-button" data-action="new-place" ${!floors.length?'disabled':''}>${icon('plus')} 新增地點</button></div>${places.length?`<div class="table-wrap"><table><thead><tr><th>地點</th><th>樓層</th><th>狀態</th><th>操作</th></tr></thead><tbody>${places.map(p=>{const f=floors.find(x=>x.id===p.floorId);return `<tr><td>${esc(p.displayName)}<br><span class="muted">${esc(p.roomCode)}</span></td><td>${esc(f?.displayName||'')}</td><td>${p.published?'已發布':'未發布'}</td><td><div class="table-actions"><button data-action="edit-place" data-id="${esc(p.id)}">編輯</button><button class="publish" data-action="toggle-place" data-id="${esc(p.id)}" data-published="${!p.published}">${p.published?'撤下':'發布'}</button></div></td></tr>`;}).join('')}</tbody></table></div>`:`<div class="empty-state"><strong>尚無室內地點資料</strong>先建立有授權來源的樓層與圖面，再標記房間位置。</div>`}</section></div>`;
  if(state.adminTab==='import')return `<div class="admin-grid"><section class="admin-card"><h2>批次匯入 JSON</h2><p>僅接受管理員輸入。資料會逐列驗證，不會以匯入內容覆蓋其他欄位。預設不發布；正式上架前仍須逐筆核實。</p><div class="field" style="margin-top:15px"><label>貼上 JSON 資料</label><textarea class="json-box" data-import-json placeholder='{"buildings":[{"id":"...","officialName":"...","source":"...","published":false}],"floors":[],"places":[]}'></textarea></div><div class="admin-toolbar"><label class="secondary-button">${icon('upload')} 選擇 JSON 檔<input type="file" data-import-file accept="application/json,.json" hidden></label><button class="primary-button" data-action="import-json">驗證並匯入</button></div><div class="hint-box">欄位：<code>buildings[]</code> 建築；<code>floors[]</code> 樓層；<code>places[]</code> 房間。每筆需提供資料來源，樓層及地點亦需引用有效 ID。</div></section><aside class="admin-card"><h2>匯入原則</h2><p>發布前須確認資料來源與授權、圖檔版本、房間座標。匯入不繞過欄位驗證或 Firebase 管理員權限。</p><div class="hint-box" style="margin-top:15px">${bs.length} 筆建築<br>${floors.length} 筆樓層<br>${places.length} 筆地點</div></aside></div>`;
  const logs=run(()=>service.getLogs())||[];return `<section class="admin-card"><div class="admin-toolbar" style="margin-top:0"><div><h2>資料更新紀錄</h2><p>管理員操作時間、資料類型及處理摘要。</p></div><span class="muted" style="font-size:10px">${logs.length} 筆紀錄</span></div>${logs.length?`<div class="log-list">${logs.map(l=>`<div class="log-row"><time>${new Date(l.timestamp).toLocaleString('zh-TW')}</time><span>${esc(l.entityType)} · ${esc(l.action)}</span><span>${esc(l.summary)}</span></div>`).join('')}</div>`:`<div class="empty-state"><strong>目前沒有更新紀錄</strong>建築、樓層、地點及回報處理操作會記錄於此。</div>`}</section>`;
}
function rerenderSearchFrom(input){
 const start=input.selectionStart??input.value.length,end=input.selectionEnd??start,direction=input.selectionDirection||'none';
 const selector=input.closest('.top-search')?'.top-search [data-search]':'.side-panel [data-search]';
 render();
 const next=root.querySelector(selector)||root.querySelector('[data-search]');
 if(next){next.focus({preventScroll:true});next.setSelectionRange(start,end,direction);}
}
function bind(){
 root.querySelectorAll('[data-action]').forEach(el=>el.addEventListener('click',async e=>{e.preventDefault();const action=el.dataset.action;if(action==='modal-backdrop'&&e.target!==el)return;await handleAction(action,el);}));
 root.querySelectorAll('[data-result-building]').forEach(el=>el.addEventListener('click',()=>{
   const featureId=el.dataset.resultFeature,buildingId=el.dataset.resultBuilding;
   state.selectedPlaceId=el.dataset.place||null;
   if(featureId)moveToFeature(featureId);
   else if(buildingId){state.selectedBuildingId=buildingId;const record=buildings().find(b=>b.id===buildingId);if(record?.geoJsonFeatureId)moveToFeature(record.geoJsonFeatureId);else notify('此建築尚未連結校園 GeoJSON 圖形。','error');}
   state.mobileSection='list';render();
 }));
 root.querySelectorAll('[data-search]').forEach(input=>{
   input.setAttribute('lang','zh-Hant');
   input.addEventListener('compositionstart',()=>{searchCompositionActive=true;searchCompositionPending=false;});
   input.addEventListener('compositionend',()=>{
     searchCompositionActive=false;searchCompositionPending=true;state.query=input.value;
     requestAnimationFrame(()=>{if(!searchCompositionPending)return;searchCompositionPending=false;state.query=input.value;if(input.isConnected)rerenderSearchFrom(input);});
   });
   input.addEventListener('input',event=>{
     state.query=input.value;
     if(searchCompositionActive||event.isComposing||searchCompositionPending)return;
     rerenderSearchFrom(input);
   });
 });
 root.querySelectorAll('[data-filter]').forEach(el=>el.addEventListener('click',()=>{state.filter=el.dataset.filter;render();}));
 root.querySelectorAll('[data-admin-tab]').forEach(el=>el.addEventListener('click',()=>{state.adminTab=el.dataset.adminTab;render();}));
 const reportBuilding=root.querySelector('#report-building');if(reportBuilding)reportBuilding.addEventListener('change',()=>{state.modal.buildingId=reportBuilding.value;render();});
 const message=root.querySelector('#report-message');if(message)message.addEventListener('input',()=>{root.querySelector('[data-counter]').textContent=`${message.value.length} / 500`;});
 const reportFilter=root.querySelector('[data-report-filter]');if(reportFilter)reportFilter.addEventListener('change',()=>{state.filter=reportFilter.value;render();});
 const floorSelect=root.querySelector('[data-floor-select]');if(floorSelect)floorSelect.addEventListener('change',()=>{state.activeFloorId=floorSelect.value;render();});
 const fileInput=root.querySelector('[data-import-file]');if(fileInput)fileInput.addEventListener('change',async()=>{const file=fileInput.files?.[0];if(!file)return;try{root.querySelector('[data-import-json]').value=await file.text();notify(`已載入 ${file.name}，請檢查內容後匯入。`);}catch{notify('無法讀取 JSON 檔案。','error');}});
 const modalSubmit=root.querySelector('[data-action="modal-submit"]');if(modalSubmit)modalSubmit.addEventListener('click',async()=>submitModal());
}

async function handleAction(action,el){switch(action){
 case'login':{const ok=await runAsync(()=>service.signIn());if(ok){state.view='map';render();notify('Google 登入成功。');}break;}
 case'account-menu':if(confirm('要結束目前的登入嗎？')){await runAsync(()=>service.signOut());state.view='map';state.modal=null;render();}break;
 case'admin':state.view='admin';state.adminTab='reports';state.filter='pending';render();break;
 case'turn-screw':{
   if(state.screwDetached||state.screwFalling)break;
   state.screwTurns++;
   const screw=root.querySelector('.decorative-screw');
   if(state.screwTurns<3){
     screw?.style.setProperty('--screw-turn',`${state.screwTurns*120}deg`);
     screw?.setAttribute('aria-label',`旋轉裝飾螺絲，已轉 ${state.screwTurns} 次；再轉 ${3-state.screwTurns} 次會脫落`);
     break;
   }
   state.screwFalling=true;
   screw?.style.setProperty('--screw-turn',`${state.screwTurns*120}deg`);
   screw?.classList.add('is-falling');
   screw?.setAttribute('aria-label','裝飾螺絲正在脫落');
   root.querySelector('.side-panel')?.classList.add('screw-shaking');
   window.setTimeout(()=>{
     state.screwFalling=false;state.screwDetached=true;
     render();
   },720);
   break;
 }
 case'back-map':case'mobile-map':state.view='map';state.mobileSection='map';render();break;
 case'mobile-list':state.mobileSection='list';render();break;
 case'clear-search':state.query='';render();break;
 case'close-detail':if(campusMap&&state.selectedFeatureId&&campusMap.getSource('campus-buildings'))campusMap.setFeatureState({source:'campus-buildings',id:state.selectedFeatureId},{selected:false});state.selectedBuildingId=null;state.selectedFeatureId=null;state.selectedPlaceId=null;syncSelectedBuildingHighlight();render();break;
 case'focus-map':state.query='';state.filter='all';if(campusMap&&state.selectedFeatureId&&campusMap.getSource('campus-buildings'))campusMap.setFeatureState({source:'campus-buildings',id:state.selectedFeatureId},{selected:false});state.selectedBuildingId=null;state.selectedFeatureId=null;state.selectedPlaceId=null;state.mobileSection='map';syncSelectedBuildingHighlight();campusMap?.easeTo({center:CAMPUS_CENTER,zoom:campusOverviewZoom(),pitch:state.viewMode==='3d'?70:0,bearing:-22,duration:850});render();break;
 case'locate':locate();break;
 case'report':if(!el.dataset.building&&!state.selectedBuildingId){notify('請先選擇已核實並發布的建築，再回報資料問題。','error');break;}state.modal={type:'report',buildingId:el.dataset.building||state.selectedBuildingId||''};render();break;
 case'close-modal':state.modal=null;render();break;
 case'new-building':state.modal={type:'building'};render();break;case'edit-building':state.modal={type:'building',id:el.dataset.id};render();break;
 case'toggle-building':if(confirm(`${el.dataset.published==='true'?'確認發布':'確認撤下'}這筆建築資料？`)){await runAsync(()=>service.setBuildingPublished(el.dataset.id,el.dataset.published==='true'));render();}break;
 case'new-floor':state.modal={type:'floor'};render();break;case'edit-floor':state.modal={type:'floor',id:el.dataset.id};render();break;
 case'toggle-floor':if(confirm(`${el.dataset.published==='true'?'確認發布':'確認撤下'}此樓層？`)){await runAsync(()=>service.setPublished('floor',el.dataset.id,el.dataset.published==='true'));render();}break;
 case'new-place':state.modal={type:'place'};render();break;case'edit-place':state.modal={type:'place',id:el.dataset.id};render();break;
 case'toggle-place':if(confirm(`${el.dataset.published==='true'?'確認發布':'確認撤下'}此地點？`)){await runAsync(()=>service.setPublished('place',el.dataset.id,el.dataset.published==='true'));render();}break;
 case'review':state.modal={type:'review',id:el.dataset.id,status:el.dataset.status};render();break;
 case'import-json':await importJson();break;
 case'zoom-in':campusMap?.zoomTo(campusMap.getZoom()+1,{duration:250});break;
 case'zoom-out':campusMap?.zoomTo(campusMap.getZoom()-1,{duration:250});break;
 case'toggle-view':state.viewMode=state.viewMode==='3d'?'2d':'3d';campusMap?.easeTo({pitch:state.viewMode==='3d'?70:0,duration:450});break;
}}

function locate(){
 if(!navigator.geolocation){state.locationMessage='此瀏覽器不支援定位功能；仍可使用搜尋。';notify(state.locationMessage,'error');render();return;}
 state.locationMessage='正在取得位置…';render();
 navigator.geolocation.getCurrentPosition(pos=>{
   state.gps={lat:pos.coords.latitude,lon:pos.coords.longitude};
   const node=document.createElement('div');node.className='gps-dot';node.setAttribute('aria-label','目前位置');
   if(gpsMarker)gpsMarker.remove();gpsMarker=new maplibregl.Marker({element:node,anchor:'center'}).setLngLat([state.gps.lon,state.gps.lat]).addTo(campusMap);
   campusMap?.flyTo({center:[state.gps.lon,state.gps.lat],zoom:17,pitch:state.viewMode==='3d'?65:0,duration:900});
   state.locationMessage='已在地圖標出目前位置。座標只保存在此頁面記憶體，不會寫入資料庫。';notify('已標出目前位置。');render();
 },error=>{
   const messages={1:'定位權限遭拒；你仍可使用搜尋。',2:'目前無法取得位置；你仍可使用搜尋。',3:'定位逾時；你仍可使用搜尋。'};
   state.locationMessage=messages[error.code]||'定位失敗；你仍可使用搜尋。';notify(state.locationMessage,'error');render();
 },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
}

function formObject(form){const fd=new FormData(form),out={};for(const [k,v] of fd.entries())if(k!=='planFile'&&k!=='existingPlanData')out[k]=v;for(const el of form.querySelectorAll('input[type=checkbox]'))out[el.name]=el.checked;return out;}
async function submitModal(){const modal=state.modal;if(!modal)return;
  if(modal.type==='report'){const f=root.querySelector('#report-form');if(!f.reportValidity())return;const data=formObject(f);const result=await runAsync(()=>service.createSubmission(data));if(result){state.modal=null;notify('回報已送出，將由管理員核實。');render();}return;}
  if(modal.type==='building'){const f=root.querySelector('#building-form');if(!f.reportValidity())return;const out=formObject(f);const result=await runAsync(()=>service.saveBuilding(out));if(result){state.modal=null;state.adminTab='buildings';notify('建築資料已儲存。');render();}return;}
  if(modal.type==='floor'){const f=root.querySelector('#floor-form');if(!f.reportValidity())return;const out=formObject(f);out.planData=f.elements.existingPlanData.value||'';const file=f.elements.planFile.files?.[0];if(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type)){notify('樓層圖僅接受 PNG、JPG 或 WebP。','error');return;}if(file.size>550*1024){notify('目前以 Firestore 儲存樓層圖，檔案需小於 550 KB；啟用 Storage 後可支援較大圖檔。','error');return;}try{out.planData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});out.planName=file.name;}catch{notify('無法讀取樓層圖檔。','error');return;}}const result=await runAsync(()=>service.saveFloor(out));if(result){state.modal=null;state.adminTab='indoor';notify('樓層資料已儲存。');render();}return;}
  if(modal.type==='place'){const f=root.querySelector('#place-form');if(!f.reportValidity())return;const result=await runAsync(()=>service.savePlace(formObject(f)));if(result){state.modal=null;state.adminTab='indoor';notify('地點資料已儲存。');render();}return;}
  if(modal.type==='review'){const f=root.querySelector('#review-form');if(!f.reportValidity())return;const out=formObject(f);const result=await runAsync(()=>service.reviewSubmission(out.id,out.status,out.resolutionNote));if(result){state.modal=null;notify(out.status==='accepted'?'已記錄接受結果。':'已記錄駁回結果。');render();}return;}
}
async function importJson(){const textarea=root.querySelector('[data-import-json]');let payload;try{payload=JSON.parse(textarea.value);}catch{notify('JSON 格式錯誤，請檢查括號與逗號。','error');return;}const stats=await runAsync(()=>service.importBatch(payload));if(!stats)return;const ok=stats.buildings+stats.floors+stats.places;notify(`匯入完成：${ok} 筆；錯誤 ${stats.errors.length} 筆。`,stats.errors.length?'error':'');if(stats.errors.length)alert(`下列資料未匯入：\n${stats.errors.slice(0,12).join('\n')}${stats.errors.length>12?'\n…':''}`);render();}

service.init(render);
render();
