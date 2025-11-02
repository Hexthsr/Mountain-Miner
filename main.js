// main.js — Responsive Mountain Miner with working UI and mining button

const config = {
    type: Phaser.AUTO,
    width: window.innerWidth,
    height: window.innerHeight,
    parent: 'game-container',
    backgroundColor: "#87CEEB",
    scene: { preload, create, update },
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    }
};

let game = new Phaser.Game(config);

// ---- Game state ----
let stone = 0;
let stonePerClick = 1;
let stonePerSecond = 0;

let level = 1;
let prestigeCount = 0;
let prestigeMultiplier = 1;
const PRESTIGE_MULT = 1.5;

let mountainHeight = 0;
let drawHeight = 0;
let isAnimating = false;

let targetHeight = 300;
let baseBuildCost = 20;
let buildCost = baseBuildCost;

let autoBuilderRate = 0;
let autoMinerRate = 0;

let mountainGraphics;
let clouds = [];
let particles = [];
let uiTexts = {};
let settingsPopupRefs = {};

// ---- Preload ----
function preload() {}

// ---- Create ----
function create() {
    loadGameState();
    const scene = this;

    // Mountain layer
    mountainGraphics = scene.add.graphics();

    // Clouds
    for (let i = 0; i < 4; i++) {
        const c = scene.add.ellipse(Math.random() * scene.scale.width, 80 + Math.random() * 80, 220 + Math.random() * 60, 90 + Math.random() * 20, 0xffffff).setAlpha(0.72);
        clouds.push(c);
    }

    // ---- Slim Top Bar ----
    const barHeight = 36;
    scene.add.rectangle(scene.scale.width / 2, barHeight / 2, scene.scale.width, barHeight, 0xffffff, 0.9).setDepth(100).setStrokeStyle(2, 0x000000).setInteractive(false);

    uiTexts.stone = scene.add.text(20, 4, '', { fontSize: "24px", color: "#000" }).setDepth(101);
    uiTexts.level = scene.add.text(180, 4, '', { fontSize: "24px", color: "#000" }).setDepth(101);
    uiTexts.height = scene.add.text(360, 4, '', { fontSize: "24px", color: "#000" }).setDepth(101);
    uiTexts.buildCost = scene.add.text(540, 4, '', { fontSize: "24px", color: "#000" }).setDepth(101);
    uiTexts.prestige = scene.add.text(720, 4, '', { fontSize: "24px", color: "#000" }).setDepth(101);

    // Settings button
    const settingsBtn = scene.add.text(scene.scale.width - 120, 4, "⚙️", { fontSize: "28px", backgroundColor: "#fff", padding: { x: 6, y: 2 }, color: "#000" })
        .setInteractive().setDepth(101)
        .on('pointerdown', () => openSettings(scene));

    // ---- Dedicated Mining Button ----
    const mineBtn = scene.add.text(scene.scale.width / 2, scene.scale.height - 80, "⛏️ Mine Stone", { fontSize: "28px", backgroundColor: "#fff", padding: { x: 14, y: 8 }, color: "#000" })
        .setOrigin(0.5).setInteractive().setDepth(101)
        .on('pointerdown', () => {
            stone += stonePerClick * prestigeMultiplier;
            spawnMiningParticles(scene, 8);
            updateUI();
        });

    // Build button
    const buildBtn = scene.add.text(scene.scale.width / 2 + 180, scene.scale.height - 80, "🏗 Build Layer", { fontSize: "28px", backgroundColor: "#fff", padding: { x: 14, y: 8 }, color: "#000" })
        .setOrigin(0.5).setInteractive().setDepth(101)
        .on('pointerdown', () => {
            if (stone >= buildCost && !isAnimating) {
                stone -= buildCost;
                mountainHeight += 10;
                buildCost = Math.max(1, Math.floor(buildCost * 1.05));
                spawnBuildParticles(scene, 8);
                drawMountain(scene);

                if (mountainHeight >= targetHeight) {
                    milestoneMessage(scene, `🎉 Finished mountain! Preparing next level...`);
                    smoothShrinkThenNext(scene);
                }
                updateUI();
            }
        });

    // Upgrade Pickaxe
    const upgradeBtn = scene.add.text(80, scene.scale.height - 140, "⬆️ Upgrade Pickaxe (200)", buttonStyle())
        .setInteractive().setDepth(101)
        .on('pointerdown', () => {
            if (stone >= 200) { stone -= 200; stonePerClick *= 1.5; updateUI(); }
        });

    // Hire Miner
    const minerBtn = scene.add.text(80, scene.scale.height - 100, "⛏️ Hire Miner +2/s (400)", buttonStyle())
        .setInteractive().setDepth(101)
        .on('pointerdown', () => {
            if (stone >= 400) { stone -= 400; autoMinerRate += 2; updateUI(); }
        });

    // Hire Builder
    const builderBtn = scene.add.text(80, scene.scale.height - 60, "🧱 Hire Builder +0.2/s (800)", buttonStyle())
        .setInteractive().setDepth(101)
        .on('pointerdown', () => {
            if (stone >= 800) { stone -= 800; autoBuilderRate += 0.2; updateUI(); }
        });

    // Prestige
    const prestigeBtn = scene.add.text(scene.scale.width - 200, scene.scale.height - 80, `✨ Prestige ×${PRESTIGE_MULT}`, buttonStyle())
        .setInteractive().setDepth(101)
        .on('pointerdown', () => {
            if (level >= 2) {
                prestigeCount++; prestigeMultiplier *= PRESTIGE_MULT;
                stone = 0; stonePerClick = 1; stonePerSecond = 0;
                mountainHeight = 0; drawHeight = 0; level = 1; targetHeight = 300; buildCost = baseBuildCost;
                updateUI(); drawMountain(scene);
                milestoneMessage(scene, `✨ Prestiged! ×${prestigeMultiplier.toFixed(2)}`);
            } else {
                milestoneMessage(scene, `Reach Level 2+ to prestige.`);
            }
        });

    // Draw mountain & idle timers
    drawMountain(scene);
    scene.time.addEvent({ delay: 1000, loop: true, callback: idleUpdate.bind(null, scene) });
    scene.time.addEvent({ delay: 10000, loop: true, callback: saveGameState });
    window.addEventListener('beforeunload', saveGameState);

    // Resize listener
    scene.scale.on('resize', () => {
        drawMountain(scene);
        mineBtn.setPosition(scene.scale.width/2, scene.scale.height-80);
        buildBtn.setPosition(scene.scale.width/2 + 180, scene.scale.height-80);
    });
}

