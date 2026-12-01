// Procedural "cut-out" human rig -> sprite-sheet frames rendered at boot.
// Every character is a jointed figure (thigh/shin/upper arm/forearm/torso/head)
// posed per frame and drawn to a canvas, then used as normal Phaser animations.
(function () {
  const FW = 160, FH = 128, HIPX = 80, FEETY = 122;
  const L1 = 22, L2 = 22, T = 30, U = 16, F = 15;
  const D = (a) => ({ x: Math.sin(a), y: Math.cos(a) }); // 0 = down, + = forward
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, r * k)); g = Math.max(0, Math.min(255, g * k)); b = Math.max(0, Math.min(255, b * k));
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  const OUT = '#1a1210';

  function seg(ctx, a, b, w, col, outline = true) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (outline) { ctx.strokeStyle = OUT; ctx.lineWidth = w + 2.5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  function circ(ctx, x, y, r, col, outline = true) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
    if (outline) { ctx.lineWidth = 1.5; ctx.strokeStyle = OUT; ctx.stroke(); }
  }
  function add(p, a, l) { const d = D(a); return { x: p.x + d.x * l, y: p.y + d.y * l }; }

  function drawLeg(ctx, st, hip, t, k, back) {
    const k1 = add(hip, t, L1), f = add(k1, t + k, L2);
    const pants = back ? shade(st.pants, 0.72) : st.pants;
    const boots = back ? shade(st.boots, 0.72) : st.boots;
    if (st.skeleton) {
      const bone = back ? '#9c9784' : '#e4dfc8';
      seg(ctx, hip, k1, 4, bone); seg(ctx, k1, f, 3.5, bone); circ(ctx, k1.x, k1.y, 2.6, bone);
      const a2 = t + k; const toe = { x: f.x + Math.cos(a2) * 7, y: f.y - Math.sin(a2) * 7 };
      seg(ctx, f, toe, 3, bone);
      if (st.pants !== 'none') seg(ctx, hip, add(hip, t, 12), 8, pants);
      return;
    }
    seg(ctx, hip, k1, 9, pants);
    const mid = add(k1, t + k, 5);
    seg(ctx, k1, mid, 8.5, st.bootTop ? boots : pants);
    seg(ctx, mid, f, 8, boots);
    const a2 = t + k; const toe = { x: f.x + Math.cos(a2) * 8, y: f.y - Math.sin(a2) * 8 };
    seg(ctx, f, toe, 6, boots);
  }

  function drawWeapon(ctx, st, hand, ang, p) {
    const w = p.gun ? 'pistol' : st.weapon;
    if (!w || w === 'none') return;
    const d = D(ang), n = { x: Math.cos(ang), y: -Math.sin(ang) };
    if (w === 'pistol') {
      const tip = { x: hand.x + d.x * 15, y: hand.y + d.y * 15 };
      seg(ctx, hand, tip, 4.5, '#3b3b42');
      seg(ctx, hand, { x: hand.x - n.x * 5 - d.x * 2, y: hand.y - n.y * 5 - d.y * 2 }, 4, '#6b3e1f');
      if (p.flash) { ctx.fillStyle = 'rgba(255,220,90,0.95)'; ctx.beginPath(); ctx.arc(tip.x + d.x * 6, tip.y + d.y * 6, 7, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(tip.x + d.x * 5, tip.y + d.y * 5, 3.5, 0, 7); ctx.fill(); }
      return;
    }
    const L = { cutlass: 34, rapier: 42, dagger: 16, saber: 38, machete: 28, anchor: 40 }[w] || 30;
    const tip = { x: hand.x + d.x * L, y: hand.y + d.y * L };
    if (w === 'anchor') {
      seg(ctx, { x: hand.x - d.x * 8, y: hand.y - d.y * 8 }, tip, 5, '#5a5f66');
      const cb = { x: hand.x + d.x * 8, y: hand.y + d.y * 8 };
      seg(ctx, { x: cb.x + n.x * 9, y: cb.y + n.y * 9 }, { x: cb.x - n.x * 9, y: cb.y - n.y * 9 }, 4, '#5a5f66');
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hand.x - d.x * 12, hand.y - d.y * 12, 4.5, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.translate(tip.x, tip.y); ctx.rotate(-ang);
      ctx.strokeStyle = OUT; ctx.lineWidth = 7.5; ctx.beginPath(); ctx.arc(0, -11, 12, 0.25, Math.PI - 0.25); ctx.stroke(); ctx.strokeStyle = '#7d838b'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.arc(0, -11, 12, 0.25, Math.PI - 0.25); ctx.stroke(); ctx.restore();
      return;
    }
    const blade = st.ghostBlade ? '#9fffe0' : '#dfe6ee';
    // blade (slightly curved for cutlass/saber/machete)
    ctx.lineCap = 'round';
    const curve = (w === 'cutlass' || w === 'saber' || w === 'machete') ? 6 : 0;
    const mid = { x: hand.x + d.x * L * 0.6 - n.x * curve, y: hand.y + d.y * L * 0.6 - n.y * curve };
    const bw = w === 'machete' ? 5 : (w === 'rapier' ? 2 : 3.5);
    ctx.strokeStyle = OUT; ctx.lineWidth = bw + 2; ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y); ctx.stroke();
    ctx.strokeStyle = blade; ctx.lineWidth = bw; ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y); ctx.stroke();
    if (st.ghostBlade) { ctx.strokeStyle = 'rgba(120,255,200,0.35)'; ctx.lineWidth = bw + 6; ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y); ctx.stroke(); }
    // guard
    const g = { x: hand.x + d.x * 3, y: hand.y + d.y * 3 };
    seg(ctx, { x: g.x + n.x * 5, y: g.y + n.y * 5 }, { x: g.x - n.x * 5, y: g.y - n.y * 5 }, 3, '#d4a838');
    if (w === 'rapier' || w === 'saber') { circ(ctx, g.x, g.y, 4, '#d4a838'); }
  }

  function drawArm(ctx, st, sh, a, e, back, p) {
    const el = add(sh, a, U), hand = add(el, a + e, F);
    if (st.skeleton) {
      const bone = back ? '#9c9784' : '#e4dfc8';
      if (st.coat !== 'none') seg(ctx, sh, add(sh, a, 9), 7, back ? shade(st.coat, 0.7) : st.coat);
      seg(ctx, sh, el, 3.5, bone); seg(ctx, el, hand, 3, bone); circ(ctx, hand.x, hand.y, 2.8, bone);
    } else {
      const sleeve = st.coat !== 'none' ? st.coat : st.shirt;
      const sc = back ? shade(sleeve, 0.72) : sleeve;
      seg(ctx, sh, el, 7.5, sc); seg(ctx, el, hand, 6.5, sc);
      if (st.coat !== 'none') { const cuff = add(el, a + e, F - 4); seg(ctx, cuff, add(cuff, a + e, 1), 8, back ? shade(st.trim || '#c9a24a', 0.7) : (st.trim || '#c9a24a')); }
      if (back && st.hook) {
        ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(hand.x + 3, hand.y + 3, 5, Math.PI, Math.PI * 2.6); ctx.stroke();
        ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hand.x + 3, hand.y + 3, 5, Math.PI, Math.PI * 2.6); ctx.stroke();
      } else circ(ctx, hand.x, hand.y, 3.6, back ? shade(st.skin, 0.8) : st.skin);
    }
    if (!back) drawWeapon(ctx, st, hand, a + e + (p.sw || 0), p);
    return hand;
  }

  function drawHead(ctx, st, hc, tilt, p) {
    ctx.save(); ctx.translate(hc.x, hc.y); ctx.rotate(tilt);
    const R = 9;
    // hair behind
    if (st.hair === 'dreads' || st.hair === 'long') {
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const x0 = -6 + i * 1.2 - 3, len = 16 + (i % 3) * 4 + (st.hair === 'long' ? 2 : 0);
        const sway = (p.hs || 0) * (1 + i * 0.15);
        ctx.strokeStyle = OUT; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(x0, -3); ctx.quadraticCurveTo(x0 - 4 + sway, len * 0.5, x0 - 3 + sway * 1.6, len); ctx.stroke();
        ctx.strokeStyle = st.hairCol; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, -3); ctx.quadraticCurveTo(x0 - 4 + sway, len * 0.5, x0 - 3 + sway * 1.6, len); ctx.stroke();
        if (st.beads && i % 2 === 0) { circ(ctx, x0 - 3 + sway, len * 0.62, 1.8, i % 4 === 0 ? '#d63c2f' : '#e8c35a', false); }
      }
    }
    if (st.hair === 'wig') { for (let i = 0; i < 4; i++) circ(ctx, -7 + i * 0.5, -4 + i * 4, 4.2, '#eeeae0'); seg(ctx, { x: -9, y: 4 }, { x: -13, y: 14 }, 3, '#222'); }
    if (st.skeleton) {
      circ(ctx, 0, 0, R, '#ece6cf');
      ctx.fillStyle = '#e4dcc0'; ctx.fillRect(-1, 4, 9, 6); ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.strokeRect(-1, 4, 9, 6);
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(1 + i * 2, 4); ctx.lineTo(1 + i * 2, 10); ctx.stroke(); }
      circ(ctx, 3.5, -1.5, 2.8, '#141414', false);
      if (st.glowEyes) { circ(ctx, 3.5, -1.5, 3.8, 'rgba(90,255,170,0.45)', false); circ(ctx, 3.5, -1.5, 1.6, '#7dffb9', false); }
      ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.moveTo(8, 1); ctx.lineTo(9.5, 4); ctx.lineTo(7, 4); ctx.fill();
    } else {
      circ(ctx, 0, 0, R, st.skin);
      // nose + jaw
      ctx.fillStyle = st.skin; ctx.strokeStyle = OUT; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(7.5, -2); ctx.lineTo(11.5, 2.5); ctx.lineTo(8, 3.2); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (st.facePaint) { ctx.fillStyle = '#f4f0e6'; ctx.beginPath(); ctx.arc(1, 0, R - 1.2, -1.2, 1.4); ctx.fill(); }
      // eye
      if (st.kohl || st.facePaint) { ctx.fillStyle = '#0d0d0d'; ctx.beginPath(); ctx.ellipse(4, -1.6, 3.2, 2.2, 0, 0, 7); ctx.fill(); }
      circ(ctx, 4.4, -1.6, 1.5, '#fff', false); circ(ctx, 4.9, -1.6, 0.9, st.glowEyes ? '#7dffb9' : '#1b1b1b', false);
      ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(2, -4.8); ctx.lineTo(6.5, -4.4); ctx.stroke();
      if (st.barnacles) { circ(ctx, -3, 3, 1.6, '#8c9a7c'); circ(ctx, 1, 6, 1.3, '#8c9a7c'); circ(ctx, -5, -2, 1.2, '#8c9a7c'); }
      // mouth / beard
      if (st.beard === 'goatee') { seg(ctx, { x: 6, y: 7 }, { x: 5, y: 13 }, 2, st.hairCol, false); seg(ctx, { x: 8, y: 7 }, { x: 8, y: 12 }, 2, st.hairCol, false); circ(ctx, 5, 13.5, 1.3, '#e8c35a', false); seg(ctx, { x: 5, y: 5.5 }, { x: 10, y: 5 }, 1.6, st.hairCol, false); }
      else if (st.beard === 'full') { ctx.fillStyle = st.hairCol; ctx.beginPath(); ctx.moveTo(-5, 2); ctx.quadraticCurveTo(0, 16, 10, 7); ctx.lineTo(9, 4); ctx.quadraticCurveTo(2, 8, -2, 1); ctx.fill(); }
      else { seg(ctx, { x: 6, y: 6 }, { x: 9, y: 5.6 }, 1.2, '#5a2a22', false); }
      if (st.hair === 'short') { ctx.fillStyle = st.hairCol; ctx.beginPath(); ctx.arc(-1, -1, R + 0.5, Math.PI * 0.9, Math.PI * 1.85); ctx.fill(); }
    }
    // hats
    const hat = st.hat;
    if (hat === 'tricorn' || hat === 'tricornBand') {
      if (hat === 'tricornBand') { seg(ctx, { x: -8, y: -5 }, { x: 8, y: -6 }, 4, st.band || '#b3241e'); seg(ctx, { x: -8, y: -4 }, { x: -15, y: 3 + (p.hs || 0) }, 2.5, st.band || '#b3241e'); }
      ctx.fillStyle = st.hatCol || '#221a16'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-15, -7); ctx.quadraticCurveTo(0, -11, 16, -9); ctx.lineTo(14, -13); ctx.quadraticCurveTo(10, -19, 2, -21); ctx.quadraticCurveTo(-8, -19, -12, -13); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = st.hatTrim || '#7a5a2a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-14, -8); ctx.quadraticCurveTo(0, -12, 15, -10); ctx.stroke();
    } else if (hat === 'bicorne') {
      ctx.fillStyle = st.hatCol || '#151a2e'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-17, -6); ctx.quadraticCurveTo(0, -30, 18, -6); ctx.quadraticCurveTo(0, -11, -17, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#d9b44a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-15, -7); ctx.quadraticCurveTo(0, -27, 16, -7); ctx.stroke();
      circ(ctx, 0, -14, 2.5, '#d9b44a');
    } else if (hat === 'feather') {
      ctx.fillStyle = st.hatCol || '#1d1420'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(0, -7, 17, 4, -0.1, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -8, 8, Math.PI, 0); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#b02b46'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-2, -14); ctx.quadraticCurveTo(-12, -26, -22, -14 + (p.hs || 0)); ctx.stroke();
      ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(1, -14); ctx.quadraticCurveTo(-6, -30, -18, -24); ctx.stroke();
    } else if (hat === 'bandana') {
      ctx.fillStyle = st.band || '#2d5fa8'; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, -1, R + 0.8, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill(); ctx.stroke();
      seg(ctx, { x: -8, y: -3 }, { x: -15, y: 2 + (p.hs || 0) }, 3, st.band || '#2d5fa8');
    }
    ctx.restore();
  }

  function drawFigure(ctx, st, p) {
    ctx.save();
    if (p.rot || p.dy) { ctx.translate(0, p.dy || 0); ctx.translate(HIPX, 72); ctx.rotate(p.rot || 0); ctx.translate(-HIPX, -72); }
    const hip = { x: HIPX + (p.bx || 0), y: FEETY - L1 - L2 + 3 + (p.by || 0) };
    const lean = p.lean || 0;
    const sh = { x: hip.x + Math.sin(lean) * T, y: hip.y - Math.cos(lean) * T };
    const shB = { x: sh.x - 3, y: sh.y + 1 }, shF = { x: sh.x + 2, y: sh.y + 1 };
    // back arm
    drawArm(ctx, st, shB, p.aB ?? -0.3, p.eB ?? 0.5, true, p);
    // back coat tail
    const cs = p.cs || 0;
    if (st.coatLong && st.coat !== 'none') {
      ctx.fillStyle = shade(st.coat, 0.75); ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(hip.x - 7, hip.y - 6); ctx.lineTo(hip.x + 2, hip.y - 2); ctx.lineTo(hip.x - 6 + cs, hip.y + 30); ctx.lineTo(hip.x - 17 + cs * 1.6, hip.y + 27); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    drawLeg(ctx, st, { x: hip.x - 2, y: hip.y }, p.tB ?? -0.15, p.kB ?? -0.1, true);
    drawLeg(ctx, st, { x: hip.x + 2, y: hip.y }, p.tF ?? 0.15, p.kF ?? -0.1, false);
    // torso
    if (st.skeleton) {
      seg(ctx, hip, sh, 4, '#e4dfc8');
      for (let i = 1; i < 5; i++) { const q = { x: hip.x + Math.sin(lean) * T * (0.35 + i * 0.13), y: hip.y - Math.cos(lean) * T * (0.35 + i * 0.13) }; seg(ctx, { x: q.x - 6, y: q.y + 1 }, { x: q.x + 6, y: q.y - 1 }, 2.4, '#e4dfc8'); }
      if (st.coat !== 'none') { seg(ctx, { x: hip.x - 3, y: hip.y - 8 }, { x: sh.x - 4, y: sh.y + 2 }, 7, st.coat); }
      seg(ctx, { x: hip.x - 7, y: hip.y }, { x: hip.x + 7, y: hip.y }, 4, st.sash || '#e4dfc8');
    } else {
      seg(ctx, hip, sh, 17, st.coat !== 'none' ? st.coat : st.shirt);
      if (st.coat !== 'none') {
        const s1 = { x: hip.x + Math.sin(lean) * 4 + 5, y: hip.y - 5 }, s2 = { x: sh.x + 5, y: sh.y + 3 };
        seg(ctx, s1, s2, 6, st.shirt, false);
        if (st.vest) seg(ctx, s1, { x: (s1.x + s2.x) / 2 + 1, y: (s1.y + s2.y) / 2 }, 5, st.vest, false);
        seg(ctx, { x: sh.x + 2, y: sh.y + 1 }, { x: sh.x + 6, y: sh.y + 5 }, 3, '#f3efe2', false);
      }
      if (st.belly) circ(ctx, hip.x + 6, hip.y - 10, 9, st.coat !== 'none' ? st.coat : st.shirt);
      if (st.coatLong && st.coat !== 'none') {
        ctx.fillStyle = st.coat; ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(hip.x - 8, hip.y - 4); ctx.lineTo(hip.x + 8, hip.y - 4); ctx.lineTo(hip.x + 6 + cs * 0.5, hip.y + 24); ctx.lineTo(hip.x - 10 + cs, hip.y + 28); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      if (st.sash) { seg(ctx, { x: hip.x - 8, y: hip.y - 4 }, { x: hip.x + 9, y: hip.y - 5 }, 5, st.sash); seg(ctx, { x: hip.x - 7, y: hip.y - 3 }, { x: hip.x - 11 + cs, y: hip.y + 12 }, 3.5, st.sash); }
      if (st.belt) { seg(ctx, { x: hip.x - 8, y: hip.y - 1 }, { x: hip.x + 9, y: hip.y - 2 }, 3, '#3a2616'); circ(ctx, hip.x + 5, hip.y - 1.5, 2, '#d4a838', false); }
      if (st.epaulettes) { seg(ctx, { x: sh.x - 5, y: sh.y }, { x: sh.x + 4, y: sh.y - 1 }, 5, '#d9b44a'); }
      if (st.necklace) { ctx.strokeStyle = '#e8c35a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(sh.x + 4, sh.y + 3, 5, 0.2, 2.2); ctx.stroke(); }
    }
    // head
    const hd = p.hd || 0;
    const nk = { x: sh.x + Math.sin(lean) * 3, y: sh.y - Math.cos(lean) * 3 };
    const hc = { x: nk.x + Math.sin(lean + hd) * 9, y: nk.y - Math.cos(lean + hd) * 9 };
    drawHead(ctx, st, hc, (lean + hd) * 0.6, p);
    // front arm + weapon
    const hand = drawArm(ctx, st, shF, p.aF ?? 0.4, p.eF ?? 1.0, false, p);
    if (p.trail) {
      ctx.strokeStyle = st.ghostBlade ? 'rgba(140,255,210,0.55)' : 'rgba(255,255,255,0.6)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(shF.x, shF.y, p.trailR || 42, p.trail[0], p.trail[1]); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(shF.x, shF.y, (p.trailR || 42) - 3, p.trail[0] + 0.2, p.trail[1]); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- Poses ----------
  function poses(kind) {
    const A = [];
    if (kind === 'idle') for (let i = 0; i < 4; i++) { const b = Math.sin(i / 4 * Math.PI * 2); A.push({ by: b * 1.2, lean: 0.06, tF: 0.25, kF: -0.15, tB: -0.2, kB: -0.05, aF: 0.45 + b * 0.04, eF: 1.0, sw: 0.25, aB: -0.35, eB: 0.7, hs: b, cs: b * 0.6 }); }
    if (kind === 'run') for (let i = 0; i < 8; i++) {
      const p = i / 8 * Math.PI * 2, s = Math.sin(p), c = Math.cos(p);
      A.push({ by: -3 * Math.abs(c) + 1, lean: 0.2, tF: 0.6 * s, kF: -(0.25 + 1.0 * Math.max(0, c)), tB: -0.6 * s, kB: -(0.25 + 1.0 * Math.max(0, -c)), aF: 0.7 - 0.3 * s, eF: 0.8, sw: 0.5, aB: 0.6 * s, eB: 0.9, hs: -3 + s, cs: -5 + s * 1.5 });
    }
    if (kind === 'jump') { A.push({ lean: 0.1, tF: 0.8, kF: -1.3, tB: -0.25, kB: -0.9, aF: 1.3, eF: 0.5, sw: 0.2, aB: -1.0, eB: 0.6, hs: 4, cs: 4, by: -4 });
      A.push({ lean: 0.05, tF: 0.35, kF: -0.6, tB: -0.15, kB: -0.7, aF: 1.7, eF: 0.4, sw: 0.1, aB: -1.6, eB: 0.4, hs: -4, cs: -3, by: -2 }); }
    if (kind === 'attack') {
      A.push({ lean: -0.08, tF: 0.3, kF: -0.3, tB: -0.3, kB: -0.1, aF: 2.9, eF: 0.4, sw: 0.4, aB: -0.6, eB: 0.6, hs: 1 });
      A.push({ lean: 0.22, bx: 4, tF: 0.6, kF: -0.5, tB: -0.5, kB: -0.15, aF: 2.0, eF: 0.15, sw: 0.1, aB: -0.9, eB: 0.4, trail: [-2.0, -0.2], hs: -2, cs: -3 });
      A.push({ lean: 0.3, bx: 6, tF: 0.65, kF: -0.55, tB: -0.55, kB: -0.15, aF: 1.05, eF: 0.15, sw: 0.25, aB: -1.0, eB: 0.4, trail: [-1.4, 0.7], hs: -3, cs: -4 });
      A.push({ lean: 0.15, bx: 3, tF: 0.45, kF: -0.35, tB: -0.4, kB: -0.1, aF: 0.6, eF: 0.6, sw: 0.3, aB: -0.6, eB: 0.6 });
    }
    if (kind === 'shoot') {
      A.push({ lean: 0.02, tF: 0.3, kF: -0.15, tB: -0.25, kB: -0.05, aF: 1.55, eF: 0.0, gun: true, aB: -0.5, eB: 0.6 });
      A.push({ lean: -0.06, tF: 0.3, kF: -0.15, tB: -0.25, kB: -0.05, aF: 1.85, eF: -0.15, gun: true, flash: true, aB: -0.6, eB: 0.6, hd: -0.1 });
      A.push({ lean: 0.0, tF: 0.3, kF: -0.15, tB: -0.25, kB: -0.05, aF: 1.6, eF: 0.0, gun: true, aB: -0.5, eB: 0.6 });
    }
    if (kind === 'throw') {
      A.push({ lean: -0.1, tF: 0.3, kF: -0.2, tB: -0.3, kB: -0.1, aF: 0.6, eF: 0.8, sw: 0.3, aB: 3.0, eB: 0.6 });
      A.push({ lean: 0.2, bx: 3, tF: 0.5, kF: -0.4, tB: -0.4, kB: -0.1, aF: 0.4, eF: 0.8, sw: 0.3, aB: 1.7, eB: 0.0 });
    }
    if (kind === 'hurt') { A.push({ lean: -0.35, bx: -3, tF: 0.4, kF: -0.4, tB: -0.1, kB: -0.3, aF: 0.2, eF: 0.6, sw: 0.4, aB: -0.8, eB: 0.4, hd: -0.3, hs: 4, cs: 4 }); }
    if (kind === 'death') {
      const R = [-0.25, -0.7, -1.1, -1.45, -1.57], Y = [2, 8, 22, 38, 44];
      for (let i = 0; i < 5; i++) A.push({ rot: R[i], dy: Y[i], lean: -0.2, tF: 0.4, kF: -0.6 + i * 0.1, tB: 0.1, kB: -0.3, aF: -0.6 - i * 0.2, eF: 0.3, sw: 0.5, aB: 2.4, eB: 0.2, hd: -0.2, hs: 3 });
    }
    return A;
  }
  const ANIMS = [['idle', 6, -1], ['run', 14, -1], ['jump', 6, -1], ['attack', 16, 0], ['shoot', 14, 0], ['throw', 8, 0], ['hurt', 8, 0], ['death', 10, 0]];

  function build(scene, key, st) {
    const list = []; ANIMS.forEach(([k]) => poses(k).forEach((p, i) => list.push([k, i, p])));
    const cols = 8, rows = Math.ceil(list.length / cols);
    const tex = scene.textures.createCanvas(key, cols * FW, rows * FH);
    const ctx = tex.getContext();
    list.forEach(([k, i, p], n) => {
      const ox = (n % cols) * FW, oy = Math.floor(n / cols) * FH;
      ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, FW, FH); ctx.clip();
      ctx.translate(ox, oy); ctx.__ox = ox; ctx.__oy = oy;
      drawFigure(ctx, st, p);
      ctx.restore();
      tex.add(k + i, 0, ox, oy, FW, FH);
    });
    tex.refresh();
    ANIMS.forEach(([k, rate, rep]) => {
      const n = poses(k).length;
      scene.anims.create({ key: key + '-' + k, frames: Array.from({ length: n }, (_, i) => ({ key, frame: k + i })), frameRate: rate, repeat: rep });
    });
  }

  const base = { skin: '#c68a5e', hair: 'short', hairCol: '#2a1a10', hat: 'none', coat: 'none', coatLong: false, shirt: '#e9e2cf', pants: '#4a3a2a', boots: '#2b1d14', weapon: 'cutlass' };
  const S = (o) => Object.assign({}, base, o);
  const STYLES = {
    hero: S({ skin: '#b97c52', hair: 'dreads', hairCol: '#2b1a12', beads: true, hat: 'tricornBand', band: '#b3241e', hatCol: '#2a1f18', kohl: true, beard: 'goatee', coat: '#5a3b24', coatLong: true, shirt: '#ece3cc', vest: '#3b2a1e', pants: '#3e3326', boots: '#3a2518', bootTop: true, sash: '#a3261f', belt: true, necklace: true, trim: '#b48a3a', weapon: 'cutlass' }),
    redcoat: S({ skin: '#e0b08c', hat: 'tricorn', hatCol: '#1d1d1d', hatTrim: '#e0e0e0', hair: 'short', hairCol: '#6b5a44', coat: '#b1261f', coatLong: true, trim: '#e8e2d0', shirt: '#f0ece0', pants: '#efe9da', boots: '#151515', bootTop: true, belt: true, weapon: 'saber' }),
    thug: S({ skin: '#a8714c', hat: 'bandana', band: '#2d5fa8', hairCol: '#1d140e', beard: 'full', shirt: '#d8c9a3', pants: '#5b4630', boots: '#2b1d14', belt: true, belly: true, weapon: 'dagger' }),
    harrow: S({ skin: '#ecc3a0', hair: 'wig', hairCol: '#eeeae0', hat: 'bicorne', hatCol: '#16182a', coat: '#c0241c', coatLong: true, trim: '#e3c15a', epaulettes: true, shirt: '#ffffff', vest: '#1c2340', pants: '#f2eee2', boots: '#111', bootTop: true, belt: true, weapon: 'rapier' }),
    smuggler: S({ skin: '#8e5b3a', hat: 'bandana', band: '#6b8d2a', hair: 'long', hairCol: '#1a120c', beard: 'full', shirt: '#b9a57a', vest: '#3f4a22', coat: 'none', pants: '#44502b', boots: '#2d2216', sash: '#7a3d1a', weapon: 'machete' }),
    cultist: S({ skin: '#6e4730', hat: 'feather', hatCol: '#2a1830', facePaint: true, hair: 'dreads', hairCol: '#140d0a', shirt: '#4b2d55', coat: 'none', pants: '#30203a', boots: '#22171a', sash: '#9a2540', necklace: true, weapon: 'dagger' }),
    zuela: S({ skin: '#7a4a30', hat: 'feather', hatCol: '#1b1020', facePaint: true, hair: 'dreads', beads: true, hairCol: '#120b08', coat: '#4d2560', coatLong: true, trim: '#c99a3a', shirt: '#2a1530', pants: '#3a1f45', boots: '#1a1015', sash: '#b02b46', necklace: true, weapon: 'dagger', kohl: true }),
    drowned: S({ skin: '#7d9a86', hair: 'long', hairCol: '#36483a', barnacles: true, beard: 'full', shirt: '#6f7c64', coat: 'none', pants: '#3e4a3c', boots: '#27302a', sash: '#4c5a3a', weapon: 'cutlass', glowEyes: true }),
    pirate: S({ skin: '#c48c63', hat: 'tricorn', hatCol: '#3a2a1a', hairCol: '#5a2e14', beard: 'full', coat: '#2f4a5e', coatLong: false, shirt: '#e2d6b8', pants: '#463424', boots: '#24180f', belt: true, weapon: 'cutlass' }),
    grimm: S({ skin: '#6f8a72', hair: 'long', hairCol: '#2d3a2c', barnacles: true, beard: 'full', glowEyes: true, hat: 'bandana', band: '#3c4a40', coat: '#3a3f34', coatLong: true, trim: '#7a7f6a', shirt: '#5b664f', pants: '#2f382c', boots: '#1e241d', belt: true, belly: true, hook: true, weapon: 'anchor' }),
    skeleton: S({ skeleton: true, coat: 'none', pants: '#3b4a52', sash: '#6b2a2a', weapon: 'cutlass', glowEyes: true, hat: 'bandana', band: '#3a2a3a' }),
    ghost: S({ skin: '#9fd8c8', hair: 'long', hairCol: '#5e8f86', glowEyes: true, coat: '#3f6a6a', coatLong: true, trim: '#7fc8b4', shirt: '#b8e8dc', pants: '#2f5250', boots: '#213b3a', hat: 'tricorn', hatCol: '#244040', ghostBlade: true, weapon: 'saber' }),
    mortlock: S({ skeleton: true, glowEyes: true, hat: 'bicorne', hatCol: '#11152a', coat: '#1d2547', pants: '#1a1f38', sash: '#d9b44a', ghostBlade: true, weapon: 'saber' }),
  };
  window.Rig = { build, STYLES, FW, FH };
})();
