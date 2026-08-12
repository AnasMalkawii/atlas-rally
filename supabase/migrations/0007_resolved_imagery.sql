-- =============================================================================
-- Atlas Rally - 0007 resolved street imagery (OPTIONAL, generated)
-- =============================================================================
-- A snapshot of Mapillary image IDs already resolved against a previous
-- database, so a new project does not have to repeat the 10-15 minute
-- `npm run seed:mapillary` run.
--
-- Applying this is optional. Running the seeding script produces the same
-- result and re-verifies coverage from scratch; this is purely a shortcut when
-- moving a working setup to a new Supabase project.
--
-- The coordinates here are the imagery's OWN positions, not the original seed
-- points - those are what scoring measures against, so they must travel with
-- the image IDs.
--
-- Safe to re-run. Rows with no imagery are marked inactive.
-- =============================================================================

update public.street_locations set mapillary_image_id = '963844428138211', lat = 56.165605000533, lng = 10.205670823565, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'aarhus-centre';
update public.street_locations set mapillary_image_id = '1136359861686361', lat = 24.455307469756, lng = 54.379422120005, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'abu-dhabi-corniche';
update public.street_locations set mapillary_image_id = '1191306509116153', lat = 5.6041104664004, lng = -0.18700842569547, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'accra-centre';
update public.street_locations set mapillary_image_id = '1572112111090287', lat = 9.0172826550638, lng = 38.753161174519, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'addis-ababa-centre';
update public.street_locations set mapillary_image_id = '1118105247052317', lat = -34.930481712518, lng = 138.59809225815, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'adelaide-cbd';
update public.street_locations set mapillary_image_id = '1131240894047100', lat = 31.202813340017, lng = 29.918438558604, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'alexandria-corniche';
update public.street_locations set mapillary_image_id = '303427124733793', lat = 36.748540911924, lng = 3.056331204573, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'algiers-centre';
update public.street_locations set mapillary_image_id = '270960554613579', lat = 43.2235251, lng = 76.848224999972, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'almaty-centre';
update public.street_locations set mapillary_image_id = '509447443744330', lat = 31.954964503655, lng = 35.913584877346, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'amman-downtown';
update public.street_locations set mapillary_image_id = '1384883118558163', lat = 52.365636675034, lng = 4.9069109238107, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'amsterdam-canals';
update public.street_locations set mapillary_image_id = '309443985063745', lat = 39.934807980467, lng = 32.861855385386, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'ankara-centre';
update public.street_locations set mapillary_image_id = '214494944563058', lat = -18.88187750129, lng = 47.50706851112, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'antananarivo-centre';
update public.street_locations set mapillary_image_id = '2887494004850311', lat = 29.530640758647, lng = 35.005723241353, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'aqaba-centre';
update public.street_locations set mapillary_image_id = '8022681591113274', lat = -25.2620999, lng = -57.5751763, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'asuncion-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'athens-plaka';
update public.street_locations set mapillary_image_id = '821055007460793', lat = -36.850555104167, lng = 174.76545758836, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'auckland-cbd';
update public.street_locations set mapillary_image_id = '2904510353123298', lat = 30.268832649683, lng = -97.74176594835, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'austin-downtown';
update public.street_locations set mapillary_image_id = '1195222654231286', lat = 40.363944995313, lng = 49.836085344149, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'baku-old-city';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'bali-ubud';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'bangkok-sukhumvit';
update public.street_locations set mapillary_image_id = '137279641747710', lat = 41.386788799351, lng = 2.1696347661361, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'barcelona-eixample';
update public.street_locations set mapillary_image_id = '621224362609137', lat = 33.893010133987, lng = 35.50302573536, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'beirut-hamra';
update public.street_locations set mapillary_image_id = '1145833158623602', lat = 44.786167152952, lng = 20.449048596393, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'belgrade-centre';
update public.street_locations set mapillary_image_id = '179824804951383', lat = 12.973680922551, lng = 77.591924278937, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'bengaluru-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'bergen-bryggen';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'berlin-mitte';
update public.street_locations set mapillary_image_id = '324399852369642', lat = 4.6006991805609, lng = -74.0739033518, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'bogota-candelaria';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'brasilia-centre';
update public.street_locations set mapillary_image_id = '240728975433088', lat = 48.150778028693, lng = 17.111719056555, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'bratislava-old-town';
update public.street_locations set mapillary_image_id = '525564578798225', lat = -27.468854325264, lng = 153.02797089666, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'brisbane-cbd';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'brussels-grand-place';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'bucharest-centru';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'budapest-pest';
update public.street_locations set mapillary_image_id = '1867456104059878', lat = -34.585918722798, lng = -58.422667367908, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'buenos-aires-palermo';
update public.street_locations set mapillary_image_id = '5634594003247819', lat = 35.173294730621, lng = 129.07179275076, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'busan-centre';
update public.street_locations set mapillary_image_id = '551914492445244', lat = 30.046835972222, lng = 31.233454972222, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'cairo-downtown';
update public.street_locations set mapillary_image_id = '583810639224924', lat = -33.923763872031, lng = 18.425685933585, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'cape-town-cbd';
update public.street_locations set mapillary_image_id = '1836627249853515', lat = 33.574933503168, lng = -7.5876806973646, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'casablanca-centre';
update public.street_locations set mapillary_image_id = '1965189503854242', lat = 18.790423979256, lng = 98.985661916752, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'chiang-mai-old-city';
update public.street_locations set mapillary_image_id = '928930861265097', lat = 41.884539006253, lng = -87.620920204376, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'chicago-loop';
update public.street_locations set mapillary_image_id = '1643844096050524', lat = -43.534144808284, lng = 172.63822327048, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'christchurch-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'cologne-dom';
update public.street_locations set mapillary_image_id = '2547844842354201', lat = 6.9325538585595, lng = 79.841544336707, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'colombo-fort';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'copenhagen-indre-by';
update public.street_locations set mapillary_image_id = '529505751420366', lat = -31.419072194134, lng = -64.191859289261, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'cordoba-centro';
update public.street_locations set mapillary_image_id = '1256183279063692', lat = -13.518256278788, lng = -71.975691516598, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'cusco-centro';
update public.street_locations set mapillary_image_id = '490043668907967', lat = 14.716563101913, lng = -17.46920074372, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'dakar-centre';
update public.street_locations set mapillary_image_id = '1245747443189529', lat = -6.7925995436209, lng = 39.208225364997, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'dar-es-salaam-centre';
update public.street_locations set mapillary_image_id = '1279272344103906', lat = 28.629340423822, lng = 77.219512683389, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'delhi-connaught';
update public.street_locations set mapillary_image_id = '1100016354795240', lat = 39.737123645823, lng = -104.99031433779, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'denver-downtown';
update public.street_locations set mapillary_image_id = '105031759370758', lat = 23.812770083743, lng = 90.410160506526, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'dhaka-centre';
update public.street_locations set mapillary_image_id = '1139012506869260', lat = 25.284147777695, lng = 51.528367450199, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'doha-corniche';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'dubai-marina';
update public.street_locations set mapillary_image_id = '1585134992481184', lat = 53.347385679278, lng = -6.2567432758873, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'dublin-oconnell';
update public.street_locations set mapillary_image_id = '1599685707089474', lat = -29.860743765542, lng = 31.022331919004, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'durban-beachfront';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'edinburgh-royal-mile';
update public.street_locations set mapillary_image_id = '491928732119084', lat = -24.626570453356, lng = 25.925943797623, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'gaborone-centre';
update public.street_locations set mapillary_image_id = '1687104188139484', lat = 46.206433984646, lng = 6.1467408384864, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'geneva-centre';
update public.street_locations set mapillary_image_id = '1376622767016041', lat = 51.053255605831, lng = 3.7148329297332, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'ghent-centrum';
update public.street_locations set mapillary_image_id = '394754566203597', lat = 57.709358333333, lng = 11.972766666667, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'gothenburg-centre';
update public.street_locations set mapillary_image_id = '1758163631759666', lat = 20.662099981943, lng = -103.34907798351, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'guadalajara-centro';
update public.street_locations set mapillary_image_id = '1114762879536607', lat = 14.632137049623, lng = -90.508181216489, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'guatemala-city-centro';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'hamburg-hafencity';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'hanoi-old-quarter';
update public.street_locations set mapillary_image_id = '166832992017893', lat = 23.139075711654, lng = -82.35796640178, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'havana-vieja';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'helsinki-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'ho-chi-minh-district-1';
update public.street_locations set mapillary_image_id = '378096493524035', lat = 22.284136034612, lng = 114.15842342736, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'hong-kong-central';
update public.street_locations set mapillary_image_id = '225812468906032', lat = 41.007996073942, lng = 28.977302015971, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'istanbul-sultanahmet';
update public.street_locations set mapillary_image_id = '1301338012150979', lat = 38.416554338065, lng = 27.126492889203, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'izmir-konak';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'jakarta-centre';
update public.street_locations set mapillary_image_id = '1369993171218370', lat = 21.487049936208, lng = 39.190877958869, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'jeddah-corniche';
update public.street_locations set mapillary_image_id = '309860533847429', lat = 31.776505650126, lng = 35.23469415159, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'jerusalem-old-city';
update public.street_locations set mapillary_image_id = '3417024005064996', lat = -26.203574335672, lng = 28.050214322712, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'johannesburg-centre';
update public.street_locations set mapillary_image_id = '1503709114571937', lat = 0.34943528631447, lng = 32.582381511745, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'kampala-centre';
update public.street_locations set mapillary_image_id = '1195228918000909', lat = 27.714166027505, lng = 85.313213314363, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'kathmandu-thamel';
update public.street_locations set mapillary_image_id = '1376155769672067', lat = -1.9426981791548, lng = 30.061649789316, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'kigali-centre';
update public.street_locations set mapillary_image_id = '1529880798754771', lat = 50.062408353559, lng = 19.943957602096, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'krakow-rynek';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'kuala-lumpur-bukit-bintang';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'kuwait-city-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'kyiv-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'kyoto-gion';
update public.street_locations set mapillary_image_id = '1754052898434330', lat = -16.491772517885, lng = -68.119568850131, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'la-paz-centre';
update public.street_locations set mapillary_image_id = '2846476429003683', lat = 6.4530753300569, lng = 3.3955671822548, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'lagos-island';
update public.street_locations set mapillary_image_id = '1028350268780491', lat = 31.5519243, lng = 74.3405124, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'lahore-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'lima-miraflores';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'lisbon-baixa';
update public.street_locations set mapillary_image_id = '152570493505550', lat = 46.055169141423, lng = 14.503496775979, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'ljubljana-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'london-southbank';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'lviv-centre';
update public.street_locations set mapillary_image_id = '507682967100248', lat = 45.761471563035, lng = 4.8358380602321, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'lyon-presquile';
update public.street_locations set mapillary_image_id = '300176121619105', lat = 40.4187553613, lng = -3.7049929517747, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'madrid-sol';
update public.street_locations set mapillary_image_id = '1530716414086922', lat = 53.483443982207, lng = -2.2447475284762, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'manchester-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'manila-intramuros';
update public.street_locations set mapillary_image_id = '1510186332664606', lat = 31.629391504846, lng = -7.9828519746317, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'marrakesh-medina';
update public.street_locations set mapillary_image_id = '125935920344821', lat = 43.297606354754, lng = 5.3694717512489, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'marseille-vieux-port';
update public.street_locations set mapillary_image_id = '1026902526593230', lat = 6.2416967093502, lng = -75.581370612475, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'medellin-centro';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'melbourne-cbd';
update public.street_locations set mapillary_image_id = '5534918113216477', lat = 20.965403281658, lng = -89.594618278194, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'merida-centro';
update public.street_locations set mapillary_image_id = '1694373808529247', lat = 19.430296977667, lng = -99.136006127364, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'mexico-city-centro';
update public.street_locations set mapillary_image_id = '4274129549263739', lat = 25.792516636261, lng = -80.132458339969, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'miami-beach';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'milan-duomo';
update public.street_locations set mapillary_image_id = '1094308467744738', lat = -34.900905295603, lng = -56.164199336673, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'montevideo-centro';
update public.street_locations set mapillary_image_id = '1001207371808379', lat = 45.503870694725, lng = -73.568249362483, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'montreal-vieux';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'moscow-centre';
update public.street_locations set mapillary_image_id = '783786032678261', lat = 18.921983333333, lng = 72.834655, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'mumbai-colaba';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'munich-altstadt';
update public.street_locations set mapillary_image_id = '306375094358838', lat = 23.614348019602, lng = 58.590208035059, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'muscat-mutrah';
update public.street_locations set mapillary_image_id = '1613651056627827', lat = -1.2875043442098, lng = 36.815741942712, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'nairobi-cbd';
update public.street_locations set mapillary_image_id = '743140685278990', lat = 40.850173101443, lng = 14.265608301522, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'naples-centro';
update public.street_locations set mapillary_image_id = '2495103417513183', lat = 29.959624986533, lng = -90.06187416662, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'new-orleans-french-quarter';
update public.street_locations set mapillary_image_id = '602093031893282', lat = 40.755127246039, lng = -73.987381323266, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'new-york-midtown';
update public.street_locations set mapillary_image_id = '308238117591293', lat = -22.279004743982, lng = 166.4618359602, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'noumea-centre';
update public.street_locations set mapillary_image_id = '1407236424645270', lat = 34.667095416468, lng = 135.50303286243, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'osaka-namba';
update public.street_locations set mapillary_image_id = '1272128496544113', lat = 59.915393344535, lng = 10.748515060562, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'oslo-sentrum';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'panama-city-centre';
update public.street_locations set mapillary_image_id = '1056721858972810', lat = 48.857602488577, lng = 2.3510113029069, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'paris-marais';
update public.street_locations set mapillary_image_id = '889607669310185', lat = -31.954505422049, lng = 115.85996460414, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'perth-cbd';
update public.street_locations set mapillary_image_id = '2030063050954426', lat = 11.559808698954, lng = 104.93331175711, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'phnom-penh-riverside';
update public.street_locations set mapillary_image_id = '952895103055797', lat = -20.162203015967, lng = 57.502298082641, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'port-louis-centre';
update public.street_locations set mapillary_image_id = '2276735365959417', lat = -9.4447241204711, lng = 147.18206644623, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'port-moresby-centre';
update public.street_locations set mapillary_image_id = '1539180470323858', lat = 41.143126900512, lng = -8.6108259480373, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'porto-ribeira';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'prague-stare-mesto';
update public.street_locations set mapillary_image_id = '1977488559477163', lat = 46.813991666673, lng = -71.207108333351, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'quebec-city-old';
update public.street_locations set mapillary_image_id = '602664518456039', lat = -0.1755421, lng = -78.472484399972, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'quito-centro';
update public.street_locations set mapillary_image_id = '905029670339896', lat = 64.147890637974, lng = -21.936794238376, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'reykjavik-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'riga-vecriga';
update public.street_locations set mapillary_image_id = '1634256384139371', lat = -22.968543663243, lng = -43.180362205198, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'rio-copacabana';
update public.street_locations set mapillary_image_id = '1350142826809917', lat = 24.71287045516, lng = 46.675656888134, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'riyadh-centre';
update public.street_locations set mapillary_image_id = '423905337446166', lat = 41.900923095362, lng = 12.498138647718, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'rome-centro';
update public.street_locations set mapillary_image_id = '2610519819404752', lat = 51.924137369514, lng = 4.4782954353259, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'rotterdam-centrum';
update public.street_locations set mapillary_image_id = '308103107561752', lat = 59.9295062537, lng = 30.357207453901, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'saint-petersburg-centre';
update public.street_locations set mapillary_image_id = '1723899221496724', lat = -12.970510912246, lng = -38.504179601694, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'salvador-pelourinho';
update public.street_locations set mapillary_image_id = '1036339907496700', lat = 37.761792528839, lng = -122.41279057607, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'san-francisco-mission';
update public.street_locations set mapillary_image_id = '1006279030823834', lat = 9.9274517313816, lng = -84.092044759937, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'san-jose-centro';
update public.street_locations set mapillary_image_id = '1177375933990196', lat = -33.448011476085, lng = -70.667810176305, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'santiago-centro';
update public.street_locations set mapillary_image_id = '479111223299446', lat = 18.475134029756, lng = -69.883859230896, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'santo-domingo-zona';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'sao-paulo-centro';
update public.street_locations set mapillary_image_id = '2520616201567018', lat = 43.855824541132, lng = 18.41124873065, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'sarajevo-bascarsija';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'seattle-downtown';
update public.street_locations set mapillary_image_id = '1674386857078477', lat = 37.565796666667, lng = 126.98327, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'seoul-myeongdong';
update public.street_locations set mapillary_image_id = '1423968522783373', lat = 37.38891475763, lng = -5.9878752662514, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'seville-centro';
update public.street_locations set mapillary_image_id = '2005711899970925', lat = 1.2831923258421, lng = 103.86003418187, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'singapore-marina';
update public.street_locations set mapillary_image_id = '748243790892351', lat = 42.695656596439, lng = 23.320811773563, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'sofia-centre';
update public.street_locations set mapillary_image_id = '1263667439188126', lat = 43.508057480116, lng = 16.438075117925, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'split-riva';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'stockholm-gamla-stan';
update public.street_locations set mapillary_image_id = '254954222986261', lat = -18.138997604528, lng = 178.44020326509, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'suva-centre';
update public.street_locations set mapillary_image_id = '318332679913557', lat = -33.869149137727, lng = 151.20692157284, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'sydney-cbd';
update public.street_locations set mapillary_image_id = '435172852670970', lat = 25.044628195391, lng = 121.51044171462, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'taipei-ximending';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'tallinn-vanalinn';
update public.street_locations set mapillary_image_id = '1454552518592609', lat = 41.691218061562, lng = 44.798433438966, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'tbilisi-old-town';
update public.street_locations set mapillary_image_id = '613054004164588', lat = 32.084137838459, lng = 34.781499530613, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'tel-aviv-centre';
update public.street_locations set mapillary_image_id = '1491807725122988', lat = 40.641216426055, lng = 22.942126264971, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'thessaloniki-centre';
update public.street_locations set mapillary_image_id = '1233662441504524', lat = 41.325615763675, lng = 19.819135258016, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'tirana-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'tokyo-shibuya';
update public.street_locations set mapillary_image_id = '1940341623410795', lat = 43.650712541364, lng = -79.379569536739, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'toronto-downtown';
update public.street_locations set mapillary_image_id = '458821191844070', lat = 36.798192, lng = 10.171102, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'tunis-medina';
update public.street_locations set mapillary_image_id = '1306197231247668', lat = 47.915957390768, lng = 106.9153859867, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'ulaanbaatar-centre';
update public.street_locations set mapillary_image_id = '1049347136816062', lat = 52.091191185211, lng = 5.120276691955, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'utrecht-oudegracht';
update public.street_locations set mapillary_image_id = '1169371651741149', lat = 35.899244831791, lng = 14.512152409807, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'valletta-centre';
update public.street_locations set mapillary_image_id = '1628520638070466', lat = -33.0457941928, lng = -71.612261639582, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'valparaiso-centre';
update public.street_locations set mapillary_image_id = '824841659064112', lat = 49.282351730381, lng = -123.1200040182, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'vancouver-downtown';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'vienna-innere-stadt';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'vilnius-old-town';
update public.street_locations set mapillary_image_id = '594158125643286', lat = 52.230206388889, lng = 21.008922777778, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'warsaw-srodmiescie';
update public.street_locations set mapillary_image_id = '1971502106836707', lat = -41.289305150298, lng = 174.77579916601, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'wellington-cbd';
update public.street_locations set mapillary_image_id = '894327531113203', lat = -22.552415583001, lng = 17.060996159355, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'windhoek-centre';
update public.street_locations set mapillary_image_id = '1449458312378305', lat = 40.1818058, lng = 44.497413, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'yerevan-centre';
update public.street_locations set mapillary_image_id = '8259567640774468', lat = 45.814938706851, lng = 15.978454236456, is_active = true, failure_count = 0, last_verified_at = now() where slug = 'zagreb-centre';
update public.street_locations set is_active = false, last_verified_at = now() where slug = 'zurich-altstadt';
