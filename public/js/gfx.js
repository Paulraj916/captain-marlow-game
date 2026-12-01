// Procedural leftovers that have no painted sheet: water, a simple pistol pellet, a tiny spark fallback.
(function () {
  function mk(scene, key, w, h, fn) {
    const t = scene.textures.createCanvas(key, w, h);
    fn(t.getContext(), w, h);
    t.refresh();
  }
  const WATER = {
    port: ['#1d8fa8', '#58c6d6'],
    jungle: ['#2e5d3a', '#5d8f4a'],
    cove: ['#138a8a', '#55d4c4'],
    ghost: ['#0f2230', '#2e6c70'],
  };
  function build(scene) {
    Object.entries(WATER).forEach(([k, c]) => {
      mk(scene, 'w_' + k, 128, 64, (x) => {
        const gr = x.createLinearGradient(0, 0, 0, 64);
        gr.addColorStop(0, c[1]); gr.addColorStop(0.3, c[0]); gr.addColorStop(1, '#050a12');
        x.fillStyle = gr; x.beginPath(); x.moveTo(0, 8);
        for (let i = 0; i <= 128; i += 4) x.lineTo(i, 8 + Math.sin(i / 128 * Math.PI * 4) * 4);
        x.lineTo(128, 64); x.lineTo(0, 64); x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 2;
        x.beginPath(); for (let i = 0; i <= 128; i += 4) x.lineTo(i, 8 + Math.sin(i / 128 * Math.PI * 4) * 4); x.stroke();
      });
    });
    mk(scene, 'spark', 16, 16, (x) => {
      const g = x.createRadialGradient(8, 8, 0, 8, 8, 8);
      g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#ffe27a'); g.addColorStop(1, 'rgba(255,150,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 16, 16);
    });
    mk(scene, 'bullet', 10, 10, (x) => {
      x.fillStyle = '#222'; x.beginPath(); x.arc(5, 5, 4.5, 0, 7); x.fill();
      x.fillStyle = '#f4e0a8'; x.beginPath(); x.arc(4, 4, 2, 0, 7); x.fill();
    });
  }
  window.Gfx = { build };
})();
