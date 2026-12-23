// 將點餐明細繪製成高解析度復古羊皮紙帳單圖（PNG），支援 iOS 原生分享存相簿與電腦直接下載。

const SANS = '-apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

function fmtLocal(n, currency, symbol) {
  const cur = String(currency || 'USD').toUpperCase();
  const sym = symbol || cur;
  const d = ['USD', 'EUR', 'GBP', 'CHF'].includes(cur) ? 2 : 0;
  const s = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
  return ['$', '€', '£', '¥'].includes(sym) ? `${sym}${s}` : `${s} ${sym}`;
}

const fmtTWD = (n) => 'NT$' + Math.round(n).toLocaleString('en-US');

function wrapText(ctx, text, maxWidth) {
  const str = String(text || '');
  if (!str) return [];
  const lines = [];
  let line = '';
  for (const ch of str) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fmtDate(ts) {
  const d = new Date(ts || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function drawReceiptCanvas(rec) {
  const W = 760;
  const PAD = 48;
  const INNER = W - PAD * 2;
  const PRICE_COL = 180;
  const TEXT_MAX = INNER - PRICE_COL - 18;
  const scale = 2;

  const measure = document.createElement('canvas').getContext('2d');

  // Pre-layout items to compute exact height
  const laidItems = (rec.items || []).map((it) => {
    measure.font = `700 26px ${SANS}`;
    const zhLines = wrapText(measure, `${it.qty} × ${it.translatedName}`, TEXT_MAX);
    measure.font = `italic 20px ${SERIF}`;
    const origLines = it.originalName && it.originalName !== it.translatedName
      ? wrapText(measure, it.originalName, TEXT_MAX)
      : [];
    const h = Math.max(54, zhLines.length * 34 + origLines.length * 26 + 18);
    return { ...it, zhLines, origLines, h };
  });

  const headerH = 176;
  const itemsH = laidItems.reduce((sum, it) => sum + it.h + 14, 0) + 12;
  const hasTip = rec.tipPct > 0;
  const hasSplit = rec.people > 1;
  const summaryH = 190 + (hasTip ? 42 : 0) + (hasSplit ? 74 : 0) + (rec.unpriced ? 34 : 0);
  const footerH = 72;
  const H = headerH + itemsH + summaryH + footerH;

  const cv = document.createElement('canvas');
  cv.width = W * scale;
  cv.height = H * scale;
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);

  // Outer navy backdrop + parchment card
  ctx.fillStyle = '#1B2430';
  ctx.fillRect(0, 0, W, H);

  const rx = 20;
  const m = 18;
  ctx.fillStyle = '#F6EFE2';
  ctx.beginPath();
  ctx.roundRect(m, m, W - m * 2, H - m * 2, rx);
  ctx.fill();

  // Subtle brass frame
  ctx.strokeStyle = '#B08D57';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(m + 10, m + 10, W - (m + 10) * 2, H - (m + 10) * 2, rx - 6);
  ctx.stroke();

  let y = 74;

  // Title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#2D241E';
  ctx.font = `700 34px ${SERIF}`;
  const title = rec.restaurantName || '本日菜單';
  const titleLines = wrapText(ctx, title, INNER - 20).slice(0, 2);
  for (const tl of titleLines) {
    ctx.fillText(tl, W / 2, y);
    y += 40;
  }

  ctx.fillStyle = '#6B5B4E';
  ctx.font = `500 20px ${SANS}`;
  ctx.fillText(`${fmtDate(rec.savedAt)}  ·  ${rec.currency}（1 ${rec.currencySymbol} ≈ NT$${rec.rate}）`, W / 2, y + 6);
  y += 34;

  // Ornament divider
  ctx.strokeStyle = '#D6BC8A';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W / 2 - 22, y);
  ctx.moveTo(W / 2 + 22, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  ctx.fillStyle = '#8A6C3E';
  ctx.font = `22px ${SERIF}`;
  ctx.fillText('❦', W / 2, y + 7);
  y += 34;

  // Items
  ctx.textAlign = 'left';
  for (let i = 0; i < laidItems.length; i++) {
    const it = laidItems[i];
    const startY = y;

    ctx.fillStyle = '#2D241E';
    ctx.font = `700 26px ${SANS}`;
    for (const ln of it.zhLines) {
      ctx.fillText(ln, PAD, y);
      y += 34;
    }
    if (it.origLines.length) {
      ctx.fillStyle = '#6B5B4E';
      ctx.font = `italic 20px ${SERIF}`;
      for (const ln of it.origLines) {
        ctx.fillText(ln, PAD, y - 2);
        y += 26;
      }
    }

    // Price on right
    ctx.textAlign = 'right';
    if (it.price != null) {
      const sub = it.price * it.qty;
      ctx.fillStyle = '#2D241E';
      ctx.font = `700 25px ${SERIF}`;
      ctx.fillText(fmtLocal(sub, rec.currency, rec.currencySymbol), W - PAD, startY);
      ctx.fillStyle = '#6B5B4E';
      ctx.font = `500 18px ${SANS}`;
      ctx.fillText(`≈ ${fmtTWD(sub * rec.rate)}`, W - PAD, startY + 26);
    } else {
      ctx.fillStyle = '#6B5B4E';
      ctx.font = `500 20px ${SANS}`;
      ctx.fillText('未計價', W - PAD, startY);
    }
    ctx.textAlign = 'left';

    y = Math.max(y, startY + 52) + 8;
    if (i < laidItems.length - 1) {
      ctx.strokeStyle = '#E2D1B3';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(PAD, y);
      ctx.lineTo(W - PAD, y);
      ctx.stroke();
      ctx.setLineDash([]);
      y += 24;
    }
  }

  // Summary divider
  y += 14;
  ctx.strokeStyle = '#B08D57';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, y);
  ctx.lineTo(W - PAD, y);
  ctx.stroke();
  y += 38;

  // Subtotal
  ctx.fillStyle = '#57483D';
  ctx.font = `600 22px ${SANS}`;
  ctx.fillText(`餐點小計（${rec.count} 份）`, PAD, y);
  ctx.textAlign = 'right';
  ctx.font = `700 24px ${SERIF}`;
  ctx.fillText(fmtLocal(rec.sub, rec.currency, rec.currencySymbol), W - PAD, y);
  ctx.textAlign = 'left';
  y += 40;

  if (hasTip) {
    ctx.fillStyle = '#57483D';
    ctx.font = `500 22px ${SANS}`;
    ctx.fillText(`服務費 / 小費（${rec.tipPct}%）`, PAD, y);
    ctx.textAlign = 'right';
    ctx.font = `600 23px ${SERIF}`;
    ctx.fillText(fmtLocal(rec.tip, rec.currency, rec.currencySymbol), W - PAD, y);
    ctx.textAlign = 'left';
    y += 42;
  }

  // Grand total
  ctx.fillStyle = '#8C2F39';
  ctx.font = `800 28px ${SANS}`;
  ctx.fillText(hasTip ? '含小費總額' : '總計金額', PAD, y + 6);
  ctx.textAlign = 'right';
  ctx.font = `700 34px ${SERIF}`;
  ctx.fillText(fmtLocal(rec.total, rec.currency, rec.currencySymbol), W - PAD, y + 6);
  y += 38;
  ctx.fillStyle = '#6B5B4E';
  ctx.font = `600 22px ${SANS}`;
  ctx.fillText(`≈ ${fmtTWD(rec.total * rec.rate)}`, W - PAD, y + 2);
  ctx.textAlign = 'left';
  y += 32;

  if (hasSplit) {
    const per = rec.total / rec.people;
    y += 10;
    ctx.strokeStyle = '#E2D1B3';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD, y);
    ctx.lineTo(W - PAD, y);
    ctx.stroke();
    y += 36;
    ctx.fillStyle = '#57483D';
    ctx.font = `600 22px ${SANS}`;
    ctx.fillText(`平分 ${rec.people} 人・每人約`, PAD, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2D241E';
    ctx.font = `700 25px ${SERIF}`;
    ctx.fillText(`${fmtLocal(per, rec.currency, rec.currencySymbol)}（${fmtTWD(per * rec.rate)}）`, W - PAD, y);
    ctx.textAlign = 'left';
    y += 28;
  }

  if (rec.unpriced) {
    ctx.fillStyle = '#8C2F39';
    ctx.font = `500 18px ${SANS}`;
    ctx.fillText(`※ 有 ${rec.unpriced} 份餐點未計價，未計入總額`, PAD, y + 14);
  }

  // Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8A6C3E';
  ctx.font = `500 18px ${SANS}`;
  ctx.fillText('Menu · 點餐帳單明細', W / 2, H - 40);

  return cv;
}

export async function exportReceiptPng(rec) {
  const cv = drawReceiptCanvas(rec);
  const blob = await new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('無法產生帳單圖片');

  const d = new Date(rec.savedAt || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  const fileName = `menu-receipt-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;

  if (typeof File !== 'undefined' && navigator.share && navigator.canShare) {
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: rec.restaurantName || 'Menu 點餐帳單' });
        return 'shared';
      } catch (err) {
        if (err?.name === 'AbortError') return 'cancelled';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
