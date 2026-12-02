// Emberline GP — the fixed numbers: canvas, race length, physics constants, the three
// hand-shaped circuits and the three cars that each drive differently.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const LAPS = 3;
export const RACERS = 6;
export const STEP = 1 / 60;

/** A circuit is a loop of control points; the track builder smooths them into a centreline. */
export const TRACKS = [
  {
    id: 'ember-loop',
    name: 'Ember Loop',
    tagline: 'One long straight, one late-braking hairpin.',
    grass: '#3d6b34',
    grassDark: '#33592c',
    dirt: '#6b5433',
    points: [
      [300, 300], [700, 240], [1150, 260], [1500, 320], [1750, 520],
      [1700, 850], [1400, 1050], [1050, 1080], [820, 900], [760, 640],
      [560, 560], [330, 620],
    ],
    width: 96,
  },
  {
    id: 'serpent-pass',
    name: 'Serpent Pass',
    tagline: 'S-curves all the way down the ridge.',
    grass: '#2e5d4b',
    grassDark: '#264f40',
    dirt: '#5d5a41',
    points: [
      [320, 760], [620, 420], [900, 700], [1180, 380], [1500, 640],
      [1760, 420], [1680, 900], [1300, 1060], [900, 880], [600, 1080],
      [340, 1020],
    ],
    width: 88,
  },
  {
    id: 'harbour-hairpins',
    name: 'Harbour Hairpins',
    tagline: 'Hairpins back to back. Brake early.',
    grass: '#51683a',
    grassDark: '#455c31',
    dirt: '#715a38',
    points: [
      [420, 320], [900, 300], [1400, 280], [1760, 420], [1800, 760],
      [1500, 1040], [1080, 900], [1080, 620], [1400, 560], [1560, 780],
      [1200, 1120], [700, 1080], [360, 860], [300, 560],
    ],
    width: 92,
  },
];

/** Cars are told apart by silhouette and by how they drive: grip, punch and top speed trade off. */
export const CARS = [
  {
    id: 'dart',
    name: 'Dart',
    body: 'wedge',
    color: '#ffcf3d',
    trim: '#1c1c22',
    accel: 430,
    topSpeed: 335,
    grip: 5.2,
    turn: 3.4,
    blurb: 'Balanced and forgiving.',
  },
  {
    id: 'comet',
    name: 'Comet',
    body: 'openwheel',
    color: '#ff4d5e',
    trim: '#ffffff',
    accel: 500,
    topSpeed: 365,
    grip: 4.4,
    turn: 3.9,
    blurb: 'Fastest, but slides wide.',
  },
  {
    id: 'bison',
    name: 'Bison',
    body: 'muscle',
    color: '#3fa7ff',
    trim: '#12233a',
    accel: 380,
    topSpeed: 315,
    grip: 6.4,
    turn: 3.0,
    blurb: 'Grips like glue.',
  },
];

/** The six liveries on the grid, player first. Each car carries its own roof number. */
export const LIVERIES = [
  { color: '#ffcf3d', trim: '#1c1c22', name: 'You', number: 1 },
  { color: '#ff4d5e', trim: '#ffffff', name: 'Vex', number: 7 },
  { color: '#3fa7ff', trim: '#12233a', name: 'Marlo', number: 3 },
  { color: '#7dff5e', trim: '#12331a', name: 'Pip', number: 4 },
  { color: '#c77dff', trim: '#2a1233', name: 'Nova', number: 8 },
  { color: '#ff8a3d', trim: '#331a08', name: 'Rook', number: 6 },
];

export const COUNTDOWN_SECONDS = 3;
export const FINISH_LINE_HALF_WIDTH = 52;
