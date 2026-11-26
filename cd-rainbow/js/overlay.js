// CDの虹色のしくみ — 絵の上の重ね描き（ものさし・調べている点・模式図の注意）
'use strict';
window.Overlay = (() => {
  function fmtLen(mm) {
    if (mm >= 10) return (mm / 10).toFixed(mm >= 100 ? 0 : 1) + ' cm';
    if (mm >= 1) return mm.toFixed(mm >= 3 ? 0 : 1) + ' mm';
    const um = mm * 1000; return (um >= 10 ? um.toFixed(0) : um >= 1 ? um.toFixed(1) : um.toFixed(2)) + ' µm';
  }
  // ものさしの長さ: 1・2・5 のきざみ
  function niceLen(mm) { const e = Math.pow(10, Math.floor(Math.log10(mm))), f = mm / e; return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * e; }
  function draw(ctx, w, h, info, S, probeXY) {
    ctx.clearRect(0, 0, w, h);
    ctx.font = '12px "Zen Kaku Gothic New", sans-serif'; ctx.textBaseline = 'middle';
    // ものさし（見る所のまわりで、1 px の長さから）
    const mmPerPx = info.pxUm / 1000, target = niceLen(mmPerPx * w * 0.22), len = target / mmPerPx;
    const x0 = 14, y0 = h - 18;
    ctx.strokeStyle = '#e8f0f4'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y0 - 5); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0); ctx.lineTo(x0 + len, y0 - 5); ctx.stroke();
    label(ctx, fmtLen(target), x0 + len + 8, y0 - 2);
    // 調べている点
    if (probeXY) {
      const [x, y] = probeXY; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.moveTo(x - 15, y); ctx.lineTo(x - 5, y); ctx.moveTo(x + 5, y); ctx.lineTo(x + 15, y); ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 5); ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 15); ctx.stroke();
    }
    // 模式図の注意と、溝の間かくの目印
    if (info.micro > 0.3) {
      label(ctx, '※ 模式図（溝とピット。上から見た形）', 12, 16);
      if (info.dPx > 40) {
        // 溝の間かく d を画面の右に（半径の向きに沿って）
        const cx = w - 70, cy = h * 0.5, gx = info.gScreen[0], gy = info.gScreen[1];
        const half = info.dPx / 2;
        ctx.strokeStyle = '#ffc95a'; ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.moveTo(cx - gx * half, cy - gy * half); ctx.lineTo(cx + gx * half, cy + gy * half); ctx.stroke();
        for (const s of [-1, 1]) { const px = cx + s * gx * half, py = cy + s * gy * half; ctx.beginPath(); ctx.moveTo(px - gy * 6, py + gx * 6); ctx.lineTo(px + gy * 6, py - gx * 6); ctx.stroke(); }
        ctx.fillStyle = '#ffc95a'; label(ctx, 'd = ' + info.dUm + ' µm', cx - 30, cy + 22, '#ffc95a');
      }
    } else if (S.fov < 0.02 && info.zone === 'data') {
      label(ctx, 'まだ目では溝が見分けられない大きさ（色だけが見える）', 12, 16);
    }
  }
  function label(ctx, s, x, y, col = '#e8f0f4') {
    const w = ctx.measureText(s).width; ctx.fillStyle = 'rgba(10,16,26,0.7)'; ctx.fillRect(x - 4, y - 10, w + 8, 20);
    ctx.fillStyle = col; ctx.fillText(s, x, y);
  }
  return { draw, fmtLen };
})();
