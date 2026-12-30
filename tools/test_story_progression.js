// VM integration regression. Extra interfaces exist only inside this test process.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const nl=String.fromCharCode(10);
let harness=fs.readFileSync(path.join(__dirname,'smoke_story.js'),'utf8').split('// 1) 加载与标题')[0];
const probe='window.__progressTest = { lock: storyStationLock, rows: storyPanelRows, choose: storyPanelChoose, panel: openPanel, update: updateStory, advance: storyAdvance, save: storySaveData, resume: storyContinue, damage: damageBoss, wake: bossWake, cast: startBossAttack, mobs: MOB_DEFS, bosses: BOSS_DEFS, skills: BOSS_SKILLS, mobHit: mobHit, mobUpdate: updateMobs, image: IMG, treasure: storyTreasureCoins, player: updatePlayer, skill: activateSkill, mute: syncMuteBus, chest: storyChest, settings: saveState, mobFrame: storyMobFrame, bossUpdate: updateBoss }; ';
harness=harness.replace('vm.runInContext(code, sandbox,',"vm.runInContext(f === 'adventure.js' ? code.replace('try { window.__story = storyDebug; }', "+JSON.stringify(probe)+" + 'try { window.__story = storyDebug; }') : code, sandbox,");
async function runProgression(){
 await new Promise(resolve=>setTimeout(resolve,0));pump(2);
 const t=windowObj.__progressTest,g=windowObj.__adv.G,sd=windowObj.__STORY__;
 assert(t);const tick=t.update;t.update=function(dt){if(g.hitstop>0)tick(g.hitstop+0.001);tick(dt);};api().state.ui='world';api().village();g.debug.invincible=true;
 const state=()=>api().state;
 const close=()=>{for(let i=0;state().dlg&&i<100;i++)t.advance();assert(!state().dlg);state().panel=null;};
 function use(sid){
  state().panel=null;assert(!state().dlg,'dialogue pending');
  const it=g.interactables.find(q=>q.sid===sid);assert(it,'missing '+sid);
  g.player.x=it.x;g.player.y=it.y;g.player.vx=0;g.player.vy=0;g.player.invuln=100;
  assert.strictEqual(api().target(),it.kind+':'+sid,'target '+sid);
  g.just={interact:true};t.update(0.016);return it;
 }
 const allIds=new Set(),order=sd.stations.map(s=>s.id),report=[];
 for(const meta of sd.stations){
  const d=sd[meta.id];assert(d&&d.boss&&d.platforms&&d.pocket&&d.mech);
  for(const it of d.objects.concat(d.pocket.objects))if(it.sid){assert(!allIds.has(it.sid),'unique '+it.sid);allIds.add(it.sid);}
  assert.strictEqual(d.objects.filter(o=>o.kind==='chest').length,3);
  assert.strictEqual(d.pocket.objects.filter(o=>o.kind==='chest').length,1);
  assert(d.mobs.length>=9);assert(d.mobs.some(m=>m.elite));
  for(const m of d.mobs)assert(t.mobs[m.kind],m.kind);
 }
 assert.strictEqual(t.lock('map2'),'');assert(t.lock('w2').includes('3'));assert(t.lock('w5').includes('6'));
 api().enter('w5');assert.strictEqual(api().scene(),'village','locked entry stays put');
 use('beacon');assert(api().dlg.includes('0 / 8'));close();
 // Continue a legacy save containing two seals, even when its flag map is absent.
 storage.coast_adv_v1='preserve-legacy-sentinel';
 storage.coast_story_v1=JSON.stringify({v:1,hero:'chixiao',scene:'village',seals:['w1','map1'],coins:71});
 t.resume();assert.strictEqual(api().coins(),71);assert(state().flags.seal_w1);assert.strictEqual(t.lock('map2'),'');
 api().enter('map2');assert.strictEqual(api().scene(),'map2');assert.strictEqual(state().toast,null);assert.strictEqual(state().prompt,null);assert.strictEqual(g.boss.id,'void');
 // Fresh route, all eight stations through actual mechanisms / boss damage / exits.
 storage.coast_story_v1=JSON.stringify({v:1,hero:'chixiao',scene:'village'});t.resume();g.debug.invincible=true;
 for(const id of order){
  assert.strictEqual(t.lock(id),'',id+' unlocked');api().enter(id);assert.strictEqual(api().scene(),id);g.debug.invincible=true;
  const d=sd[id];assert(g.boss.x<(d.bossX||2900)-200,'tower inside viewport '+id);state().equipped=[];
  use(id+'_terminal');assert.strictEqual(api().panel,'terminal');t.choose(3);close();assert.strictEqual(state().quests[d.terminal.questId],'active');
  const lore=d.objects.filter(o=>o.kind==='lore').slice(0,2);
  for(const it of lore){const before=api().coins();use(it.sid);assert(api().dlg===sd.lore[it.sid][0]);close();assert.strictEqual(api().coins(),before+5);use(it.sid);close();assert.strictEqual(api().coins(),before+5);}
  const moving=g.mobs.map(m=>m.x),timer={t:10,fn:()=>{throw Error('paused timer fired');},tag:'test'};g.timers.push(timer);
  use(d.mech.nodes[0]);t.update(0.5);assert.strictEqual(timer.t,10);assert.deepStrictEqual(g.mobs.map(m=>m.x),moving);close();
  for(const sid of d.mech.nodes.slice(1)){use(sid);close();}
  assert(state().flags['mechDone_'+id]);assert(state().flags['pocketOpen_'+id]);
  use(id+'_terminal');const beforeQuest=api().coins();t.choose(3);close();assert.strictEqual(api().coins(),beforeQuest+40);use(id+'_terminal');t.choose(3);close();assert.strictEqual(api().coins(),beforeQuest+40);
  for(const it of d.objects.filter(o=>o.kind==='chest')){state().equipped=[];const b=api().coins();use(it.sid);close();assert.strictEqual(api().coins(),b+sd.chests[it.sid].coins);t.chest(g.interactables.find(q=>q.sid===it.sid));close();assert.strictEqual(api().coins(),b+sd.chests[it.sid].coins);}
  use(id+'_pocket');assert.strictEqual(api().scene(),'pocket');t.save();t.resume();assert.strictEqual(api().scene(),'pocket');assert.strictEqual(state().stationId,id);assert(state().toast.includes(d.pocket.name));const pk=d.pocket.objects.find(o=>o.kind==='chest');state().equipped=[];use(pk.sid);close();assert(state().relics.includes(sd.chests[pk.sid].relic));
  const pm=d.pocket.objects.find(o=>o.kind==='micro');if(pm){const b=api().coins();use(pm.sid);assert(api().dlg);close();assert.strictEqual(api().coins(),b);}
  const leave=d.pocket.objects.find(o=>o.kind==='exit');use(leave.sid);assert.strictEqual(api().scene(),id);
  // Camp checkpoint + death retains quest/chests/currency and resumes at camp.
  use(id+'_camp');close();const savedCoins=api().coins(),savedChests=JSON.stringify(state().chests);api().kill();g.just={};t.update(0.016);t.update(1.2);assert.strictEqual(g.player.hp,g.player.maxHp);assert.strictEqual(g.player.x,d.campX===1250?1250:d.objects.find(o=>o.kind==='campfire').x);assert.strictEqual(api().coins(),savedCoins);assert.strictEqual(JSON.stringify(state().chests),savedChests);
  api().clearMobs();g.timers=[];g.player.x=d.bossAw||1800;t.wake();g.cine=null;g.boss.shield=false;const beforeSeal=api().coins();assert(t.damage(9999,true));g.just={};t.update(1.6);assert(state().dlg);close();assert(state().seals.includes(id));assert.strictEqual(api().coins(),beforeSeal+30);api().seal(id);assert.strictEqual(api().coins(),beforeSeal+30);
  if(['w1','map1','map2'].includes(id)){
    const sid=id+'_guardian';use(sid);close();assert.strictEqual(state().guardian,id);const retrySeals=JSON.stringify(state().seals),retryCoins=api().coins();g.cine=null;api().kill();g.just={};t.update(0.016);t.update(1.2);assert.strictEqual(state().guardian,null);assert.strictEqual(JSON.stringify(state().seals),retrySeals);assert.strictEqual(api().coins(),retryCoins);assert(!state().flags['guardian_'+id]);assert.strictEqual(g.boss,null);use(sid);close();assert.strictEqual(state().guardian,id);const guard=g.boss;assert(guard.def.guardian);g.cine=null;g.player.invuln=100;
    for(const key of guard.def.attacks){
      guard.state='idle';guard.t=1;t.cast(key);const sk=t.skills[key];assert.strictEqual(sk.poses.length>=3,true);g.just={};t.bossUpdate(0.71);assert(g.haz.length+g.waves.length+g.orbs.length+g.timers.length>0,'skill '+key);t.bossUpdate(sk.cast+0.01);assert.strictEqual(guard.state,'recover');if(sk.weak)assert.strictEqual(guard.recoverDur,guard.def.guardian.weakTime);g.haz=[];g.waves=[];g.orbs=[];g.timers=[];
    }
    const b=api().coins(),n=state().seals.length;guard.shield=false;t.damage(9999,true);g.just={};t.update(1.6);close();assert.strictEqual(api().coins(),b+20);assert.strictEqual(state().seals.length,n);assert(state().records.includes('guard_'+id));use(sid);close();assert.strictEqual(api().coins(),b+20);
  }
  const exit=d.objects.find(o=>o.kind==='exit');use(exit.sid);assert.strictEqual(api().scene(),'village');assert.strictEqual(api().panel,'lamps');
  if(state().seals.length===3)assert.strictEqual(t.lock('w2'),'');if(state().seals.length===6)assert.strictEqual(t.lock('w5'),'');
  report.push({id,seals:state().seals.length,mobs:d.mobs.length,quest:state().quests[d.terminal.questId],guardian:!!state().flags['guardian_'+id]});close();
 }
 assert.strictEqual(state().seals.length,8);use('beacon');assert(state().finaleActive);close();assert.strictEqual(state().flags.finale,1);assert.strictEqual(api().scene(),'village');t.resume();assert.strictEqual(state().flags.finale,1);const b=api().coins();use('beacon');close();assert.strictEqual(api().coins(),b);
 // All charm rows including back remain selectable after first nine records.
 state().charms=Object.keys(sd.charms);t.panel('charms');state().panel.sel=state().panel.rows.length-1;windowObj.__adv.render();t.choose(state().panel.sel);assert.strictEqual(api().panel,'pause');close();
 // Sheet animation uses the supplied durations and never adds raw PNG pose files to the bundle.
 const keys=windowObj.__adv.assetKeys();for(const d of sd.enemyPack.mobs){assert(keys.includes(d.sheet));assert(t.image[d.sheet+'#7']);const original=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/新怪素材包',d.frames),'utf8'));assert.strictEqual(JSON.stringify(d.meta),JSON.stringify(original));}
 assert.strictEqual(keys.filter(k=>k.endsWith('.wav')).length,9);assert(!keys.some(k=>k.includes('boss_04_lutang')));assert(!keys.some(k=>k.includes('#')));
 // Six charm effects, story save isolation, and unchanged base input semantics.
 state().equipped=['catseye'];state().flags.treasureFraction=0;assert.strictEqual(t.treasure(15),18);assert.strictEqual(t.treasure(1),2);
 state().equipped=['emberward'];api().enter('w1');g.player.invuln=0;g.player.guardT=0;g.debug.invincible=false;api().hurt(1);assert.strictEqual(g.player.invuln,1.65);
 state().equipped=['dualcore'];api().enter('w1');assert.strictEqual(g.player.gauge,25);state().equipped=['starcore'];g.player.gauge=0;g.just={};t.player(0.1);assert(Math.abs(g.player.gauge-0.15)<1e-8);
 api().enter('w1');state().equipped=[];g.just={};g.inp.right=true;for(let i=0;i<40;i++)t.player(1/60);const walkSpeed=g.player.vx;api().enter('w1');state().equipped=['sandbell'];g.inp.right=true;for(let i=0;i<40;i++)t.player(1/60);assert(Math.abs(g.player.vx/walkSpeed-1.06)<1e-8);g.inp.right=false;
 state().equipped=['oldwatch'];g.player.skillCd=0;g.player.skillT=0;t.skill();assert.strictEqual(g.player.skillCd,g.player.def.skillCd*0.9);
 api().village();state().equipped=[];g.player.onGround=true;g.player.vy=0;g.just={};key('Space','keydown');pump(1);key('Space','keyup');assert(g.player.vy<0,'Space jumps');g.just={};key('Escape','keydown');pump(1);key('Escape','keyup');assert.strictEqual(api().panel,'pause');close();
 g.muted=true;t.settings();t.resume();assert.strictEqual(g.muted,true);g.muted=false;t.settings();t.resume();assert.strictEqual(g.muted,false);t.save();assert.strictEqual(storage.coast_adv_v1,'preserve-legacy-sentinel');
 console.log(JSON.stringify({stations:report,uniqueIds:allIds.size,oldSave:true,finale:true,sheetAssets:9,sounds:9,errors:[]},null,2));console.log('OK');
}
vm.runInNewContext(harness+nl+'('+runProgression.toString()+')().catch(error=>{console.error(error);process.exitCode=1;});',{require,__dirname,console,process,setTimeout,clearTimeout,Uint8ClampedArray,Uint8Array,Float32Array,assert},{filename:__filename});
