// =============================================================================
// content.js — every word and every world color in the game lives in this file
// =============================================================================
// The game code contains no titles, facts, labels, button text or scenery
// colors of its own. It reads all of them from here. To change what the game
// SAYS, or the colors of its 3D world, this is the only file you edit: change
// the text between the quote marks, save, and upload.
// (The names of the five music files are here too: see "sound".)
//
// Three small exceptions:
//   • The "Loading…" and "could not load" messages are in index.html. They
//     have to appear before this file has been downloaded.
//   • The look of buttons and panels (white on dark) is in style.css.
//   • The debug tools (the readout and error box you get by adding ?debug=1 to
//     the address) have a few words of their own in index.html and main.js.
//     Players never see them.
//
// EDITING TIPS
//   • Text goes between quote marks. If the text itself contains an
//     apostrophe ('), wrap it in "double quotes", as the premise line does.
//   • Colors are "hex codes": a # followed by six characters. Search the web
//     for "color picker" to find the code for any color you like.
//   • Every historical statement in the game is in this file, so this is the
//     one place to check against your research and Works Cited.
// =============================================================================

export const CONTENT = {

  // --- Start screen ----------------------------------------------------------
  // The title is the big name beside (or above) the Start button. The tagline
  // is a line of its own at the top of the screen, in the middle. Together,
  // "title: tagline", they are also the name on the browser's tab.
  title: 'Niger Rush',
  tagline: 'A Cart Ride Through Songhai',
  premise: "Race through the Songhai Empire's library, its gold and salt trade, and the Tomb of Askia.",

  // --- How-to screen ---------------------------------------------------------
  // Shown once, after Start: three pictures with a few words each (steer, grab,
  // dodge), then three more that explain the candy rule (those words are in the
  // "candy" block just below). The first picture's words are whichever steering
  // hint fits the player's device (steerTilt, steerButtons or steerKeyboard, in
  // the "text" list further down), so they are not repeated here.
  howTo: {
    title: 'How to ride',
    collect: 'Grab gold and salt',
    dodge: 'Dodge the red obstacles',
    go: 'Go',                              // the big button that begins the countdown
  },

  // --- THE CANDY PRIZE -------------------------------------------------------
  // NOT HISTORY. Everything in this block is about the real candy handed out at
  // the booth: a prize for playing well. It is not part of the Songhai Empire,
  // it appears only on the menus and the HUD (never in the 3D ride), and none
  // of these words is a statement about the past. Check your Works Cited
  // against the facts in the "zones" list further down, not against this block.
  //
  // The rule's numbers are not typed here. {target} and {spill} are filled in
  // from the rule itself (RULES.jarToWin and RULES.jarSpill at the top of
  // score.js), so these words can never disagree with it. {jar} is the
  // player's own jar count.
  //
  // At the end of the block are the words for EXTREME MODE, the challenge on
  // the explosive banner at the bottom of the start screen.
  candy: {
    // PICTURES OF THE REAL PRIZES (you may leave these out). There are two
    // prizes, so there are two lists:
    //   • "smallPhotos": the SMALL CANDY, the prize of the ordinary ride.
    //   • "photos": the BIG CANDY, the prize of extreme mode.
    // Upload pictures next to index.html under these names (up to six for
    // each prize), and the game uses the ones that belong to the mode that
    // is switched on:
    //   • the first two are shown on the start screen's badge and on the win
    //     screen, each in a white frame like a sticker;
    //   • as each ride begins, two of them (picked at random from all that
    //     were found) pop up on the "get this many to win" sign.
    // A picture of any shape works: wide, square or tall. It may be a .jpg,
    // .jpeg or .png file: if a name here ends in .jpg and your file ends in
    // .png, the game finds it all the same. The game looks for them in this
    // order and stops at the first one that is not there, so use the names
    // in order, with none skipped. While there are no pictures the drawn
    // sweets do the job. (To use other file names, change the names here.)
    // Use pictures that are yours to use. Your own photo of the candy you
    // will hand out is best: it shows exactly what a winner gets.
    smallPhotos: ['smallCandy.jpg'],       // the small candy (the ordinary ride's prize)
    photos: ['candy.jpg', 'candy2.jpg', 'candy3.jpg', 'candy4.jpg', 'candy5.jpg', 'candy6.jpg'],     // the big candy (extreme mode's prize)

    // THE SIGN AS A RIDE BEGINS: during the 3-2-1 a comic explosion pops up
    // beside the candy jar, with an arrow pointing at the jar's count. Its
    // two lines of words ({target} is the number that wins):
    goal: ['GET {target}', 'FOR SMALL CANDY!'],

    // Start screen: the big badge, and the one line under it. The badge's
    // words are a list of short lines; each line is made as big as will fit.
    badge: ['WIN REAL', 'CANDY'],
    rule: '{target} candies at the finish wins small candy.',     // (how to earn them is explained on the how-to screen, after Start)

    // How-to screen: one line beside each of its three candy pictures.
    howLevel: 'Scale level: every gold or salt you grab drops a candy in your jar.',
    howTipped: 'Scale tipped: nothing counts until it is level again. A crash spills {spill}.',
    howWin: '{target} candies in the jar at the finish line wins small candy.',

    // During the ride, on the scale panel.
    level: 'Level',
    tooMuchGold: 'Too much gold: skip it or grab salt',
    tooMuchSalt: 'Too much salt: skip it or grab gold',
    jarFull: 'Jar full! Do not crash before the finish.',     // announced the first time the jar reaches {target}

    // End screen, for a player who has won.
    youWin: 'YOU WIN',
    showThis: 'Show this screen to collect your small candy',
    jarCount: 'Candy jar: {jar}',

    // End screen, for a player who has not. ("notYet" and "jarGot" share a line.)
    notYet: 'No candy this time.',
    jarGot: 'Your jar: {jar} of {target}',
    // One tip is shown: whichever of these cost the player the most candy.
    tipGold: 'Too much gold tipped your scale. Skip some gold, or grab more salt.',
    tipSalt: 'Too much salt tipped your scale. Skip some salt, or grab more gold.',
    tipCrash: 'Crashes spilled your candy: every obstacle you hit spills {spill}.',
    tipMore: 'Grab more gold and salt. Each one that lands on a level scale is a candy.',

    // Colors. The sweets are drawn by the page itself (shapes, not image
    // files), in these five colors. No candy brand is shown or named.
    sweetColors: ['#ff4f9a', '#ffd23f', '#35d0ba', '#ff8a3d', '#a78bfa'],
    badgeColor: '#ffd23f',                 // the badge: bright yellow…
    badgeInk: '#101820',                   // …with near-black words on it
    levelColor: '#4ade80',                 // the scale while it is level: green
    tippedColor: '#ff5a4d',                // the scale while it is tipped: red
    frozenColor: '#b9d4ea',                // the jar's filling while the scale is tipped and the jar is frozen: icy blue

    // --- EXTREME MODE (NOT HISTORY: a prize rule, and a joke) ---------------------
    // A harder ride the player may switch on for the bigger prize: {target}
    // candies at the finish line wins BIG CANDY (an ordinary win is small
    // candy). All or nothing: a jar that would have won the ordinary way
    // wins nothing here.
    // The ride is harder (fewer open lanes near the end, books that fly off
    // the library's shelves), and then there are THE MONKEYS (a joke, not
    // history, like the pineapple that stops them):
    //   • When the jar reaches {monkeys} candies, monkeys swing in on green
    //     branches.
    //   • A player who is carrying the pineapple gets {seconds} seconds to
    //     throw it to them, by tapping {taps} times. (The pineapple waits on
    //     a small side track that leaves the main one on the right, a
    //     little before the giant scale: detour.js. Nothing on screen
    //     points to it.) If they manage
    //     it, the monkeys go after the pineapple and the ride goes on as
    //     before.
    //   • If they are too slow, or have no pineapple, the monkeys carry off
    //     all the salt that is left and a pile of gold lands on the scale:
    //     nothing more goes into the jar, and it stays short of {target}.
    //   • THE CHASE FOR THE PINEAPPLE. Once on every ride in which the
    //     pineapple is picked up, somewhere between the pineapple and the
    //     foot of the big lift hill before the tomb, the monkeys come for
    //     it: the camera steps outside the cart, they swing up behind it,
    //     and the player gets {saveSeconds} seconds to tap {saveTaps} times.
    //     That unlocks the NITROGEN BOOST button. Pressing it shoots fire
    //     out of the cart's exhaust and the cart travels {boost} times as
    //     fast, until the lift hill slows it down again. While the boost
    //     lasts the cart goes straight through obstacles, and gold and salt
    //     fly to it (only the pieces that leave the scale level): nobody
    //     could steer at that speed. A player who is too slow loses the
    //     pineapple to the monkeys, and so has nothing to throw them later.
    // So an extreme ride CAN be won, and these words may promise its prize.
    // (If you ever take the pineapple out of the game, they may not.)
    // In these words {target}, {monkeys}, {taps}, {seconds}, {saveTaps},
    // {saveSeconds}, {boost} and {book} (how many candies a flying book
    // knocks out) all come from RULES at the top of score.js, so change the
    // numbers there.
    extreme: {
      // The explosive banner at the bottom of the start screen. (The player
      // taps it to switch the mode on, and again to switch it off.)
      name: 'EXTREME MODE',
      prize: 'GET BIG CANDY',
      need: '{target} to win',
      tagOff: 'TAP!',                      // the little tag on the banner while the mode is off…
      tagOn: 'ON!',                        // …and while it is on
      labelOff: 'Extreme mode is off. Tap to switch it on: {target} candies wins big candy.',   // read aloud by screen readers
      labelOn: 'Extreme mode is on: {target} candies wins big candy. Tap to switch it off.',

      // While the mode is on, these take the place of the ordinary words.
      start: 'Start Extreme',              // the big button on the start screen
      rule: '{target} candies at the finish wins big candy.',     // the line under the badge
      howWin: 'EXTREME: {target} candies at the finish line wins big candy. Flying books spill {book} each.',     // on the how-to screen
      goal: ['GET {target}', 'FOR BIG CANDY!'],                        // the sign that pops up beside the jar as the ride begins

      // During the ride: the monkeys, and the pineapple.
      gotPineapple: 'You found the pineapple!',                  // the message when it is picked up
      pineappleLabel: 'Pineapple',                               // what the bubble in the top left corner holds (read aloud by screen readers)
      monkeysAlert: 'MONKEYS INCOMING!',                         // the red alert as they come
      throwPrompt: 'Reach 100% to throw the pineapple.',         // the words on the dark screen while the player taps…
      throwHowTouch: 'Tap fast! Every finger counts.',           // …how, on a phone or tablet…
      throwHowKeys: 'Click or press keys fast!',                 // …and how, with a mouse and keyboard
      thrown: 'The monkeys went after the pineapple! Keep going.',                    // the message when it is thrown in time
      tooSlow: 'Too slow! The monkeys took the salt: the jar is stuck.',              // …when it is not
      noPineapple: 'The monkeys took the salt! No pineapple to throw: the jar is stuck.',     // …and when there was no pineapple to throw
      monkeysScale: 'Monkeys took the salt!',                    // on the scale panel once they have it

      // The chase for the pineapple (NOT HISTORY: part of the same joke).
      saveAlert: 'SAVE THE PINEAPPLE!',                          // the big comic words as the monkeys close in on the cart
      savePrompt: 'Reach 100% to unlock Nitrogen Boost.',        // the words on the dark screen while the player taps
      boostButton: 'NITROGEN BOOST',                             // the button under those words: grey while it is locked, bright once it is unlocked
      boostLocked: 'LOCKED',                                     // the small word on it while it is locked…
      boostReady: 'TAP!',                                        // …and once it is unlocked
      boosted: 'Nitrogen Boost! Nothing can stop you.',          // the message as the cart shoots away (it goes straight through obstacles while the boost lasts)
      lostAlert: 'YOU LOST THE PINEAPPLE!',                      // the big comic words if the monkeys get it

      // End screen, after a ride in extreme mode.
      showThis: 'Show this screen to collect your big candy',    // for a player who has won
      jarCount: 'Extreme jar: {jar}',
      jarGot: 'Extreme jar: {jar} of {target}',                  // for a player who has not
      tipClose: 'So close! Extreme mode is all or nothing: it takes {target}.',     // the tip when the jar would have won the ordinary way
      tipNoPineapple: 'The monkeys took the salt at {monkeys} candies. You had no pineapple to throw them.',     // …when the monkeys came and there was no pineapple
      tipTooSlow: 'The monkeys took the salt at {monkeys} candies. The pineapple needs {taps} taps in {seconds} seconds.',     // …and when the pineapple was not thrown in time
      tipLostPineapple: 'The monkeys took your pineapple. Saving it takes {saveTaps} taps in {saveSeconds} seconds.',     // …and when there was no pineapple because the monkeys had taken it in the chase

      // The pineapple's picture, for the bubble in the top left corner of
      // the ride and for the pineapples that burst out while the player
      // taps. Upload a picture with this name beside index.html. (If it is
      // not there, the game draws a small pineapple of its own instead.)
      pineapplePicture: 'pineapple.png',

      // The small switch on the end screen, for the next ride.
      switchOff: 'Extreme: off',
      switchOn: 'Extreme on: big candy',

      // Colors of the banner: an explosion in a comic.
      blastColor: '#ff3b1f',               // the explosion itself: hot red…
      flashColor: '#ffd23f',               // …its yellow flash behind…
      wordsColor: '#ffffff',               // …white words on it…
      inkColor: '#101820',                 // …and near-black outlines

      // The rainbow. In extreme mode the 3-2-1 before the ride is painted in
      // all of these at once, top to bottom, and the candy jar in the ride's
      // HUD (the jar, its filling and its count) turns from one to the next,
      // round and round.
      rainbow: ['#ff5252', '#ff9f2e', '#ffe53b', '#4fe07a', '#45b8ff', '#b38cff'],
    },
  },

  // --- End screen ------------------------------------------------------------
  // sourceLine is shown as a paraphrase with its source underneath. It is NOT
  // the source's exact wording, so the game never puts quotation marks around it.
  sourceLine: {
    text: 'Leo Africanus, who visited in the early 1500s, reported that books from North Africa sold for more than any other goods in Timbuktu.',
    source: 'Leo Africanus (primary source)',
  },

  // --- SOUND: the music and the Sound button -----------------------------------
  // NOT HISTORY either: nothing in this block is a statement about the past.
  //
  // THE MUSIC is five sound files that sit beside index.html. The game plays
  // them exactly as they are (it never changes their speed or edits them):
  //   slow        from the countdown until the camera looks at the tomb
  //   transition  a short clip while the camera is on the tomb; the slow song
  //               fades away under it
  //   fast        from the top of the big drop, where the cart speeds up, to
  //               the finish line
  //   win, lose   one of these two as the end screen appears
  // Extreme mode has two short clips of its own, played the same way:
  //   prank       the monkeys' call, whenever they come
  //   boost       the rocket, from the moment the Nitrogen Boost's fire comes
  //               out of the cart's exhaust (if this file is not on the site,
  //               the game makes a whoosh of its own in its place)
  // To use a different song, upload it and put its name here. Names must match
  // the uploaded files exactly: capital letters ("Original.mp3" is not
  // "original.mp3") and every other character, brackets included. If a file
  // is missing the game still runs; that part is simply silent. (To see which
  // file the game could not find, add ?debug=1 to the page's address and tap
  // the small line at the top: it lists them.)
  //
  // Sound starts switched ON (startsOn, just below). A phone will not let a
  // web page make any sound before the player has tapped something, so the
  // music begins with the countdown, after Start. The player can switch sound
  // off and on with the Sound button (start screen, Paused screen, end screen,
  // and a small one during the ride); their choice is remembered on their
  // device and wins over startsOn from then on.
  sound: {
    startsOn: true,                        // true: sound is on until the player switches it off. false: off until they switch it on
    on: 'Sound on',                        // the Sound button's words while sound is on…
    off: 'Sound off',                      // …and while it is off (tap it to switch)
    files: {
      slow: 'Original.mp3',
      transition: 'transition.mp3',
      fast: 'SpedUp.mp3',
      win: 'winner_finish(end_screen).mp3',
      lose: 'loss_finish(end_screen).mp3',
      prank: 'u_zpj3vbdres-monkey-128368.mp3',     // the monkeys' call, as they come in extreme mode (played exactly as the file is)
      boost: 'boost.mp3',                          // the rocket, from the moment the Nitrogen Boost's fire comes out (extreme mode; played exactly as the file is)
    },
    // How loud each one plays, from 0 (silent) to 1 (as loud as the file is).
    // The two songs are a little louder files than the three clips, so they
    // are turned down a little to match. "effects" is for the small sounds the
    // game makes itself (a blip for gold, a crunch for a crash…).
    volume: { slow: 0.7, transition: 0.95, fast: 0.7, win: 0.9, lose: 0.9, prank: 0.9, boost: 0.9, effects: 0.5 },
    // The transition clip is timed to finish just as the fast song begins.
    // This is how many seconds of its END are allowed to ring on over the
    // start of the fast song. The clip you have dies away over its last
    // second, so most of that second laps over. For a clip that stops
    // sharply, make this 0.
    transitionOverlap: 0.85,
  },

  // --- THE OPERATOR'S MENU ------------------------------------------------------
  // NOT HISTORY either. These are the words of the tools for the person
  // running the booth (admin.js explains what they are and how the menu is
  // opened: a long press, then a code). Players never see most of them. The
  // few a player can see are marked "(players see this)".
  //
  // Everything the tools make is marked TEST, so that it cannot be taken for
  // a real result at the prize table: "testTag" and "testNote" are those
  // marks. Keep them plain.
  operator: {
    // The keypad that asks for the code.
    codeTitle: 'Enter code',
    enter: 'Enter',                        // its green key…
    clear: 'Clear',                        // …and its red one
    close: 'Close',
    checking: 'Checking…',
    wrongCode: 'Incorrect code',           // (players see this, if they find the keypad and guess)
    noCheck: 'The code cannot be checked here: the page needs an https address.',

    // The menu itself.
    menuTitle: 'Operator menu',
    menuNote: 'Whatever these make is marked TEST.',
    invalid: 'Invalid attempt',
    winScreen: 'Win screen',
    loseScreen: 'Lose screen',
    regular: 'Regular',
    extreme: 'Extreme',
    jetpack: 'Jetpack',
    land: 'Land the cart',                 // what the Jetpack button says while the cart is flying
    teleport: 'Teleport',
    candy: 'Candy count',
    needsRide: 'Jetpack, Teleport and Candy count work during a ride.',
    lock: 'Lock',                          // closes the menu and asks for the code again next time

    // Candy count: a keypad for the new number.
    candyTitle: 'Candy count',
    candySet: 'TEST: candy count set to {count}',

    // Teleport: the map.
    mapTitle: 'Tap the map',
    mapGo: 'Teleport',
    mapBack: 'Back',
    mapStart: 'Start',
    mapFinish: 'Finish',
    mapHere: 'Cart',
    mapDetour: 'Hidden detour',
    mapPlace: '{zone}, {distance} m',      // where the map has been tapped
    teleported: 'TEST: teleported',

    // Jetpack: the cart flies.
    flyGo: 'GO',
    flyLand: 'LAND',
    flyUp: 'Up',
    flyDown: 'Down',
    flyHowTouch: 'TEST: jetpack. Steer to turn, hold GO to fly.',
    flyHowKeys: 'TEST: jetpack. Arrows or WASD fly, Space up, Shift down, L lands.',
    landed: 'TEST: landed',

    // THE TEST MARKS (players see these).
    testTag: 'TEST',                       // on the score during a ride that used a tool, and stamped on its end screen
    testNote: 'TEST: not a real result',   // on the end screen, where a real one says what to collect

    // INVALID ATTEMPT (players see this): the screen for a ride that does not count.
    invalidTitle: 'INVALID ATTEMPT',
    invalidLine: 'This ride does not count.',
    invalidButton: 'Back to start',
  },

  // --- The three zones, in ride order ----------------------------------------
  // One zone per pavilion exhibit. The track in track.js has the same number
  // of zones, in the same order (the game checks this when it starts).
  //
  // name     : shown in the HUD while riding through the zone
  // landmark : the floating label on the zone's giant landmark (the open
  //            manuscript, the balance scale, the tomb)
  // color    : the zone's theme color (the track's rails)
  // facts    : two per zone. During the ride each one appears as a banner on a
  //            calm stretch of track (no obstacles): the first as the zone
  //            begins, the second partway through. (In the last zone both come
  //            before the ride speeds up: the first on the way up the lift
  //            hill, the second while the camera looks at the tomb.) Keep each
  //            to about 15 words so it can be read at speed. All six are listed
  //            again on the end screen.
  //            Each fact has a "source": put where the fact comes from between
  //            its quote marks, and it is shown in small print under the fact,
  //            on its banner and on the end screen. While a source is left
  //            empty ('') nothing is shown for it, and both still look right.
  zones: [
    {
      name: 'Interactive Library',
      landmark: 'Interactive Library',
      color: '#2f3f9f',                    // deep indigo blue
      facts: [
        {
          text: 'Timbuktu was a center of learning, drawing scholars from across the Muslim world.',
          source: '',                      // fill in from your Works Cited
        },
        {
          text: 'Sankore scholars studied law, math, and astronomy and wrote thousands of manuscripts.',
          source: '',                      // fill in from your Works Cited
        },
      ],
    },
    {
      name: 'Salt and Gold Scale',
      landmark: 'Salt and Gold Scale',
      color: '#d9a21b',                    // rich gold
      facts: [
        {
          text: 'Gold came from the south. Salt came from the Taghaza mines in the north.',
          source: '',                      // fill in from your Works Cited
        },
        {
          text: 'South of the Sahara, salt mattered as much as gold did in the north.',
          source: '',                      // fill in from your Works Cited
        },
      ],
    },
    {
      name: 'Tomb of Askia',
      landmark: 'Tomb of Askia',
      color: '#b9643c',                    // mud-brick terracotta
      facts: [
        {
          text: "Askia Muhammad ruled from 1493 to 1528 and began Songhai's golden age.",
          source: '',                      // fill in from your Works Cited
        },
        {
          text: 'The Tomb of Askia, built in Gao in 1495, is mud brick with wooden beams.',
          source: '',                      // fill in from your Works Cited
        },
      ],
    },
  ],

  // --- Things on the track ------------------------------------------------------
  // The labels are used on the end screen. The colors are used for the 3D
  // items, for the balance scale in the HUD, and (the obstacle color) for the
  // flash when an obstacle is hit.
  pickups: {
    gold: { label: 'Gold', color: '#ffd23f' },   // common
    salt: { label: 'Salt', color: '#f4fbff' },   // rarer: worth more points, and heavier on the scale
  },
  hazard: { color: '#ff3b30' },                  // obstacles: the red warning color

  // --- Every other word on screen ---------------------------------------------
  // Buttons, headings and hints. None of these are historical statements.
  text: {
    start: 'Start',                        // the big button on the start screen
    playAgain: 'Play Again',               // the big button on the end screen
    rideComplete: 'Ride complete',         // heading on the end screen
    paused: 'Paused',                      // heading when the ride is paused
    resume: 'Continue',                    // the button that un-pauses

    // The 3-2-1 countdown and the hint that pops up as the ride begins.
    getReady: 'Get ready…',
    holdSteady: 'Hold your phone steady. You will tilt it to steer.',
    steerTilt: 'Tilt your phone left and right to steer',
    steerButtons: 'Hold the left or right button to steer',     // (the two buttons in the bottom corners of the screen, on a phone or tablet)
    steerKeyboard: 'Steer with the arrow keys, or A and D',
    tiltOff: 'Tilt is switched off.',      // put in front of the buttons hint when motion access was refused

    // The start screen's choice of steering (a phone or tablet): two words in
    // one switch, beside the Sound button. The chosen one is white.
    chooseSteering: 'Steering',            // what the switch is called (read out by screen readers; not shown)
    chooseTilt: 'Tilt',
    chooseButtons: 'Buttons',

    recenter: 'Re-center tilt',            // the small button shown while tilt steering is on
    recentered: 'Tilt re-centered',        // confirmation after pressing it

    // The ride HUD.
    score: 'Score',                        // small label above the score (also on the end screen)
    streak: 'Streak',                      // small label beside the multiplier (x1 … x5)

    // Announced as each zone ends, and listed zone by zone on the end screen.
    // A number of points is added after the first, second and last of these,
    // for example "Balanced scale +500".
    bonusBalanced: 'Balanced scale',
    bonusNear: 'Nearly balanced',
    bonusTipped: 'Scale tipped',           // no bonus: too much gold, or too much salt
    bonusLight: 'Scale too light',         // no bonus: too little was collected in the zone
    bonusClean: 'Clean zone',              // nothing was hit in the zone

    // The score breakdown on the end screen.
    totalPickups: 'Gold and salt',
    totalBalance: 'Balance bonus',
    totalClean: 'Clean-zone bonus',
    obstaclesHit: 'Obstacles hit',
    booksHit: 'Books hit',                 // (after an extreme ride only: the books that fly off the shelves)

    // Headings on the end screen: above the list of how the scale ended each
    // zone (which uses the bonus words above), and above the six facts.
    endBalance: 'The scale, zone by zone',
    endFacts: 'Facts from the ride',
  },

  // --- Colors of the 3D world --------------------------------------------------
  // (The rails take each zone's color from the zones list above.)
  world: {
    skyHorizon: '#eadcc0',                 // sky where it meets the ground: a warm haze; distant things fade to this
    skyTop: '#6f9fd0',                     // sky straight overhead
    ground: '#c9a977',                     // sandy ground

    trackDeck: ['#3c4554', '#313948'],     // the deck's planks alternate between these two shades
    trackUnderside: '#1e232c',
    trackPillar: '#566173',
    trackLine: '#f3f5f8',                  // the stripe where a zone begins, and the finish line

    cartPanel: '#aab3c0',                  // the cart's hood at the bottom of the screen
    cartTrim: '#f4f6f9',                   // the bright border around the hood

    sunlight: '#ffffff',                   // light from the sun
    skylight: '#ffffff',                   // soft light from the whole sky…
    groundlight: '#b09a7c',                // …and the dimmer, sandy light bouncing up from the ground

    // Scenery (built in zones.js). None of these is red: red is kept for
    // obstacles, so that an obstacle can never be mistaken for scenery. A few
    // of them also appear as the small details on the themed obstacles (the
    // books on the book trolley, the sack on the crates, and so on).
    mudBrick: '#b88a5c',                   // mud-brick walls, houses, gateways and the tomb
    mudBrickShade: '#9f7449',              // …and their darker trim
    beam: '#59402b',                       // the wooden beams sticking out of them
    doorway: '#3a2a1f',
    packedEarth: '#b4915f',                // the round floor the tomb stands on

    shelfWood: '#7b5632',                  // library shelves and all other woodwork (stands, poles, tables)
    shelfBack: '#4f3722',                  // the dark back of a shelf, behind the books
    books: ['#2f3f9f', '#c38d2c', '#3f7d5a', '#2f7f86'],   // book covers: indigo, ochre, green, teal (the first is also the giant manuscript's cover)
    paper: '#efe3c2',                      // scrolls and manuscript pages
    ink: '#3b2f2a',                        // the lines of writing on the giant manuscript

    salt: '#f4f7fb',                       // slabs of salt…
    saltShade: '#d3dbe5',                  // …alternating with a greyer white, so a stack shows its layers
    goldPile: '#d9a21b',                   // piles of gold (deeper than the gold you collect, so pickups stand out)
    goldShade: '#b9850f',                  // …alternating with a darker gold
    cloth: ['#2f3f9f', '#efe3c2', '#2f7f86'],              // market awnings and stall roofs: indigo, cream and teal stripes
    sack: '#c2a878',                       // sacks and rope
    camel: '#c89b62',
    camelShade: '#a47b49',                 // camels' legs
    boatWood: '#6c4b2f',
    river: '#3f8fb5',
    riverLight: '#74b6d2',                 // the paler band down the middle of the river
    bronze: '#9a7437',                     // the giant balance scale

    // Extreme mode's monkeys (NOT HISTORY: a joke, like the candy): the monkeys
    // that carry off the salt, and the green branches they swing in on.
    monkeyFur: '#6e4527',                  // a monkey's fur…
    monkeyFace: '#e6c99e',                 // …and its paler face, belly, hands and feet
    branch: '#5f4a2b',                     // the branch a monkey swings on…
    leaf: ['#3f9a4a', '#2f7f3d'],          // …and its leaves, in two greens

    // Extreme mode's hidden side track and its pineapple (NOT HISTORY either:
    // part of the same joke). The side track is plain wood, so that it does
    // not look like part of the main track.
    detourDeck: ['#8b6a44', '#765938'],    // its planks, in two shades…
    detourSide: '#4e3a23',                 // …its curbs and underside…
    detourPost: '#5f4a2b',                 // …and the posts it stands on
    spray: '#eaf7ff',                      // the water it throws up where it skims the river
    pineapple: ['#e3bd3c', '#c59d2d', '#9c7b22'],     // the pineapple's body: its light, middle and shaded faces…
    pineappleLeaf: ['#48ab3b', '#1f6b26'],            // …and its leaves: the outer faces, and the darker inner ones
    pineappleFlesh: ['#fbe9a6', '#f2d77a'],           // …and its pale inside, where a monkey has taken a bite

    // The cart, seen from outside in extreme mode's chase for the pineapple
    // (NOT HISTORY: cart.js). Its body uses cartPanel and cartTrim, above.
    // Nobody sits in it.
    cartSeat: '#39414f',                   // its empty seat…
    cartWheel: '#2b303a',                  // …its wheels…
    cartPipe: '#717a88',                   // …and its two exhaust pipes
    flame: ['#fff4b8', '#ffc233', '#ff8a1c'],         // the Nitrogen Boost's fire: its pale core, yellow round that, orange at the edge (not red: red is the obstacles' color)

    labelText: '#ffffff',                  // the floating name on each landmark…
    labelPanel: '#101820',                 // …and the dark panel behind it
  },

};
