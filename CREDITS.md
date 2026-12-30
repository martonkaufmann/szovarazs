# Credits & Asset Provenance

All game assets are prebuilt and committed to this repository. The app uses **system fonts** (no bundled web fonts). Building, testing, and running the app require **no asset generation scripts, no `ffmpeg`/`espeak-ng`, and no network downloads of graphics**.

## Third-party libraries

- **Phaser** (MIT) — game engine.
- **Workbox** (MIT) — Service Worker precaching via `vite-plugin-pwa`.
- **System fonts** (`system-ui`, Segoe UI, Roboto, etc.) — device-native UI fonts for all HTML and Phaser canvas text; nothing to download or swap.

## Art, audio and tracing assets

- Island/background/map/patch/FX PNGs in `public/assets/bg/` and `public/assets/sprites/`, and uppercase trace polylines (`src/data/traceGlyphs.ts`) and PNGs (`public/assets/trace/`), were created specifically for Szóvarázs.
- Voice clips, sound effects and island music loops in `public/assets/audio/` are prebuilt and committed (`public/assets/audio/manifest.json` lists every clip's file path and whether it is a placeholder or human recording). Voice placeholders are eSpeak stand-ins; procedural SFX and music loops are original and license-free.

## Flaticon graphics

Graphics by [Flaticon](https://www.flaticon.com/) used in the app under a purchased Flaticon license. Per-item source identifiers and links are kept here for provenance.

| Used for | Icon name | Flaticon ID | Author | Pack | Source page |
|---|---|---|---|---|---|
| PWA / app icon | Abc | `709418` | Magnific | Baby | https://www.flaticon.com/free-icon/abc_709418 |
| Mascot bee | Bee | `347297` | Magnific | Easter | https://www.flaticon.com/free-icon/bee_347297 |
| UI icon `back_map` | Reply | `1299995` | Magnific | Blog | https://www.flaticon.com/free-icon/reply_1299995 |
| UI icon `album` | Open book | `2015159` | Magnific | Stationery | https://www.flaticon.com/free-icon/open-book_2015159 |
| UI icon `adult` | Padlock | `595759` | Magnific | Objects Flaticon Emojis | https://www.flaticon.com/free-icon/padlock_595759 |
| UI icon `play_again` | Play | `2377746` | Magnific | Essentials | https://www.flaticon.com/free-icon/play_2377746 |
| UI icon `home` | House | `619153` | Magnific | Travel & places emoticons | https://www.flaticon.com/free-icon/house_619153 |
| UI icon `speaker` | Sound | `3208768` | Magnific | User Interface | https://www.flaticon.com/free-icon/sound_3208768 |
| UI hint hand `hint_hand` | Left Click | `10187222` | Md Tanvirul Haque | — | https://www.flaticon.com/free-icon/left-click_10187222 |
| UI icon `island_game` | Abc | `709418` | Magnific | Baby | https://www.flaticon.com/free-icon/abc_709418 |
| Island icon (otthon) | House | `619153` | Magnific | Travel & places emoticons | https://www.flaticon.com/free-icon/house_619153 |
| Island icon (allatok) | Pawprint | `6317009` | Magnific | Pets | https://www.flaticon.com/free-icon/pawprint_6317009 |
| Island icon (finomsagok) | Cupcake | `3173469` | Magnific | Sweets and Candies | https://www.flaticon.com/free-icon/cupcake_3173469 |
| Island icon (termeszet) | Tree | `489969` | Magnific | Safari | https://www.flaticon.com/free-icon/tree_489969 |
| Island icon (jatekok) | Beach ball | `3012458` | Magnific | Summer Sales | https://www.flaticon.com/free-icon/beach-ball_3012458 |
| Island icon (ruhak) | Tshirt | `1867565` | Magnific | Summer Clothing | https://www.flaticon.com/free-icon/tshirt_1867565 |
| Island icon (afrika) | Lion | `9305326` | Stickers | Wild Animals | https://www.flaticon.com/free-sticker/lion_9305326 |
| Island icon (damerika) | Macaw | `7743231` | Magnific | Rainforest | https://www.flaticon.com/free-icon/macaw_7743231 |
| Island icon (azsia) | Panda | `7603322` | Surfsup.Vector | Panda | https://www.flaticon.com/free-sticker/panda_7603322 |
| Island icon (ausztralia) | Koala | `6519528` | aslaiart | Koala Bear | https://www.flaticon.com/free-sticker/koala_6519528 |
| Word illustration `anya` | Mother | `865567` | Magnific | Mother's Day | https://www.flaticon.com/free-icon/mother_865567 |
| Word illustration `apa` | Father | `2829715` | Magnific | Family Life | https://www.flaticon.com/free-icon/father_2829715 |
| Word illustration `baba` | Baby | `10776916` | Surfsup.Vector | Baby | https://www.flaticon.com/free-sticker/baby_10776916 |
| Word illustration `cica` | Smile | `11565122` | Adorableninana | Cute Funny Orange Cat Illustration Sticker Set | https://www.flaticon.com/free-sticker/smile_11565122 |
| Word illustration `hal` | Fish | `7602903` | Gohsantosadrive | Fish | https://www.flaticon.com/free-sticker/fish_7602903 |
| Word illustration `fogkefe` | Toothbrush | `2387961` | Magnific | Time to Sleep | https://www.flaticon.com/free-icon/toothbrush_2387961 |
| Word illustration `fog` | Clean | `2779588` | Magnific | Dental Care | https://www.flaticon.com/free-icon/clean_2779588 |
| Word illustration `nap` | Sun | `8956414` | bukeicon | Weather | https://www.flaticon.com/free-sticker/sun_8956414 |
| Word illustration `lo` | Horse | `9537813` | Magnific | Andalucia | https://www.flaticon.com/free-icon/horse_9537813 |
| Word illustration `lud` | Duck | `2303686` | Magnific | Farming | https://www.flaticon.com/free-icon/duck_2303686 |
| Word illustration `beka` | Frog | `10776313` | Surfsup.Vector | Frog | https://www.flaticon.com/free-sticker/frog_10776313 |
| Word illustration `roka` | Fox | `4193312` | Stickers | Animals | https://www.flaticon.com/free-sticker/fox_4193312 |
| Word illustration `mokus` | Squirrel | `7286654` | Lesen Fox | Fairytale characters | https://www.flaticon.com/free-sticker/squirrel_7286654 |
| Word illustration `sas` | Bird | `18865771` | vectorsmarket15 | Cartoon piano | https://www.flaticon.com/free-icon/bird_18865771 |
| Word illustration `teve` | Camel | `10808838` | Gohsantosadrive | Ramadhan | https://www.flaticon.com/free-sticker/camel_10808838 |
| Word illustration `pava` | Peacock | `510003` | Magnific | Independence day (India) | https://www.flaticon.com/free-icon/peacock_510003 |
| Word illustration `alma` | Apple | `6641865` | Gohsantosadrive | Fruits | https://www.flaticon.com/free-sticker/apple_6641865 |
| Word illustration `korte` | Pear | `6641900` | Gohsantosadrive | Fruits | https://www.flaticon.com/free-sticker/pear_6641900 |
| Word illustration `malna` | Raspberry | `6641905` | Gohsantosadrive | Fruits | https://www.flaticon.com/free-sticker/raspberry_6641905 |
| Word illustration `suto` | Oven | `7457374` | Gohsantosadrive | Kitchen | https://www.flaticon.com/free-sticker/oven_7457374 |
| Word illustration `viz` | Drop | `427112` | Vectors Market | Industrial | https://www.flaticon.com/free-icon/drop_427112 |
| Word illustration `cukor` | Sugar cube | `2774025` | Magnific | Allergies | https://www.flaticon.com/free-icon/sugar-cube_2774025 |
| Word illustration `tok` | Pumpkin | `8154549` | smashingstocks | Food | https://www.flaticon.com/free-sticker/pumpkin_8154549 |
| Word illustration `goz` | Steam | `16740379` | meaicon | User interface | https://www.flaticon.com/free-icon/steam_16740379 |
| Word illustration `csiga` | Snail | `6376103` | Gohsantosadrive | Spring Day | https://www.flaticon.com/free-sticker/snail_6376103 |
| Word illustration `szolo` | Grape | `7439309` | Ina Mella | Fresh Summer Fruits | https://www.flaticon.com/free-sticker/grape_7439309 |
| Word illustration `csokor` | Bouquet | `7039059` | alien.studio | Spring | https://www.flaticon.com/free-sticker/bouquet_7039059 |
| Word illustration `szena` | Hay | `9739959` | kerismaker | Farming | https://www.flaticon.com/free-sticker/hay_9739959 |
| Word illustration `eso` | Rain | `11654227` | Meiliastudio | Weather | https://www.flaticon.com/free-sticker/rain_11654227 |
| Word illustration `szel` | Wind | `11654243` | Meiliastudio | Weather | https://www.flaticon.com/free-sticker/wind_11654243 |
| Word illustration `ho` | Snow | `11654231` | Meiliastudio | Weather | https://www.flaticon.com/free-sticker/snow_11654231 |
| Word illustration `cserep` | Flower pot | `7155890` | Ghozi Muhtarom | Spring Sticker | https://www.flaticon.com/free-sticker/flower-pot_7155890 |
| Word illustration `labda` | Beach ball | `5965344` | Gohsantosadrive | Travel | https://www.flaticon.com/free-sticker/beach-ball_5965344 |
| Word illustration `kutya` | Dog | `6028614` | DinosoftLabs | Dog | https://www.flaticon.com/free-sticker/dog_6028614 |
| Word illustration `gyuru` | Ring | `11933624` | Manuel Viveros | Love Elements | https://www.flaticon.com/free-sticker/ring_11933624 |
| Word illustration `hinta` | Swings | `7297502` | Gohsantosadrive | Playground Sticker | https://www.flaticon.com/free-sticker/swings_7297502 |
| Word illustration `csuszda` | Slide | `7665199` | Magnific | City Park | https://www.flaticon.com/free-icon/slide_7665199 |
| Word illustration `babu` | Doll | `14116585` | Stickers | Traditional childrens games | https://www.flaticon.com/free-sticker/doll_14116585 |
| Word illustration `dob` | Drum | `9616991` | vectorsmarket15 | Cute Stickers | https://www.flaticon.com/free-sticker/drum_9616991 |
| Word illustration `duda` | Bagpipes | `4488181` | imaginationlol | Music instrument | https://www.flaticon.com/free-icon/bagpipes_4488181 |
| Word illustration `dzseki` | Jacket | `7295278` | Gohsantosadrive | Camping | https://www.flaticon.com/free-sticker/jacket_7295278 |
| Word illustration `sapka` | Baseball hat | `6347526` | Gohsantosadrive | Hats | https://www.flaticon.com/free-sticker/baseball-hat_6347526 |
| Word illustration `sal` | Scarf | `8027804` | Magnific | Peru | https://www.flaticon.com/free-icon/scarf_8027804 |
| Word illustration `kalap` | Hat | `6347509` | Gohsantosadrive | Hats | https://www.flaticon.com/free-sticker/hat_6347509 |
| Word illustration `kesztyu` | Gloves | `9616983` | vectorsmarket15 | Cute Stickers | https://www.flaticon.com/free-sticker/gloves_9616983 |
| Word illustration `ruha` | Dress | `7360328` | DinosoftLabs | Mothers Day | https://www.flaticon.com/free-sticker/dress_7360328 |
| Word illustration `cipo` | Shoes | `10686553` | kerismaker | Education | https://www.flaticon.com/free-sticker/shoes_10686553 |
| Word illustration `zokni` | Sock | `5965352` | Gohsantosadrive | Cozy Home | https://www.flaticon.com/free-sticker/sock_5965352 |
| Word illustration `zsiraf` | Giraffe | `6029089` | DinosoftLabs | Animal | https://www.flaticon.com/free-sticker/giraffe_6029089 |
| Word illustration `zebra` | Zebra | `6028994` | DinosoftLabs | Animal | https://www.flaticon.com/free-sticker/zebra_6028994 |
| Word illustration `gepard` | Cheetah | `4193335` | Stickers | Animals | https://www.flaticon.com/free-sticker/cheetah_4193335 |
| Word illustration `vizilo` | Hippopotamus | `4193375` | Stickers | Animals | https://www.flaticon.com/free-sticker/hippopotamus_4193375 |
| Word illustration `gorilla` | Gorilla | `10775309` | Surfsup.Vector | Gorilla | https://www.flaticon.com/free-sticker/gorilla_10775309 |
| Word illustration `elefant` | Elephant | `9305323` | Stickers | Wild Animals | https://www.flaticon.com/free-sticker/elephant_9305323 |
| Word illustration `antilop` | Antelope | `4193273` | Stickers | Animals | https://www.flaticon.com/free-sticker/antelope_4193273 |
| Word illustration `oroszlan` | Lion | `9305326` | Stickers | Wild Animals | https://www.flaticon.com/free-sticker/lion_9305326 |
| Word illustration `ara` | Macaw | `7743231` | Magnific | Rainforest | https://www.flaticon.com/free-icon/macaw_7743231 |
| Word illustration `puma` | Cougar | `2417597` | max.icons | Life Of Amazon | https://www.flaticon.com/free-icon/cougar_2417597 |
| Word illustration `lama` | Llama | `6239728` | Anna Kuba | Christmas | https://www.flaticon.com/free-sticker/llama_6239728 |
| Word illustration `tukan` | Toucan | `8516966` | Stickers | Brazil | https://www.flaticon.com/free-sticker/toucan_8516966 |
| Word illustration `tapir` | Tapir | `2622169` | Magnific | Wildlife | https://www.flaticon.com/free-icon/tapir_2622169 |
| Word illustration `kondor` | Condor | `3187558` | Magnific | Colombia | https://www.flaticon.com/free-icon/condor_3187558 |
| Word illustration `piranha` | Piranha | `10277924` | Stickers | Ocean | https://www.flaticon.com/free-sticker/piranha_10277924 |
| Word illustration `krokodil` | Crocodile | `10776432` | Surfsup.Vector | Crocodile | https://www.flaticon.com/free-sticker/crocodile_10776432 |
| Word illustration `kigyo` | Snake | `10757377` | Surfsup.Vector | Snake | https://www.flaticon.com/free-sticker/snake_10757377 |
| Word illustration `bivaly` | Buffalo | `4193245` | Stickers | Animals | https://www.flaticon.com/free-sticker/buffalo_4193245 |
| Word illustration `panda` | Panda | `7603322` | Surfsup.Vector | Panda | https://www.flaticon.com/free-sticker/panda_7603322 |
| Word illustration `medve` | Bear | `4193282` | Stickers | Animals | https://www.flaticon.com/free-sticker/bear_4193282 |
| Word illustration `tigris` | Tiger | `10078371` | kerismaker | Wild Animal | https://www.flaticon.com/free-sticker/tiger_10078371 |
| Word illustration `delfin` | Dolphin | `10252209` | Surfsup.Vector | Dolphin | https://www.flaticon.com/free-sticker/dolphin_10252209 |
| Word illustration `makako` | Monkey | `7648562` | Surfsup.Vector | Monkey | https://www.flaticon.com/free-sticker/monkey_7648562 |
| Word illustration `varanusz` | Komodo | `15094906` | Graficon | Wildlife Animals | https://www.flaticon.com/free-icon/komodo_15094906 |
| Word illustration `emu` | Emu | `12690991` | Stickers | Australia | https://www.flaticon.com/free-sticker/emu_12690991 |
| Word illustration `kivi` | Kiwi | `427524` | Magnific | In The Zoo | https://www.flaticon.com/free-icon/kiwi_427524 |
| Word illustration `foka` | Seal | `10252632` | Surfsup.Vector | Fur Seal | https://www.flaticon.com/free-sticker/seal_10252632 |
| Word illustration `capa` | Shark | `10757350` | Surfsup.Vector | Cute Shark | https://www.flaticon.com/free-sticker/shark_10757350 |
| Word illustration `koala` | Koala | `6519528` | aslaiart | Koala Bear | https://www.flaticon.com/free-sticker/koala_6519528 |
| Word illustration `balna` | Whale | `7414947` | inipagistudio | Ocean Life | https://www.flaticon.com/free-sticker/whale_7414947 |
| Word illustration `kakadu` | Cockatoo | `17682248` | Slamlabs | Exotic Pets | https://www.flaticon.com/free-icon/cockatoo_17682248 |
| Word illustration `kenguru` | Kangaroo | `12690984` | Stickers | Australia | https://www.flaticon.com/free-sticker/kangaroo_12690984 |
| Word illustration `toll` | Pen | `6300651` | See source page | Pens and Pencils (Lineal Color) | https://www.flaticon.com/free-icon/pen_6300651 |
| Word illustration `fuzet` | Notebook | `2098298` | Freepik | Workplace (Special Lineal color) | https://www.flaticon.com/free-icon/notebook_2098298 |
| Word illustration `tabla` | Chalkboard | `17651708` | See source page | School Set 1 (color lineal-color) | https://www.flaticon.com/free-icon/chalkboard_17651708 |
| Word illustration `ceruza` | Pencil | `11720135` | See source page | School Lineal Color | https://www.flaticon.com/free-icon/pencil_11720135 |
| Word illustration `taska` | School bag | `3275938` | See source page | See source page | https://www.flaticon.com/free-icon/school-bag_3275938 |
| Word illustration `radir` | Eraser | `1661324` | See source page | Office (Lineal color) | https://www.flaticon.com/free-icon/eraser_1661324 |
| Word illustration `vonalzo` | Ruler | `5807334` | See source page | Teacher (Lineal color) | https://www.flaticon.com/free-icon/ruler_5807334 |
| Word illustration `konyv` | Book | `207114` | See source page | See source page | https://www.flaticon.com/free-icon/book_207114 |
| Island icon (`iskola`) | School | `11720154` | See source page | School Lineal Color | https://www.flaticon.com/free-icon/school_11720154 |
| Sky explorer icon — Sun (`nap`) | Sun | `1266559` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/sun_1266559 |
| Sky explorer planet — `merkur` | Mercury | `1266547` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/mercury_1266547 |
| Sky explorer planet — `venusz` | Venus | `1266549` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/venus_1266549 |
| Sky explorer planet — `fold` (Earth) | Earth | `1266538` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/planet-earth_1266538 |
| Sky explorer planet — `mars` | Mars | `1266546` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/mars_1266546 |
| Sky explorer planet — `jupiter` | Jupiter | `1266544` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/jupiter_1266544 |
| Sky explorer planet — `szaturnusz` | Saturn | `1266557` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/saturn_1266557 |
| Sky explorer planet — `uranusz` | Uranus | `8967303` | See source page | Space (color lineal-color) | https://www.flaticon.com/free-icon/uranus_8967303 |
| Sky explorer planet — `neptunusz` | Neptune | `1266548` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/neptune_1266548 |
| Sky explorer — Moon (`hold`) | Moon | `8605890` | See source page | Space (Lineal color) | https://www.flaticon.com/free-icon/moon_8605890 |
| Sky explorer — asteroid / belt rocks | Asteroid | `2530826` | See source page | Space (Lineal Color) | https://www.flaticon.com/free-icon/asteroid_2530826 |
| Sky explorer — Halley comet icon | Comet | `1266540` | See source page | Universe (Lineal Color) | https://www.flaticon.com/free-icon/comet_1266540 |
| Map sky button — telescope (`ui:telescope`) | Telescope | `4631319` | See source page | Space Technology (Lineal Color) | https://www.flaticon.com/free-icon/telescope_4631319 |
| Map Earth's layers button icon | Geology (Earth layers cutaway) | `14114647` | See source page | Geology (Lineal Color) | https://www.flaticon.com/free-icon/geology_14114647 |
