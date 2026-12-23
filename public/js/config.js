export const MAX_IMAGES = 5;
export const MAX_CONCURRENCY = 2;
export const MAX_EDGE = 1200;
export const JPEG_QUALITY = 0.70;
export const AI_CONTRAST = 1.15;
export const TIP_PRESETS = [0, 5, 10, 12, 15];

export const CURRENCIES = {
  USD: { code: 'USD', name: '美金', symbol: '$', rate: 32.5, prefix: true, decimals: 2, flag: 'US' },
  EUR: { code: 'EUR', name: '歐元', symbol: '€', rate: 35.5, prefix: true, decimals: 2, flag: 'EU' },
  CZK: { code: 'CZK', name: '捷克克朗', symbol: 'Kč', rate: 1.4, prefix: false, decimals: 0, flag: 'CZ' },
  HUF: { code: 'HUF', name: '匈牙利福林', symbol: 'Ft', rate: 0.088, prefix: false, decimals: 0, flag: 'HU' },
};

export const EXTRA_CURRENCIES = {
  GBP: { code: 'GBP', name: '英鎊', symbol: '£', rate: 41, prefix: true, decimals: 2 },
  CHF: { code: 'CHF', name: '瑞士法郎', symbol: 'CHF', rate: 37, prefix: false, decimals: 2 },
  JPY: { code: 'JPY', name: '日圓', symbol: '¥', rate: 0.21, prefix: true, decimals: 0 },
};

export const COUNTRIES = {
  EN: {
    code: 'EN', name: '英文', lang: 'en-US', currency: 'USD', symbol: '$', rate: 32.5,
    orderTitle: 'Order', totalLabel: 'Total',
    phrases: [
      { k: '結帳',       p: 'Check, please.' },
      { k: '刷卡結帳',   p: 'Can I pay by card?' },
      { k: '很好吃！',   p: 'It was delicious!' },
      { k: '謝謝',       p: 'Thank you very much!' },
      { k: '請問洗手間', p: 'Excuse me, where is the restroom?' },
      { k: '請給我水',   p: 'Water, please.' },
    ],
  },
  CZ: {
    code: 'CZ', name: '捷克', lang: 'cs-CZ', currency: 'CZK', symbol: 'Kč', rate: 1.4,
    orderTitle: 'Objednávka', totalLabel: 'Celkem',
    phrases: [
      { k: '結帳',       p: 'Účet, prosím.' },
      { k: '刷卡結帳',   p: 'Mohu platit kartou?' },
      { k: '很好吃！',   p: 'Bylo to moc dobré!' },
      { k: '謝謝',       p: 'Děkuji moc!' },
      { k: '請問洗手間', p: 'Kde jsou prosím toalety?' },
      { k: '請給我水',   p: 'Vodu, prosím.' },
    ],
  },
  AT: {
    code: 'AT', name: '奧地利', lang: 'de-AT', currency: 'EUR', symbol: '€', rate: 35.5,
    orderTitle: 'Bestellung', totalLabel: 'Gesamt',
    phrases: [
      { k: '結帳',       p: 'Die Rechnung, bitte.' },
      { k: '刷卡結帳',   p: 'Kann ich mit Karte zahlen?' },
      { k: '很好吃！',   p: 'Es war sehr lecker!' },
      { k: '謝謝',       p: 'Vielen Dank!' },
      { k: '請問洗手間', p: 'Wo sind bitte die Toiletten?' },
      { k: '請給我水',   p: 'Leitungswasser, bitte.' },
    ],
  },
  DE: {
    code: 'DE', name: '德國', lang: 'de-DE', currency: 'EUR', symbol: '€', rate: 35.5,
    orderTitle: 'Bestellung', totalLabel: 'Gesamt',
    phrases: [
      { k: '結帳',       p: 'Die Rechnung, bitte.' },
      { k: '刷卡結帳',   p: 'Kann ich mit Karte zahlen?' },
      { k: '很好吃！',   p: 'Es hat sehr gut geschmeckt!' },
      { k: '謝謝',       p: 'Vielen Dank!' },
      { k: '請問洗手間', p: 'Wo sind bitte die Toiletten?' },
      { k: '請給我水',   p: 'Wasser, bitte.' },
    ],
  },
  HU: {
    code: 'HU', name: '匈牙利', lang: 'hu-HU', currency: 'HUF', symbol: 'Ft', rate: 0.088,
    orderTitle: 'Rendelés', totalLabel: 'Összesen',
    phrases: [
      { k: '結帳',       p: 'A számlát, kérem.' },
      { k: '刷卡結帳',   p: 'Fizethetek kártyával?' },
      { k: '很好吃！',   p: 'Nagyon finom volt!' },
      { k: '謝謝',       p: 'Köszönöm szépen!' },
      { k: '請問洗手間', p: 'Merre van a mosdó, kérem?' },
      { k: '請給我水',   p: 'Vizet kérek szépen.' },
    ],
  },
  IT: {
    code: 'IT', name: '義大利', lang: 'it-IT', currency: 'EUR', symbol: '€', rate: 35.5,
    orderTitle: 'Ordine', totalLabel: 'Totale',
    phrases: [
      { k: '結帳',       p: 'Il conto, per favore.' },
      { k: '刷卡結帳',   p: 'Posso pagare con la carta?' },
      { k: '很好吃！',   p: 'Era buonissimo!' },
      { k: '謝謝',       p: 'Grazie mille!' },
      { k: '請問洗手間', p: "Dov'è il bagno, per favore?" },
      { k: '請給我水',   p: 'Acqua naturale, per favore.' },
    ],
  },
};

