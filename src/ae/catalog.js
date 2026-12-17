// ---------- the game catalog: what the menu shows, and how to load each game ----------
// Only these few fields are in the first download. A game's own file (src/ae/games/<id>.js) is a separate small file
// that loads when someone picks it, so the pack can grow to 50+ games without a slower start.
// To add a game: write src/ae/games/<id>.js and add ONE line here (menu order). tests/logic.test.mjs checks that each
// line matches its game file.
export const CATALOG = [
  { id: 'bluelights', title: 'BLUE LIGHTS', color: '#3FA0FF', tagline: 'The party got loud. The cops got called. Run.', tags: ['Side-scroller', 'Last one running', '3 runs'], load: () => import('./games/bluelights.js') },
  { id: 'will', title: 'THE WILL', color: '#E9E4D4', tagline: 'Grampa hid his will somewhere in the mansion. Find it first.', tags: ['Mansion chase', 'Everyone for themselves', '4 minutes'], load: () => import('./games/will.js') },
  { id: 'redone', title: 'CUT THE RED ONE', color: '#FF4A3D', tagline: 'A bomb on a moving train. One of you has the cutters. The wires keep changing colour.', tags: ['First person', 'Co-op', 'Train', '3 bombs'], load: () => import('./games/redone.js') },
  { id: 'alley', title: 'CRACK HEAD ALLEY', color: '#FFB21F', tagline: 'Junk cars. Four bad parts of town. Live on Sky 6.', tags: ['Race', 'Everyone for themselves', 'First to 3'], load: () => import('./games/alley.js') },
  { id: 'bear', title: 'BEAR CAMP', color: '#7BD389', tagline: 'There is a bear. Be faster than one friend.', tags: ['Top-down', 'Last camper standing', '3 rounds'], load: () => import('./games/bear.js') },
  { id: 'fishing', title: 'DYNAMITE FISHING', color: '#3FC6FF', tagline: 'Hold. Let go. Collect the fish.', tags: ['Side view', 'Everyone at once', '5 casts'], load: () => import('./games/fishing.js') },
  { id: 'blackfriday', title: 'BLACK FRIDAY', color: '#FFD23A', tagline: 'The doors open at midnight. Hold the store.', tags: ['Horde defence', 'Everyone together', 'Until closing'], load: () => import('./games/blackfriday.js') },
  { id: 'queso', title: 'THE FLOOR IS QUESO', color: '#FFB020', tagline: 'The basement flooded with nacho cheese. Climb.', tags: ['Climb race', 'Everyone for themselves', 'Two climbs'], load: () => import('./games/queso.js') },
  { id: 'sobriety', title: 'FIELD SOBRIETY', color: '#EDF3EA', tagline: 'One of you has the badge. Everybody out of the car.', tags: ['Traffic stop', 'One cop', 'Everyone else blows'], load: () => import('./games/sobriety.js') },
  { id: 'van', title: 'GETAWAY VAN', color: '#F2B33D', tagline: 'Two vans. One boat. Lots of cops.', tags: ['Two crews', 'One job each', 'Race to the boat'], load: () => import('./games/van.js') },
  { id: 'robot', title: 'BIG DUMB ROBOT', color: '#FFC93C', tagline: 'One robot. Seven pilots. Zero brains.', tags: ['Co-op', 'One body', '3 jobs'], load: () => import('./games/robot.js') },
  { id: 'pallbearers', title: 'PALLBEARERS', color: '#D9D4C7', tagline: 'Grampa wants the top of the mountain. Carry him.', tags: ['3D climb', 'Whole crew together', '4 minutes'], load: () => import('./games/pallbearers.js') },
  { id: 'highjack', title: 'HIGHJACK', color: '#9F7AFF', tagline: 'Jump out of one plane. Take over another. Save the President.', tags: ['Co-op movie', 'Everyone together', '10 scenes'], load: () => import('./games/highjack.js') },
  { id: 'narc', title: 'THE NARC', color: '#B07CFF', tagline: 'Everyone came as a bedsheet. One of them is a cop.', tags: ['Who did it', 'Narcs vs guests', '5 minutes'], load: () => import('./games/narc.js') },
  { id: 'strungout', title: 'STRUNG OUT', color: '#FF4FD8', tagline: 'Two cans of party string. One bar across town. Last call is at 2.', tags: ['Swing race', 'Everyone for themselves', '3 legs'], load: () => import('./games/strungout.js') },
  { id: 'russian', title: 'RUSSIAN', color: '#E0313B', tagline: 'One table. One revolver. One flag that says BANG.', tags: ['Round the table', 'Last one sitting', 'Bets on every pull'], load: () => import('./games/russian.js') },
  { id: 'gorilla', title: 'GORILLA WARFARE', color: '#A6FF3B', tagline: 'One of you is forty storeys of gorilla. The rest of you live here.', tags: ['City smash', 'One gorilla vs everyone', 'Everyone gets a turn'], load: () => import('./games/gorilla.js') },
  { id: 'battle', title: 'BATTLE', color: '#5AE0FF', tagline: 'Two navies. One keg. Every admiral is drunk.', tags: ['Space battle', 'Team vs team', 'Blow up their station'], load: () => import('./games/battle.js') },
  { id: 'prophunt', title: 'PROP HUNT', color: '#FF8A1F', tagline: 'Hold still. Uncle Dale has a scope.', tags: ['Hide and shoot', 'Everyone gets the rifle', 'A round each'], load: () => import('./games/prophunt.js') },
  { id: 'liquid', title: 'LIQUID', color: '#5CF2E0', tagline: 'Somebody spiked the punch. Now you are the punch.', tags: ['Downhill race', 'Everyone for themselves', 'One big mountain'], load: () => import('./games/liquid.js') },
  { id: 'trench', title: 'TRENCH', color: '#C9A050', tagline: 'Wrong field. Wrong century. Take the hill.', tags: ['Top-down war', 'Whole squad together', '3 pushes'], load: () => import('./games/trench.js') },
  { id: 'pixel', title: 'PIXEL', color: '#2BF5FF', tagline: 'Pixel mechs. One grid. Every kill is an upgrade.', tags: ['Mech brawl', 'Everyone for themselves', 'Win with a TITAN'], load: () => import('./games/pixel.js') },
  { id: 'buzzkill', title: 'BUZZKILL', color: '#B6FF3B', tagline: 'One of you is running for the bus. Everyone else is a drone full of fireworks.', tags: ['First person', 'One runner vs drones', '3 rounds'], load: () => import('./games/buzzkill.js') },
  { id: 'heist', title: 'HEIST', color: '#3FE0A0', tagline: 'One bank. Twelve scenes. Everybody has a job.', tags: ['Co-op movie', 'One job each', '12 scenes'], load: () => import('./games/heist.js') },
  { id: 'abduction', title: 'ABDUCTION', color: '#9DFF5A', tagline: 'One of you has a flying saucer. The rest of you are cows. Badly.', tags: ['One vs the rest', 'Hide in the herd', '3 passes'], load: () => import('./games/abduction.js') },
  { id: 'surgeon', title: 'DRUNK SURGEON', color: '#2EE6C8', tagline: 'One patient. Seven surgeons. Nobody is sober.', tags: ['Co-op', 'One patient each time', '3 patients'], load: () => import('./games/surgeon.js') },
  { id: 'wedding', title: 'WEDDING CRASHERS', color: '#FF8FB8', tagline: 'Open bar. Closed guest list. The bride\'s mom has eyes.', tags: ['Sneak', 'Everyone together', 'One reception'], load: () => import('./games/wedding.js') },
  { id: 'godseye', title: "GOD'S EYE", color: '#FF3D7F', tagline: 'One of you just became the city\'s super computer. The rest of you are on its list.', tags: ['One vs the rest', 'Survive the clock', 'Everyone gets a turn'], load: () => import('./games/godseye.js') },
  { id: 'mech', title: 'SUPER MECH', color: '#FF3B6B', tagline: 'One of you built a giant mech in the garage. The rest of you have propane.', tags: ['Boss fight', 'One mech vs everyone', 'Until it drops'], load: () => import('./games/mech.js') },
  { id: 'barfight', title: 'BAR FIGHT', color: '#E8A04A', tagline: 'Chairs. Bottles. One saloon. Last one standing.', tags: ['Brawl', 'Everyone for themselves', '3 rounds'], load: () => import('./games/barfight.js') },
  { id: 'basement', title: 'HEY BUDDY', color: '#FF2E4D', tagline: 'Somebody bought a party robot for the basement. It locked the door.', tags: ['Basement horror', 'A job each', '3 nights'], load: () => import('./games/basement.js') },
  { id: 'nightshift', title: 'NIGHT SHIFT', color: '#8CFFC1', tagline: 'A gas station at 3 AM. Keep the customers happy. Spot the one that is not human.', tags: ['Horror', 'Whole crew together', '1 AM to 6 AM'], load: () => import('./games/nightshift.js') },
];
