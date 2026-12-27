"use strict";

// THE LOST KINGDOM — four-chapter browser adventure
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const TILE = 50, COLS = 16, ROWS = 12;

const maps = {
  forest: [
    "################","#..............#","#..##..........#","#........##....#",
    "#..#...........#","#..#..##.......#","#.....#........#","#..............#",
    "#....##........#","#..............#","#..............#","################"
  ],
  cave: [
    "################","#..............#","#.##...........#","#........##....#",
    "#....#.........#","#....#..##.....#","#..............#","#..##..........#",
    "#...........##.#","#..............#","#..............#","################"
  ],
  desert: [
    "################","#..............#","#..##..........#","#...........#..#",
    "#......##......#","#..............#","#..#...........#","#..#....##.....#",
    "#..............#","#.....#........#","#..............#","################"
  ],
  ice: [
    "################","#..............#","#....##........#","#...........#..#",
    "#..#...........#","#..#...##......#","#..............#","#......#.......#",
    "#...........#..#","#..............#","#..............#","################"
  ]
};

const chapters = {
  forest: { number: 1, title: "FORGOTTEN FOREST", objective: "Find all 3 ancient crystals", relic: "crystals", bossName: "", bossHP: 0, bossPos: null, exit: {x:14,y:1}, start: {x:1,y:1}, ground:["#315d37","#294e31"], wall:["#172a20","#263c2c"], accent:"#517345" },
  cave: { number: 2, title: "SHADOW CAVE", objective: "Defeat the Shadow Demon", relic: "", bossName: "SHADOW DEMON", bossHP: 15, bossPos:{x:12,y:5}, exit:{x:14,y:10}, start:{x:1,y:1}, ground:["#373047","#30283e"], wall:["#171321","#42334e"], accent:"#655079" },
  desert: { number: 3, title: "ANCIENT DESERT", objective: "Collect 3 Sun Relics", relic:"sun relics", bossName:"DESERT KING", bossHP:21, bossPos:{x:12,y:5}, exit:{x:14,y:10}, start:{x:1,y:1}, ground:["#a87835","#bd8b43"], wall:["#684522","#80572c"], accent:"#e2bd68" },
  ice: { number: 4, title: "FROZEN KINGDOM", objective: "Collect 3 Ice Runes", relic:"ice runes", bossName:"FROST DRAGON", bossHP:27, bossPos:{x:12,y:5}, exit:{x:14,y:10}, start:{x:1,y:1}, ground:["#456b88","#385d7b"], wall:["#1d354c","#294963"], accent:"#9cdbf2" }
};

const ui = {
  health: document.getElementById("health"), shield: document.getElementById("shield"),
  potions: document.getElementById("potions"), relics: document.getElementById("relics"),
  coins: document.getElementById("coins"), chapter: document.getElementById("chapter"),
  objective: document.getElementById("objective"), message: document.getElementById("message"),
  overlay: document.getElementById("overlay"), icon: document.getElementById("result-icon"),
  title: document.getElementById("result-title"), result: document.getElementById("result-text"),
  action: document.getElementById("overlayAction")
};

let scene, player, health, maxHealth, shields, potions, coins, relics, items;
let enemies, boss, bossDefeated, hasKey, won, lost, lastMove, lastAttack, attackFlash;
let overlayMode = "";

function makeRelics(level) {
  const positions = level === "forest" ? [[4,3],[10,5],[13,9]] :
    level === "desert" ? [[5,2],[9,8],[13,3]] : [[3,8],[8,2],[13,9]];
  return positions.map(([x,y]) => ({x,y,collected:false}));
}
function makeEnemies(level) {
  const sets = {
    cave: [[6,2,4],[10,8,4],[4,9,4]],
    desert: [[6,2,5],[10,8,5],[4,9,5],[8,3,5]],
    ice: [[6,2,6],[10,8,6],[4,9,6],[8,3,6],[3,5,6]]
  };
  return (sets[level] || []).map(([x,y,hp],i)=>({x,y,hp,maxHp:hp,type:level,index:i}));
}
function say(text) { ui.message.textContent = text; }
function distance(a,b) { return Math.abs(a.x-b.x)+Math.abs(a.y-b.y); }
function currentConfig() { return chapters[scene]; }
function currentMap() { return maps[scene]; }

