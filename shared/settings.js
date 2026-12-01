// Host game settings: schema, difficulty presets and validation. Shared by server + client.
export const DIFFS = ['easy', 'normal', 'hard', 'nightmare'];

// "hard" == the original game balance.
export const PRESETS = {
  easy:      { monsterSpeed: .75, sight: .65, hearing: .7,  flashlight: 1.25, playerSpeed: 1.1,  headStart: 50, stunAfterCatch: 8,   reviveTime: 2, sprintLimit: true, sprintSecs: 9,   tips: 'both',   scares: 'low',    minimap: 'full' },
  normal:    { monsterSpeed: .9,  sight: .85, hearing: .85, flashlight: 1.1,  playerSpeed: 1.05, headStart: 30, stunAfterCatch: 6,   reviveTime: 3, sprintLimit: true, sprintSecs: 6,   tips: 'alerts', scares: 'normal', minimap: 'explored' },
  hard:      { monsterSpeed: 1,   sight: 1,   hearing: 1,   flashlight: 1,    playerSpeed: 1,    headStart: 22, stunAfterCatch: 4.5, reviveTime: 3, sprintLimit: true, sprintSecs: 4.2, tips: 'off',    scares: 'normal', minimap: 'explored' },
  nightmare: { monsterSpeed: 1.2, sight: 1.25, hearing: 1.3, flashlight: .8,   playerSpeed: 1,    headStart: 6,  stunAfterCatch: 3,   reviveTime: 4, sprintLimit: true, sprintSecs: 3,   tips: 'off',    scares: 'high',   minimap: 'off' },
};

// group, key, label, type (num|bool|enum), range/options. Presets only touch some of these.
export const FIELDS = [
  { g: 'Monsters', k: 'monVesper', label: 'Mother Vesper', type: 'bool' },
  { g: 'Monsters', k: 'monChild', label: 'The Hollow Child', type: 'bool' },
  { g: 'Monsters', k: 'monGrimm', label: 'Warden Grimm', type: 'bool' },
  { g: 'Monsters', k: 'monWatcher', label: 'The Watcher (upstairs)', type: 'bool' },
  { g: 'Monsters', k: 'monsterSpeed', label: 'Monster speed', type: 'num', min: .5, max: 1.6, step: .05, unit: '×' },
  { g: 'Monsters', k: 'sight', label: 'Monster sight', type: 'num', min: .4, max: 1.6, step: .05, unit: '×' },
  { g: 'Monsters', k: 'hearing', label: 'Monster hearing', type: 'num', min: .4, max: 1.6, step: .05, unit: '×' },
  { g: 'Monsters', k: 'headStart', label: 'Head start (monsters asleep)', type: 'num', min: 0, max: 60, step: 1, unit: ' s' },
  { g: 'Monsters', k: 'stunAfterCatch', label: 'Monster pause after a catch', type: 'num', min: 2, max: 12, step: .5, unit: ' s' },
  { g: 'Players', k: 'playerSpeed', label: 'Player speed', type: 'num', min: .8, max: 1.3, step: .05, unit: '×' },
  { g: 'Players', k: 'flashlight', label: 'Flashlight power', type: 'num', min: .5, max: 1.5, step: .05, unit: '×' },
  { g: 'Players', k: 'sprintLimit', label: 'Sprint timer (off = unlimited sprint)', type: 'bool' },
  { g: 'Players', k: 'sprintSecs', label: 'Sprint time (full bar)', type: 'num', min: 2, max: 30, step: .5, unit: ' s' },
  { g: 'Players', k: 'reviveTime', label: 'Revive time', type: 'num', min: 1, max: 8, step: .5, unit: ' s' },
  { g: 'Objectives', k: 'upstairs', label: 'Second floor (togglable)', type: 'bool' },
  { g: 'Objectives', k: 'randomize', label: 'Randomise fuses, key & crank', type: 'bool' },
  { g: 'Objectives', k: 'tips', label: 'Tips', type: 'enum', opts: [['off', 'Off'], ['alerts', 'Alerts'], ['markers', 'Map markers'], ['both', 'Alerts + markers']] },
  { g: 'Objectives', k: 'minimap', label: 'Minimap (M to enlarge)', type: 'enum', opts: [['off', 'Off'], ['explored', 'Explored areas only'], ['full', 'Whole house']] },
  { g: 'Atmosphere', k: 'scares', label: 'Random scares', type: 'enum', opts: [['off', 'Off'], ['low', 'Rare'], ['normal', 'Normal'], ['high', 'Frequent']] },
  { g: 'Atmosphere', k: 'locNames', label: 'Show location name', type: 'bool' },
];

export const DEFAULTS = { difficulty: 'hard', ...PRESETS.hard, monVesper: true, monChild: true, monGrimm: true, monWatcher: true, upstairs: true, randomize: true, locNames: true };

export function sanitize(input, base = DEFAULTS) {
  const out = { ...base }; if (!input || typeof input !== 'object') return out;
  out.difficulty = DIFFS.includes(input.difficulty) ? input.difficulty : (input.difficulty === 'custom' ? 'custom' : base.difficulty);
  for (const f of FIELDS) {
    const v = input[f.k]; if (v === undefined) continue;
    if (f.type === 'bool') out[f.k] = !!v;
    else if (f.type === 'num') { const n = +v; if (Number.isFinite(n)) out[f.k] = Math.max(f.min, Math.min(f.max, n)); }
    else if (f.type === 'enum' && f.opts.some(o => o[0] === v)) out[f.k] = v;
  }
  return out;
}
