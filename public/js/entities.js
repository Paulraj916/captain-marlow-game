// Hero, enemies and bosses.
(function () {
  const GRAV = 1500, SPEED = 240, JUMP = 610;
  const FOOT = 0;
  function addBody(sp, tex) { window.Sprites.addBody(sp, tex); }

  // Packed art facing: hero + v3 bosses face RIGHT; regular enemies face LEFT.
  // flipX is true only when the sprite must face the opposite of the atlas art.
  const ART_FACES_RIGHT = { hero: 1, harrow: 1, zuela: 1, grimm: 1, mortlock: 1 };
  function setFlip(sp, face, tex) {
    const right = !!ART_FACES_RIGHT[tex];
    sp.flipX = right ? (face < 0) : (face > 0);
  }

  class Hero {
    constructor(s, x, y) {
      this.s = s; const sp = this.sp = s.physics.add.sprite(x, y, 'hero', 'idle0'); addBody(sp, 'hero');
      sp.setDepth(20); sp.body.setMaxVelocity(500, 950);
      this.hp = 100; this.maxHp = 100; this.ammo = s.registry.get('ammo') ?? 6; this.face = 1;
      this.coyote = 0; this.jumpBuf = 0; this.atkT = 0; this.shootT = 0; this.hurtT = 0; this.inv = 0; this.dead = false; this.swing = 0; this.cut = false;
      this.prev = {}; this.lock = 0;
    }
    get x() { return this.sp.x; } get y() { return this.sp.y; }
    rect() { const b = this.sp.body; return { x: b.x, y: b.y, w: b.width, h: b.height }; }
    update(dt, C) {
      const sp = this.sp, b = sp.body, s = this.s;
      const pressed = (k) => C[k] && !this.prev[k];
      const jp = pressed('jump'), ap = pressed('attack'), shp = pressed('shoot');
      this.prev = { jump: C.jump, attack: C.attack, shoot: C.shoot };
      if (this.dead) { sp.setVelocityX(sp.body.velocity.x * 0.9); return; }
      const ground = b.blocked.down || b.touching.down;
      this.coyote = ground ? 0.1 : this.coyote - dt;
      this.jumpBuf = jp ? 0.14 : this.jumpBuf - dt;
      this.inv -= dt; this.hurtT -= dt; this.atkT -= dt; this.shootT -= dt; this.lock -= dt;
      const locked = this.lock > 0;
      let mv = locked ? 0 : (C.right ? 1 : 0) - (C.left ? 1 : 0);
      if (this.hurtT > 0.15) mv = 0;
      if (mv && this.atkT <= 0) this.face = mv;
      let tv = mv * SPEED; if (this.atkT > 0 && ground) tv *= 0.3; if (this.shootT > 0 && ground) tv = 0;
      if (this.hurtT <= 0.15) { const vx = b.velocity.x; sp.setVelocityX(ground ? tv : vx + (tv - vx) * Math.min(1, dt * 10)); }
      if (!locked && this.jumpBuf > 0 && this.coyote > 0) { sp.setVelocityY(-JUMP); this.jumpBuf = 0; this.coyote = 0; this.cut = false; Snd.play('jump'); this.s.fx.dust(sp.x, b.bottom); }
      if (!C.jump && b.velocity.y < -200 && !this.cut) { sp.setVelocityY(b.velocity.y * 0.5); this.cut = true; }
      if (!locked && ap && this.atkT <= -0.05 && this.shootT <= 0) { this.atkT = 0.42; this.swing++; sp.play('hero-attack'); Snd.play('swish'); }
      if (this.atkT > 0.12 && this.atkT < 0.36) s.heroStrike(this, this.swing);
      if (!locked && shp && this.shootT <= -0.1 && this.atkT <= 0) {
        if (this.ammo > 0) {
          this.ammo--; this.shootT = 0.36; this._shot = false; sp.play('hero-shoot'); Snd.play('shoot');
          const flash = (Sprites.flashFrame && Sprites.flashFrame('hero')) || 3;
          const ev = (anim, frame) => {
            if (this._shot) return;
            const fn = (frame && (frame.textureFrame || frame.frameName || frame.name)) + '';
            if (fn === 'shoot' + flash || (typeof frame.index === 'number' && frame.index === flash)) {
              this._shot = true;
              if (!this.dead) s.spawnShot('hero', sp.x + this.face * 58, sp.y - 18, this.face * 820, 0, 0, 2, 'bullet'); s.fx.muzzle(sp.x + this.face * 52, sp.y - 18, this.face);
            }
          };
          sp.once('animationcomplete-hero-shoot', () => { if (!this._shot && !this.dead) s.spawnShot('hero', sp.x + this.face * 58, sp.y - 18, this.face * 820, 0, 0, 2, 'bullet'); s.fx.muzzle(sp.x + this.face * 52, sp.y - 18, this.face); });
          sp.on('animationupdate', ev);
          s.time.delayedCall(400, () => sp.off('animationupdate', ev));
          // fallback timing if the event is missed
          s.time.delayedCall((flash + 0.4) / 15 * 1000, () => {
            if (!this._shot && !this.dead && this.shootT > 0) {
              this._shot = true;
              s.spawnShot('hero', sp.x + this.face * 58, sp.y - 18, this.face * 820, 0, 0, 2, 'bullet'); s.fx.muzzle(sp.x + this.face * 52, sp.y - 18, this.face);
            }
          });
        } else { Snd.play('clang'); s.floatText(sp.x, sp.y - 70, 'No shot!', '#ffd'); this.shootT = 0.3; }
      }
      setFlip(sp, this.face, 'hero');
      // anim
      if (this.hurtT > 0) sp.play('hero-hurt', true);
      else if (this.atkT > 0) { }
      else if (this.shootT > 0) { }
      else if (!ground) {
        sp.anims.stop();
        const vy = b.velocity.y;
        if (this.coyote < 0.05 && vy < -220) sp.setFrame('jump1');
        else if (vy < -80) sp.setFrame('jump1');
        else if (vy < 140) sp.setFrame('jump2');
        else sp.setFrame('jump3');
        // takeoff pose just after leaving the ground
        if (vy < 0 && this.coyote > 0.02) sp.setFrame('jump0');
      }
      else if (Math.abs(b.velocity.x) > 20) sp.play('hero-run', true);
      else sp.play('hero-idle', true);
      sp.setAlpha(this.inv > 0 && !this.dead ? (Math.floor(this.inv * 20) % 2 ? 0.35 : 1) : 1);
      if (ground && b.velocity.y >= 0) s.markSafe(sp.x, b.bottom);
    }
    damage(n, fromX) {
      if (this.dead || this.inv > 0 || this.s.god) return false;
      this.hp = Math.max(0, this.hp - n); this.inv = 1.0; this.hurtT = 0.35; this.atkT = 0;
      const d = Math.sign(this.sp.x - fromX) || 1; this.sp.setVelocity(d * 230, -260);
      Snd.play('hurt'); this.s.cameras.main.shake(120, 0.006); this.s.fx.burst(this.sp.x, this.sp.y - 10, 0xff5040);
      if (this.hp <= 0) this.die();
      return true;
    }
    die() { if (this.dead) return; this.dead = true; this.sp.play('hero-death'); Snd.play('lose'); (window.PGAfter || ((s, ms, fn) => s.time.delayedCall(ms, fn)))(this.s, 1400, () => this.s.loseLife()); }
    respawn(x, y) { this.dead = false; this.hp = this.maxHp; this.inv = 2; this.hurtT = 0; this.atkT = 0; this.shootT = 0; this.lock = 0;
      if (this.sp.body) { this.sp.body.allowGravity = true; this.sp.body.enable = true; }
      this.sp.setPosition(x, y).setVelocity(0, 0).setAlpha(1).setVisible(true);
      this.sp.play('hero-idle'); }
  }

  const TYPES = {
    redcoat: { tex: 'redcoat', hp: 3, speed: 95, dmg: 12, range: 70, cd: 1.0, windup: 0.32 },
    marine: { tex: 'redcoat', hp: 2, speed: 70, dmg: 10, range: 60, cd: 2.0, windup: 0.45, ranged: 'bullet', anim: 'attack', rangeR: 420, tint: 0xffe0d0 },
    thug: { tex: 'thug', hp: 2, speed: 115, dmg: 10, range: 55, cd: 0.9, windup: 0.28 },
    smuggler: { tex: 'smuggler', hp: 3, speed: 110, dmg: 12, range: 65, cd: 0.95, windup: 0.3 },
    cultist: { tex: 'cultist', hp: 2, speed: 75, dmg: 10, range: 55, cd: 1.9, windup: 0.4, ranged: 'hex', anim: 'attack', rangeR: 400 },
    drowned: { tex: 'drowned', hp: 4, speed: 70, dmg: 14, range: 70, cd: 1.2, windup: 0.4 },
    pirate: { tex: 'thug', hp: 3, speed: 120, dmg: 12, range: 70, cd: 1.0, windup: 0.3, ranged: 'bullet', anim: 'attack', rangeR: 380, mix: true, tint: 0xffc8a0 },
    skeleton: { tex: 'skeleton', hp: 3, speed: 115, dmg: 14, range: 70, cd: 0.9, windup: 0.3 },
    ghost: { tex: 'ghost', hp: 3, speed: 95, dmg: 14, range: 75, cd: 1.4, windup: 0.35, ranged: 'ghostorb', anim: 'attack', rangeR: 380, mix: true, alpha: 1 },
  };

  class Enemy {
    constructor(s, type, x, y, bounds) {
      const c = this.c = TYPES[type]; this.s = s; this.type = type;
      const sp = this.sp = s.physics.add.sprite(x, y, c.tex, 'idle0'); addBody(sp, c.tex); sp.setDepth(15);
      if (c.alpha) sp.setAlpha(c.alpha); if (c.tint) sp.setTint(c.tint);
      this.hp = c.hp; this.bounds = bounds; this.dir = Math.random() < 0.5 ? -1 : 1; this.face = this.dir;
      this.cd = 0.5 + Math.random(); this.atk = null; this.hurtT = 0; this.dead = false; this.lastSwing = -1; this.pause = 0;
      setFlip(sp, this.face, c.tex);
    }
    rect() { const b = this.sp.body; return { x: b.x, y: b.y, w: b.width, h: b.height }; }
    update(dt) {
      if (this.dead) return; const s = this.s, sp = this.sp, h = s.hero, c = this.c;
      const dx = h.sp.x - sp.x, adx = Math.abs(dx), dy = h.sp.body.bottom - sp.body.bottom;
      this.cd -= dt;
      if (this.hurtT > 0) { this.hurtT -= dt; sp.play(c.tex + '-hurt', true); sp.setVelocityX(sp.body.velocity.x * 0.9); setFlip(sp, this.face, c.tex); return; }
      if (this.atk) { this.face = Math.sign(dx) || this.face; this.runAttack(dt); setFlip(sp, this.face, c.tex); return; }
      const aware = !h.dead && adx < 400 && Math.abs(dy) < 130;
      let vx = 0;
      if (aware) {
        // Face and close on the hero while he is in aggro; patrol only when he is far.
        this.face = Math.sign(dx) || 1;
        const stopAt = (c.ranged && !c.mix) ? Math.max(c.range, 150) : c.range;
        const useRanged = c.ranged && adx > 140 && adx < (c.rangeR || 400) && Math.abs(dy) < 70 && (!c.mix || Math.random() < 0.02);
        if (useRanged && this.cd <= 0) this.startAttack('ranged');
        else if (adx <= c.range && Math.abs(dy) < 55 && this.cd <= 0) this.startAttack('melee');
        else if (adx > stopAt) vx = this.face * c.speed;
      } else {
        this.pause -= dt;
        if (this.pause > 0) vx = 0; else { vx = this.dir * c.speed * 0.45; if (Math.random() < 0.004) this.pause = 1 + Math.random(); }
        this.face = this.dir;
      }
      const [bx0, bx1] = this.bounds;
      if ((sp.x <= bx0 && vx < 0) || (sp.x >= bx1 && vx > 0)) { vx = 0; if (!aware) this.dir *= -1; }
      sp.setVelocityX(vx); setFlip(sp, this.face, c.tex);
      if (!this.atk) sp.play(c.tex + (Math.abs(vx) > 5 ? '-run' : '-idle'), true);
    }
    startAttack(kind) { this.atk = { kind, t: 0, started: false, hit: false }; this.sp.setVelocityX(0); this.sp.anims.stop(); this.sp.setFrame('attack0'); }
    runAttack(dt) {
      const a = this.atk, c = this.c, sp = this.sp, s = this.s; a.t += dt; sp.setVelocityX(0);
      this.face = Math.sign(s.hero.sp.x - sp.x) || this.face; setFlip(sp, this.face, c.tex);
      const w = c.windup;
      if (a.t < w) { sp.setTintFill && (Math.floor(a.t * 16) % 2 ? sp.setTint(0xffb0b0) : (c.tint ? sp.setTint(c.tint) : sp.clearTint())); return; }
      if (c.tint) sp.setTint(c.tint); else sp.clearTint();
      if (!a.started) {
        a.started = true;
        sp.play(c.tex + '-attack');
        if (a.kind === 'ranged') {
          const f = this.face;
          s.time.delayedCall(140, () => {
            if (this.dead) return;
            if (c.ranged === 'bullet') { Snd.play('shoot'); s.spawnShot('enemy', sp.x + f * 50, sp.y - 12, f * 480, 0, 0, c.dmg, 'bullet'); }
            else { Snd.play('magic'); const dx = s.hero.sp.x - sp.x; s.spawnShot('enemy', sp.x + f * 20, sp.y - 30, Phaser.Math.Clamp(dx * 1.1, -380, 380), -380, 700, c.dmg, c.ranged); }
          });
        } else { Snd.play('swish'); }
      }
      if (a.kind === 'melee' && !a.hit && a.t > w + 0.08 && a.t < w + 0.28) {
        const h = s.hero, hr = h.rect(), reach = (c.range + 15) * 1.2 * (this.scaleK || 1);
        const x0 = this.face > 0 ? sp.x : sp.x - reach, x1 = this.face > 0 ? sp.x + reach : sp.x;
        if (hr.x < x1 && hr.x + hr.w > x0 && hr.y < sp.body.bottom && hr.y + hr.h > sp.body.y) { if (h.damage(c.dmg, sp.x)) a.hit = true; }
      }
      if (a.t > w + 0.42) { this.atk = null; this.cd = c.cd * (0.8 + Math.random() * 0.4); }
    }
    damage(n, fromX) {
      if (this.dead) return; this.hp -= n; this.s.fx.burst(this.sp.x, this.sp.y - 15, 0xffffff);
      Snd.play('hit');
      if (this.hp <= 0) return this.die();
      this.atk = null; this.hurtT = 0.3; this.sp.setVelocity(Math.sign(this.sp.x - fromX) * 160, -120);
    }
    die() {
      this.dead = true; this.sp.setVelocityX(Math.sign(this.sp.x - this.s.hero.sp.x) * 120); this.sp.play(this.c.tex + '-death'); Snd.play('enemyDie');
      this.s.addScore(100, this.sp.x, this.sp.y - 60); this.s.maybeDrop(this.sp.x, this.sp.y);
      this.s.tweens.add({ targets: this.sp, alpha: 0, delay: 1300, duration: 500, onComplete: () => this.sp.destroy() });
    }
  }

  const BOSS = {
    harrow: { tex: 'harrow', hp: 24, speed: 150, dmg: 15, range: 85, scale: 1.05 },
    zuela: { tex: 'zuela', hp: 24, speed: 120, dmg: 14, range: 70, scale: 1.05 },
    grimm: { tex: 'grimm', hp: 30, speed: 85, dmg: 22, range: 105, scale: 1.35 },
    mortlock: { tex: 'mortlock', hp: 40, speed: 140, dmg: 18, range: 90, scale: 1.2 },
  };

  class Boss extends Enemy {
    constructor(s, type, x, y, info, arena) {
      super(s, 'redcoat', x, y, arena); // base init, then override
      this.sp.destroy();
      const c = this.c = Object.assign({ windup: 0.3, cd: 0 }, BOSS[type]); this.type = type; this.info = info;
      const sp = this.sp = s.physics.add.sprite(x, y, c.tex, 'idle0'); addBody(sp, c.tex); sp.setDepth(16);
      this.scaleK = c.scale / 0.9;
      this.hp = this.maxHp = c.hp; this.active = false; this.q = []; this.phase2 = false; this.summoned = false; this.inv = 0;
    }
    update(dt) {
      if (this.dead) return; const sp = this.sp, s = this.s, h = s.hero;
      this.inv -= dt;
      if (!this.active || h.dead) { sp.setVelocityX(0); sp.play(this.c.tex + '-idle', true); if (h.dead) this.q = []; setFlip(sp, this.face, this.c.tex); return; }
      this.faceHero();
      if (!this.q.length) this.plan();
      const st = this.q[0];
      if (!st.begun) { st.begun = true; st.t = 0; st.start && st.start(); }
      st.t += dt; st.tick && st.tick(dt);
      if (st.t >= st.dur || (st.until && st.until())) { st.end && st.end(); this.q.shift(); }
      const [a0, a1] = this.bounds; if (sp.x < a0) sp.x = a0; if (sp.x > a1) sp.x = a1;
      setFlip(sp, this.face, this.c.tex);
    }
    faceHero() { this.face = Math.sign(this.s.hero.sp.x - this.sp.x) || 1; }
    dist() { return Math.abs(this.s.hero.sp.x - this.sp.x); }
    // ---- step builders ----
    idle(d) { return { dur: d, start: () => { this.sp.setVelocityX(0); this.sp.play(this.c.tex + '-idle', true); }, tick: () => this.faceHero() }; }
    walk(maxT, near, speedK = 1) { return { dur: maxT, tick: () => { this.faceHero(); this.sp.setVelocityX(this.face * this.c.speed * speedK * (this.phase2 ? 1.25 : 1)); this.sp.play(this.c.tex + '-run', true); }, until: () => this.dist() < near, end: () => this.sp.setVelocityX(0) }; }
    windup(d, frame) { return { dur: d * (this.phase2 ? 0.75 : 1), start: () => { this.faceHero(); this.sp.setVelocityX(0); this.sp.anims.stop(); this.sp.setFrame(frame || 'attack0'); if (!this.sp.frame || !this.sp.frame.name) this.sp.setFrame('attack0'); }, tick: () => this.sp.setTint(Math.floor(this.q[0].t * 14) % 2 ? 0xff8080 : 0xffffff), end: () => this.sp.clearTint() }; }
    swing(dmg, reach) {
      let hit = false;
      return { dur: 0.46, start: () => { this.sp.play(this.c.tex + '-attack'); Snd.play('swish'); this.sp.setVelocityX(this.face * 60); }, tick: () => {
        const t = this.q[0].t; if (hit || t < 0.1 || t > 0.34) return;
        const h = this.s.hero, hr = h.rect(), sp = this.sp, R = reach || this.c.range * 1.2 * this.scaleK;
        const x0 = this.face > 0 ? sp.x : sp.x - R, x1 = this.face > 0 ? sp.x + R : sp.x;
        if (hr.x < x1 && hr.x + hr.w > x0 && hr.y < sp.body.bottom && hr.y + hr.h > sp.body.y - 20) { if (h.damage(dmg || this.c.dmg, sp.x)) hit = true; }
      }, end: () => this.sp.setVelocityX(0) };
    }
    dash(spd, d, dmg) {
      let hit = false;
      return { dur: d, start: () => { this.faceHero(); this.sp.play(this.c.tex + '-special'); Snd.play('swish'); }, tick: () => {
        this.sp.setVelocityX(this.face * spd); if (Math.random() < 0.5) this.s.fx.dust(this.sp.x, this.sp.body.bottom);
        const h = this.s.hero, hr = h.rect(), r = this.rect();
        if (!hit && hr.x < r.x + r.w + 40 && hr.x + hr.w > r.x - 40 && hr.y < r.y + r.h && hr.y + hr.h > r.y) { if (h.damage(dmg, this.sp.x)) hit = true; }
      }, end: () => this.sp.setVelocityX(0) };
    }
    cast(fn, anim) { return { dur: 0.45, start: () => { this.faceHero(); this.sp.setVelocityX(0); this.sp.play(this.c.tex + '-' + (anim || 'special')); Snd.play('magic'); fn(); } }; }
    teleport(toX) {
      return { dur: 0.7, start: () => { this.sp.setVelocityX(0); this.s.fx.burst(this.sp.x, this.sp.y, 0xb060ff); this.s.tweens.add({ targets: this.sp, alpha: 0, duration: 250 }); this.inv = 0.7; },
        tick: () => { if (!this.q[0].moved && this.q[0].t > 0.3) { this.q[0].moved = true; this.sp.x = Phaser.Math.Clamp(toX(), this.bounds[0], this.bounds[1]); this.faceHero(); this.s.tweens.add({ targets: this.sp, alpha: 1, duration: 250 }); this.s.fx.burst(this.sp.x, this.sp.y, 0xb060ff); } } };
    }
    leap() {
      let landed = false, air = false;
      return { dur: 2.0, start: () => { this.faceHero(); const dx = this.s.hero.sp.x - this.sp.x; this.sp.setVelocity(Phaser.Math.Clamp(dx * 1.2, -420, 420), -720); this.sp.play(this.c.tex + '-special'); },
        tick: () => { const g = this.sp.body.blocked.down; if (!g) air = true; if (air && g && !landed) { landed = true; this.sp.setVelocityX(0); this.s.slam(this.sp.x, this.sp.body.bottom); this.q[0].dur = this.q[0].t + 0.5; this.sp.play(this.c.tex + '-idle'); } else if (!landed) this.sp.play(this.c.tex + '-special', true); } };
    }
    orbs(n, speed) {
      return () => { const s = this.s, sp = this.sp, h = s.hero; const base = Math.atan2(h.sp.y - 10 - (sp.y - 30), h.sp.x - sp.x);
        for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.22; s.spawnShot('enemy', sp.x + this.face * 30, sp.y - 30, Math.cos(a) * speed, Math.sin(a) * speed, 0, 14, 'ghostorb'); } };
    }
    shipSweep() {
      const s = this.s, sp = this.sp, f = this.face || 1;
      const tex = s.textures.exists('mortlock_ship') ? 'mortlock_ship' : null;
      const img = tex ? s.add.image(sp.x + f * 40, sp.y - 40, tex) : s.add.image(sp.x + f * 40, sp.y - 40, 'mortlock', 'special2');
      img.setDepth(28).setScale(tex ? 0.55 : 1.15).setAlpha(0.92); setFlip(img, f, 'mortlock'); if (tex) img.setFlipX(f < 0);
      s.cameras.main.shake(250, 0.01); Snd.play('roar');
      const vx = f * 280;
      s.tweens.add({
        targets: img, x: img.x + f * 900, duration: 1800, onUpdate: () => {
          const h = s.hero; if (!h || h.dead) return;
          const hr = h.rect();
          if (img.x > hr.x - 40 && img.x < hr.x + hr.w + 40 && Math.abs(img.y - (hr.y + hr.h / 2)) < 70) h.damage(16, img.x);
        }, onComplete: () => img.destroy()
      });
    }
    plan() {
      const d = this.dist(), r = Math.random(), T = this.type, A = this.bounds, h = this.s.hero;
      const P = (...st) => this.q.push(...st);
      if (!this.phase2 && this.hp <= this.maxHp / 2) { this.phase2 = true; this.s.floatText(this.sp.x, this.sp.y - 110, 'ENRAGED!', '#ff6060'); Snd.play('roar'); this.s.cameras.main.shake(300, 0.01); }
      if (T === 'harrow') {
        if (d > 260 && r < 0.6) P(this.windup(0.5, 'attack1'), this.dash(560, 0.5, 20), this.idle(0.5));
        else if (r < 0.75) P(this.walk(2, 80), this.windup(0.28), this.swing(), ...(this.phase2 ? [this.windup(0.15), this.swing()] : []), this.idle(0.55));
        else P(this.walk(0.4, 0, -1), this.idle(0.3));
      } else if (T === 'zuela') {
        const hex = () => { const s = this.s, sp = this.sp; const dx = h.sp.x - sp.x; const n = this.phase2 ? 5 : 3; for (let i = 0; i < n; i++) s.spawnShot('enemy', sp.x, sp.y - 40, Phaser.Math.Clamp(dx, -420, 420) * (0.55 + i * 0.22), -420 - i * 40, 800, 14, 'hex'); };
        if (d < 110 && r < 0.6) P(this.windup(0.25), this.swing(14, 80), this.idle(0.3), this.teleport(() => h.sp.x + (h.sp.x - A[0] > (A[1] - A[0]) / 2 ? -330 : 330)));
        else if (r < 0.55) P(this.windup(0.35, 'special0'), this.cast(hex), this.idle(0.8));
        else if (r < 0.8) P(this.teleport(() => h.sp.x + (Math.random() < 0.5 ? -300 : 300)), this.windup(0.3, 'special0'), this.cast(hex), this.idle(0.6));
        else P(this.walk(1.2, 80), this.windup(0.25), this.swing(14, 80), this.idle(0.5));
      } else if (T === 'grimm') {
        if (r < 0.35 || d > 320) P(this.windup(0.45, 'special0'), this.leap(), this.idle(0.5));
        else P(this.walk(2.5, 100), this.windup(0.5), this.swing(22, 125), this.idle(0.8));
      } else if (T === 'mortlock') {
        if (this.phase2 && !this.summoned) { this.summoned = true; P(this.teleport(() => (A[0] + A[1]) / 2 + 200), this.cast(() => { this.s.summon('skeleton', A[0] + 150); this.s.summon('skeleton', A[1] - 100); }), this.idle(1.0)); return; }
        if (r < 0.22) P(this.windup(0.4, 'special0'), this.cast(this.orbs(this.phase2 ? 5 : 3, 330)), this.idle(0.7));
        else if (r < 0.38) P(this.windup(0.45, 'special0'), this.cast(() => this.shipSweep()), this.idle(0.9));
        else if (r < 0.5) P(this.teleport(() => h.sp.x - h.face * 90), this.windup(0.3), this.swing(), this.idle(0.5));
        else if (r < 0.65 && d > 220) P(this.windup(0.45, 'special0'), this.dash(600, 0.45, 20), this.idle(0.5));
        else P(this.walk(2, 85), this.windup(0.25), this.swing(), this.windup(0.15), this.swing(), this.idle(0.6));
      }
    }
    damage(n, fromX) {
      if (this.dead || !this.active || this.inv > 0) return; this.hp -= n; this.inv = 0.12;
      this.s.fx.burst(this.sp.x, this.sp.y - 20, 0xffffff); Snd.play('hit'); this.s.cameras.main.shake(80, 0.004);
      this.sp.setTintFill(0xffffff); this.s.time.delayedCall(70, () => !this.dead && this.sp.clearTint());
      if (this.hp <= 0) this.die();
    }
    die() {
      this.dead = true; this.q = []; this.sp.clearTint(); this.sp.setVelocity(0, 0); this.sp.play(this.c.tex + '-death'); Snd.play('roar');
      this.s.fx.play('deathsmoke', this.sp.x, this.sp.y - 10, { scale: 1.35, depth: 28 });
      this.s.cameras.main.shake(400, 0.012); this.s.addScore(2000, this.sp.x, this.sp.y - 90); this.s.bossDefeated();
    }
  }
  window.Ent = { Hero, Enemy, Boss, TYPES, BOSS, FOOT };
})();
