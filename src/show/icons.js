const PATHS = {
  code: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM20 14v2.500M17.500 20H20M14 20v-.1"/>',
  say: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>',
  secret: '<path d="M3 3l18 18M10 6.2A9.6 9.6 0 0 1 12 6c5 0 8.5 4 9.5 6a14 14 0 0 1-3 3.7M6.300 7.800A14 14 0 0 0 2.500 12c1 2 4.500 6 9.500 6a9.500 9.500 0 0 0 4-.9M10 10.200a2.700 2.700 0 0 0 3.800 3.800"/>',
  undo: '<path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-4"/>',
  more: '<rect x="4" y="4" width="6" height="6" rx="1.500"/><rect x="14" y="4" width="6" height="6" rx="1.500"/><rect x="4" y="14" width="6" height="6" rx="1.500"/><rect x="14" y="14" width="6" height="6" rx="1.500"/>',
  yes: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  no: '<path d="M6 6l12 12M18 6L6 18"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  score: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  timer: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 13.500V9.500M9.500 2.500h5"/>',
  jump: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/>',
  ask: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/>',
  bell: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3.500"/>',
  phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>',
  again: '<path d="M19.500 12a7.500 7.500 0 1 1-2.500-5.600M19.500 3v4.500H15"/>',
  warn: '<path d="M12 4l9 16H3zM12 10v4.500M12 17.200v.1"/>',
  wifi: '<path d="M3 3l18 18M8.500 15.500a5 5 0 0 1 6 0M5 12a10 10 0 0 1 4-2.400M2 8.500A15 15 0 0 1 6 6M14 9.300a10 10 0 0 1 5 2.700M11 5a15 15 0 0 1 11 3.500M12 19.300v.1"/>',
};

export function icon(name, more = '') {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  node.setAttribute('class', `i ${more}`.trim());
  node.setAttribute('viewBox', '0 0 24 24');
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = PATHS[name];
  return node;
}
