// Procedural environment / pickup / fx textures (drawn once at boot).
(function () {
  function rnd(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function mk(scene, key, w, h, fn) { const t = scene.textures.createCanvas(key, w, h); fn(t.getContext(), w, h); t.refresh(); }
  const TH = {
    port: { g: '#5c3d24', g2: '#7a5232', top: '#9a6a3c', top2: '#6e4a2a', plat: '#8a5d34', water: ['#1d8fa8', '#58c6d6'], mid: 'rgba(40,52,70,0.55)' },
    jungle: { g: '#3b2a1c', g2: '#523a26', top: '#4f8a2b', top2: '#2f5e1a', plat: '#6f7468', water: ['#2e5d3a', '#5d8f4a'], mid: 'rgba(15,45,25,0.6)' },
    cove: { g: '#3a3946', g2: '#4f4d5e', top: '#8b8172', top2: '#5e584d', plat: '#6e5136', water: ['#138a8a', '#55d4c4'], mid: 'rgba(30,25,45,0.6)' },
    ghost: { g: '#23262d', g2: '#30343d', top: '#3f4650', top2: '#1f8a6a', plat: '#40464f', water: ['#0f2230', '#2e6c70'], mid: 'rgba(10,20,30,0.65)' },
  };
  function build(scene) {
    Object.entries(TH).forEach(([k, c]) => {
      const r = rnd(k.length * 999 + 7);
      mk(scene, 'g_' + k, 64, 64, (x) => {
        x.fillStyle = c.g; x.fillRect(0, 0, 64, 64);
        if (k === 'port' || k === 'ghost') {
          for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? c.g2 : c.g; x.fillRect(0, i * 16, 64, 15); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, i * 16 + 15, 64, 1); }
          x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(30, 0, 2, 64);
          x.fillStyle = k === 'ghost' ? 'rgba(80,255,180,0.35)' : '#2a1a0e'; for (let i = 0; i < 4; i++) { x.fillRect(4, i * 16 + 6, 2, 2); x.fillRect(58, i * 16 + 6, 2, 2); }
          if (k === 'ghost') { x.strokeStyle = 'rgba(60,255,170,0.25)'; x.lineWidth = 1; x.beginPath(); x.moveTo(10, 20); x.lineTo(18, 30); x.lineTo(14, 44); x.stroke(); }
        } else {
          for (let i = 0; i < 9; i++) { x.fillStyle = r() > 0.5 ? c.g2 : 'rgba(0,0,0,0.25)'; x.beginPath(); x.ellipse(r() * 64, r() * 64, 4 + r() * 7, 3 + r() * 4, 0, 0, 7); x.fill(); }
          if (k === 'cove') for (let i = 0; i < 5; i++) { x.fillStyle = '#9aa58a'; x.beginPath(); x.arc(r() * 64, r() * 64, 1.5 + r() * 2, 0, 7); x.fill(); }
        }
      });
      mk(scene, 'gt_' + k, 64, 18, (x) => {
        if (k === 'jungle') {
          x.fillStyle = c.top2; x.fillRect(0, 6, 64, 12); x.fillStyle = c.top; x.fillRect(0, 4, 64, 8);
          for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? c.top : '#6fae3a'; x.beginPath(); const px = i * 4 + 1; x.moveTo(px, 6); x.lineTo(px + 2, 0 + (i % 3)); x.lineTo(px + 4, 6); x.fill(); }
        } else if (k === 'cove') {
          x.fillStyle = c.top2; x.fillRect(0, 4, 64, 14); x.fillStyle = c.top; x.fillRect(0, 2, 64, 9);
          for (let i = 0; i < 6; i++) { x.fillStyle = '#b3a890'; x.fillRect(r() * 60, 3 + r() * 5, 4, 2); }
        } else {
          x.fillStyle = c.top; x.fillRect(0, 2, 64, 12); x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(0, 2, 64, 2);
          x.fillStyle = c.top2; x.fillRect(0, 14, 64, 4); x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(31, 2, 2, 12);
          if (k === 'ghost') { x.fillStyle = 'rgba(90,255,190,0.5)'; x.fillRect(0, 14, 64, 1); }
        }
      });
      mk(scene, 'pl_' + k, 64, 22, (x) => {
        x.fillStyle = '#1a1210'; x.fillRect(0, 0, 64, 22);
        x.fillStyle = c.plat; x.fillRect(1, 1, 62, 18);
        x.fillStyle = 'rgba(255,255,255,0.18)'; x.fillRect(1, 1, 62, 3);
        x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(1, 16, 62, 3); x.fillRect(31, 1, 2, 18);
        if (k === 'jungle') { x.fillStyle = '#4f8a2b'; for (let i = 0; i < 6; i++) x.fillRect(r() * 56, 0, 8, 3); }
        if (k === 'port' || k === 'cove') { x.fillStyle = '#c8a76a'; x.fillRect(10, 0, 3, 22); x.fillRect(50, 0, 3, 22); }
      });
      mk(scene, 'w_' + k, 128, 64, (x) => {
        const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, c.water[1]); gr.addColorStop(0.3, c.water[0]); gr.addColorStop(1, '#050a12');
        x.fillStyle = gr; x.beginPath(); x.moveTo(0, 8);
        for (let i = 0; i <= 128; i += 4) x.lineTo(i, 8 + Math.sin(i / 128 * Math.PI * 4) * 4);
        x.lineTo(128, 64); x.lineTo(0, 64); x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 128; i += 4) x.lineTo(i, 8 + Math.sin(i / 128 * Math.PI * 4) * 4); x.stroke();
      });
      // mid-ground silhouette parallax layer
      mk(scene, 'mid_' + k, 1024, 540, (x) => {
        x.fillStyle = c.mid; x.strokeStyle = c.mid;
        if (k === 'port') {
          for (let i = 0; i < 9; i++) { const bx = i * 115 + r() * 30, bh = 80 + r() * 90; x.fillRect(bx, 470 - bh, 80 + r() * 30, bh + 80); x.beginPath(); x.moveTo(bx - 8, 470 - bh); x.lineTo(bx + 50, 470 - bh - 40); x.lineTo(bx + 110, 470 - bh); x.fill(); }
          for (let i = 0; i < 4; i++) { const mx = 120 + i * 260; x.fillRect(mx, 120, 6, 360); x.fillRect(mx - 50, 170, 106, 4); x.fillRect(mx - 35, 250, 76, 4); x.lineWidth = 1.5; x.beginPath(); x.moveTo(mx, 120); x.lineTo(mx - 90, 440); x.moveTo(mx, 120); x.lineTo(mx + 90, 440); x.stroke(); }
        } else if (k === 'jungle') {
          for (let i = 0; i < 7; i++) palm(x, 70 + i * 150 + r() * 40, 480, 200 + r() * 120, r);
          for (let i = 0; i < 20; i++) { x.lineWidth = 2; x.beginPath(); const vx = r() * 1024; x.moveTo(vx, 0); x.quadraticCurveTo(vx + 20, 80, vx - 10, 60 + r() * 140); x.stroke(); }
          x.fillRect(0, 440, 1024, 100);
        } else if (k === 'cove') {
          for (let i = 0; i < 14; i++) { const sx = r() * 1024, sw = 30 + r() * 50, sh = 60 + r() * 150; x.beginPath(); x.moveTo(sx - sw, 0); x.lineTo(sx, sh); x.lineTo(sx + sw, 0); x.fill(); }
          for (let i = 0; i < 9; i++) { const sx = r() * 1024, sw = 40 + r() * 60, sh = 80 + r() * 120; x.beginPath(); x.moveTo(sx - sw, 540); x.lineTo(sx, 470 - sh); x.lineTo(sx + sw, 540); x.fill(); }
        } else {
          for (let i = 0; i < 4; i++) { const mx = 100 + i * 270; x.fillRect(mx, 60, 8, 420); x.fillRect(mx - 70, 120, 148, 5); x.fillRect(mx - 50, 230, 108, 5);
            x.beginPath(); x.moveTo(mx - 65, 126); x.lineTo(mx + 70, 126); x.lineTo(mx + 55, 210); x.lineTo(mx + 20, 190); x.lineTo(mx - 10, 220); x.lineTo(mx - 55, 200); x.fill();
            x.lineWidth = 1.5; x.beginPath(); x.moveTo(mx, 60); x.lineTo(mx - 120, 460); x.moveTo(mx, 60); x.lineTo(mx + 120, 460); x.stroke(); }
          x.fillRect(0, 400, 1024, 140);
        }
      });
    });
    // props
    mk(scene, 'palm', 140, 220, (x) => palm(x, 70, 220, 210, rnd(5), true));
    mk(scene, 'crate', 48, 48, (x) => { x.fillStyle = '#1a1210'; x.fillRect(0, 0, 48, 48); x.fillStyle = '#9b6a3a'; x.fillRect(2, 2, 44, 44); x.strokeStyle = '#5e3c1e'; x.lineWidth = 4; x.strokeRect(5, 5, 38, 38); x.beginPath(); x.moveTo(6, 6); x.lineTo(42, 42); x.stroke(); });
    mk(scene, 'lamp', 30, 120, (x) => { x.fillStyle = '#1b1b1f'; x.fillRect(13, 20, 4, 100); x.fillRect(5, 112, 20, 8); x.fillStyle = '#ffcf6a'; x.fillRect(7, 4, 16, 18); x.strokeStyle = '#1b1b1f'; x.lineWidth = 2; x.strokeRect(7, 4, 16, 18); x.fillStyle = 'rgba(255,200,90,0.25)'; x.beginPath(); x.arc(15, 13, 14, 0, 7); x.fill(); });
    mk(scene, 'glamp', 30, 120, (x) => { x.fillStyle = '#121418'; x.fillRect(13, 20, 4, 100); x.fillStyle = '#7dffc0'; x.fillRect(7, 4, 16, 18); x.strokeStyle = '#121418'; x.lineWidth = 2; x.strokeRect(7, 4, 16, 18); x.fillStyle = 'rgba(90,255,180,0.3)'; x.beginPath(); x.arc(15, 13, 15, 0, 7); x.fill(); });
    mk(scene, 'torch', 24, 90, (x) => { x.fillStyle = '#4a2f1a'; x.fillRect(10, 22, 5, 68); x.fillStyle = '#ff9a2a'; x.beginPath(); x.ellipse(12, 14, 7, 13, 0, 0, 7); x.fill(); x.fillStyle = '#ffe27a'; x.beginPath(); x.ellipse(12, 17, 3.5, 7, 0, 0, 7); x.fill(); });
    mk(scene, 'rock', 90, 50, (x) => { x.fillStyle = '#1a1210'; x.beginPath(); x.moveTo(0, 50); x.lineTo(12, 12); x.lineTo(40, 0); x.lineTo(72, 10); x.lineTo(90, 50); x.fill(); x.fillStyle = '#5b5868'; x.beginPath(); x.moveTo(3, 49); x.lineTo(14, 14); x.lineTo(40, 3); x.lineTo(70, 12); x.lineTo(87, 49); x.fill(); x.fillStyle = '#9aa58a'; x.beginPath(); x.arc(30, 30, 3, 0, 7); x.arc(56, 22, 2.5, 0, 7); x.fill(); });
    mk(scene, 'treasure', 90, 40, (x) => { x.fillStyle = '#a77a12'; x.beginPath(); x.ellipse(45, 40, 44, 26, 0, Math.PI, 0); x.fill(); for (let i = 0; i < 30; i++) { x.fillStyle = i % 3 ? '#f4cc3a' : '#ffe98a'; x.beginPath(); x.arc(8 + Math.random() * 74, 22 + Math.random() * 18, 3, 0, 7); x.fill(); } });
    mk(scene, 'totem', 40, 110, (x) => { x.fillStyle = '#1a1210'; x.fillRect(4, 0, 32, 110); x.fillStyle = '#6a5238'; x.fillRect(6, 2, 28, 106); for (let i = 0; i < 3; i++) { x.fillStyle = '#2a1d12'; x.fillRect(10, 10 + i * 34, 7, 6); x.fillRect(23, 10 + i * 34, 7, 6); x.fillRect(13, 22 + i * 34, 14, 4); x.fillStyle = '#b3241e'; x.fillRect(6, 30 + i * 34, 28, 3); } });
    mk(scene, 'post', 26, 70, (x) => { x.fillStyle = '#1a1210'; x.fillRect(0, 0, 26, 70); x.fillStyle = '#7a5232'; x.fillRect(2, 2, 22, 68); x.fillStyle = '#c8a76a'; x.fillRect(0, 14, 26, 5); x.fillRect(0, 24, 26, 5); });
    // pickups
    mk(scene, 'coin', 18, 18, (x) => { x.fillStyle = '#8a5a00'; x.beginPath(); x.arc(9, 9, 8.5, 0, 7); x.fill(); x.fillStyle = '#f7c534'; x.beginPath(); x.arc(9, 9, 7, 0, 7); x.fill(); x.fillStyle = '#ffe98a'; x.fillRect(6, 4, 3, 9); x.strokeStyle = '#b07d06'; x.lineWidth = 1; x.beginPath(); x.arc(9, 9, 4.5, 0, 7); x.stroke(); });
    mk(scene, 'gem', 22, 22, (x) => { x.fillStyle = '#5a0010'; x.beginPath(); x.moveTo(11, 0); x.lineTo(22, 8); x.lineTo(11, 22); x.lineTo(0, 8); x.fill(); x.fillStyle = '#e8213e'; x.beginPath(); x.moveTo(11, 2); x.lineTo(20, 8); x.lineTo(11, 19); x.lineTo(2, 8); x.fill(); x.fillStyle = '#ff9aac'; x.beginPath(); x.moveTo(11, 3); x.lineTo(15, 8); x.lineTo(7, 8); x.fill(); });
    mk(scene, 'chest', 40, 32, (x) => { x.fillStyle = '#1a1210'; x.fillRect(0, 6, 40, 26); x.fillStyle = '#7a4a22'; x.fillRect(2, 8, 36, 22); x.fillStyle = '#5a3418'; x.beginPath(); x.ellipse(20, 10, 19, 9, 0, Math.PI, 0); x.fill(); x.fillStyle = '#e8b83a'; x.fillRect(2, 14, 36, 3); x.fillRect(17, 12, 6, 9); x.fillRect(6, 8, 3, 22); x.fillRect(31, 8, 3, 22); x.fillStyle = '#ffe98a'; x.fillRect(4, 3, 4, 4); x.fillRect(30, 2, 4, 4); });
    mk(scene, 'health', 30, 22, (x) => { x.fillStyle = '#1a1210'; x.beginPath(); x.ellipse(18, 10, 12, 9, -0.3, 0, 7); x.fill(); x.fillStyle = '#b8642a'; x.beginPath(); x.ellipse(18, 10, 10.5, 7.5, -0.3, 0, 7); x.fill(); x.fillStyle = '#e0904a'; x.beginPath(); x.ellipse(15, 7, 5, 3, -0.3, 0, 7); x.fill(); x.fillStyle = '#f3ecd8'; x.fillRect(2, 14, 10, 4); x.beginPath(); x.arc(3, 14, 3, 0, 7); x.arc(3, 19, 3, 0, 7); x.fill(); });
    mk(scene, 'ammo', 26, 26, (x) => { x.fillStyle = '#1a1210'; x.beginPath(); x.ellipse(13, 15, 11, 10, 0, 0, 7); x.fill(); x.fillStyle = '#6b4a2a'; x.beginPath(); x.ellipse(13, 15, 9.5, 8.5, 0, 0, 7); x.fill(); x.fillStyle = '#3a2616'; x.fillRect(8, 3, 10, 5); x.fillStyle = '#c9ced6'; x.beginPath(); x.arc(9, 16, 2.5, 0, 7); x.arc(14, 18, 2.5, 0, 7); x.arc(17, 13, 2.5, 0, 7); x.fill(); });
    mk(scene, 'barrel', 36, 44, (x) => { x.fillStyle = '#1a1210'; x.beginPath(); x.ellipse(18, 22, 18, 22, 0, 0, 7); x.fill(); x.fillStyle = '#8a5a30'; x.beginPath(); x.ellipse(18, 22, 16, 20.5, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(11, 2, 2, 40); x.fillRect(23, 2, 2, 40); x.fillStyle = '#3a3a40'; x.fillRect(2, 9, 32, 4); x.fillRect(2, 31, 32, 4); });
    mk(scene, 'flag', 50, 90, (x) => { x.fillStyle = '#2a1a0e'; x.fillRect(2, 0, 5, 90); x.fillStyle = '#111'; x.fillRect(7, 4, 40, 26); x.fillStyle = '#eee'; x.beginPath(); x.arc(27, 14, 6, 0, 7); x.fill(); x.fillRect(22, 18, 10, 5); x.strokeStyle = '#eee'; x.lineWidth = 2; x.beginPath(); x.moveTo(17, 22); x.lineTo(37, 28); x.moveTo(37, 22); x.lineTo(17, 28); x.stroke(); x.fillStyle = '#111'; x.fillRect(24, 13, 2, 2); x.fillRect(29, 13, 2, 2); });
    // fx
    mk(scene, 'spark', 16, 16, (x) => { const g = x.createRadialGradient(8, 8, 0, 8, 8, 8); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#ffe27a'); g.addColorStop(1, 'rgba(255,150,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 16, 16); });
    mk(scene, 'bullet', 10, 10, (x) => { x.fillStyle = '#222'; x.beginPath(); x.arc(5, 5, 4.5, 0, 7); x.fill(); x.fillStyle = '#999'; x.beginPath(); x.arc(4, 4, 1.5, 0, 7); x.fill(); });
    const orb = (key, c1, c2) => mk(scene, key, 32, 32, (x) => { const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.3, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(0, 0, 32, 32); });
    orb('hex', '#d65cff', 'rgba(120,0,160,0)'); orb('ghostorb', '#6dffc0', 'rgba(0,140,90,0)');
    mk(scene, 'wave', 70, 40, (x) => { const g = x.createLinearGradient(0, 40, 0, 0); g.addColorStop(0, 'rgba(120,200,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 40); x.quadraticCurveTo(35, -20, 70, 40); x.fill(); });
    mk(scene, 'dust', 20, 20, (x) => { x.fillStyle = 'rgba(230,220,200,0.7)'; x.beginPath(); x.arc(10, 10, 9, 0, 7); x.fill(); });
    mk(scene, 'btn', 128, 128, (x) => { x.fillStyle = 'rgba(20,12,6,0.45)'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,225,150,0.85)'; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.stroke(); });
  }
  function palm(x, bx, by, h, r, solid) {
    const fill = x.fillStyle;
    if (solid) { x.strokeStyle = '#3a2614'; } 
    x.lineWidth = solid ? 9 : 8; x.lineCap = 'round';
    const tx = bx + 25, ty = by - h;
    x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx - 10, by - h * 0.5, tx, ty); x.stroke();
    if (solid) { x.strokeStyle = '#6b4a2a'; x.lineWidth = 5; x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx - 10, by - h * 0.5, tx, ty); x.stroke(); }
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI + i * (Math.PI / 6) + (r() - 0.5) * 0.3, L = 50 + r() * 25;
      x.fillStyle = solid ? (i % 2 ? '#2f6e24' : '#3f8a2e') : fill;
      x.beginPath(); x.moveTo(tx, ty);
      x.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.6 - 18, tx + Math.cos(a) * L, ty + Math.sin(a) * L + 22);
      x.quadraticCurveTo(tx + Math.cos(a) * L * 0.5, ty + Math.sin(a) * L * 0.5 - 4, tx, ty); x.fill();
    }
    x.fillStyle = fill;
  }
  window.Gfx = { build, TH };
})();