// ---- Idle Update ----
function idleUpdate(scene) {
    stone += autoMinerRate * prestigeMultiplier;

    if (autoBuilderRate > 0 && !isAnimating) {
        const builds = Math.floor(autoBuilderRate);
        for (let i = 0; i < builds; i++) {
            if (stone >= buildCost) {
                stone -= buildCost; mountainHeight += 10; buildCost = Math.max(1, Math.floor(buildCost * 1.05));
                spawnBuildParticles(scene, 6); drawMountain(scene);
            }
        }
        const remainder = autoBuilderRate - builds;
        if (Math.random() < remainder && stone >= buildCost) {
            stone -= buildCost; mountainHeight += 10; buildCost = Math.max(1, Math.floor(buildCost * 1.05));
            spawnBuildParticles(scene, 6); drawMountain(scene);
        }
    }
    updateUI();
}

// ---- Draw Mountain ----
function drawMountain(scene) {
    mountainGraphics.clear();
    const baseY = scene.scale.height - 120;
    const baseX = scene.scale.width / 2;
    const total = Math.max(0, Math.round(drawHeight || mountainHeight));
    if (total <= 0) return;

    const layerH = 12;
    for (let y = 0; y < total; y += layerH) {
        const progress = (y + layerH) / Math.max(1, total);
        const minWidth = 120;
        const maxIncrease = 420;
        const bottomWidth = minWidth + maxIncrease * progress;
        const topWidth = bottomWidth * 0.92;
        const rng = Math.sin(y * 12.9898 + total) * 43758.5453;
        const jitter = (rng - Math.floor(rng)) * 8 - 4;
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(new Phaser.Display.Color(110,62,26), new Phaser.Display.Color(200,160,110), 100, progress*100);
        const col = Phaser.Display.Color.GetColor(c.r,c.g,c.b);
        mountainGraphics.fillStyle(col,1);
        mountainGraphics.fillTriangle(baseX-bottomWidth/2+jitter, baseY-y, baseX+bottomWidth/2+jitter, baseY-y, baseX-topWidth/2+jitter, baseY-y-layerH);
        mountainGraphics.fillTriangle(baseX+bottomWidth/2+jitter, baseY-y, baseX-topWidth/2+jitter, baseY-y-layerH, baseX+topWidth/2+jitter, baseY-y-layerH);
    }
    if (total >= 200) mountainGraphics.fillStyle(0xFFFFFF,1).fillTriangle(baseX-90,baseY-total,baseX+90,baseY-total,baseX,baseY-total-40);
}

