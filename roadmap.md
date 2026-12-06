# Roadmap
- [x] Paris-inspired city, first stage: connected diagonal avenues, roundabouts, ring road and bridges; river, plaza, parks and landmarks; five new delivery stops; preserve factory/shop, traffic, collisions and map.
- [x] Paris-inspired city, second stage: varied district buildings, street life, day/evening lighting and lightweight rendering.
- [x] Recording fixes: separate heights for road layers, lane lines and zebra crossings outside junctions, one junction per crossing, raised pavements with rounded corners; dryer rebuilt as 5 identical glowing trays on a dark base plate; lighter Low quality. Phone frame rate still needs the user's device.
- [x] Screenshot cleanup: clear factory sign mounts, visible dryer enclosure, consistent flat junction asphalt, and oversize-return belt clear of the sieve. Desktop/mobile views checked; 23 tests passed, production completed a cycle, a driven 6-bag delivery paid ₹1500 with thanks, and both live-world haulers completed 10 round trips.
- [x] Current targeted fixes: open intersections and non-blocking curb corners; correct all AI wheel axles/spin; visible marked vegetable shop; connected factory/shop road and two working hauler loops; six extra reachable delivery stops and mini-map markers. 22 tests pass; desktop/phone rendering, a driven Hospital Kitchen sale and both haulers completing 9+ live-world trips checked.
- [x] Delivery truck with 6 turning wheels and AgroLoop logo
- [x] Bigger city: road grid, more buildings, trees, street lights
- [x] 5 delivery points with beacons and thank-you
- [x] Mini-map in truck mode
- [x] Factory building around the line: see-through walls and roof, entrance and exit doors, pipes, control panels, warning stripes, ceiling lights, railings
- [x] 8 self-driving traffic trucks on the road grid
- [x] Bigger city: 7 streets by 5 avenues
- [ ] Visual polish: shadows under machines, smoother belt corner where the flat mat meets the hill (waits on the user asking)
- [x] Factory redesign from the reference pictures: numbered green labels 1-8, 3 optical sensors + robot arm + 3 bins, cylindrical drying chamber on a green deck, green grinder motors, rotary sieve drum, final inspection, bulk bins, control room with live screen, AGROLOOP INDUSTRIES sign, yellow floor lines
- [x] Delivery bags stacked fully inside the truck's cargo box
- [x] Workers: 6-8 in hard hats and hi-vis vests, walking set paths, checking panels, standing at inspection; avoid machines, stop for the player
- [x] City 2x bigger, wider roads with lane markings and sidewalks, mini-map covers it
- [x] Traffic: cars and buses beside the AI trucks, lanes, intersections, safe distance
- [x] Collisions: box colliders for player, player's truck, workers, buildings, machines, walls, traffic; slide or stop
- [x] Vegetable shop with waste piles and 2 AI trucks hauling waste from it to the hopper on a loop
- [x] Expanded collisions: include glass/walls except door openings, platforms, railings, conveyor frames, bins, shop/waste piles, trees/lights, all vehicles/workers; skip tiny decorations; walkable ground/roads/sidewalks/belt/floor; slide without falling or penetrating; Fly camera avoids solids
- [x] Performance controls: 60 FPS desktop / 30 FPS mobile, nearby spatial collision queries, shared/instanced repeated assets, far detail reduction/culling and throttled AI, no loop allocations/heavy textures/post-processing/glass refraction, sun-only small shadows, pixel ratio ≤1.5; FPS toggle and Low/Medium settings, Low with fewer vehicles/no shadows; FPS targets require real-device measurement

- [ ] Verify steady 60 FPS desktop / 30 FPS mobile on real hardware (sandbox uses software WebGL; requires user device)
- [x] Low quality skips hidden traffic simulation; distant animated instanced parts refresh less often and bounding spheres are refreshed periodically.
- [x] Full delivery through live traffic and full waste-hauler round trip in rendered city (driven City Veg Market sale and 10 live-world trips per hauler verified)

- [x] City validation: connected road graph and 16 sales tested; phone-size map displays every destination, a driven Cafe Terrace sale paid ₹500 with thanks, both bridges crossed, waste haulers completed 16 live-world trips, residents moved and Day/Evening toggled. Physical-device FPS remains unverified.
