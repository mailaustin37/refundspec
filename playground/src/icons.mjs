const paths = {
  github:
    '<path d="M9 22v-4c-5 1-5-2-7-2m13 6v-4a3.5 3.5 0 0 0-1-2.6c3.3-.4 6.9-1.6 6.9-7a5.4 5.4 0 0 0-1.5-3.7 5 5 0 0 0 0-3.7S18.3.6 15.5 2.4a13.5 13.5 0 0 0-7 0C5.7.6 4.6 1 4.6 1a5 5 0 0 0 0 3.7A5.4 5.4 0 0 0 3.1 8.4c0 5.4 3.6 6.6 6.9 7A3.5 3.5 0 0 0 9 18"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  out: '<path d="M6 18 18 6M7 6h11v11"/>',
  reset: '<path d="M3 11a9 9 0 1 1 3 8M3 4v7h7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 3l-4 18"/>',
  braces:
    '<path d="M9 3H7a2 2 0 0 0-2 2v4l-2.5 3L5 15v4a2 2 0 0 0 2 2h2m6 0h2a2 2 0 0 0 2-2v-4l2.5-3L19 9V5a2 2 0 0 0-2-2h-2"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18m-11 0v10"/>',
  plus: '<path d="M12 5v14m-7-7h14"/>',
  cross: '<path d="m6 6 12 12M18 6 6 18"/>',
  layers: '<path d="M2 7 12 2l10 5-10 5L2 7ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  shield: '<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5ZM8 12l3 3 5-6"/>',
  book: '<path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v15"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  wrong: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  right: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  warning: '<path d="m10 4-8 14a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3L14 4a2.3 2.3 0 0 0-4 0Zm2 5v5m0 3h.01"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  join: '<path d="M2 5h4c6 0 4 7 10 7h6M2 19h4c6 0 4-7 10-7"/>',
};
export const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  "</svg>";