// ---- Smooth Shrink ----
function smoothShrinkThenNext(scene) {
    if (isAnimating) return;
    isAnimating = true;
    const start = mountainHeight;
    scene.tweens.addCounter({
        from: start, to: 0, duration: 1400, ease: 'Cubic.easeInOut',
        onUpdate: t => { drawHeight=Math.floor(t.getValue()); drawMountain(scene); },
        onComplete: ()=>{ mountainHeight=0; drawHeight=0; isAnimating=false; level++; targetHeight=Math.floor(targetHeight*1.35); buildCost=Math.max(1,Math.floor(buildCost*1.25)); stonePerClick*=1.1; updateUI(); milestoneMessage(scene,`🌄 Level ${level} — New target: ${targetHeight}`);}
    });
}

// ---- Particles ----
function spawnMiningParticles(scene,count){
    for(let i=0;i<count;i++){ const x=scene.scale.width/2 + (Math.random()-0.5)*220; const y=scene.scale.height-120 + Math.random()*60; const r=scene.add.rectangle(x,y,6,6,0xAAAAAA).setAlpha(1); particles.push({sprite:r,speed:1+Math.random()*1.4,alpha:1}); }
}
function spawnBuildParticles(scene,count){
    const baseX = scene.scale.width/2;
    const y = scene.scale.height-120 - mountainHeight;
    for(let i=0;i<count;i++){ const x=baseX+(Math.random()-0.5)*220; const p=scene.add.rectangle(x,y+Math.random()*12,6,6,0xB0A090).setAlpha(1); particles.push({sprite:p,speed:1+Math.random()*1.6,alpha:1}); }
}

// ---- UI ----
function updateUI(){
    uiTexts.stone.setText(`🪨 Stone: ${Math.floor(stone)}`);
    uiTexts.level.setText(`🔰 Level: ${level}`);
    uiTexts.height.setText(`🏔 Height: ${mountainHeight} / ${targetHeight}`);
    uiTexts.buildCost.setText(`🏗 Build cost: ${buildCost}`);
    uiTexts.prestige.setText(`✨ Prestige x${prestigeMultiplier.toFixed(2)} (prestiges: ${prestigeCount})`);
}
function milestoneMessage(scene,text){
    const t=scene.add.text(scene.scale.width/2,140,text,{fontSize:"32px",color:"#000",backgroundColor:"#fff",padding:{x:10,y:8}}).setOrigin(0.5);
    scene.tweens.add({targets:t,alpha:{from:0,to:1},duration:200,yoyo:true,hold:1600,onComplete:()=>t.destroy()});
}

