(function () {
  const CHAR_KEYS = ['hero', 'redcoat', 'thug', 'smuggler', 'cultist', 'drowned', 'skeleton', 'ghost', 'harrow', 'zuela', 'grimm', 'mortlock'];
  const SCREEN_KEYS = {
    title: 'assets/screens/title.webp',
    screen_level_complete: 'assets/screens/level_complete.webp',
    screen_game_over: 'assets/screens/game_over.webp',
    screen_victory: 'assets/screens/victory.webp',
    p_hero: 'assets/screens/p_hero.png',
    p_harrow: 'assets/screens/p_harrow.webp',
    p_zuela: 'assets/screens/p_zuela.webp',
    p_grimm: 'assets/screens/p_grimm.webp',
    p_mortlock: 'assets/screens/p_mortlock.webp',
    'hud-hp-fill': 'assets/ui/hud-hp-fill.png',
    'hud-boss-fill': 'assets/ui/hud-boss-fill.png',
  };
  const RATES = { idle: 8, run: 13, jump: 10, attack: 15, shoot: 15, hurt: 10, death: 10, special: 14 };
  const LOOP = { idle: -1, run: -1 };

  function preload(scene) {
    CHAR_KEYS.forEach((k) => scene.load.atlas(k, 'assets/atlas/' + k + '.png', 'assets/atlas/' + k + '.json'));
    scene.load.atlas('ui', 'assets/atlas/ui.png', 'assets/atlas/ui.json');
    scene.load.atlas('tiles', 'assets/atlas/tiles.png', 'assets/atlas/tiles.json');
    scene.load.atlas('items', 'assets/atlas/items.png', 'assets/atlas/items.json');
    scene.load.atlas('fx', 'assets/atlas/fx.png', 'assets/atlas/fx.json');
    Object.entries(SCREEN_KEYS).forEach(([k, p]) => scene.load.image(k, p));
    ['bg_port', 'bg_jungle', 'bg_cove', 'bg_ghost'].forEach((k) => scene.load.image(k, 'assets/' + k + '.jpg'));
    ['port', 'jungle', 'cove', 'ghost'].forEach((th) => {
      scene.load.image('mid_' + th, 'assets/bg/mid_' + th + '.webp');
      scene.load.image('near_' + th, 'assets/bg/near_' + th + '.webp');
    });
  }

  function makeAnims(scene) {
    const M = window.SPRITE_META || {};
    CHAR_KEYS.forEach((tex) => {
      const meta = M[tex]; if (!meta || !meta.anims) return;
      Object.entries(meta.anims).forEach(([anim, n]) => {
        const key = tex + '-' + anim;
        if (scene.anims.exists(key)) return;
        const frames = [];
        for (let i = 0; i < n; i++) frames.push({ key: tex, frame: anim + i });
        scene.anims.create({ key, frames, frameRate: RATES[anim] || 10, repeat: LOOP[anim] ?? 0 });
      });
    });
    const FX = (window.WORLD_META && window.WORLD_META.fx) || {};
    Object.entries(FX).forEach(([name, info]) => {
      const key = name + '-fx';
      if (scene.anims.exists(key)) return;
      const n = info.n || 4, loop = (name === 'greenorb' || name === 'cyanorb');
      const frames = [];
      for (let i = 0; i < n; i++) frames.push({ key: 'fx', frame: name + i });
      scene.anims.create({ key, frames, frameRate: info.rate || 16, repeat: loop ? -1 : 0 });
    });
  }

  function addBody(sp, tex) {
    const m = (window.SPRITE_META && window.SPRITE_META[tex]) || window.SPRITE_META.hero;
    const sc = m.scale || 1;
    sp.setScale(sc);
    const boss = tex === 'grimm' || tex === 'mortlock' || tex === 'harrow' || tex === 'zuela';
    const targetW = tex === 'grimm' ? 48 : boss ? 36 : 30;
    const targetH = tex === 'grimm' ? 155 : boss ? 136 : 118;
    const bw = Math.round(targetW / sc), bh = Math.round(targetH / sc);
    const ox = Math.round((m.cellW - bw) / 2);
    const oy = m.feetY - bh;
    sp.body.setSize(bw, bh).setOffset(ox, oy);
    return m;
  }

  function flashFrame(tex) {
    const m = window.SPRITE_META && window.SPRITE_META[tex];
    return (m && m.flashFrame) || 2;
  }

  window.Sprites = { CHAR_KEYS, preload, makeAnims, addBody, flashFrame, RATES };
})();
