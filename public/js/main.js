(function () {
  const vw = Math.max(window.innerWidth, window.innerHeight), vh = Math.min(window.innerWidth, window.innerHeight);
  window.GAME_W = Math.round(Math.min(1200, Math.max(960, 540 * (vw / vh))));
  window.PG = Object.assign(window.PG || {}, { scene: null });
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', backgroundColor: '#0b0b12', width: window.GAME_W, height: 540,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, autoRound: false },
    physics: { default: 'arcade', arcade: { gravity: { y: 1500 }, debug: false } },
    input: { activePointers: 4 }, render: { antialias: true, pixelArt: false, roundPixels: false, powerPreference: 'high-performance', mipmapFilter: 'LINEAR' },
    fps: { target: 60 }, scene: window.SCENES,
  });
  window.PG.game = game;
  // test helpers (used by automated tests; harmless in normal play)
  window.PG.warpToArena = () => { const s = PG.scene; s.hero.sp.setPosition(s.L.arena + 200, 380).setVelocity(0, 0); };
  window.PG.state = () => { const s = PG.scene; if (!s || !s.sys.isActive()) return { scene: game.scene.getScenes(true).map((x) => x.sys.settings.key) }; return { scene: game.scene.getScenes(true).map((x) => x.sys.settings.key), level: s.levelIndex, x: Math.round(s.hero.sp.x), hp: s.hero.hp, ammo: s.hero.ammo, enemies: s.enemies.filter((e) => !e.dead).length, bossHp: s.boss.hp, arena: s.arenaOn, bossActive: s.boss.active, score: s.registry.get('score'), fps: Math.round(game.loop.actualFps) }; };
  document.addEventListener('visibilitychange', () => { if (document.hidden && PG.scene && PG.scene.sys.isActive()) { const ui = game.scene.getScene('UI'); if (ui && ui.sys.isActive() && !ui.pauseC) ui.togglePause(); } });
})();