// ---- Settings ----
function openSettings(scene){
    if(settingsPopupRefs.bg) return;
    const bg = scene.add.rectangle(scene.scale.width/2,scene.scale.height/2,700,520,0x000000,0.78);
    const panel = scene.add.rectangle(scene.scale.width/2,scene.scale.height/2,680,480,0xffffff,0.02);
    const title = scene.add.text(scene.scale.width/2,scene.scale.height/2-220,"Settings & Debug",{fontSize:"28px",color:"#fff"}).setOrigin(0.5);
    const debug = scene.add.text(scene.scale.width/2-300,scene.scale.height/2-160,'',{fontSize:"20px",color:"#fff",wordWrap:{width:560}});
    updateDebugText(debug);
    const close = scene.add.text(scene.scale.width/2+300,scene.scale.height/2-220,"❌",{fontSize:"28px",color:"#fff"}).setOrigin(0.5).setInteractive().on('pointerdown',()=>closeSettings(scene));
    const reset = scene.add.text(scene.scale.width/2,scene.scale.height/2+180,"🔄 Reset Game",{fontSize:"22px",backgroundColor:"#fff",padding:8,color:"#000"}).setOrigin(0.5).setInteractive().on('pointerdown',()=>{localStorage.clear();location.reload();});
    settingsPopupRefs={bg,panel,title,debug,close,reset};
}
function closeSettings(scene){if(!settingsPopupRefs.bg)return;Object.values(settingsPopupRefs).forEach(o=>o&&o.destroy());settingsPopupRefs={};}
function updateDebugText(debugObj){if(!debugObj)return;debugObj.setText(`Debug Info:\nLevel: ${level}\nStone: ${Math.floor(stone)}\nStone/Click: ${(stonePerClick*prestigeMultiplier).toFixed(2)}\nStone/sec: ${(autoMinerRate*prestigeMultiplier).toFixed(2)}\nBuild Cost: ${buildCost}\nMountain Height: ${mountainHeight}/${targetHeight}\nPrestige Count: ${prestigeCount}\nPrestige Mult: x${prestigeMultiplier.toFixed(2)}\nAuto Builder Rate: ${autoBuilderRate.toFixed(2)}/s`);}

// ---- Save / Load ----
function saveGameState(){try{localStorage.setItem('mountain_builder_save_v2',JSON.stringify({stone,stonePerClick,stonePerSecond,level,prestigeCount,prestigeMultiplier,mountainHeight,targetHeight,buildCost,autoBuilderRate,autoMinerRate}));}catch(e){console.warn('Save failed',e);}}
function loadGameState(){try{const raw=localStorage.getItem('mountain_builder_save_v2');if(!raw)return;const s=JSON.parse(raw);stone=s.stone||0;stonePerClick=s.stonePerClick||1;stonePerSecond=s.stonePerSecond||0;level=s.level||1;prestigeCount=s.prestigeCount||0;prestigeMultiplier=s.prestigeMultiplier||1;mountainHeight=s.mountainHeight||0;drawHeight=mountainHeight;targetHeight=s.targetHeight||300;buildCost=s.buildCost||baseBuildCost;autoBuilderRate=s.autoBuilderRate||0;autoMinerRate=s.autoMinerRate||0;}catch(e){console.warn('Load failed',e);}}
function buttonStyle(){return{fontSize:"20px",backgroundColor:"#fff",padding:{x:10,y:6},color:"#000",fixedWidth:420};}
function ensureDrawHeight(){if(!isAnimating)drawHeight=mountainHeight;}
setInterval(()=>ensureDrawHeight(),200);

// ---- Update Loop ----
function update() {
    clouds.forEach(c => { c.x += 0.25; if(c.x > game.scale.width+200) c.x=-200; });
    for(let i=particles.length-1;i>=0;i--){
        const p=particles[i];
        p.sprite.y-=p.speed; p.sprite.alpha=p.alpha; p.alpha-=0.02;
        if(p.alpha<=0){p.sprite.destroy();particles.splice(i,1);}
    }
}