export const FLAGS = {
  US: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" fill="#B22234"/><path d="M0 4.6h30M0 9.2h30M0 13.8h30M0 18.5h30M0 23.1h30M0 27.7h30" stroke="#fff" stroke-width="2.3"/><rect width="14" height="16" fill="#3C3B6E"/></svg>',
  EU: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" fill="#003399"/><circle cx="15" cy="15" r="8.5" fill="none" stroke="#FFCC00" stroke-width="2" stroke-dasharray="1.8 2.65"/></svg>',
  EN: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" fill="#012169"/><path d="M0 0L30 30M30 0L0 30" stroke="#fff" stroke-width="5"/><path d="M0 0L30 30M30 0L0 30" stroke="#C8102E" stroke-width="2.5"/><path d="M15 0V30M0 15H30" stroke="#fff" stroke-width="8"/><path d="M15 0V30M0 15H30" stroke="#C8102E" stroke-width="4.5"/></svg>',
  CZ: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="15" fill="#fff"/><rect y="15" width="30" height="15" fill="#D7141A"/><path d="M0 0L16 15L0 30z" fill="#11457E"/></svg>',
  AT: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="30" fill="#C8102E"/><rect y="10" width="30" height="10" fill="#fff"/></svg>',
  DE: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="10" fill="#000"/><rect y="10" width="30" height="10" fill="#DD0000"/><rect y="20" width="30" height="10" fill="#FFCE00"/></svg>',
  HU: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="30" height="10" fill="#CD2A3E"/><rect y="10" width="30" height="10" fill="#fff"/><rect y="20" width="30" height="10" fill="#436F4D"/></svg>',
  IT: '<svg viewBox="0 0 30 30" aria-hidden="true"><rect width="10" height="30" fill="#009246"/><rect x="10" width="10" height="30" fill="#fff"/><rect x="20" width="10" height="30" fill="#CE2B37"/></svg>',
};

export const ICON = {
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M10 11v6M14 11v6"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.86-3c-1.08.72-2.45 1.16-3.42 1.16-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/></svg>',
  scrollArt: '<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><rect x="14" y="12" width="36" height="40" fill="currentColor" opacity=".12"/><path d="M20 22h24M20 29h24M20 36h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".7"/><rect x="8" y="7" width="48" height="7" rx="3.5" fill="currentColor"/><rect x="8" y="50" width="48" height="7" rx="3.5" fill="currentColor"/></svg>',
};