function updateUI() {
  ui.health.textContent = "❤️".repeat(Math.max(0,health)) + "🖤".repeat(Math.max(0,maxHealth-health));
  ui.shield.textContent = "🛡️".repeat(Math.max(0,shields)) || "None";
  ui.potions.textContent = potions;
  ui.coins.textContent = coins;
  ui.relics.textContent = scene === "forest" || scene === "desert" || scene === "ice" ? relics.filter(r=>r.collected).length : (bossDefeated ? 3 : 0);
  const c = currentConfig();
  ui.chapter.textContent = `CHAPTER 0${c.number} · ${c.title}`;
  if (scene === "forest") ui.objective.textContent = relics.every(r=>r.collected) ? "Enter the glowing portal" : "Find all 3 ancient crystals";
  else if (scene === "cave") ui.objective.textContent = bossDefeated ? "Take the key and reach the exit" : "Defeat the Shadow Demon";
  else if (scene === "desert") ui.objective.textContent = bossDefeated ? "Reach the temple exit" : relics.every(r=>r.collected) ? "Defeat the Desert King" : "Collect 3 Sun Relics";
  else ui.objective.textContent = bossDefeated ? "Reach the final gate" : relics.every(r=>r.collected) ? "Defeat the Frost Dragon" : "Collect 3 Ice Runes";
}

function resetGame() {
  scene="forest"; player={...chapters.forest.start}; health=10; maxHealth=10; shields=4; potions=3; coins=0;
  relics=makeRelics("forest"); enemies=[]; boss=null; bossDefeated=false; hasKey=false;
  won=false; lost=false; lastMove=0; lastAttack=0; attackFlash=0; overlayMode="";
  ui.overlay.classList.add("hidden");
  updateUI(); say("Welcome, Explorer! Find the 3 ancient crystals to open the portal.");
}

function enterChapter(level) {
  scene=level; player={...chapters[level].start}; relics=level==="cave"?[]:makeRelics(level);
  enemies=makeEnemies(level); const cfg=chapters[level];
  boss={...cfg.bossPos,hp:cfg.bossHP,maxHp:cfg.bossHP}; bossDefeated=false; hasKey=false;
  // A small reward between chapters keeps the adventure fair.
  health=Math.min(maxHealth,health+2); shields=Math.min(6,shields+1); potions=Math.min(5,potions+1);
  updateUI();
  const intro={cave:"The cave grows cold. Defeat the Shadow Demon and claim its key.",desert:"Welcome to the Ancient Desert. Find the Sun Relics, then face the Desert King.",ice:"The Frozen Kingdom awaits. Gather the Ice Runes and defeat the Frost Dragon."};
  say(intro[level]);
}

