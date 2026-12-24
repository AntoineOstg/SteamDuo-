// Tests de la maquette dans Chromium (Playwright). Ils ne remplacent pas l'essai sur le Duo.
// 1. python3 -m http.server 8123 --bind 127.0.0.1 --directory maquette
// 2. node outils/tester-maquette.cjs [dossier des captures]
const {chromium}=require('playwright');const fs=require('fs');const S=(process.argv[2]||require('os').tmpdir())+'/';
(async()=>{const b=await chromium.launch();
const c=await b.newContext({viewport:{width:669,height:951},hasTouch:true,isMobile:true,deviceScaleFactor:2});
const p=await c.newPage();p.setDefaultTimeout(3000);const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));
await p.goto('http://127.0.0.1:8123/');await p.waitForTimeout(300);
const cdp=await c.newCDPSession(p);let pts=new Map();
const send=(type)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[...pts.values()]});
const pos=async s=>p.evaluate(s=>{const r=document.querySelector(s).getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]},s);
const ev=(t,id,x,y)=>p.evaluate(([t,id,x,y])=>{window.__c??={};const el=t=='pointerdown'?(window.__c[id]=document.elementFromPoint(x,y)):window.__c[id];el.dispatchEvent(new PointerEvent(t,{pointerId:id,clientX:x,clientY:y,bubbles:true,cancelable:true,pointerType:'touch'}))},[t,id,x,y]);
const down=async(id,x,y)=>{pts.set(id,[x,y]);await ev('pointerdown',id,x,y)};
const move=async(id,x,y)=>{pts.set(id,[x,y]);await ev('pointermove',id,x,y)};
const up=async id=>{const q=pts.get(id);pts.delete(id);await ev('pointerup',id,...q)};
const K=c=>`[data-code=${c}]`;const kd=async(id,c)=>down(id,...await pos(K(c)));
const tap=async c=>{await kd(1,c);await up(1)};
const txt=()=>p.evaluate(()=>document.querySelector('.notes pre').textContent.replace('Tape ici : ',''));
const clr=()=>p.evaluate(()=>{document.querySelector('.notes pre').textContent=''});
let ko=0;const ok=(n,a,e)=>{const g=JSON.stringify(a)===JSON.stringify(e);if(!g)ko++;console.log(g?'OK':'KO',n,g?'':JSON.stringify(a)+' attendu '+JSON.stringify(e))};
const type=async l=>{for(const c of l)await tap(c)};
await clr();await type(['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','Semicolon','KeyM','Slash','Digit2','Digit7','Digit9','Digit0','Quote']);ok('azerty+accents',await txt(),'azertym,!éèçàù');
await clr();await type(['BracketLeft','KeyE']);ok('touche morte ê',await txt(),'ê');
await clr();await kd(5,'ShiftLeft');await type(['Digit1','KeyQ','Comma']);await up(5);await tap('KeyQ');ok('Maj maintenue',await txt(),'1A.a');
await clr();await tap('ShiftLeft');await type(['KeyQ','KeyQ']);ok('Maj armée une fois',await txt(),'Aa');
await clr();await tap('ShiftLeft');await tap('ShiftLeft');await type(['KeyQ','KeyQ']);await tap('ShiftLeft');await tap('KeyQ');ok('Maj verrouillée',await txt(),'AAa');
await clr();await kd(5,'AltRight');await type(['Digit0','Digit3','KeyE']);await up(5);ok('AltGr',await txt(),'@#€');
await clr();await kd(1,'KeyQ');await kd(2,'KeyS');await kd(3,'KeyD');ok('3 touches ensemble',[await txt(),await p.locator('.touche.enfoncee').count()],['qsd'.replace('q','a'),3]);await up(1);await up(2);await up(3);
await kd(5,'ControlLeft');await kd(6,'ShiftLeft');await kd(7,'AltLeft');ok('combinaison',await p.textContent('#etat'),'Maj + Ctrl + Alt actif');
await kd(1,'KeyS');await p.screenshot({path:S+'m-combi.png'});for(const i of[1,5,6,7])await up(i);ok('tout relâché',await p.textContent('#etat'),'Maquette, non reliée à la Deck');
await clr();await kd(1,'KeyQ');await p.waitForTimeout(700);await up(1);const n=(await txt()).length;await p.waitForTimeout(200);ok('répétition puis arrêt',[n>3,(await txt()).length===n],[true,true]);
const [tx,ty]=await pos('#trackpad');const cur=()=>p.evaluate(()=>{const b=document.querySelector('.bureau').getBoundingClientRect(),c=document.querySelector('.curseur').getBoundingClientRect(),k=b.width/1280;return[Math.round((c.x-b.x)/k),Math.round((c.y-b.y)/k)]});
const c0=await cur();await down(1,tx,ty);for(let i=1;i<=10;i++)await move(1,tx+i*4,ty-i*2);await up(1);const c1=await cur();ok('déplacement',[c1[0]>c0[0],c1[1]<c0[1]],[true,true]);
await down(1,tx-30,ty);await down(2,tx+30,ty);for(let i=1;i<=10;i++){await move(1,tx-30,ty-i*5);await move(2,tx+30,ty-i*5)}ok('retour visuel doigts',await p.locator('.doigt').count(),2);await up(1);await up(2);ok('défilement',await p.evaluate(()=>document.querySelector('.liste').scrollTop>50),true);
await down(1,tx-30,ty);await down(2,tx+30,ty);await up(1);await up(2);ok('clic droit 2 doigts',await p.locator('.menu').count(),1);
await down(1,tx,ty);await up(1);await p.waitForTimeout(350);ok('tape = clic gauche',await p.locator('.menu').count(),0);
// glisser : amener le curseur
const go=async(X,Y,hold)=>{for(let k=0;k<80;k++){const[a,b2]=await cur();const s=await p.evaluate(()=>document.querySelector('.bureau').getBoundingClientRect().width/1280);const dx=Math.max(-20,Math.min(20,(X-a)*s/2)),dy=Math.max(-20,Math.min(20,(Y-b2)*s/2));if(Math.abs(X-a)<12&&Math.abs(Y-b2)<12)break;await down(1,tx,ty);await move(1,tx+dx,ty+dy);await up(1);if(!hold)await p.waitForTimeout(1)}};
await go(950,300);const[lx,ly]=await pos('#clic-gauche');await down(9,lx,ly);ok('fichier saisi',await p.locator('.porte').count(),1);await go(180,600,true);await p.screenshot({path:S+'m-drag.png'});await up(9);ok('déposé',/déposé/.test(await p.textContent('.depot')),true);
await go(950,300);await p.waitForTimeout(400);await down(1,tx,ty);await up(1);await down(1,tx,ty);ok('tape-glisse',await p.locator('.porte').count(),1);await up(1);
ok('pli = milieu',await p.evaluate(()=>[document.querySelector('#haut').getBoundingClientRect().bottom,document.querySelector('#bas').getBoundingClientRect().top]),[475.5,475.5]);
await clr();await type(['KeyR','KeyE','KeyQ','KeyD','KeyY']);await p.mouse;await p.screenshot({path:S+'m-base.png'});
await p.tap('#ouvrir-reglages');await p.screenshot({path:S+'m-reglages.png'});await p.tap('[data-pas="1"]');ok('réglage pli',await p.evaluate(()=>document.querySelector('#haut').getBoundingClientRect().bottom),476.5);await p.tap('[data-pas="0"]');
await down(4,334,475);await move(4,334,500);await up(4);ok('pli au doigt',await p.evaluate(()=>[document.querySelector('#haut').getBoundingClientRect().bottom,localStorage.getItem('steamduo-decalage-pli')]),[500.5,'25']);await p.screenshot({path:S+'m-pli.png'});await p.reload();ok('pli retenu',await p.evaluate(()=>document.querySelector('#haut').getBoundingClientRect().bottom),500.5);await p.screenshot({path:S+'m-pli2.png'});await p.tap('#ouvrir-reglages');await p.tap('[data-pas="0"]');await p.tap('#fermer-reglages');
await kd(5,'AltRight');await p.screenshot({path:S+'m-altgr.png'});await up(5);
await p.setViewportSize({width:951,height:669});await p.waitForTimeout(100);await p.screenshot({path:S+'m-paysage.png'});
await p.setViewportSize({width:382,height:800});await p.waitForTimeout(100);await p.screenshot({path:S+'m-plie.png'});
console.log('erreurs',errs,'échecs',ko);await b.close();process.exit(ko||errs.length?1:0)})().catch(e=>{console.error(e);process.exit(1)})
