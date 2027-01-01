# DSAT GAME (DSAT City 3D)

An original open-world 3D browser game. Play as Daniyal, Jarvis and Yarwish: story missions, a bank heist, cars, planes, an airport, desi streets, super powers and cheat codes.

**Play:** open `index.html` in Chrome or Edge, or visit the GitHub Pages link of this repository.

**Graphics:** PBR materials with normal maps, planar reflections on wet roads and the sea, volumetric fog, bloom, colour grading, rain, and a live HDR sky. Settings has a Low / Auto / High switch plus sliders for bloom, fog and colour grading. Press `L` for the path-traced photo mode: the game freezes and the picture gets cleaner while you wait.

**Places:** Sakura Town (a Japanese-style seaside town, cheat `SAKURA`) the state prison (cheat `PRISON`) and Coral Plaza (a painted overpass, an old town square and a car park, cheat `CORAL`).

**Open world:** there are no invisible walls at the beach or around the city. Swim, take a boat or jet ski from the pier (cheat `BOAT`), or fly the helicopter north to the other countries. The display shows the direction and distance.

**Sunset Road** (cheat `SUNSET`): petrol pump, fire station with a firefighter job, restaurant, night club and a clothes shop. Behind it is a forest camp (cheat `FOREST`), and two islands lie in the south sea (cheat `ISLAND`). The story now has three endings.

**Keys added:** `N` crouch, `R` in a car changes the radio station, `E` open a locked car quietly, `R` smash its window, `Y` hook or release a car with the tow truck, hold `Z` for slow motion, `4` medkit, `5` energy drink, `Q` weapon wheel.

The 26 realistic people come from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) (MIT licence, see `lib/rb/LICENSE.txt`).

Built with [three.js](https://threejs.org) (MIT licence, see `lib/THREE-LICENSE.txt`). The 3D car model is credited on the start screen of the game.

## Arrest, police station and prison
- First arrest: the lockup at the police station. `E` pays the bail. After 3 minutes you stand before the judge. Hold `H` to open the lock, but the officers shout and run after you when you step out
- Caught while escaping, or arrested again after an escape: the State Prison (`jail.js`). The day goes cell, hall, exercise yard. Yellow marks are things to do: ludo, a trade with Chacha Karim, food, cleaning, weights, basketball, push-ups
- The judge gives a sentence in years: more stars and more escapes mean more years. Plead guilty, deny it, pay a lawyer or stay silent. One year is 4 hours of the real clock, and it also runs while the game is closed. An escape does not delete the rest of the sentence
- Ways out of the prison: a piece of wire for the cell lock (then pass the guard at the door while he sleeps), or pliers for the weak wall in the yard during exercise time. Both are hidden or sold for tokens. Or wait, or pay the lawyer with `E`
- Guards inside react to fights and escapes. 21 officers stand in the yard
- The gate and the barrier are shut. They open only for an important visitor in a black car. Ask the guard at the gate (`E`) to visit somebody in the visiting room
- Cheat: `F`, then `JAIL`

## Talking and the phone
- `T` talks to anybody. Type, use the microphone or press one of the ready lines (`baat.js`). People know directions (and set your GPS), sums, some facts, the city and the other characters, and they remember your name, what you like and what you said. It is a rule based engine without internet, not a real AI
- Ask for a number and the person is saved in your phone. `U`, then a contact, starts a call you can talk in. "Mere paas aao" brings them to you, "mere saath chalo" makes them walk with you, and from prison "jail milne aao" brings a visitor
- People also speak Hindi on their own (`bol.js`). Voices come from the browser

## Homes and daily life
Yarwish lives in the villa, Daniyal in a glass house on a hill next to highway M1, Jarvis in a trailer further north (`ghar.js`). The two you do not play sleep in their beds, and wake up at home when you switch to them. Amenda follows the clock: yoga, breakfast, shopping, garden, pool, cooking, TV, bed. Six neighbours have their own day too.

## Highways
Follow the road west from the city at the airport, or use the cheat `HIGHWAY`. M1 crosses four sea bridges to Verdantia, Sandstone, Frostvale and Neon Bay, with a link road into each (`roads.js`). Another bridge goes from the beach to Palm Island.

## Flights
Buy a ticket at an airport desk and board at the blue marker. You sit in the cabin for a few seconds and arrive outside the other airport. Press `Space` in the cabin to watch the whole flight instead.

## Countries
Verdantia (sunny coast), Sandstone (desert town with a fort, bazaar and oasis), Frostvale (snowy mountain village with an ice rink and a cable car) and Neon Bay (night city with a monorail and the Spire).

## Trains
Every country has a railway station next to the airport road. Buy a ticket at the green marker, board at the blue marker with `E`, sit in the coach for a few seconds and get out at the other station. `Space` skips the ride. Tickets cost less than flights.

## Taxi
Phone (`U`) > Taxi bulao: pick a place from the list or click on the map. The cab drives up to you, `E` to get in, `Space` to skip the trip (`taxi.js`). It works in every city.

## Drifting
In a car going faster than about 25 km/h, press `Space` (or brake with `S` above 33 km/h) and steer with `A` or `D`. Keep holding the direction to keep sliding, `W` keeps the speed up. Steer the other way to swing over, let go to straighten. Clean drifts pay money and refill the nitro, a crash loses the points (`drift.js`).

## Rain
Cars throw up water in the rain, much more in a real puddle and at speed. People who get soaked stop and shout, and traffic can soak you too (`splash.js`). Try it: `F`, then `RAINY`.

## 4D effects
`fourd.js`, like a 4D cinema. The camera leans in bends and shakes with the road, rain and sea spray run down the lens, ice grows at the edges in Frostvale, the wind roars at speed, blasts thump, and the heart beats when you are badly hurt. A phone vibrates and a connected controller rumbles if the browser allows it. Switch: Settings, or the cheat `4D`

## Depth and speed
`depth.js` adds shape to every material: dark wall feet, darker undersides, light edges and haze in the distance. It works with the picture effects off too. `perf.js` skips things too small to see, people and cars behind you, and joins building parts. The automatic tuning checks whether the processor or the graphics chip is slow, and never switches the shadows off unless you choose low graphics

`khirki.js` makes the windows real: a second camera stands at the true place of the window outside, so you see the live street, cars, weather, day and night from the homes, the office and the airport. It draws only while the window is on screen, and less often on slow computers.
