import {describe,it,expect} from 'vitest';
import {getHomeVisualState, shouldExitSplash, SPLASH_MINIMUM_MS, SPLASH_MAX_WAIT_MS, claimSplashAutoRetry, clearSplashAutoRetry, SPLASH_AUTO_RETRY_DELAY_MS} from '../lib/homeReadiness.js';
const image=(props={},box={top:0,left:0,right:200,bottom:100,width:200,height:100})=>({complete:true,naturalWidth:800,getBoundingClientRect:()=>box,...props});
const documentWith=(images=[],city='tepic',fonts={status:'loaded',check:()=>true})=>({fonts,querySelectorAll:()=>[{getAttribute:()=>city,querySelectorAll:()=>images}],querySelector:()=>null});
const viewport={width:390,height:844};
describe('home reveal readiness',()=>{
 it('waits for the current city rather than revealing a previous city',()=>{expect(getHomeVisualState(documentWith([],'madrid'),'tepic',viewport)).toBe('loading');});
 it('waits for visible images to finish loading',()=>{expect(getHomeVisualState(documentWith([image({complete:false})]),'tepic',viewport)).toBe('loading');});
 it('does not wait for lazy images below the first screen',()=>{const below=image({complete:false},{top:1000,bottom:1100,left:0,right:200,width:200,height:100});expect(getHomeVisualState(documentWith([image(),below]),'tepic',viewport)).toBe('ready');});
 it('does not wait for images outside a horizontal carousel viewport',()=>{const outside=image({complete:false},{top:10,bottom:100,left:800,right:1000,width:200,height:90});expect(getHomeVisualState(documentWith([image(),outside]),'tepic',viewport)).toBe('ready');});
 it('does not wait for hidden carousel slides',()=>{expect(getHomeVisualState(documentWith([image({complete:false,closest:()=>({})})]),'tepic',viewport)).toBe('ready');});
 it('does not wait for fonts: the home never loads Geist, so a missing typeface must not hold the splash',()=>{expect(getHomeVisualState(documentWith([],'tepic',{status:'loading',check:()=>false}),'tepic',viewport)).toBe('ready');});
 it('does not wait for fonts even while they are still loading',()=>{expect(getHomeVisualState(documentWith([],'tepic',{status:'loading',check:()=>true}),'tepic',viewport)).toBe('ready');});
 it('reports an image failure instead of treating a broken image as ready',()=>{expect(getHomeVisualState(documentWith([image({naturalWidth:0})]),'tepic',viewport)).toBe('error');});
 it('reveals a loaded empty city without requiring nonexistent cards',()=>{expect(getHomeVisualState(documentWith([]),'tepic',viewport)).toBe('ready');});
});

import {vi} from 'vitest';
import {useDataStore} from '../store/useDataStore.js';
import {sb} from '../lib/supabase.js';
describe('home data readiness',()=>{
 it('la rueda monta con eventos aunque experiences siga pendiente (H3, 10 dic 2026)',async()=>{
  const storage={getItem:key=>key==='cg_city_slug'?'tepic':null,setItem:vi.fn()};
  vi.stubGlobal('localStorage',storage);
  let finishExperiences;
  const experiences=new Promise(resolve=>{finishExperiences=resolve;});
  const request=vi.spyOn(sb,'get').mockImplementation(async table=>table==='cities'?[{slug:'tepic',name:'Tepic',state:''}]:table==='experiences'?experiences:[]);
  const rpc=vi.spyOn(sb,'rpc').mockResolvedValue([]);
  try{
   await useDataStore.getState().loadData('tepic');
   expect(useDataStore.getState().homeCoreCity).toBe('tepic');
   expect(useDataStore.getState().initialBizCount).toBe(0);
   // H3 (rapidez gama baja): la rueda ya no espera a experiences;
   // secondary se fija con los eventos aunque experiences siga pendiente.
   await vi.waitFor(()=>expect(useDataStore.getState().homeSecondaryCity).toBe('tepic'));
   expect(useDataStore.getState().experiences).toHaveLength(0);
   finishExperiences([]);
   await vi.waitFor(()=>expect(useDataStore.getState().homeSecondaryCity).toBe('tepic'));
   expect(useDataStore.getState().homeSecondaryError).toBe(false);
  }finally{request.mockRestore();rpc.mockRestore();vi.unstubAllGlobals();}
 });
});

describe('city arrival splash exit cap',()=>{
 it('keeps the 600 ms minimum and the 3 s cap',()=>{expect(SPLASH_MINIMUM_MS).toBe(600);expect(SPLASH_MAX_WAIT_MS).toBe(3000);});
 it('exits once the first screen is ready',()=>{expect(shouldExitSplash({ready:true,error:false,visual:'ready',elapsedMs:600})).toBe(true);});
 it('does not exit before the minimum, even with everything ready',()=>{expect(shouldExitSplash({ready:true,error:false,visual:'ready',elapsedMs:599})).toBe(false);});
 it('exits at the cap when images are still loading',()=>{expect(shouldExitSplash({ready:true,error:false,visual:'loading',elapsedMs:3000})).toBe(true);});
 it('does not exit before the cap while images are still loading',()=>{expect(shouldExitSplash({ready:true,error:false,visual:'loading',elapsedMs:1000})).toBe(false);});
 it('exits at the cap when an image is broken instead of blocking',()=>{expect(shouldExitSplash({ready:true,error:false,visual:'error',elapsedMs:3000})).toBe(true);});
 it('waits for the cap when an image is broken instead of exiting early',()=>{expect(shouldExitSplash({ready:true,error:false,visual:'error',elapsedMs:1000})).toBe(false);});
 it('never exits while the city data is not ready, even past the cap',()=>{expect(shouldExitSplash({ready:false,error:false,visual:'loading',elapsedMs:30000})).toBe(false);});
 it('exits at the cap on a data error instead of blocking forever',()=>{expect(shouldExitSplash({ready:true,error:true,visual:'ready',elapsedMs:30000})).toBe(true);});
 it('exits at the cap on a data error even when images are still loading',()=>{expect(shouldExitSplash({ready:true,error:true,visual:'loading',elapsedMs:3000})).toBe(true);});
 it('does not exit before the cap on a data error',()=>{expect(shouldExitSplash({ready:true,error:true,visual:'ready',elapsedMs:1000})).toBe(false);});
 it('never exits on a data error while the city data is not ready, even past the cap',()=>{expect(shouldExitSplash({ready:false,error:true,visual:'ready',elapsedMs:30000})).toBe(false);});
});

describe('splash auto retry',()=>{
 const storage=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
 it('claims the auto retry only once per error episode',()=>{
  const s=storage(); vi.stubGlobal('sessionStorage',s);
  try{
   expect(claimSplashAutoRetry()).toBe(true);
   expect(claimSplashAutoRetry()).toBe(false);
  } finally { vi.unstubAllGlobals(); }
 });
 it('allows a new claim after the load succeeds and clears',()=>{
  const s=storage(); vi.stubGlobal('sessionStorage',s);
  try{
   expect(claimSplashAutoRetry()).toBe(true);
   clearSplashAutoRetry();
   expect(claimSplashAutoRetry()).toBe(true);
  } finally { vi.unstubAllGlobals(); }
 });
 it('does not claim when session storage is unavailable',()=>{
  vi.stubGlobal('sessionStorage',undefined);
  try{ expect(claimSplashAutoRetry()).toBe(false); } finally { vi.unstubAllGlobals(); }
 });
 it('waits 1.5 s so the error message can be read before retrying',()=>{
  expect(SPLASH_AUTO_RETRY_DELAY_MS).toBe(1500);
 });
});
