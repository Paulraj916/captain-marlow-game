(function () {
  const H = 540;
  const Q = new URLSearchParams(location.search);
  const W = () => window.GAME_W;
  const FONT = '"Cinzel", Georgia, "Times New Roman", serif';
  const TITLEFONT = '"Cinzel Decorative", "Pirata One", Georgia, serif';
  const T = (s, x, y, str, size, col, o = {}) => s.add.text(x, y, str, Object.assign({ fontFamily: FONT, fontSize: size + 'px', color: col || '#fff', stroke: '#1a0e05', strokeThickness: Math.max(3, size / 7), align: 'center', fontStyle: 'bold' }, o)).setOrigin(0.5).setResolution(2);
  const isCoarse = () => !!(Q.has('touch') || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
  window.PG = window.PG || {};
  if (window.PG.touchUI == null) window.PG.touchUI = isCoarse();
  const useJoy = () => (load('pg_joystick') === '1');
  const insets = (s) => {
    const r = s.sys.game.canvas.getBoundingClientRect();
    const st = getComputedStyle(document.documentElement);
    const n = (v) => parseFloat(st.getPropertyValue(v)) || 0;
    const sx = W() / Math.max(1, r.width), sy = H / Math.max(1, r.height);
    return { l: n('--sai-left') * sx, r: n('--sai-right') * sx, t: n('--sai-top') * sy, b: n('--sai-bottom') * sy };
  };
  const kbdHint = () => 'Move ← → or A D   Jump ↑ W Space   Sword J / X   Pistol K / C   Pause P / Esc   Mute M   Enter to confirm';
  const Ctl = window.Ctl = { left: false, right: false, jump: false, attack: false, shoot: false };
  const Tch = window.TouchCtl = { left: false, right: false, jump: false, attack: false, shoot: false };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
  const load = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };

  function button(s, x, y, label, cb, w = 280, plaque = 'plaque0') {
    const c = s.add.container(x, y);
    let bg, h = 58;
    if (s.textures.exists('ui') && s.textures.get('ui').has(plaque)) {
      bg = s.add.image(0, 0, 'ui', plaque);
      bg.setScale(w / bg.width);
      h = bg.displayHeight;
    } else {
      bg = s.add.rectangle(0, 0, w, 54, 0x2a160a, 0.85).setStrokeStyle(3, 0xe8c35a);
    }
    const t = T(s, 0, -2, label, 22, '#ffe9b0', { fontFamily: TITLEFONT });
    c.add([bg, t]); c.setSize(w, h); c.setInteractive({ useHandCursor: true });
    c.on('pointerdown', () => { if (bg.setTint) bg.setTint(0xffe08a); else bg.setFillStyle(0x5a3414, 0.95); });
    c.on('pointerout', () => { if (bg.clearTint) bg.clearTint(); else bg.setFillStyle(0x2a160a, 0.85); });
    c.on('pointerup', () => { if (bg.clearTint) bg.clearTint(); else bg.setFillStyle(0x2a160a, 0.85); Snd.init(); Snd.play('coin'); cb(); });
    return c;
  }
  function cover(s, key, alpha = 1) { const img = s.add.image(W() / 2, H / 2, key); const k = Math.max(W() / img.width, H / img.height); img.setScale(k).setAlpha(alpha); return img; }
  // Scene-clock + wall-clock: a paused Game scene (or a missed fade event) must not hang.
  window.PGAfter = after;
  function after(s, ms, fn) {
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      try { if (!s || !s.sys || !s.sys.isActive()) return; } catch (e) { return; }
      fn.call(s);
    };
    try { if (s && s.time) s.time.delayedCall(ms, go); } catch (e) {}
    setTimeout(go, ms + 400);
  }
  function fadeTo(s, key, data) {
    if (s._fadingTo) return;
    s._fadingTo = true;
    const cam = s.cameras.main;
    let done = false;
    const go = () => { if (done) return; done = true; s._fadingTo = false; s.scene.start(key, data); };
    cam.once('camerafadeoutcomplete', go);
    cam.fadeOut(300, 0, 0, 0);
    after(s, 800, go);
  }

  // ---------------- Boot ----------------
  class Boot extends Phaser.Scene {
    constructor() { super('Boot'); }
    preload() {
      const bar = this.add.rectangle(W() / 2 - 200, H / 2, 4, 16, 0xe8c35a).setOrigin(0, 0.5);
      this.add.rectangle(W() / 2, H / 2, 404, 20).setStrokeStyle(2, 0xe8c35a);
      T(this, W() / 2, H / 2 - 40, 'Loading the Caribbean...', 24, '#ffe9b0');
      this.load.on('progress', (p) => bar.width = 400 * p);
      Sprites.preload(this);
    }
    create() {
      Sprites.makeAnims(this);
      Gfx.build(this);
      const lv = parseInt(Q.get('level'), 10);
      if (lv >= 1 && lv <= LEVELS.length) { this.registry.set({ lives: 3, score: 0, ammo: 6 }); this.scene.start('Game', { level: lv - 1 }); }
      else this.scene.start('Title');
    }
  }

  // ---------------- Title ----------------
  class Title extends Phaser.Scene {
    constructor() { super('Title'); }
    create() {
      const img = cover(this, 'title');
      this.tweens.add({ targets: img, scale: img.scale * 1.04, duration: 10000, yoyo: true, repeat: -1 });
      const logo = this.add.text(28, 18, 'CAPTAIN MARLOW', { fontFamily: TITLEFONT, fontSize: '46px', color: '#ffd35a', stroke: '#1a0e05', strokeThickness: 8 }).setResolution(2);
      logo.setShadow(3, 3, '#000', 5, true, true);
      this.add.text(30, 70, 'and the Curse of the Black Tide', { fontFamily: TITLEFONT, fontSize: '22px', color: '#fff4d6', stroke: '#1a0e05', strokeThickness: 5 }).setResolution(2);
      const prog = parseInt(load('pg_level') || '0', 10);
      const start = () => { Snd.init(); Snd.music('calm'); this.registry.set({ lives: 3, score: 0, ammo: 6 }); fadeTo(this, 'Story'); };
      const b1 = button(this, 200, H - 150, 'NEW VOYAGE', start, 300, 'plaque0');
      if (prog > 0 && prog < LEVELS.length) button(this, 200, H - 78, 'CONTINUE  ·  LV ' + (prog + 1), () => { Snd.init(); this.registry.set({ lives: 3, score: parseInt(load('pg_score') || '0', 10), ammo: 6 }); fadeTo(this, 'LevelIntro', { level: prog }); }, 300, 'plaque1');
      this.tweens.add({ targets: b1, scale: 1.05, duration: 800, yoyo: true, repeat: -1 });
      if (!window.PG.touchUI) T(this, W() / 2, H - 18, kbdHint(), 13, '#ffe9b0');
      else T(this, W() / 2, H - 18, 'Best in landscape  •  Add to Home Screen for full-screen play', 14, '#fff');
      this.input.keyboard.once('keydown-ENTER', start); this.input.keyboard.once('keydown-SPACE', start);
      this.input.keyboard.on('keydown-M', () => Snd.setMuted(!Snd.muted));
      this.cameras.main.fadeIn(400);
    }
  }

  // ---------------- Story ----------------
  const STORY = 'Caribbean, 1712.\n\nCaptain Jace Marlow — rogue, charmer, and the luckiest pirate ever to dodge a noose — has lost his ship, his crew, and the Heart of Tides: an enchanted compass that commands the sea itself.\n\nIt was stolen by Admiral Vane Mortlock, a dead man who sails the ghost ship Black Tide. With it, he will drown every free port in the Caribbean.\n\nThe trail runs through Port Royal, the Isle of Whispers and Skull Cove. Each is guarded by one of the Admiral\'s villains.\n\nGrab your cutlass, Captain. The sea wants its legend back.';
  class Story extends Phaser.Scene {
    constructor() { super('Story'); }
    create() {
      cover(this, 'title', 0.35); this.add.rectangle(W() / 2, H / 2, W() - 60, H - 50, 0x1b1008, 0.82).setStrokeStyle(3, 0xc99a3a);
      this.add.image(150, H / 2 - 20, 'p_hero').setDisplaySize(190, 285).setOrigin(0.5);
      T(this, 150, H / 2 + 145, 'Capt. Jace Marlow', 20, '#ffd35a');
      const txt = this.add.text(275, 50, '', { fontFamily: FONT, fontSize: '19px', color: '#f8ecd0', wordWrap: { width: W() - 340 }, lineSpacing: 4 }).setResolution(2);
      let i = 0; const ev = this.time.addEvent({ delay: 18, loop: true, callback: () => { i += 2; txt.setText(STORY.slice(0, i)); if (i >= STORY.length) ev.remove(); } });
      const hint = T(this, W() - 160, H - 50, 'Tap to continue ▶', 20, '#ffe9b0'); this.tweens.add({ targets: hint, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
      const go = () => { if (i < STORY.length) { i = STORY.length; txt.setText(STORY); return; } fadeTo(this, 'LevelIntro', { level: 0 }); };
      this.input.on('pointerup', go); this.input.keyboard.on('keydown', go);
      this.cameras.main.fadeIn(400);
    }
  }

  // ---------------- Level intro ----------------
  class LevelIntro extends Phaser.Scene {
    constructor() { super('LevelIntro'); }
    create(d) {
      const L = LEVELS[d.level]; cover(this, L.bg, 0.55);
      this.add.rectangle(W() / 2, H / 2, W(), H, 0x000000, 0.35);
      T(this, W() / 2, 60, (L.final ? 'FINAL LEVEL' : 'LEVEL ' + L.id), 26, '#ffe9b0');
      T(this, W() / 2, 108, L.name, 52, '#ffd35a', { strokeThickness: 8 });
      this.add.text(W() / 2 - 60, 175, L.intro, { fontFamily: FONT, fontSize: '20px', color: '#fff', wordWrap: { width: W() / 2 - 20 }, stroke: '#000', strokeThickness: 4 }).setResolution(2);
      const pr = this.add.image(W() / 2 - 250, 310, L.boss.portrait).setDisplaySize(210, 210);
      this.add.rectangle(pr.x, pr.y, 218, 218).setFillStyle(0, 0).setStrokeStyle(4, L.final ? 0x7dffb9 : 0xc99a3a);
      T(this, W() / 2 + 150, 340, (L.final ? 'MAIN VILLAIN' : 'LEVEL BOSS'), 20, L.final ? '#7dffb9' : '#ff8070');
      T(this, W() / 2 + 150, 375, L.boss.name, 32, '#fff');
      T(this, W() / 2 + 150, 410, L.boss.title, 20, '#ddd');
      const hint = T(this, W() / 2, H - 40, 'Tap to set sail ▶', 24, '#ffe9b0'); this.tweens.add({ targets: hint, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
      let gone = false; const go = () => { if (gone) return; gone = true; Snd.init(); fadeTo(this, 'Game', { level: d.level }); };
      this.time.delayedCall(400, () => { this.input.on('pointerup', go); this.input.keyboard.on('keydown', go); });
      this.cameras.main.fadeIn(400);
    }
  }

  // ---------------- FX helper ----------------
  class FX {
    constructor(s) { this.s = s; }
    play(key, x, y, o = {}) {
      if (!this.s.textures.exists('fx') || !this.s.textures.get('fx').has(key + '0')) return this.burst(x, y);
      const sp = this.s.add.sprite(x, y, 'fx', key + '0').setDepth(o.depth || 32);
      if (o.flipX) sp.flipX = true;
      if (o.scale) sp.setScale(o.scale);
      if (o.blend !== false) sp.setBlendMode(Phaser.BlendModes.ADD);
      const anim = key + '-fx';
      if (this.s.anims.exists(anim)) sp.play(anim);
      if (!o.loop && this.s.anims.exists(anim)) sp.once('animationcomplete', () => sp.destroy());
      if (!o.loop && !this.s.anims.exists(anim)) this.s.time.delayedCall(400, () => sp.destroy());
      return sp;
    }
    burst(x, y, tint) {
      if (this.s.textures.exists('fx') && this.s.textures.get('fx').has('hitspark0')) { this.play('hitspark', x, y, { scale: 0.7 }); return; }
      for (let i = 0; i < 7; i++) { const p = this.s.add.image(x, y, 'spark').setDepth(30).setTint(tint || 0xffffff).setBlendMode(Phaser.BlendModes.ADD); const a = Math.random() * 6.28, d = 20 + Math.random() * 30; this.s.tweens.add({ targets: p, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, scale: 0.3, duration: 260, onComplete: () => p.destroy() }); }
    }
    gold(x, y) { this.play('goldspark', x, y, { scale: 0.75 }); }
    slash(x, y, face) { this.play('slash', x + face * 46, y - 8, { flipX: face < 0, scale: 0.85, blend: true }); }
    muzzle(x, y, face) { this.play('muzzle', x, y, { flipX: face < 0, scale: 0.7 }); }
    dust(x, y) { this.play('goldspark', x, y - 6, { scale: 0.45, blend: true }); }
  }

  // ---------------- Game ----------------
  class Game extends Phaser.Scene {
    constructor() { super('Game'); }
    create(d) {
      const L = this.L = LEVELS[d.level]; this.levelIndex = d.level; const th = L.theme;
      this.god = Q.has('god'); this.fx = new FX(this);
      this.score0 = this.registry.get('score') || 0; this.registry.set('levelScore0', this.score0); this.gold = 0; this.over = false;
      this.physics.world.setBounds(0, -200, L.width, H + 400); this.physics.world.setBoundsCollision(true, true, false, false);
      this.physics.world.gravity.y = 1500;
      // parallax: painted far (existing bg), mid, and near (only over ground)
      this.bg = this.add.tileSprite(0, 0, W(), H, L.bg).setOrigin(0).setScrollFactor(0).setDepth(-10);
      this.bg.tileScaleX = this.bg.tileScaleY = H / 576;
      const pm = (window.WORLD_META && WORLD_META.parallax && WORLD_META.parallax['mid_' + th]) || { h: 247, floor: 246 };
      this.mid = this.add.tileSprite(0, 0, W(), pm.h, 'mid_' + th).setOrigin(0, 1).setScrollFactor(0).setDepth(-5);
      this.mid.y = 452;
      this.nears = [];
      this.water = this.add.tileSprite(0, 490, L.width, 70, 'w_' + th).setOrigin(0).setDepth(1);
      // painted ground / platforms
      this.solids = []; this.plats = [];
      this.tileM = (window.WORLD_META && WORLD_META.tiles && WORLD_META.tiles.themes && WORLD_META.tiles.themes[th]) || { walkY: 80, midW: 200, leftW: 160, rightW: 160, groundH: 190, fillH: 40, platW: 160, platH: 70, platWalkY: 8 };
      L.ground.forEach(([x0, x1, y]) => this.paintGround(th, x0, x1, y));
      L.plats.forEach(([x, y, w]) => this.paintPlat(th, x, y, w));
      this.decorate(L);
      // checkpoint
      this.items = this.items || [];
      this.spawnPt = { x: 120, y: 380 };
      this.flag = this.makeItemSprite('flag', L.checkpoint, this.surf(L.checkpoint)).setDepth(5).setTint(0x888888);
      this.flagOn = false;
      // hero
      this.hero = new Ent.Hero(this, 120, 380);
      this.physics.add.collider(this.hero.sp, this.solids); this.physics.add.collider(this.hero.sp, this.plats);
      // enemies
      this.enemies = [];
      L.enemies.forEach(([type, x]) => this.summon(type, x, true));
      // boss
      const a0 = L.arena; this.arenaOn = false;
      this.boss = new Ent.Boss(this, L.boss.type, a0 + (L.width - a0) * 0.72, 300, L.boss, [a0 + 40, L.width - 40]);
      this.physics.add.collider(this.boss.sp, this.solids); this.boss.sp.flipX = true; this.boss.face = -1;
      this.arenaWall = this.add.zone(a0 - 10, 200, 20, 800); this.physics.add.existing(this.arenaWall, true); this.arenaWall.body.enable = false;
      this.physics.add.collider(this.hero.sp, this.arenaWall);
      // items
      this.items = [];
      L.plats.forEach(([x, y, w]) => { for (let i = 16; i < w - 8; i += 36) this.addItem('coin', x + i, y - 22); });
      L.ground.forEach(([x0, x1, y], gi) => { if (gi === 0) return; for (let i = 0; i < 5; i++) this.addItem(i === 2 ? 'coins' : 'coin', x0 + 80 + i * 36, y - 28 - Math.sin(i / 4 * Math.PI) * 40); });
      L.items.forEach(([k, x, y]) => this.addItem(k, x, y));
      this.barrels = L.barrels.map((x) => {
        const y = this.surf(x);
        const img = this.makeItemSprite('barrel', x, y).setDepth(14);
        return { img, hp: 1, x, y };
      });
      this.shots = [];
      // camera
      const cam = this.cameras.main; cam.setBounds(0, 0, L.width, H); cam.startFollow(this.hero.sp, true, 0.12, 0.12, 0, 40); cam.setDeadzone(80, 60);
      // keyboard
      this.keys = this.input.keyboard.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,SPACE,J,K,X,C,Z,P,ESC,M');
      this.scene.launch('UI', { game: this }); this.scene.bringToTop('UI');
      Snd.music(L.music === 'boss' ? 'calm' : L.music);
      this.lastSafe = { x: 120, y: 380 }; this._pitFall = false; this._losing = false;
      cam.fadeIn(400);
      this.banner(L.name, 'Level ' + L.id + (L.final ? ' — Final' : ''));
      window.PG.scene = this;
      this.events.once('shutdown', () => { this.scene.stop('UI'); });
    }
    paintGround(th, x0, x1, y) {
      const M = this.tileM, tex = 'tiles';
      const has = (f) => this.textures.exists(tex) && this.textures.get(tex).has(f);
      const wy = M.walkY || 80, gH = M.groundH || 190;
      const leftW = M.leftW || 160, rightW = M.rightW || 160;
      if (has(th + '-fill')) {
        const fillH = M.fillH || 40;
        const bodyBottom = y + (gH - wy);
        if (bodyBottom < H + 16) {
          const fh = Math.max(8, H + 16 - bodyBottom);
          this.add.tileSprite(x0, bodyBottom - 2, x1 - x0, fh, tex, th + '-fill').setOrigin(0, 0).setDepth(3);
        }
      }
      if (has(th + '-left')) {
        this.add.image(x0, y, tex, th + '-left').setOrigin(0, wy / gH).setDepth(4);
      }
      const midX = x0 + leftW, midW = Math.max(0, x1 - x0 - leftW - rightW);
      if (midW > 0 && has(th + '-mid')) {
        this.add.tileSprite(midX, y, midW, gH, tex, th + '-mid').setOrigin(0, wy / gH).setDepth(4);
      }
      if (has(th + '-right')) {
        this.add.image(x1, y, tex, th + '-right').setOrigin(1, wy / gH).setDepth(4);
      }
      const z = this.add.zone(x0 + (x1 - x0) / 2, y + 200, x1 - x0, 400);
      this.physics.add.existing(z, true); this.solids.push(z);
      // near parallax only over this ground span, floor-aligned
      const nm = (window.WORLD_META && WORLD_META.parallax && WORLD_META.parallax['near_' + th]);
      if (nm && this.textures.exists('near_' + th) && (x1 - x0) > 180) {
        const ns = this.add.tileSprite(x0, y, x1 - x0, nm.h, 'near_' + th).setOrigin(0, (nm.floor || nm.h) / nm.h).setDepth(2).setAlpha(0.95);
        this.nears.push(ns);
      }
    }
    paintPlat(th, x, y, w) {
      const M = this.tileM, tex = 'tiles', frame = th + '-plat';
      if (this.textures.exists(tex) && this.textures.get(tex).has(frame)) {
        const pH = M.platH || 70, pwy = M.platWalkY || 8;
        this.add.tileSprite(x, y, w, pH, tex, frame).setOrigin(0, pwy / pH).setDepth(5);
      }
      const z = this.add.zone(x + w / 2, y + 8, w, 16); this.physics.add.existing(z, true);
      z.body.checkCollision.down = false; z.body.checkCollision.left = false; z.body.checkCollision.right = false; this.plats.push(z);
    }
    decorate(L) {
      const th = L.theme, rnd = new Phaser.Math.RandomDataGenerator([L.name]);
      const props = {
        port: ['crate', 'crate2', 'barrel-prop', 'sack', 'rope', 'anchor', 'chest-prop', 'torch', 'net', 'ladder'],
        jungle: ['stone', 'stone-face', 'vines', 'torch', 'skull-rocks', 'rocks', 'arch', 'arch2', 'sack', 'jungle-ruin-statue', 'jungle-ruin-arch'],
        cove: ['rocks', 'skull-rocks', 'torch', 'chest-prop', 'barrel-prop', 'anchor', 'cove-gold-chest'],
        ghost: ['crate', 'barrel-prop', 'rope', 'net', 'ladder', 'anchor', 'torch', 'chest-prop'],
      }[th] || ['crate'];
      const tex = 'tiles';
      if (!this.textures.exists(tex)) return;
      L.ground.forEach(([x0, x1, y]) => {
        for (let x = x0 + 90; x < x1 - 70; x += 200 + rnd.between(0, 180)) {
          const k = rnd.pick(props);
          if (!this.textures.get(tex).has(k)) continue;
          const img = this.add.image(x, y + 2, tex, k).setOrigin(0.5, 1).setDepth(6).setFlipX(rnd.frac() < 0.5);
          const targetH = (k.indexOf('ruin') >= 0 || k === 'vines' || k.indexOf('arch') >= 0) ? 110 : 64;
          img.setScale(Math.min(0.85, targetH / img.height));
        }
      });
    }
    itemFrame(kind) {
      const gems = ['ruby', 'emerald', 'sapphire'];
      const gi = (this.items && this.items.length) || 0;
      const map = { coin: 'coin', coins: 'coin-stack', gem: gems[gi % 3], health: 'potion', ammo: 'ammo-pouch', chest: 'chest-closed', life: 'life-hat', heart: 'heart', meat: 'meat', flag: 'flag', barrel: 'barrel' };
      return map[kind] || kind;
    }
    makeItemSprite(kind, x, y) {
      const frame = this.itemFrame(kind);
      const disp = ((window.WORLD_META && WORLD_META.itemDisplay) || {})[frame] || 42;
      if (this.textures.exists('items') && this.textures.get('items').has(frame)) {
        const img = this.add.image(x, y, 'items', frame).setOrigin(0.5, 1).setDepth(12);
        const sc = disp / Math.max(img.width, img.height);
        img.setScale(sc);
        return img;
      }
      return this.add.circle(x, y - 12, 10, 0xf7c534).setDepth(12);
    }
    surf(x) { let best = 600; this.L.ground.forEach(([x0, x1, y]) => { if (x >= x0 && x <= x1) best = Math.min(best, y); }); return best; }
    segAt(x, onPlat) { if (onPlat) { const p = this.L.plats.find(([px, , w]) => x >= px && x <= px + w); if (p) return [p[0] + 15, p[0] + p[2] - 15, p[1]]; } const g = this.L.ground.find(([x0, x1]) => x >= x0 && x <= x1); return g ? [g[0] + 25, g[1] - 25, g[2]] : [x - 100, x + 100, 470]; }
    summon(type, x, initial) {
      const [b0, b1, y] = this.segAt(x); const e = new Ent.Enemy(this, type, x, y - 100, [b0, b1]);
      this.physics.add.collider(e.sp, this.solids); this.enemies.push(e);
      if (!initial) { this.fx.burst(x, y - 40, 0x7dffb9); e.sp.setAlpha(0); this.tweens.add({ targets: e.sp, alpha: e.c.alpha || 1, duration: 400 }); }
      return e;
    }
    addItem(kind, x, y) {
      const img = this.makeItemSprite(kind, x, y);
      const bob = 5 + Math.random() * 3;
      this.tweens.add({ targets: img, y: y - bob, duration: 700 + Math.random() * 200, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      if (kind === 'coin' || kind === 'coins') this.tweens.add({ targets: img, angle: 8, duration: 900, yoyo: true, repeat: -1 });
      this.items.push({ kind, img, x, y });
      return img;
    }
    maybeDrop(x, y) { const r = Math.random(); const k = r < 0.18 ? 'health' : r < 0.36 ? 'ammo' : r < 0.8 ? 'coin' : null; if (k) { const img = this.addItem(k, x, y + 10); this.tweens.add({ targets: img, y: y + 25, duration: 300 }); this.items[this.items.length - 1].y = y + 25; } }
    floatText(x, y, str, col) { const t = T(this, x, y, str, 18, col || '#ffe27a').setDepth(40); this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 900, onComplete: () => t.destroy() }); }
    addScore(n, x, y) { this.registry.inc('score', n); if (x !== undefined) this.floatText(x, y, '+' + n); }
    banner(a, b) {
      const c = this.add.container(W() / 2, 150).setScrollFactor(0).setDepth(50);
      c.add([this.add.rectangle(0, 0, W(), 90, 0x000000, 0.5), T(this, 0, -12, a, 40, '#ffd35a'), T(this, 0, 26, b, 20, '#fff')]);
      c.setAlpha(0); this.tweens.add({ targets: c, alpha: 1, duration: 300, hold: 1600, yoyo: true, onComplete: () => c.destroy() });
    }
    safeY(groundTop) { return (groundTop || 470) - 100; }
    markSafe(x, bottom) {
      const g = this.L.ground.find(([x0, x1, y]) => x > x0 + 40 && x < x1 - 40 && Math.abs(bottom - y) < 12);
      if (g) this.lastSafe = { x, y: this.safeY(g[2]) };
    }
    safeSpawn() {
      const pt = this.spawnPt || this.lastSafe || { x: 120, y: 380 };
      let x = pt.x;
      const g = this.L.ground.find(([x0, x1]) => x >= x0 + 30 && x <= x1 - 30)
        || this.L.ground.find(([x0, x1]) => x >= x0 && x <= x1)
        || this.L.ground[0];
      if (!g) return { x: 120, y: 380 };
      x = Math.max(g[0] + 40, Math.min(g[1] - 40, x));
      return { x, y: this.safeY(g[2]) };
    }
    onPitFall() {
      if (this.over || this._pitFall || this._losing) return;
      const h = this.hero;
      if (!h || h.dead) return;
      this._pitFall = true;
      h.dead = true; h.atkT = 0; h.shootT = 0; h.hurtT = 0;
      if (h.sp.body) { h.sp.setVelocity(0, 0); h.sp.body.allowGravity = false; }
      const cam = this.cameras.main;
      cam.stopFollow();
      const hold = this.lastSafe || this.spawnPt || { x: h.sp.x, y: 380 };
      cam.pan(hold.x, 300, 220, 'Sine.easeOut');
      Snd.play('lose');
      if (this.fx) this.fx.burst(h.sp.x, Math.min(h.sp.y, 500), 0x66ccff);
      after(this, 900, () => this.loseLife());
    }
    spawnShot(owner, x, y, vx, vy, g, dmg, kind) {
      let img;
      if ((kind === 'hex' || kind === 'ghostorb') && this.textures.exists('fx')) {
        const key = kind === 'hex' ? 'greenorb' : 'cyanorb';
        img = this.add.sprite(x, y, 'fx', key + '0').setDepth(25).setBlendMode(Phaser.BlendModes.ADD).setScale(0.7);
        if (this.anims.exists(key + '-fx')) img.play(key + '-fx');
      } else if (kind === 'wave' && this.textures.exists('fx') && this.textures.get('fx').has('shockwave0')) {
        img = this.add.sprite(x, y, 'fx', 'shockwave0').setDepth(18).setBlendMode(Phaser.BlendModes.ADD).setScale(0.55);
      } else {
        img = this.add.image(x, y, kind === 'bullet' ? 'bullet' : (this.textures.exists(kind) ? kind : 'bullet')).setDepth(25);
        if (kind !== 'bullet') { img.setBlendMode(Phaser.BlendModes.ADD); img.setScale(kind === 'hex' ? 1 : 1.1); }
      }
      this.shots.push({ owner, img, vx, vy, g, dmg, kind, life: 3 });
    }
    heroStrike(h, swing) {
      const f = h.face, x0 = f > 0 ? h.sp.x - 5 : h.sp.x - 96, x1 = f > 0 ? h.sp.x + 96 : h.sp.x + 5, y0 = h.sp.y - 70, y1 = h.sp.y + 64;
      if (this._slashSwing !== swing) { this._slashSwing = swing; this.fx.slash(h.sp.x, h.sp.y - 10, f); }
      const hits = (r) => r.x < x1 && r.x + r.w > x0 && r.y < y1 && r.y + r.h > y0;
      const targets = this.enemies.filter((e) => !e.dead); if (this.boss && !this.boss.dead) targets.push(this.boss);
      targets.forEach((e) => { if (e.lastSwing !== swing && hits(e.rect())) { e.lastSwing = swing; e.damage(1, h.sp.x); } });
      this.barrels.forEach((b) => { if (b.hp > 0 && b.x > x0 && b.x < x1 && b.y - 44 < y1 && b.y > y0) this.breakBarrel(b); });
    }
    breakBarrel(b) {
      b.hp = 0; Snd.play('barrel'); this.fx.burst(b.x, b.y - 22, 0xc08040);
      if (this.textures.exists('items') && this.textures.get('items').has('barrel-broken')) b.img.setTexture('items', 'barrel-broken');
      this.tweens.add({ targets: b.img, alpha: 0, y: b.y + 4, duration: 360, onComplete: () => b.img.destroy() });
      const k = Phaser.Math.RND.pick(['health', 'ammo', 'gem', 'coin', 'coins']); this.addItem(k, b.x, b.y - 30);
    }
    slam(x, y) {
      Snd.play('slam'); this.cameras.main.shake(300, 0.012);
      this.fx.play('shockwave', x, y - 8, { scale: 1.15, depth: 18 });
      [-1, 1].forEach((d) => { const img = this.add.rectangle(x + d * 30, y - 8, 40, 16, 0xffffff, 0).setDepth(18); this.shots.push({ owner: 'enemy', img, vx: d * 360, vy: 0, g: 0, dmg: 16, kind: 'wave', life: 0.7 }); });
    }
    collect(it) {
      const h = this.hero, k = it.kind; if (it.dead) return;
      if (k === 'chest' && this.textures.exists('items') && this.textures.get('items').has('chest-open')) {
        it.img.setTexture('items', 'chest-open');
      }
      this.fx.gold(it.x, it.y - 20);
      it.img.destroy(); it.dead = true;
      if (k === 'coin') { this.gold++; this.addScore(10); Snd.play('coin'); }
      else if (k === 'coins') { this.gold += 5; this.addScore(50, it.x, it.y - 20); Snd.play('coin'); }
      else if (k === 'gem') { this.gold += 10; this.addScore(100, it.x, it.y - 20); Snd.play('gem'); }
      else if (k === 'chest') { this.gold += 50; this.addScore(500, it.x, it.y - 20); Snd.play('gem'); }
      else if (k === 'health' || k === 'meat') { const n = k === 'meat' ? 40 : 30; h.hp = Math.min(h.maxHp, h.hp + n); this.floatText(it.x, it.y - 20, '+' + n + ' HP', '#8f8'); Snd.play('health'); }
      else if (k === 'ammo') { h.ammo = Math.min(15, h.ammo + 4); this.floatText(it.x, it.y - 20, '+4 shots', '#cdf'); Snd.play('health'); }
      else if (k === 'life') { this.registry.set('lives', (this.registry.get('lives') || 3) + 1); this.floatText(it.x, it.y - 20, '+1 Life', '#ffe27a'); Snd.play('gem'); }
      else if (k === 'heart') { this.registry.set('heart', 1); h.hp = h.maxHp; this.gold += 25; this.addScore(1000, it.x, it.y - 40); this.banner('THE HEART OF TIDES', 'The sea answers your call'); Snd.play('win'); }
    }
    update(time, dms) {
      const dt = Math.min(dms / 1000, 0.05), k = this.keys, h = this.hero;
      const C = { left: Ctl.left || Tch.left || k.LEFT.isDown || k.A.isDown, right: Ctl.right || Tch.right || k.RIGHT.isDown || k.D.isDown, jump: Ctl.jump || Tch.jump || k.UP.isDown || k.W.isDown || k.SPACE.isDown || k.Z.isDown, attack: Ctl.attack || Tch.attack || k.J.isDown || k.X.isDown, shoot: Ctl.shoot || Tch.shoot || k.K.isDown || k.C.isDown };
      if (this.over) { C.left = C.right = C.jump = C.attack = C.shoot = false; }
      h.update(dt, C);
      const cam = this.cameras.main;
      this.bg.tilePositionX = cam.scrollX * 0.15 / this.bg.tileScaleX;
      if (this.mid) this.mid.tilePositionX = cam.scrollX * 0.38;
      if (this.nears) this.nears.forEach((n) => { n.tilePositionX = cam.scrollX * 0.72; });
      this.water.tilePositionX += dt * 20;
      // pits / off-screen fall: one life, then respawn at checkpoint or last safe ground
      if (!this.over && !this._pitFall && !h.dead && h.sp.y > H + 40) this.onPitFall();
      if (!this.over && h.dead && !this._losing && h.sp.y > H + 200 && !this._pitFall) { this._pitFall = true; after(this, 400, () => this.loseLife()); }
      // checkpoint
      if (!this.flagOn && h.sp.x > this.L.checkpoint) { this.flagOn = true; this.flag.clearTint(); this.spawnPt = { x: this.L.checkpoint, y: this.safeY(this.surf(this.L.checkpoint)) }; this.floatText(this.flag.x, this.flag.y - 60, 'Checkpoint!', '#8ff'); Snd.play('gem'); }
      // enemies
      this.enemies.forEach((e) => e.update(dt)); this.enemies = this.enemies.filter((e) => e.sp.active);
      this.enemies.forEach((e) => { if (!e.dead && e.sp.y > H + 60) { e.dead = true; e.sp.destroy(); } });
      // arena
      const a0 = this.L.arena;
      if (!this.arenaOn && h.sp.x > a0 + 160 && !h.dead) this.startBoss();
      this.boss.update(dt);
      // items
      const hr = h.rect();
      this.items.forEach((it) => { if (!it.dead && Math.abs(it.img.x - (hr.x + hr.w / 2)) < 28 && it.img.y > hr.y - 12 && it.img.y < hr.y + hr.h + 10) this.collect(it); });
      this.items = this.items.filter((it) => !it.dead);
      // shots
      this.shots.forEach((s) => {
        s.vy += s.g * dt; s.img.x += s.vx * dt; s.img.y += s.vy * dt; s.life -= dt; if (s.kind !== 'bullet' && s.kind !== 'wave') s.img.rotation += dt * 8;
        if (s.kind === 'wave') { s.img.y = this.surf(s.img.x) - 18; if (this.surf(s.img.x) > 560) s.life = 0; }
        else if (s.img.y > this.surf(s.img.x) - 2 && s.img.y < this.surf(s.img.x) + 40) { s.life = 0; this.fx.burst(s.img.x, s.img.y, 0xffffff); }
        if (s.owner === 'hero') {
          const ts = this.enemies.filter((e) => !e.dead); if (!this.boss.dead && this.boss.active) ts.push(this.boss);
          for (const e of ts) { const r = e.rect(); if (s.img.x > r.x && s.img.x < r.x + r.w && s.img.y > r.y && s.img.y < r.y + r.h) { e.damage(s.dmg, s.img.x - s.vx * 0.01); s.life = 0; break; } }
          this.barrels.forEach((b) => { if (s.life > 0 && b.hp > 0 && Math.abs(s.img.x - b.x) < 18 && s.img.y > b.y - 44 && s.img.y < b.y) { this.breakBarrel(b); s.life = 0; } });
        } else if (!h.dead) {
          const pad = s.kind === 'wave' ? 10 : 4;
          if (s.img.x > hr.x - pad && s.img.x < hr.x + hr.w + pad && s.img.y > hr.y - pad && s.img.y < hr.y + hr.h + pad) { if (h.damage(s.dmg, s.img.x - s.vx)) { } s.life = s.kind === 'wave' ? s.life : 0; }
        }
        if (s.life <= 0 || s.img.x < cam.scrollX - 200 || s.img.x > cam.scrollX + W() + 200) { s.img.destroy(); s.dead = true; }
      });
      this.shots = this.shots.filter((s) => !s.dead);
      if (Phaser.Input.Keyboard.JustDown(k.P) || Phaser.Input.Keyboard.JustDown(k.ESC)) this.scene.get('UI').togglePause();
      if (Phaser.Input.Keyboard.JustDown(k.M)) { Snd.setMuted(!Snd.muted); const ui = this.scene.get('UI'); if (ui && ui.refreshMute) ui.refreshMute(); }
    }
    startBoss() {
      this.arenaOn = true; const a0 = this.L.arena, cam = this.cameras.main;
      this.arenaWall.body.enable = true; cam.setBounds(a0, 0, this.L.width - a0, H);
      this.hero.lock = 1.6; this.spawnPt = { x: a0 + 100, y: 380 };
      Snd.play('roar'); Snd.music('boss');
      this.banner(this.L.boss.name, this.L.boss.title);
      this.time.delayedCall(1500, () => { this.boss.active = true; });
      // clear leftover regular enemies inside arena
    }
    bossDefeated() {
      this.over = true; Snd.music(null); this.time.delayedCall(600, () => Snd.play('win'));
      this.banner(this.L.final ? 'THE CURSE IS BROKEN!' : 'VILLAIN DEFEATED!', this.L.boss.name + ' has fallen');
      const next = this.levelIndex + 1;
      this.registry.set('ammo', this.hero.ammo);
      save('pg_level', next < LEVELS.length ? next : 0); save('pg_score', this.registry.get('score'));
      this.time.delayedCall(2800, () => fadeTo(this, this.L.final ? 'Victory' : 'LevelDone', { level: this.levelIndex, gold: this.gold }));
    }
    loseLife() {
      if (this.over || this._losing) return;
      this._losing = true;
      const lives = (this.registry.get('lives') ?? 3) - 1;
      this.registry.set('lives', Math.max(0, lives));
      if (lives <= 0) {
        this.over = true; this._pitFall = false; this._losing = false;
        fadeTo(this, 'GameOver', { level: this.levelIndex });
        return;
      }
      const pt = this.safeSpawn();
      const h = this.hero, cam = this.cameras.main;
      if (h.sp.body) { h.sp.body.enable = true; h.sp.body.allowGravity = true; }
      h.respawn(pt.x, pt.y);
      cam.startFollow(h.sp, true, 0.18, 0.18, 0, 40);
      cam.centerOn(pt.x, 300);
      this._pitFall = false;
      after(this, 80, () => { this._losing = false; });
    }
  }

  // ---------------- UI (HUD + touch) ----------------
  class UI extends Phaser.Scene {
    constructor() { super('UI'); }
    create(d) {
      this.g = d.game; this.input.addPointer(3);
      const pad = insets(this);
      // first-touch promotion for desktop
      this.input.on('pointerdown', (p) => {
        if (p.pointerType === 'touch' && !window.PG.touchUI) { window.PG.touchUI = true; this.buildTouch(); if (this.deskHint) this.deskHint.setVisible(false); }
      });

      // ---- HUD ----
      const F = (SPRITE_META && SPRITE_META._ui && SPRITE_META._ui.fills) || {};
      const hpX = 8 + pad.l, hpY = 6 + pad.t;
      this.hpFrame = this.add.image(hpX, hpY, 'ui', 'hud-hp').setOrigin(0).setDisplaySize(330, 330 * 136 / 519);
      const hs = this.hpFrame.displayWidth / 519;
      const hf = F['hud-hp'] || { x: 145, y: 57, w: 368, h: 18 };
      this.hpFill = this.add.image(hpX + hf.x * hs, hpY + hf.y * hs, 'hud-hp-fill').setOrigin(0, 0);
      this.hpFill.setDisplaySize(hf.w * hs, hf.h * hs);
      this._hpFillW = hf.w * hs; this._hpFillH = hf.h * hs;

      const topR = W() - 24 - pad.r, topY = 24 + pad.t;
      this.pauseBtn = this.add.image(topR, topY, 'ui', 'btn-pause').setDisplaySize(44, 44).setInteractive({ useHandCursor: true }).setAlpha(0.92);
      this.pauseBtn.on('pointerdown', () => this.pauseBtn.setTexture('ui', 'btn-pause-press'));
      this.pauseBtn.on('pointerup', () => { this.pauseBtn.setTexture('ui', 'btn-pause'); this.togglePause(); });
      this.pauseBtn.on('pointerout', () => this.pauseBtn.setTexture('ui', 'btn-pause'));
      this.muteBtn = this.add.image(topR - 50, topY, 'ui', Snd.muted ? 'btn-soundoff' : 'btn-sound').setDisplaySize(44, 44).setInteractive({ useHandCursor: true }).setAlpha(0.92);
      this.muteBtn.on('pointerdown', () => this.muteBtn.setTexture('ui', Snd.muted ? 'btn-soundoff-press' : 'btn-sound-press'));
      this.muteBtn.on('pointerup', () => { Snd.setMuted(!Snd.muted); this.refreshMute(); });
      this.muteBtn.on('pointerout', () => this.refreshMute());

      const panelW = 150, panelH = 36;
      const colX = W() - pad.r - 8 - panelW;
      const colY = topY + 28;
      this.goldP = this.add.image(colX, colY, 'ui', 'hud-gold').setOrigin(0, 0).setDisplaySize(panelW, panelH);
      this.ammoP = this.add.image(colX, colY + 40, 'ui', 'hud-ammo').setOrigin(0, 0).setDisplaySize(panelW, panelH);
      this.livesP = this.add.image(colX, colY + 80, 'ui', 'hud-lives').setOrigin(0, 0).setDisplaySize(panelW, 44);
      this.scoreT = T(this, colX + 88, colY + 18, '', 16, '#ffe27a').setOrigin(0.5);
      this.ammoT = T(this, colX + 88, colY + 58, '', 16, '#cde').setOrigin(0.5);
      this.lives = T(this, colX + 96, colY + 102, '', 18, '#fff').setOrigin(0.5);

      const hpRight = hpX + this.hpFrame.displayWidth;
      const avail = colX - hpRight - 16;
      const bossW = Math.min(460, Math.max(280, avail));
      this.bossWrap = this.add.container(hpRight + 8 + bossW / 2, hpY - 2).setVisible(false);
      this.bossFrame = this.add.image(0, 0, 'ui', 'hud-boss').setOrigin(0.5, 0).setDisplaySize(bossW, bossW * 215 / 640);
      const bs = this.bossFrame.displayWidth / 640;
      const bf = F['hud-boss'] || { x: 70, y: 98, w: 530, h: 19 };
      this.bossFill = this.add.image(-this.bossFrame.displayWidth / 2 + bf.x * bs, bf.y * bs, 'hud-boss-fill').setOrigin(0, 0);
      this.bossFill.setDisplaySize(bf.w * bs, bf.h * bs);
      this._bossFillW = bf.w * bs; this._bossFillH = bf.h * bs;
      this.bossName = T(this, 0, 6, '', 15, '#ffe9b0');
      this.bossWrap.add([this.bossFrame, this.bossFill, this.bossName]);

      this.btns = {}; this.joy = null; this.pauseC = null; this.touchLayer = this.add.container(0, 0);
      if (window.PG.touchUI) this.buildTouch();
      this.deskHint = null;

      this.events.once('shutdown', () => { Object.keys(Tch).forEach((k) => Tch[k] = false); });
    }
    refreshMute() {
      if (!this.muteBtn) return;
      this.muteBtn.setTexture('ui', Snd.muted ? 'btn-soundoff' : 'btn-sound');
    }
    buildTouch() {
      if (this.touchBuilt) { this.touchLayer.setVisible(true); return; }
      this.touchBuilt = true;
      const pad = insets(this);
      const size = 88; // game px; ~88*390/540 ≈ 64–90 on a 390-tall phone depending on width
      const hideBtns = useJoy();
      const mk = (k, x, y, sz) => {
        const img = this.add.image(x, y, 'ui', 'btn-' + k).setDisplaySize(sz, sz).setAlpha(0.72);
        this.touchLayer.add(img);
        this.btns[k] = { x, y, r: sz * 0.58, img, key: k, sz };
      };
      if (!hideBtns) {
        mk('left', 70 + pad.l, H - 78 - pad.b, size);
        mk('right', 70 + pad.l + size + 16, H - 78 - pad.b, size);
      }
      mk('attack', W() - 200 - pad.r, H - 72 - pad.b, size + 4);
      mk('jump', W() - 86 - pad.r, H - 118 - pad.b, size + 4);
      mk('shoot', W() - 148 - pad.r, H - 208 - pad.b, size - 10);
      this.touchLayer.setVisible(true);
      // joystick (created lazily / floating)
      this.joy = { active: false, base: null, knob: null, id: null, ox: 0, oy: 0 };
    }
    hideTouch() { if (this.touchLayer) this.touchLayer.setVisible(false); }
    togglePause() {
      if (this.pauseC) { this.pauseC.destroy(); this.pauseC = null; this.scene.resume('Game'); return; }
      this.scene.pause('Game'); Object.keys(Tch).forEach((k) => Tch[k] = false);
      const c = this.pauseC = this.add.container(0, 0);
      c.add(this.add.rectangle(W() / 2, H / 2, W(), H, 0, 0.62));
      c.add(T(this, W() / 2, 110, 'PAUSED', 52, '#ffd35a', { fontFamily: TITLEFONT }));
      if (!window.PG.touchUI) c.add(T(this, W() / 2, 168, kbdHint(), 14, '#ffe9b0'));
      c.add(button(this, W() / 2, 240, 'RESUME', () => this.togglePause(), 280, 'plaque0'));
      c.add(button(this, W() / 2, 310, 'RESTART LEVEL', () => { this.pauseC = null; this.scene.stop('Game'); this.scene.start('Game', { level: this.g.levelIndex }); }, 280, 'plaque2'));
      if (window.PG.touchUI) {
        const lab = useJoy() ? 'MOVEMENT: JOYSTICK' : 'MOVEMENT: BUTTONS';
        c.add(button(this, W() / 2, 380, lab, () => {
          save('pg_joystick', useJoy() ? '0' : '1');
          this.pauseC.destroy(); this.pauseC = null;
          // rebuild touch
          this.touchLayer.removeAll(true); this.btns = {}; this.touchBuilt = false; this.buildTouch();
          this.togglePause();
        }, 320, 'plaque1'));
        c.add(button(this, W() / 2, 450, 'QUIT TO TITLE', () => { this.pauseC = null; Snd.music(null); this.scene.stop('Game'); this.scene.start('Title'); }, 280, 'plaque3'));
      } else {
        c.add(button(this, W() / 2, 380, 'QUIT TO TITLE', () => { this.pauseC = null; Snd.music(null); this.scene.stop('Game'); this.scene.start('Title'); }, 280, 'plaque3'));
      }
      this.input.keyboard.once('keydown-ENTER', () => { if (this.pauseC) this.togglePause(); });
    }
    update() {
      const g = this.g, h = g.hero; if (!h) return;
      const pct = Math.max(0, h.hp) / h.maxHp;
      this.hpFill.setDisplaySize(this._hpFillW * pct, this._hpFillH);
      this.lives.setText('x' + this.registry.get('lives'));
      this.scoreT.setText(String(this.registry.get('score')));
      this.ammoT.setText(String(h.ammo));
      const b = g.boss;
      if (g.arenaOn && b && !b.dead) {
        this.bossWrap.setVisible(true);
        this.bossName.setText(b.info.name);
        const bp = Math.max(0, b.hp) / b.maxHp;
        this.bossFill.setDisplaySize(this._bossFillW * bp, this._bossFillH);
        this.bossFill.setTint(b.phase2 ? 0xe070ff : 0xffffff);
      } else this.bossWrap.setVisible(false);

      // clear per-frame touch state, then sample
      if (window.PG.touchUI && !this.pauseC) this.pollTouch();
    }
    pollTouch() {
      const ps = this.input.manager.pointers.filter((p) => p.isDown);
      Object.keys(Tch).forEach((k) => Tch[k] = false);
      const joyOn = useJoy();
      // buttons
      Object.entries(this.btns).forEach(([k, bt]) => {
        const on = ps.some((p) => (p.x - bt.x) ** 2 + (p.y - bt.y) ** 2 < bt.r * bt.r);
        Tch[k] = on;
        const press = 'btn-' + bt.key + (on ? '-press' : '');
        if (bt.img.frame && bt.img.frame.name !== press) bt.img.setTexture('ui', press);
        bt.img.setAlpha(on ? 1 : 0.7);
      });
      // floating joystick on left half
      if (joyOn) {
        const leftPs = ps.filter((p) => p.x < W() * 0.42 && !this._hitsBtn(p));
        if (!this.joy.active && leftPs.length) {
          const p = leftPs[0];
          this.joy.active = true; this.joy.id = p.id; this.joy.ox = p.x; this.joy.oy = p.y;
          if (!this.joy.base) {
            this.joy.base = this.add.image(p.x, p.y, 'ui', 'joystick-base').setDisplaySize(150, 150).setAlpha(0.7).setDepth(60);
            this.joy.knob = this.add.image(p.x, p.y, 'ui', 'joystick-knob').setDisplaySize(64, 64).setAlpha(0.95).setDepth(61);
          } else { this.joy.base.setPosition(p.x, p.y).setVisible(true); this.joy.knob.setPosition(p.x, p.y).setVisible(true); }
        }
        if (this.joy.active) {
          const p = ps.find((q) => q.id === this.joy.id) || leftPs[0];
          if (!p) { this.joy.active = false; if (this.joy.base) { this.joy.base.setVisible(false); this.joy.knob.setVisible(false); } }
          else {
            const dx = p.x - this.joy.ox, dy = p.y - this.joy.oy;
            const maxR = 54, d = Math.hypot(dx, dy) || 1, k = Math.min(1, maxR / d);
            this.joy.knob.setPosition(this.joy.ox + dx * k, this.joy.oy + dy * k);
            this.joy.base.setAlpha(0.9);
            Tch.left = dx < -18; Tch.right = dx > 18;
            if (dy < -40) Tch.jump = true;
          }
        }
      }
    }
    _hitsBtn(p) {
      return Object.values(this.btns).some((bt) => (p.x - bt.x) ** 2 + (p.y - bt.y) ** 2 < bt.r * bt.r);
    }
  }

  // ---------------- End screens ----------------
  class LevelDone extends Phaser.Scene {
    constructor() { super('LevelDone'); }
    create(d) {
      const L = LEVELS[d.level]; cover(this, this.textures.exists('screen_level_complete') ? 'screen_level_complete' : L.bg, 0.95); this.add.rectangle(W() / 2, H / 2, W(), H, 0, 0.28);
      T(this, W() / 2, 80, 'LEVEL ' + L.id + ' CLEARED!', 50, '#ffd35a', { strokeThickness: 8 });
      this.add.image(W() / 2 - 220, 290, L.boss.portrait).setDisplaySize(150, 225).setTint(0x777777);
      T(this, W() / 2 - 220, 290, '✖', 120, '#c0241c').setAlpha(0.85);
      T(this, W() / 2 + 110, 210, L.boss.name + ' defeated', 26, '#fff');
      T(this, W() / 2 + 110, 260, 'Gold collected: ' + d.gold, 24, '#ffe27a');
      T(this, W() / 2 + 110, 300, 'Score: ' + this.registry.get('score'), 24, '#ffe27a');
      T(this, W() / 2 + 110, 340, 'Lives: ' + this.registry.get('lives'), 24, '#fff');
      Snd.music('calm');
      button(this, W() / 2 + 110, 430, 'NEXT LEVEL', () => fadeTo(this, 'LevelIntro', { level: d.level + 1 }), 280, 'plaque4');
      this.cameras.main.fadeIn(400);
    }
  }
  class GameOver extends Phaser.Scene {
    constructor() { super('GameOver'); }
    create(d) {
      cover(this, this.textures.exists('screen_game_over') ? 'screen_game_over' : LEVELS[d.level].bg, 1); this.add.rectangle(W() / 2, H / 2, W(), H, 0x080010, 0.32);
      T(this, W() / 2, 150, 'YE BE DEFEATED', 60, '#ff6050', { strokeThickness: 9 });
      T(this, W() / 2, 215, 'Even legends sink sometimes, Captain...', 22, '#fff');
      Snd.music(null);
      button(this, W() / 2, 320, 'TRY AGAIN', () => { this.registry.set({ lives: 3, score: this.registry.get('levelScore0') || 0, ammo: 6 }); fadeTo(this, 'Game', { level: d.level }); }, 280, 'plaque2');
      button(this, W() / 2, 400, 'TITLE SCREEN', () => fadeTo(this, 'Title'), 280, 'plaque3');
      this.cameras.main.fadeIn(400);
    }
  }
  class Victory extends Phaser.Scene {
    constructor() { super('Victory'); }
    create() {
      cover(this, this.textures.exists('screen_victory') ? 'screen_victory' : 'title'); this.add.rectangle(W() / 2, H / 2, W(), H, 0, 0.3);
      T(this, W() / 2, 70, 'VICTORY!', 70, '#ffd35a', { strokeThickness: 10 });
      this.add.text(W() / 2, 200, 'Admiral Vane Mortlock crumbles to dust and the Black Tide sinks beneath the waves.\nCaptain Jace Marlow holds the Heart of Tides once more — and the Caribbean stays free.\n\n...for now.', { fontFamily: FONT, fontSize: '21px', color: '#fff', align: 'center', wordWrap: { width: W() - 160 }, stroke: '#000', strokeThickness: 4 }).setOrigin(0.5).setResolution(2);
      T(this, W() / 2, 320, 'Final score: ' + this.registry.get('score'), 30, '#ffe27a');
      ['p_harrow', 'p_zuela', 'p_grimm', 'p_mortlock'].forEach((k, i) => { this.add.image(W() / 2 - 165 + i * 110, 400, k).setDisplaySize(72, 72).setTint(0x888888); });
      Snd.music('sea'); save('pg_level', '0');
      button(this, W() / 2, H - 42, 'PLAY AGAIN', () => fadeTo(this, 'Title'), 300, 'plaque0');
      this.cameras.main.fadeIn(600);
    }
  }
  window.SCENES = [Boot, Title, Story, LevelIntro, Game, UI, LevelDone, GameOver, Victory];
})();
