# Credits & Asset Provenance

All game assets are prebuilt and committed to this repository. The app uses **system fonts** (no bundled web fonts). Building, testing, and running the app require **no asset generation scripts, no `ffmpeg`/`espeak-ng`, and no network downloads of graphics**.

## Third-party libraries

- **Phaser** (MIT) — game engine.
- **Workbox** (MIT) — Service Worker precaching via `vite-plugin-pwa`.
- **System fonts** (`system-ui`, Segoe UI, Roboto, etc.) — device-native UI fonts for all HTML and Phaser canvas text; nothing to download or swap.

## Art, audio and tracing assets

- Island/background artwork, island terrain stages (`public/assets/sprites/map/`), ground shadow patches (`public/assets/sprites/patches/`), FX sprites, golden-aura glow and wave-strip (`glow`, `wave-strip`), uppercase trace polylines (`src/data/traceGlyphs.ts`) and trace PNGs (`public/assets/trace/`), as well as all Hungarian game text, were created specifically for Szóvarázs.
- The four map props `sprites/map/boat.png`, `cloud.png`, `sun-core.png` and `sun-rays.png` are derived from Magnific Flaticon icons listed below (the sun core/rays are a concentric split of Flaticon `809019`; the 7 PWA/favicon icons are rendered from Magnific bee `809052`).
- Voice clips, sound effects and island music loops in `public/assets/audio/` are prebuilt and committed (`public/assets/audio/manifest.json` lists every clip's file path, text, duration and whether it is a placeholder, cloned or human recording). Words, phrases and explorer facts use the owner-cloned OmniVoice voice (`source: "omnivoice"`); isolated pure phoneme sounds stay eSpeak placeholders (`source: "placeholder"`). All audio was generated locally inside this project (see `voice/README.md`).

## Flaticon graphics

Graphics by [Flaticon](https://www.flaticon.com/) used in the app under a purchased Flaticon license. Every icon below is authored by **Magnific**; per-item source identifiers and links are kept here for provenance.

| Used for | Icon name | Flaticon ID | Author | Pack | Source page |
|---|---|---|---|---|---|
| Word icon `anya` (anya) | Mother | `865567` | Magnific | Mother's day | https://www.flaticon.com/free-icon/mother_865567 |
| Word icon `apa` (apa) | Father | `2829715` | Magnific | Family life | https://www.flaticon.com/free-icon/father_2829715 |
| Word icon `baba` (baba) | Baby | `7458874` | Magnific | Parents 18 | https://www.flaticon.com/free-icon/baby_7458874 |
| Word icon `cica` (cica) | Cat | `2138205` | Magnific | Cats | https://www.flaticon.com/free-icon/cat_2138205 |
| Word icon `hal` (hal) | Fish | `7478246` | Magnific | Kawaii Food | https://www.flaticon.com/free-icon/fish_7478246 |
| Word icon `fogkefe` (fogkefe) | Toothbrush | `2387961` | Magnific | Time to sleep | https://www.flaticon.com/free-icon/toothbrush_2387961 |
| Word icon `fog` (fog) | Tooth | `14698571` | Magnific | Dentist Day | https://www.flaticon.com/free-icon/tooth_14698571 |
| Word icon `nap` (nap) | Sun | `809019` | Magnific | Gardening | https://www.flaticon.com/free-icon/sun_809019 |
| Word icon `lo` (ló) | Horse | `8493172` | Magnific | Animals | https://www.flaticon.com/free-icon/horse_8493172 |
| Word icon `lud` (lúd) | Goose | `9920205` | Magnific | Birds | https://www.flaticon.com/free-icon/goose_9920205 |
| Word icon `beka` (béka) | Frog | `375122` | Magnific | Kawaii Animals 3 | https://www.flaticon.com/free-icon/frog_375122 |
| Word icon `roka` (róka) | Fox | `8493052` | Magnific | Animals | https://www.flaticon.com/free-icon/fox_8493052 |
| Word icon `mokus` (mókus) | Squirrel | `183967` | Magnific | Nature Lineal Color | https://www.flaticon.com/free-icon/squirrel_183967 |
| Word icon `sas` (sas) | Eagle | `6158484` | Magnific | Wildlife | https://www.flaticon.com/free-icon/eagle_6158484 |
| Word icon `teve` (teve) | Camel | `8493123` | Magnific | Animals | https://www.flaticon.com/free-icon/camel_8493123 |
| Word icon `pava` (páva) | Peacock | `510003` | Magnific | Independence day (india) | https://www.flaticon.com/free-icon/peacock_510003 |
| Word icon `alma` (alma) | Apple | `570719` | Magnific | Autumn | https://www.flaticon.com/free-icon/apple_570719 |
| Word icon `korte` (körte) | Pear | `3506966` | Magnific | Autumn Nature 33 | https://www.flaticon.com/free-icon/pear_3506966 |
| Word icon `malna` (málna) | Berry | `3506924` | Magnific | Autumn Nature 33 | https://www.flaticon.com/free-icon/berry_3506924 |
| Word icon `suto` (sütő) | Oven | `2098466` | Magnific | Cooking | https://www.flaticon.com/free-icon/oven_2098466 |
| Word icon `viz` (víz) | Drop | `809018` | Magnific | Gardening | https://www.flaticon.com/free-icon/drop_809018 |
| Word icon `cukor` (cukor) | Sugar Cube | `2774025` | Magnific | Allergies | https://www.flaticon.com/free-icon/sugar-cube_2774025 |
| Word icon `tok` (tök) | Pumpkin | `570708` | Magnific | Autumn | https://www.flaticon.com/free-icon/pumpkin_570708 |
| Word icon `banan` (banán) | Banana | `1907110` | Magnific | Summer Food 2 | https://www.flaticon.com/free-icon/banana_1907110 |
| Word icon `csiga` (csiga) | Snail | `8493025` | Magnific | Animals | https://www.flaticon.com/free-icon/snail_8493025 |
| Word icon `szolo` (szőlő) | Grapes | `3507174` | Magnific | Autumn Nature | https://www.flaticon.com/free-icon/grapes_3507174 |
| Word icon `csokor` (csokor) | Bouquet | `5976451` | Magnific | Birthday | https://www.flaticon.com/free-icon/bouquet_5976451 |
| Word icon `szena` (széna) | Haystack | `4251860` | Magnific | Agriculture | https://www.flaticon.com/free-icon/haystack_4251860 |
| Word icon `eso` (eső) | Rainy | `2204338` | Magnific | Weather | https://www.flaticon.com/free-icon/rainy_2204338 |
| Word icon `szel` (szél) | Wind | `2204347` | Magnific | Weather 255 | https://www.flaticon.com/free-icon/wind_2204347 |
| Word icon `ho` (hó) | Snowflake | `2204370` | Magnific | Weather | https://www.flaticon.com/free-icon/snowflake_2204370 |
| Word icon `cserep` (cserép) | Pot | `1390278` | Magnific | Children Toys 12 | https://www.flaticon.com/free-icon/pot_1390278 |
| Word icon `labda` (labda) | Beach Ball | `1390267` | Magnific | Children toys | https://www.flaticon.com/free-icon/beach-ball_1390267 |
| Word icon `kutya` (kutya) | Dog | `8493038` | Magnific | Animals | https://www.flaticon.com/free-icon/dog_8493038 |
| Word icon `gyuru` (gyűrű) | Ring | `1739140` | Magnific | Magic 39 | https://www.flaticon.com/free-icon/ring_1739140 |
| Word icon `hinta` (hinta) | Swing | `4592421` | Magnific | Playground 96 | https://www.flaticon.com/free-icon/swing_4592421 |
| Word icon `csuszda` (csúszda) | Slide | `7665199` | Magnific | City park | https://www.flaticon.com/free-icon/slide_7665199 |
| Word icon `vonat` (vonat) | Train | `1149836` | Magnific | Fair 20 | https://www.flaticon.com/free-icon/train_1149836 |
| Word icon `dob` (dob) | Drum | `1390252` | Magnific | Children toys | https://www.flaticon.com/free-icon/drum_1390252 |
| Word icon `gitar` (gitár) | Guitar | `1913235` | Magnific | Music Instruments | https://www.flaticon.com/free-icon/guitar_1913235 |
| Word icon `kabat` (kabát) | Winter Jacket | `9752760` | Magnific | Second Hand Store | https://www.flaticon.com/free-icon/winter-jacket_9752760 |
| Word icon `sapka` (sapka) | Knit Hat | `1176974` | Magnific | Clothes 84 | https://www.flaticon.com/free-icon/knit-hat_1176974 |
| Word icon `sal` (sál) | Scarf | `8027804` | Magnific | Peru | https://www.flaticon.com/free-icon/scarf_8027804 |
| Word icon `kalap` (kalap) | Hat | `1785366` | Magnific | Clothes | https://www.flaticon.com/free-icon/hat_1785366 |
| Word icon `kesztyu` (kesztyű) | Gloves | `809053` | Magnific | Gardening | https://www.flaticon.com/free-icon/gloves_809053 |
| Word icon `ruha` (ruha) | Dress | `1176989` | Magnific | Clothes | https://www.flaticon.com/free-icon/dress_1176989 |
| Word icon `cipo` (cipő) | Sneakers | `1785348` | Magnific | Clothes 110 | https://www.flaticon.com/free-icon/sneakers_1785348 |
| Word icon `zokni` (zokni) | Socks | `1176982` | Magnific | Clothes | https://www.flaticon.com/free-icon/socks_1176982 |
| Word icon `toll` (toll) | Pen | `1046248` | Magnific | Back to School | https://www.flaticon.com/free-icon/pen_1046248 |
| Word icon `fuzet` (füzet) | Notebook | `2098298` | Magnific | Workplace (special lineal color) | https://www.flaticon.com/free-icon/notebook_2098298 |
| Word icon `tabla` (tábla) | Blackboard | `1046264` | Magnific | Back to School | https://www.flaticon.com/free-icon/blackboard_1046264 |
| Word icon `ceruza` (ceruza) | Pencil | `544347` | Magnific | Back To School 22 | https://www.flaticon.com/free-icon/pencil_544347 |
| Word icon `taska` (táska) | Backpack | `1046246` | Magnific | Back to School | https://www.flaticon.com/free-icon/backpack_1046246 |
| Word icon `radir` (radír) | Eraser | `544351` | Magnific | Back To School 22 | https://www.flaticon.com/free-icon/eraser_544351 |
| Word icon `vonalzo` (vonalzó) | Ruler | `1046258` | Magnific | Back to School | https://www.flaticon.com/free-icon/ruler_1046258 |
| Word icon `konyv` (könyv) | Book | `1046245` | Magnific | Back to School | https://www.flaticon.com/free-icon/book_1046245 |
| Word icon `zsiraf` (zsiráf) | Giraffe | `375115` | Magnific | Kawaii Animals 3 | https://www.flaticon.com/free-icon/giraffe_375115 |
| Word icon `zebra` (zebra) | Zebra | `8493088` | Magnific | Animals | https://www.flaticon.com/free-icon/zebra_8493088 |
| Word icon `flamingo` (flamingó) | Flamingo | `501325` | Magnific | Kawaii Summer Characters 3 | https://www.flaticon.com/free-icon/flamingo_501325 |
| Word icon `vizilo` (víziló) | Hippo | `8493076` | Magnific | Animals | https://www.flaticon.com/free-icon/hippo_8493076 |
| Word icon `gorilla` (gorilla) | Gorilla | `10197344` | Magnific | Wildlife 124 | https://www.flaticon.com/free-icon/gorilla_10197344 |
| Word icon `elefant` (elefánt) | Elephant | `8493042` | Magnific | Animals | https://www.flaticon.com/free-icon/elephant_8493042 |
| Word icon `antilop` (antilop) | Gazelle | `6158262` | Magnific | Wildlife | https://www.flaticon.com/free-icon/gazelle_6158262 |
| Word icon `oroszlan` (oroszlán) | Lion | `4881953` | Magnific | Jungle 59 | https://www.flaticon.com/free-icon/lion_4881953 |
| Word icon `ara` (ara) | Macaw | `7743231` | Magnific | Rainforest | https://www.flaticon.com/free-icon/macaw_7743231 |
| Word icon `lajhar` (lajhár) | Sloth | `8493024` | Magnific | Animals 234 | https://www.flaticon.com/free-icon/sloth_8493024 |
| Word icon `teknos` (teknős) | Turtle | `8493027` | Magnific | Animals 234 | https://www.flaticon.com/free-icon/turtle_8493027 |
| Word icon `tukan` (tukán) | Toucan | `8493028` | Magnific | Animals | https://www.flaticon.com/free-icon/toucan_8493028 |
| Word icon `kolibri` (kolibri) | Hummingbird | `9920184` | Magnific | Birds 89 | https://www.flaticon.com/free-icon/hummingbird_9920184 |
| Word icon `keselyu` (keselyű) | Vulture | `10197287` | Magnific | Wildlife | https://www.flaticon.com/free-icon/vulture_10197287 |
| Word icon `pelikan` (pelikán) | Pelican | `8493156` | Magnific | Animals 234 | https://www.flaticon.com/free-icon/pelican_8493156 |
| Word icon `krokodil` (krokodil) | Crocodile | `10197372` | Magnific | Wildlife 124 | https://www.flaticon.com/free-icon/crocodile_10197372 |
| Word icon `kigyo` (kígyó) | Snake | `375114` | Magnific | Kawaii Animals 3 | https://www.flaticon.com/free-icon/snake_375114 |
| Word icon `bivaly` (bivaly) | Buffalo | `8493136` | Magnific | Animals | https://www.flaticon.com/free-icon/buffalo_8493136 |
| Word icon `panda` (panda) | Panda | `8493111` | Magnific | Animals | https://www.flaticon.com/free-icon/panda_8493111 |
| Word icon `medve` (medve) | Bear | `7412007` | Magnific | Animals 205 | https://www.flaticon.com/free-icon/bear_7412007 |
| Word icon `tigris` (tigris) | Tiger | `3195989` | Magnific | Rainforest | https://www.flaticon.com/free-icon/tiger_3195989 |
| Word icon `delfin` (delfin) | Dolphin | `8493144` | Magnific | Animals | https://www.flaticon.com/free-icon/dolphin_8493144 |
| Word icon `makako` (makákó) | Monkey | `8493048` | Magnific | Animals | https://www.flaticon.com/free-icon/monkey_8493048 |
| Word icon `bagoly` (bagoly) | Owl | `8493148` | Magnific | Animals 234 | https://www.flaticon.com/free-icon/owl_8493148 |
| Word icon `strucc` (strucc) | Ostrich | `292666` | Magnific | Animals | https://www.flaticon.com/free-icon/ostrich_292666 |
| Word icon `kivi` (kivi) | Kiwi | `427443` | Magnific | In the zoo | https://www.flaticon.com/free-icon/kiwi_427443 |
| Word icon `foka` (fóka) | Seal | `10197311` | Magnific | Wildlife | https://www.flaticon.com/free-icon/seal_10197311 |
| Word icon `capa` (cápa) | Shark | `375123` | Magnific | Kawaii Animals 3 | https://www.flaticon.com/free-icon/shark_375123 |
| Word icon `koala` (koala) | Koala | `10197271` | Magnific | Wildlife 124 | https://www.flaticon.com/free-icon/koala_10197271 |
| Word icon `balna` (bálna) | Whale | `10197255` | Magnific | Wildlife | https://www.flaticon.com/free-icon/whale_10197255 |
| Word icon `kakadu` (kakadu) | Cockatoo | `3196038` | Magnific | Rainforest 9 | https://www.flaticon.com/free-icon/cockatoo_3196038 |
| Word icon `kenguru` (kenguru) | Kangaroo | `8493160` | Magnific | Animals | https://www.flaticon.com/free-icon/kangaroo_8493160 |
| Island icon (Otthon) | House | `619153` | Magnific | Travel & places emoticons | https://www.flaticon.com/free-icon/house_619153 |
| Island icon (Állatok) | Pawprint | `6317009` | Magnific | Pets | https://www.flaticon.com/free-icon/pawprint_6317009 |
| Island icon (Finomságok) | Cupcake | `3173469` | Magnific | Sweets and candies | https://www.flaticon.com/free-icon/cupcake_3173469 |
| Island icon (Természet) | Tree | `489969` | Magnific | Safari | https://www.flaticon.com/free-icon/tree_489969 |
| Island icon (Játékok) | Beach Ball | `3012458` | Magnific | Summer sales | https://www.flaticon.com/free-icon/beach-ball_3012458 |
| Island icon (Ruhák) | Tshirt | `1867565` | Magnific | Summer clothing | https://www.flaticon.com/free-icon/tshirt_1867565 |
| Island icon (Iskola) | School | `4341081` | Magnific | Education 633 | https://www.flaticon.com/free-icon/school_4341081 |
| Island icon (Afrika) | Lion | `4881953` | Magnific | Jungle 59 | https://www.flaticon.com/free-icon/lion_4881953 |
| Island icon (Dél-Amerika) | Macaw | `7743231` | Magnific | Rainforest | https://www.flaticon.com/free-icon/macaw_7743231 |
| Island icon (Ázsia) | Panda | `8493111` | Magnific | Animals | https://www.flaticon.com/free-icon/panda_8493111 |
| Island icon (Ausztrália) | Koala | `10197271` | Magnific | Wildlife 124 | https://www.flaticon.com/free-icon/koala_10197271 |
| UI icon `back_map` (Back to map arrow) | Reply | `1299995` | Magnific | Blog | https://www.flaticon.com/free-icon/reply_1299995 |
| UI icon `album` (Sticker Album book) | Open Book | `2015159` | Magnific | Stationery | https://www.flaticon.com/free-icon/open-book_2015159 |
| UI icon `adult` (Adult corner padlock) | Padlock | `595759` | Magnific | Objects flaticon emojis | https://www.flaticon.com/free-icon/padlock_595759 |
| UI icon `play_again` (Play / start game button) | Play | `2377746` | Magnific | Essentials | https://www.flaticon.com/free-icon/play_2377746 |
| UI icon `home` (Home icon (shell set)) | House | `619153` | Magnific | Travel & places emoticons | https://www.flaticon.com/free-icon/house_619153 |
| UI icon `speaker` (Speaker / replay sound) | Sound | `3208768` | Magnific | User interface | https://www.flaticon.com/free-icon/sound_3208768 |
| UI icon `island_game` (Island game / ABC icon) | Abc | `709418` | Magnific | Baby | https://www.flaticon.com/free-icon/abc_709418 |
| UI icon `telescope` (Telescope (Solar explorer)) | Telescope | `4341102` | Magnific | Education 633 | https://www.flaticon.com/free-icon/telescope_4341102 |
| UI icon `earth_layers` (Earth's layers explorer) | Earth Layers | `19030924` | Magnific | Geology | https://www.flaticon.com/free-icon/earth-layers_19030924 |
| UI icon `hint_hand` (Hint hand (tap gesture)) | Tap | `603532` | Magnific | User Interface | https://www.flaticon.com/free-icon/tap_603532 |
| Space icon `nap` | Sun | `809019` | Magnific | Gardening | https://www.flaticon.com/free-icon/sun_809019 |
| Space icon `merkur` | Mercury | `3131829` | Magnific | Zodiac 10 | https://www.flaticon.com/free-icon/mercury_3131829 |
| Space icon `venusz` | Venus | `2277569` | Magnific | Space | https://www.flaticon.com/free-icon/venus_2277569 |
| Space icon `fold` | Earth | `2277570` | Magnific | Space | https://www.flaticon.com/free-icon/earth_2277570 |
| Space icon `mars` | Mars | `3131867` | Magnific | Zodiac 10 | https://www.flaticon.com/free-icon/mars_3131867 |
| Space icon `jupiter` | Jupiter | `2277572` | Magnific | Space | https://www.flaticon.com/free-icon/jupiter_2277572 |
| Space icon `szaturnusz` | Saturn | `2277573` | Magnific | Space | https://www.flaticon.com/free-icon/saturn_2277573 |
| Space icon `uranusz` | Uranus | `3131997` | Magnific | Zodiac 10 | https://www.flaticon.com/free-icon/uranus_3131997 |
| Space icon `neptunusz` | Neptune | `3131850` | Magnific | Zodiac 10 | https://www.flaticon.com/free-icon/neptune_3131850 |
| Space icon `hold` | Moon | `389177` | Magnific | Universe 18 | https://www.flaticon.com/free-icon/moon_389177 |
| Space icon `asteroid` | Asteroid | `1083545` | Magnific | Science Fiction | https://www.flaticon.com/free-icon/asteroid_1083545 |
| Space icon `comet` | Comet | `1083554` | Magnific | Science Fiction 14 | https://www.flaticon.com/free-icon/comet_1083554 |
| Mascot bee Szikra | Bee | `809052` | Magnific | Gardening | https://www.flaticon.com/free-icon/bee_809052 |
| PWA / app icons (icon-512, icon-192, icon-512-maskable, icon-192-maskable, apple-touch-icon, favicon-64, favicon-32 — derived from bee 809052 on #FFF4DE) | Bee | `809052` | Magnific | Gardening | https://www.flaticon.com/free-icon/bee_809052 |
| Map prop `boat.png` (180×180, from sailboat 1362024) | Sailboat | `1362024` | Magnific | Christmas Toys 22 | https://www.flaticon.com/free-icon/sailboat_1362024 |
| Map prop `cloud.png` (320×170, from cloud 545217) | Cloud | `545217` | Magnific | Essentials 5 | https://www.flaticon.com/free-icon/cloud_545217 |
| Map prop `sun-core.png` (320×320, stationary face from sun 809019) | Sun | `809019` | Magnific | Gardening | https://www.flaticon.com/free-icon/sun_809019 |
| Map prop `sun-rays.png` (320×320, rotating pink zigzag crown from sun 809019) | Sun | `809019` | Magnific | Gardening | https://www.flaticon.com/free-icon/sun_809019 |
