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

## Jail, police station and street talk
- Get arrested and you wake up in a cell: `E` pays the bail, hold `H` to pick the lock while the guard is away, or wait 45 seconds. Cheat: `F`, then `JAIL`
- The prison (door inside A block) and the police station can be entered
- People speak Hindi on their own and the hero answers (`bol.js`, all lines original). It uses the voices of the browser: Microsoft Edge has the most natural Hindi ones. The speaker button in the talk panel (`T`) turns the voice off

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