function drawGround(x,y,time) {
  const c=currentConfig(), px=x*TILE, py=y*TILE;
  ctx.fillStyle=c.ground[(x+y)%2]; ctx.fillRect(px,py,TILE,TILE);
  ctx.fillStyle=c.accent; ctx.globalAlpha=.22;
  ctx.fillRect(px+8+(x*7)%22,py+12+(y*5)%20,3,3); ctx.globalAlpha=1;
  if(scene==="desert" && (x*3+y)%9===0){ctx.fillStyle="#e7c47b";ctx.fillRect(px+8,py+38,24,3);}
  if(scene==="ice" && (x+y)%7===0){ctx.fillStyle="#bceaff";ctx.fillRect(px+12,py+9,4,15);}
}
function drawWall(x,y) {
  const c=currentConfig(),px=x*TILE,py=y*TILE;
  ctx.fillStyle=c.wall[0];ctx.fillRect(px,py,TILE,TILE);ctx.fillStyle=c.wall[1];ctx.fillRect(px+5,py+5,40,40);
  ctx.fillStyle=c.accent;ctx.globalAlpha=.35;ctx.fillRect(px+10,py+10,10,8);ctx.fillRect(px+28,py+25,9,9);ctx.globalAlpha=1;
}
function drawRelic(r,time) {
  if(r.collected)return; const x=r.x*TILE+25,y=r.y*TILE+25+Math.sin(time/220)*3;
  const color=scene==="forest"?"#8cecff":scene==="desert"?"#ffe16b":"#b9f1ff";
  ctx.save();ctx.translate(x,y);ctx.shadowBlur=18;ctx.shadowColor=color;ctx.fillStyle=color;
  ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(12,0);ctx.lineTo(0,15);ctx.lineTo(-12,0);ctx.closePath();ctx.fill();ctx.restore();
}
function drawPortalOrExit(time) {
  const p=currentConfig().exit,x=p.x*TILE+25,y=p.y*TILE+25;
  ctx.save();ctx.translate(x,y);ctx.strokeStyle=(scene==="forest"?relics.every(r=>r.collected):bossDefeated)?"#f5d46f":"#777080";
  ctx.lineWidth=5;ctx.shadowBlur=18;ctx.shadowColor=ctx.strokeStyle;ctx.beginPath();ctx.ellipse(0,0,15,22+Math.sin(time/200)*2,0,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle="#21172f";ctx.beginPath();ctx.ellipse(0,0,10,16,0,0,Math.PI*2);ctx.fill();ctx.restore();
}
function drawPlayer() {
  const x=player.x*TILE+25,y=player.y*TILE+25;ctx.save();
  ctx.fillStyle="#15101c";ctx.beginPath();ctx.ellipse(x,y+13,14,6,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#c58a4c";ctx.beginPath();ctx.arc(x,y+3,12,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#f3d1a2";ctx.beginPath();ctx.arc(x,y-5,9,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#d5a64d";ctx.fillRect(x-12,y-12,24,5);ctx.fillRect(x-7,y-18,14,8);
  ctx.fillStyle="#18251b";ctx.fillRect(x-4,y-7,2,2);ctx.fillRect(x+3,y-7,2,2);
  if(attackFlash>0){ctx.strokeStyle="#fff0a0";ctx.lineWidth=5;ctx.beginPath();ctx.arc(x,y,29,-1,1);ctx.stroke();}
  ctx.restore();
}
function drawEnemy(e,time) {
  const x=e.x*TILE+25,y=e.y*TILE+25+Math.sin(time/180+e.x)*2;
  const color=e.type==="desert"?"#a85c24":e.type==="ice"?"#76cce8":"#8c4c9f";
  ctx.save();ctx.fillStyle="#17101c";ctx.beginPath();ctx.ellipse(x,y+12,16,6,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,16,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#fff2cf";ctx.fillRect(x-7,y-5,4,5);ctx.fillRect(x+4,y-5,4,5);
  ctx.fillStyle="#3b172b";ctx.fillRect(x-16,y-24,32,4);ctx.fillStyle="#ed6873";ctx.fillRect(x-16,y-24,32*e.hp/e.maxHp,4);ctx.restore();
}
function drawBoss(time) {
  if(!boss||bossDefeated)return;const x=boss.x*TILE+25,y=boss.y*TILE+25+Math.sin(time/240)*3;
  const color=scene==="cave"?"#713d91":scene==="desert"?"#b56b24":"#75c9ec";
  ctx.save();ctx.shadowBlur=22;ctx.shadowColor=color;ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,23,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#fff0bd";ctx.fillRect(x-11,y-6,6,7);ctx.fillRect(x+5,y-6,6,7);
  ctx.fillStyle="#40172d";ctx.fillRect(x-27,y-37,54,7);ctx.fillStyle="#e34b68";ctx.fillRect(x-27,y-37,54*boss.hp/boss.maxHp,7);ctx.restore();
  ctx.fillStyle="#fff";ctx.font="bold 12px Arial";ctx.textAlign="center";ctx.fillText(currentConfig().bossName,x,y-43);ctx.textAlign="left";
}
function draw(time=0) {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)currentMap()[y][x]==="#"?drawWall(x,y):drawGround(x,y,time);
  drawPortalOrExit(time);relics.forEach(r=>drawRelic(r,time));enemies.forEach(e=>drawEnemy(e,time));drawBoss(time);drawPlayer();
  if(attackFlash>0)attackFlash--;requestAnimationFrame(draw);
}

function damagePlayer(amount) {
  let n=amount;while(n>0&&shields>0){shields--;n--;}
  health=Math.max(0,health-n);updateUI();
  if(health<=0){lost=true;showOverlay("lost");}
}
function enemyTurn() {
  if(won||lost)return;
  const nearby=enemies.find(e=>distance(player,e)<=1);
  if(nearby){damagePlayer(1);say("A creature struck you! Use a potion or move away.");}
  if(boss&&!bossDefeated&&distance(player,boss)<=1){damagePlayer(scene==="ice"?2:1);say(`${currentConfig().bossName} hit you! Keep your distance between attacks.`);}
}
function collectAt(x,y) {
  const r=relics.find(a=>!a.collected&&a.x===x&&a.y===y);
  if(r){r.collected=true;coins+=15;say("✨ Relic collected! +15 coins.");updateUI();}
}
function move(dx,dy) {
  if(won||lost||ui.overlay.classList.contains("hidden")===false)return;
  const now=Date.now();if(now-lastMove<115)return;lastMove=now;
  const nx=player.x+dx,ny=player.y+dy;
  if(nx<0||nx>=COLS||ny<0||ny>=ROWS||currentMap()[ny][nx]==="#")return;
  player.x=nx;player.y=ny;
  if(scene==="forest"||scene==="desert"||scene==="ice")collectAt(nx,ny);
  enemyTurn();
  const exit=currentConfig().exit;
  if(nx===exit.x&&ny===exit.y){
    if(scene==="forest"){
      if(relics.every(r=>r.collected))enterChapter("cave");else say("The portal is sealed. Find all 3 crystals first.");
    } else if(bossDefeated){
      if(scene==="cave")enterChapter("desert");
      else if(scene==="desert")enterChapter("ice");
      else {won=true;showOverlay("won");}
    } else say(`The gate is locked. Defeat the ${currentConfig().bossName} first.`);
  }
  updateUI();
}
function attack() {
  if(won||lost||!ui.overlay.classList.contains("hidden"))return;
  const now=Date.now();if(now-lastAttack<330)return;lastAttack=now;attackFlash=8;
  if(boss&&!bossDefeated&&distance(player,boss)<=1){
    boss.hp=Math.max(0,boss.hp-3);
    if(boss.hp===0){bossDefeated=true;coins+=scene==="cave"?50:scene==="desert"?80:120;hasKey=true;say(`${currentConfig().bossName} defeated! The exit is unlocked. Bonus coins awarded!`);}
    else say(`Direct hit! ${currentConfig().bossName}: ${boss.hp}/${boss.maxHp} HP.`);
    updateUI();return;
  }
  const target=enemies.find(e=>distance(player,e)<=1);
  if(target){target.hp-=3;if(target.hp<=0){enemies=enemies.filter(e=>e!==target);coins+=8;say("Enemy defeated! +8 coins.");}else say("Enemy hit! Attack again.");updateUI();enemyTurn();return;}
  say("Move next to a monster or boss before attacking.");
}
function heal() {
  if(won||lost||!ui.overlay.classList.contains("hidden"))return;
  if(potions<=0){say("No potions left!");return;}if(health>=maxHealth){say("Your health is already full.");return;}
  potions--;const restored=Math.min(4,maxHealth-health);health+=restored;updateUI();say(`Potion used! Restored ${restored} health.`);
}
function showOverlay(mode) {
  overlayMode=mode;ui.overlay.classList.remove("hidden");
  if(mode==="won"){ui.icon.textContent="👑🏆";ui.title.textContent="THE KINGDOM IS RESTORED!";ui.result.textContent=`You conquered all four chapters and finished with ${coins} coins. A true hero's journey!`;ui.action.textContent="PLAY AGAIN";}
  else if(mode==="lost"){ui.icon.textContent="💔";ui.title.textContent="GAME OVER";ui.result.textContent="Your adventure has ended. Restart and try a different strategy.";ui.action.textContent="TRY AGAIN";}
}
function overlayAction(){if(overlayMode==="won"||overlayMode==="lost")resetGame();}

document.addEventListener("keydown",e=>{
  const k=e.key.toLowerCase();const dirs={arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1],arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0]};
  if(dirs[k]){e.preventDefault();move(...dirs[k]);}else if(k===" "){e.preventDefault();attack();}else if(k==="h"){heal();}
});
document.querySelectorAll("[data-dir]").forEach(btn=>btn.addEventListener("pointerdown",e=>{e.preventDefault();const d={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[btn.dataset.dir];if(d)move(...d);}));
document.getElementById("attackBtn").addEventListener("click",attack);
document.getElementById("healBtn").addEventListener("click",heal);
ui.action.addEventListener("click",overlayAction);

resetGame();requestAnimationFrame(draw);
