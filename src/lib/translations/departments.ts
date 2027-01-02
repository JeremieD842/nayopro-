import type { AppLanguage, DepartmentItem } from '../../types.ts';
import { translateDynamicContent } from '../dynamicTranslate.ts';

type Lang4 = { ln: string; en: string; sw: string };

const DEPT_TRANSLATIONS: Record<
  string,
  { name: Lang4; desc: Lang4 }
> = {
  'dept-01': {
    name: { ln: '01. Botongi & BTP', en: '01. Construction & Civil Works', sw: '01. Ujenzi & Majengo' },
    desc: {
      ln: 'Maçon, moto ya carreaux, peintre, menuisier, charpentier, vitrier, botongi ya R+1 kino R+5.',
      en: 'Mason, tiler, house painter, carpenter, roofer, glazier, civil engineering & multi-story building.',
      sw: 'Mwashi, fundi vigae, mpaka rangi, seremala, paa, kioo, uhandisi ujenzi R+1 hadi R+5.',
    },
  },
  'dept-02': {
    name: { ln: '02. Bisaleli & Biloko ya Botongi', en: '02. Building Materials & Supplies', sw: '02. Vifaa vya Ujenzi' },
    desc: {
      ln: 'Zelu, ciment, mabanga, gravier, fer à béton, manzanza, mabaya, briques, langi, carreaux.',
      en: 'Sand, cement, crushed stone, gravel, rebar, roofing sheets, timber, bricks, paint, tiles.',
      sw: 'Mchanga, saruji, kokoto, changarawe, nondo, mabati, mbao, matofali, rangi, vigae.',
    },
  },
  'dept-03': {
    name: { ln: '03. Kofutela Ba Engins & Bisaleli', en: '03. Machinery & Equipment Rental', sw: '03. Ukodishaji wa Mitambo & Vifaa' },
    desc: {
      ln: 'Ba engins ya BTP, groupes électrogènes MPE kofutela mituka, moto, salle, sono, frigo, drone.',
      en: 'Heavy construction machines, generators AND car, motorbike, event hall, sound, fridge & drone rental.',
      sw: 'Mitambo ya ujenzi, jenereta NA kukodisha magari, pikipiki, ukumbi, sauti, friji, droni.',
    },
  },
  'dept-04': {
    name: { ln: '04. Ndako, Mapango & Ba Courtiers', en: '04. Real Estate & Brokerage', sw: '04. Majengo & Udalali' },
    desc: {
      ln: 'Moteki ndako, géomètre, komeka lopango, kotala mikanda, kofutela to koteka ndako na mapango.',
      en: 'Real estate agent, land surveyor, plot boundary check, title verification, home/land rental & sales.',
      sw: 'Dalali wa nyumba, mpima ardhi, upimaji kiwanja, uhakiki hati, kupanga/kuuza nyumba na viwanja.',
    },
  },
  'dept-05': {
    name: { ln: '05. Architecture & Bobongisi Ndako', en: '05. Architecture & Interior Design', sw: '05. Usanifu & Mpangilio' },
    desc: {
      ln: 'Architecte, plan 2D/3D, mokanda ya kotonga, bobongisi kati ya ndako, bilanga mpe ba bureaux.',
      en: 'Architect, 2D/3D blueprints, building permits, interior design, office & garden landscaping.',
      sw: 'Mbunifu majengo, ramani 2D/3D, kibali cha ujenzi, mapambo ya ndani, ofisi na bustani.',
    },
  },
  'dept-06': {
    name: { ln: '06. Bobongisi & Entretien', en: '06. Repair & Maintenance', sw: '06. Matengenezo & Ukarabati' },
    desc: {
      ln: 'Clim, frigo, bisaleli ya kura, serrure, soudure, bobongisi téléphone mpe caméra.',
      en: 'AC & refrigeration, appliances, locksmith, welding, phone repair & security camera installation.',
      sw: 'Kiyoyozi, friji, vifaa vya umeme, kufuli, kuchomelea, kutengeneza simu na kamera.',
    },
  },
  'dept-07': {
    name: { ln: '07. Mituka & Ba Moto', en: '07. Automotive & Motorcycles', sw: '07. Magari & Pikipiki' },
    desc: {
      ln: 'Mécanicien motuka / moto, courant ya motuka, carrossier, tôlier, diagnostic moteur, pneu.',
      en: 'Car / motorbike mechanic, auto electrician, bodywork, engine diagnostics & roadside tire repair.',
      sw: 'Fundi magari / pikipiki, umeme wa gari, bodi, uchunguzi wa injini na matengenezo ya matairi.',
    },
  },
  'dept-08': {
    name: { ln: '08. Kura & Nguya ya Moi (Solaire)', en: '08. Electricity & Solar Energy', sw: '08. Umeme & Nishati ya Jua' },
    desc: {
      ln: 'Moto ya courant ya ndako, solaire hybride, onduleur, inverseur SNEL/groupe, haute tension.',
      en: 'Building electrician, hybrid solar installer, inverters, utility/generator changeover, high voltage.',
      sw: 'Fundi umeme wa majengo, mifumo ya sola, inveta, swichi ya SNEL/jenereta, volteji kubwa.',
    },
  },
  'dept-09': {
    name: { ln: '09. Plomberie, Mayi & Bopeto ya Nzela', en: '09. Plumbing, Water & Sanitation', sw: '09. Mabomba, Maji & Usafi wa Mazingira' },
    desc: {
      ln: 'Plombier ya ndako, koluka esika mayi etangaka, forage ya mayi, château d’eau, surpresseur, fosse.',
      en: 'Sanitary plumber, leak detection, water borehole drilling, water tanks, booster pumps & septic tanks.',
      sw: 'Fundi bomba, kugundua uvujaji, kuchimba kisima, tangi la maji, pampu na vyoo vya shimo.',
    },
  },
  'dept-10': {
    name: { ln: '10. Bopeto, Jardin & Bokɛngɛli', en: '10. Cleaning, Gardening & Security', sw: '10. Usafi, Bustani & Ulinzi' },
    desc: {
      ln: 'Jardinier, kopɛtola ba bureaux na ndako, koboma mikrobɛ, pressing, mosɛnzɛli / bokɛngɛli.',
      en: 'Gardener, office & house cleaning, pest control, laundry/dry cleaning & security guards.',
      sw: 'Mtunza bustani, usafi wa ofisi na nyumba, kuua wadudu, dobi, walinzi na usalama.',
    },
  },
  'dept-11': {
    name: { ln: '11. Ndako, Meubles & Lisalisi na Ndako', en: '11. Home, Furniture & Domestic Care', sw: '11. Nyumba, Samani & Huduma za Nyumbani' },
    desc: {
      ln: 'Misala na ndako (Nounou, kobatela moto ya maladi, répétiteur) + menuisier, vitrier mpe meubles.',
      en: 'Home services (Nanny, caregiver, home tutor) + carpenter, aluminum glazier & custom furniture.',
      sw: 'Huduma za nyumbani (Yaya, mlezi wa wagonjwa, mwalimu wa nyumbani) + seremala, vioo na samani.',
    },
  },
  'dept-12': {
    name: { ln: '12. Kitoko, Bilamba & Kolɔngɔnɔ', en: '12. Beauty, Fashion & Home Health', sw: '12. Urembo, Mitindo & Afya Nyumbani' },
    desc: {
      ln: 'Kokata suki / kitoko, motongi bilamba, MPE monganga / infirmier, kiné, kobatela maladi na ndako.',
      en: 'Hairdresser & beauty, tailor/fashion AND home nurse, physiotherapist, patient caregiver.',
      sw: 'Kinyozi / urembo, mshonaji NA muuguzi nyumbani, tiba ya viungo, msaidizi wa mgonjwa.',
    },
  },
  'dept-13': {
    name: { ln: '13. Informatique, Numérique & IA', en: '13. IT, Digital & Automation', sw: '13. Teknolojia, Kompyuta & Kidijitali' },
    desc: {
      ln: 'Informaticien, bobongisi téléphone, développeur web/app, Wi-Fi, logiciel ya boutique mpe IA.',
      en: 'IT & phone repair, web/mobile developer, Wi-Fi & fiber setup, POS/ERP software & automation.',
      sw: 'Fundi kompyuta na simu, mtengenezaji tovuti/app, mtandao wa Wi-Fi, mifumo ya mauzo na otomatiki.',
    },
  },
  'dept-14': {
    name: { ln: '14. Communication, Photo & Marketing', en: '14. Media, Photo & Marketing', sw: '14. Mawasiliano, Picha & Masoko' },
    desc: {
      ln: 'Moto ya photo / vidéo, graphiste, community manager, publicité numérique mpe imprimérie.',
      en: 'Photographer / videographer, graphic designer, social media manager, digital ads & printing.',
      sw: 'Mpiga picha / video, mbunifu wa picha, meneja mitandao, matangazo ya kidijitali na uchapishaji.',
    },
  },
  'dept-15': {
    name: { ln: '15. Transport, Moto & Logistique', en: '15. Transport, Courier & Logistics', sw: '15. Usafiri, Ujumbe & Usafirishaji' },
    desc: {
      ln: 'Chauffeur / Livreur, kokumbola ndako, coursier ya moto mbangu, komema mikanda mpe biloko.',
      en: 'Driver / delivery, home moving & handling, express moto courier, urgent documents & freight.',
      sw: 'Dereva / msambazaji, kuhamisha mizigo, mjumbe wa pikipiki, nyaraka za haraka na mizigo.',
    },
  },
  'dept-16': {
    name: { ln: '16. Bilanga, Bibwele & Agro-industrie', en: '16. Agriculture, Livestock & Agribusiness', sw: '16. Kilimo, Mifugo & Viwanda vya Chakula' },
    desc: {
      ln: 'Agronome, vétérinaire, kobokolo nsoso/ngulu/mbisi, kotia mayi na bilanga, koteka biloko ya bilanga.',
      en: 'Agronomist, veterinarian, poultry/livestock/fish farming, irrigation, processing & farm supply.',
      sw: 'Mtaalamu kilimo, daktari wa mifugo, ufugaji kuku/samaki, umwagiliaji, usindikaji na mazao.',
    },
  },
  'dept-17': {
    name: { ln: '17. Industrie, Mabanga (Mines) & Ingénierie', en: '17. Industry, Mining & Engineering', sw: '17. Viwanda, Madini & Uhandisi' },
    desc: {
      ln: 'Catalogue Industriel A kino J : entretien ya usines, soudure, PLC, froid industriel, mines, HT.',
      en: 'Industrial Catalog A–J: plant maintenance, welding, PLC automation, industrial cold, mining, HV.',
      sw: 'Katalogi ya Viwanda A–J: matengenezo ya viwanda, kuchomelea, PLC, baridi ya viwanda, madini, HV.',
    },
  },
  'dept-18': {
    name: { ln: '18. Mombonge, Koteka & Distribution', en: '18. Commerce & Wholesale Distribution', sw: '18. Biashara & Usambazaji wa Jumla' },
    desc: {
      ln: 'Ba grossistes, bakaboli biloko B2B, import-export, kopesaka biloko na ba boutiques.',
      en: 'Wholesalers, B2B distributors, import-export customs clearance & retail store restocking.',
      sw: 'Wauzaji wa jumla, wasambazaji B2B, uagizaji/usafirishaji nje na usambazaji madukani.',
    },
  },
  'dept-19': {
    name: { ln: '19. Misala ya Mayele & Formation', en: '19. Professional Services & Training', sw: '19. Huduma za Kitaalamu & Mafunzo' },
    desc: {
      ln: 'Comptable, avocat, kokoma contrat, toli ya mibeko ya lopango, mpako (DGI), lifuta & formation.',
      en: 'Accountant, lawyer, contract drafting, land law counsel, tax filing, payroll & pro training.',
      sw: 'Mhasibu, mwanasheria, kuandika mikataba, ushauri wa sheria ya ardhi, kodi, mishahara na mafunzo.',
    },
  },
  'dept-20': {
    name: { ln: '20. Fɛti, Boyambi Bapaya & Masano', en: '20. Events, Tourism & Catering', sw: '20. Sherehe, Utalii & Mapishi' },
    desc: {
      ln: 'Molambi bilei / Traiteur, kobongisa libala & fɛti, décorateur, DJ / sono, MC, guide & hôtel.',
      en: 'Chef / catering, wedding & event planner, hall decorator, DJ & sound, MC, tour guide & hospitality.',
      sw: 'Mpishi / upishi, mwandaaji harusi na sherehe, mpambaji ukumbi, DJ & sauti, MC, mwongoza watalii.',
    },
  },
};

const SERVICE_TRANSLATIONS: Record<string, Lang4> = {
  'Maçon': { ln: 'Maçon (Motongi)', en: 'Mason / Bricklayer', sw: 'Mwashi / Fundi Ujenzi' },
  'Carreleur': { ln: 'Moto ya Carreaux', en: 'Tiler / Floor Setter', sw: 'Fundi Vigae' },
  'Peintre en bâtiment': { ln: 'Peintre ya Ndako', en: 'House Painter', sw: 'Mpaka Rangi wa Majengo' },
  'Menuisier / Ébéniste': { ln: 'Menuisier / Ébéniste', en: 'Carpenter / Cabinetmaker', sw: 'Seremala / Fundi Mbao' },
  'Charpentier / Couvreur': { ln: 'Charpentier / Motii Manzanza', en: 'Framing Carpenter & Roofer', sw: 'Seremala wa Paa / Kuezeka' },
  'Vitrier / Aluminium': { ln: 'Moto ya Vitres / Aluminium', en: 'Glazier / Aluminum Fitter', sw: 'Fundi Vioo & Aluminiamu' },
  'Génie civil & Gros œuvre': { ln: 'Génie civil & Botongi Munene', en: 'Civil Engineering & Structural Works', sw: 'Uhandisi Ujenzi & Msingi Mkuu' },
  'Ferrailleur': { ln: 'Moto ya Fer à béton', en: 'Steel Fixer / Rebar Worker', sw: 'Fundi Nondo' },
  'Travaux en hauteur': { ln: 'Misala na Likolo', en: 'Working at Heights', sw: 'Kazi za Juu ya Majengo' },
  'Vendeur Sable & Gravier': { ln: 'Moteki Zelu & Gravier', en: 'Sand & Gravel Seller', sw: 'Muuzaji Mchanga & Changarawe' },
  'Vendeur Ciment & Fer': { ln: 'Moteki Ciment & Fer', en: 'Cement & Rebar Seller', sw: 'Muuzaji Saruji & Nondo' },
  'Caillasse & Briques': { ln: 'Mabanga (Caillasse) & Briques', en: 'Crushed Stone & Bricks', sw: 'Kokoto & Matofali' },
  'Bois rouge & Coffrage': { ln: 'Mabaya ya Motane & Coffrage', en: 'Hardwood & Formwork Timber', sw: 'Mbao Ngumu & Mbao za Zege' },
  'Tôles & Toiture': { ln: 'Manzanza & Toiture', en: 'Roofing Sheets & Roofs', sw: 'Mabati & Vifaa vya Paa' },
  'Peinture & Carrelage': { ln: 'Langi (Peinture) & Carreaux', en: 'Paint & Flooring Tiles', sw: 'Rangi & Vigae' },
  'Quincaillerie générale': { ln: 'Quincaillerie nyonso', en: 'General Hardware Store', sw: 'Duka la Vifaa vya Ujenzi' },
  'Excavatrice & Bulldozer': { ln: 'Excavatrice & Bulldozer', en: 'Excavator & Bulldozer', sw: 'Kichimbaji & Tingatinga' },
  'Camion benne 10T / 20T': { ln: 'Camion Benne 10T / 20T', en: 'Dump Truck 10T / 20T', sw: 'Lori la Mchanga 10T / 20T' },
  'Groupe électrogène': { ln: 'Groupe Électrogène', en: 'Power Generator', sw: 'Jenereta la Umeme' },
  'Location voiture': { ln: 'Kofutela Motuka', en: 'Car Rental', sw: 'Kukodisha Gari' },
  'Location moto': { ln: 'Kofutela Moto', en: 'Motorbike Rental', sw: 'Kukodisha Pikipiki' },
  'Robe de mariage & tenues': { ln: 'Robe ya Libala & Bilamba', en: 'Wedding Dresses & Attire', sw: 'Gauni la Harusi & Mavazi' },
  'Salle de fête': { ln: 'Salle ya Fɛti', en: 'Event & Banquet Hall', sw: 'Ukumbi wa Sherehe' },
  'Frigo pour fête': { ln: 'Frigo mpo na Fɛti', en: 'Party Fridge Rental', sw: 'Friji la Sherehe' },
  'Caméra / Drone': { ln: 'Caméra / Drone', en: 'Camera & Drone Rental', sw: 'Kamera & Droni' },
  'Chaises, Tables, Tentes & Sono': { ln: 'Kiti, Mesa, Tente & Sono', en: 'Chairs, Tables, Tents & Sound', sw: 'Viti, Meza, Mahema & Sauti' },
  'Agent immobilier & Courtier': { ln: 'Moteki Ndako & Courtier', en: 'Real Estate Agent & Broker', sw: 'Dalali wa Nyumba & Viwanja' },
  'Géomètre & Bornage': { ln: 'Géomètre & Komeka Lopango', en: 'Land Surveyor & Boundary', sw: 'Mpima Ardhi & Mipaka' },
  'Vérification certificat parcelle': { ln: 'Kotala Mikanda ya Lopango', en: 'Land Title Verification', sw: 'Uhakiki wa Hati ya Kiwanja' },
  'Location maison / appartement': { ln: 'Kofutela Ndako / Appartement', en: 'House / Apartment Rental', sw: 'Kupangisha Nyumba / Fleti' },
  'Gestion locative': { ln: 'Bobateli Ndako ya Kofutela', en: 'Property Management', sw: 'Usimamizi wa Nyumba za Kupanga' },
  'Architecte DPLG / Plans 3D': { ln: 'Architecte / Ba Plans 3D', en: 'Architect / 3D Plans', sw: 'Mbunifu Majengo / Ramani 3D' },
  'Permis de bâtir & Suivi chantier': { ln: 'Mokanda ya Kotonga & Suivi', en: 'Building Permit & Site Supervision', sw: 'Kibali cha Ujenzi & Usimamizi' },
  'Architecte d’intérieur & Décoration': { ln: 'Bobongisi Kati ya Ndako', en: 'Interior Designer & Decor', sw: 'Mpambaji wa Ndani' },
  'Paysagiste & Aménagement cour': { ln: 'Bobongisi Lopango & Jardin', en: 'Landscaper & Courtyard Design', sw: 'Mpangaji Bustani & Ua' },
  'Climatisation / Frigoriste': { ln: 'Clim / Frigoriste', en: 'AC & Fridge Technician', sw: 'Fundi Kiyoyozi / Friji' },
  'Soudeur / Ferronnier': { ln: 'Soudeur / Moto ya Fer', en: 'Welder / Ironworker', sw: 'Mchomeleaji / Fundi Chuma' },
  'Informaticien / Dépannage téléphone': { ln: 'Informaticien / Bobongisi Téléphone', en: 'IT & Phone Repair Tech', sw: 'Fundi Kompyuta & Simu' },
  'Réparateur électroménager (Frigo / TV)': { ln: 'Bobongisi Frigo / TV', en: 'Appliance Repair (Fridge / TV)', sw: 'Fundi Friji & Runinga' },
  'Serrurier & Dépannage porte': { ln: 'Serrurier & Fungola Ekuke', en: 'Locksmith & Door Repair', sw: 'Fundi Kufuli & Milango' },
  'Installation caméra': { ln: 'Kotia Caméra ya Bokɛngɛli', en: 'CCTV Camera Installation', sw: 'Ufungaji wa Kamera za Ulinzi' },
  'Installation alarme': { ln: 'Kotia Alarme', en: 'Alarm System Installation', sw: 'Ufungaji wa Kengele ya Usalama' },
  'Mécanicien Auto / Moto': { ln: 'Mécanicien Motuka / Moto', en: 'Auto & Moto Mechanic', sw: 'Fundi Magari / Pikipiki' },
  'Mécanicien auto': { ln: 'Mécanicien ya Motuka', en: 'Car Mechanic', sw: 'Fundi Magari' },
  'Mécanicien moto / Bajaj': { ln: 'Mécanicien ya Moto / Bajaj', en: 'Motorbike / Bajaj Mechanic', sw: 'Fundi Pikipiki / Bajaj' },
  'Électricien auto & Diagnostic OBD': { ln: 'Courant ya Motuka & Diagnostic', en: 'Auto Electrician & OBD Scan', sw: 'Umeme wa Gari & Uchunguzi OBD' },
  'Carrossier & Peinture auto': { ln: 'Carrossier & Langi ya Motuka', en: 'Auto Body & Paint', sw: 'Fundi Bodi & Rangi ya Gari' },
  'Vulcanisateur & Dépannage pneu': { ln: 'Vulcanisateur & Pneu', en: 'Tire Repair & Roadside Assist', sw: 'Fundi Matairi' },
  'Climatisation auto': { ln: 'Clim ya Motuka', en: 'Car AC Technician', sw: 'Kiyoyozi cha Gari' },
  'Électricien': { ln: 'Moto ya Courant (Électricien)', en: 'Electrician', sw: 'Fundi Umeme' },
  'Électricien bâtiment': { ln: 'Électricien ya Ndako', en: 'Building Electrician', sw: 'Fundi Umeme wa Majengo' },
  'Installateur solaire & Batteries': { ln: 'Moto ya Solaire & Batteries', en: 'Solar & Battery Installer', sw: 'Fundi Sola & Betri' },
  'Onduleur & Inverseur SNEL/Groupe': { ln: 'Onduleur & Inverseur SNEL/Groupe', en: 'Inverter & Grid/Generator Switch', sw: 'Inveta & Swichi ya SNEL/Jenereta' },
  'Installation groupe électrogène': { ln: 'Kotia Groupe Électrogène', en: 'Generator Installation', sw: 'Ufungaji wa Jenereta' },
  'Électricité industrielle & haute tension': { ln: 'Courant ya Usine & Haute Tension', en: 'Industrial & High Voltage Power', sw: 'Umeme wa Viwanda & Volteji Kubwa' },
  'Plombier': { ln: 'Plombier (Moto ya Mayi)', en: 'Plumber', sw: 'Fundi Bomba' },
  'Plombier sanitaire & Fuites': { ln: 'Plombier & Koluka Fuites', en: 'Sanitary Plumber & Leak Fix', sw: 'Fundi Bomba & Uvujaji' },
  'Surpresseur & Citerne / Château d’eau': { ln: 'Surpresseur & Citerne ya Mayi', en: 'Booster Pump & Water Tank', sw: 'Pampu & Tangi la Maji' },
  'Forage d’eau & Pompage': { ln: 'Forage ya Mayi & Pompage', en: 'Borehole Drilling & Pumping', sw: 'Uchimbaji Kisima & Pampu' },
  'Débouchage & Fosse septique': { ln: 'Kobongisa Tuyau & Fosse', en: 'Drain Unblocking & Septic Tank', sw: 'Kuzibua Mifereji & Shimo la Choo' },
  'Installation chauffe-eau': { ln: 'Kotia Chauffe-eau', en: 'Water Heater Installation', sw: 'Ufungaji wa Hita ya Maji' },
  'Jardinier / Nettoyage': { ln: 'Jardinier / Kopɛtola', en: 'Gardener / Cleaning', sw: 'Mtunza Bustani / Usafi' },
  'Gardiennage / Sécurité': { ln: 'Mosɛnzɛli / Bokɛngɛli', en: 'Security Guard Service', sw: 'Ulinzi / Walinzi' },
  'Femme de ménage & Nettoyage complet': { ln: 'Mosali ya Ndako & Bopeto', en: 'Housekeeper & Deep Cleaning', sw: 'Mfanyakazi wa Ndani & Usafi Kamili' },
  'Désinfection & Dératisation': { ln: 'Koboma Mikrobɛ & Mpoko', en: 'Disinfection & Pest Control', sw: 'Kunyunyizia Dawa & Kuua Wadudu' },
  'Pressing & Blanchisserie': { ln: 'Pressing & Kosukola Bilamba', en: 'Laundry & Dry Cleaning', sw: 'Dobi & Kufulia Nguo' },
  'Agent sécurité événement': { ln: 'Agent ya Bokɛngɛli Fɛti', en: 'Event Security Guard', sw: 'Mlinzi wa Sherehe' },
  'Garde du corps': { ln: 'Garde du corps', en: 'Bodyguard / Close Protection', sw: 'Mlinzi Binafsi' },
  'Évacuation déchets & Assainissement': { ln: 'Kolongola Bosoto & Bopeto', en: 'Waste Removal & Sanitation', sw: 'Uondoaji Taka & Usafi' },
  'Vitrier / Aluminium ': { ln: 'Moto ya Vitres / Aluminium', en: 'Glazier / Aluminum Fitter', sw: 'Fundi Vioo & Aluminiamu' },
  'Baby-sitter / Nounou': { ln: 'Nounou (Kobatela Bana)', en: 'Babysitter / Nanny', sw: 'Yaya / Mlezi wa Watoto' },
  'Gardien domicile': { ln: 'Mosɛnzɛli ya Ndako', en: 'Home Security Guard', sw: 'Mlinzi wa Nyumbani' },
  'Prof répétiteur à domicile': { ln: 'Molakisi (Répétiteur) na Ndako', en: 'Home Tutor / Teacher', sw: 'Mwalimu wa Nyumbani' },
  'Cours informatique à domicile': { ln: 'Mateya ya Ordinateur na Ndako', en: 'Home Computer Lessons', sw: 'Mafunzo ya Kompyuta Nyumbani' },
  'Aide personnes âgées': { ln: 'Lisalisi mpo na Mibange', en: 'Elderly Home Care', sw: 'Huduma kwa Wazee' },
  'Fabrication meubles & salons sur mesure': { ln: 'Kosala Ba Meubles & Salons', en: 'Custom Furniture & Sofas', sw: 'Utengenezaji wa Samani & Makochi' },
  'Coiffeur / Esthétique': { ln: 'Kokata Suki / Kitoko', en: 'Hairdresser & Beauty Salon', sw: 'Kinyozi / Saluni ya Urembo' },
  'Couturier / Tailleur': { ln: 'Motongi Bilamba (Tailleur)', en: 'Tailor / Dressmaker', sw: 'Mshonaji Nguo' },
  'Infirmier à domicile': { ln: 'Infirmier na Ndako', en: 'Home Nurse', sw: 'Muuguzi wa Nyumbani' },
  'Kiné à domicile': { ln: 'Kiné na Ndako', en: 'Home Physiotherapist', sw: 'Mtaalamu wa Viungo Nyumbani' },
  'Garde malade': { ln: 'Kobatela Moto ya Maladi', en: 'Patient Caregiver', sw: 'Mhudumu wa Mgonjwa' },
  'Livraison médicaments': { ln: 'Komema Bankisi', en: 'Medicine Delivery', sw: 'Usafirishaji wa Dawa' },
  'Maquilleuse & Manucure': { ln: 'Maquillage & Manucure', en: 'Makeup Artist & Manicure', sw: 'Mrembaji & Kucha' },
  'Développeur Web & Mobile': { ln: 'Développeur Web & Mobile', en: 'Web & Mobile App Developer', sw: 'Mtengenezaji Tovuti & App' },
  'Installation réseau Wi-Fi & Fibre': { ln: 'Kotia Wi-Fi & Fibre Optique', en: 'Wi-Fi & Fiber Network Setup', sw: 'Ufungaji wa Wi-Fi & Mtandao' },
  'Maintenance PC & Imprimantes': { ln: 'Bobongisi PC & Imprimantes', en: 'PC & Printer Maintenance', sw: 'Matengenezo ya Kompyuta & Printa' },
  'Logiciel caisse & gestion PME': { ln: 'Logiciel ya Caisse & Boutique', en: 'POS & SME Management Software', sw: 'Programu ya Mauzo & Biashara' },
  'Automatisation & Solutions numériques': { ln: 'Automatisation & Numérique', en: 'Digital Automation Solutions', sw: 'Otomatiki & Suluhu za Kidijitali' },
  'Photographe / Vidéaste': { ln: 'Moto ya Photo / Vidéo', en: 'Photographer / Videographer', sw: 'Mpiga Picha / Video' },
  'Designer graphique & Logos': { ln: 'Graphiste & Kosala Logos', en: 'Graphic & Logo Designer', sw: 'Mbunifu wa Picha & Nembo' },
  'Community Manager & Pub WhatsApp': { ln: 'Community Manager & Pub WhatsApp', en: 'Social Media & WhatsApp Ads', sw: 'Meneja Mitandao & Matangazo' },
  'Impression bâches, flyers & enseignes': { ln: 'Imprimérie Bâches & Flyers', en: 'Banners, Flyers & Signs Printing', sw: 'Uchapishaji Mabango & Vipeperushi' },
  'Chauffeur / Livreur': { ln: 'Chauffeur / Livreur', en: 'Driver / Delivery Rider', sw: 'Dereva / Msambazaji' },
  'Déménagement / Manutention': { ln: 'Kokumbola Ndako / Manutention', en: 'Moving & Heavy Lifting', sw: 'Kuhamisha Mizigo' },
  'Coursier moto': { ln: 'Coursier ya Moto', en: 'Motorbike Express Courier', sw: 'Mjumbe wa Pikipiki' },
  'Livraison documents urgents': { ln: 'Komema Mikanda Mbangu', en: 'Urgent Document Delivery', sw: 'Usafirishaji Nyaraka za Haraka' },
  'Livraison colis & Courses': { ln: 'Komema Ba Colis & Ba Courses', en: 'Parcel & Errand Delivery', sw: 'Usafirishaji Vifurushi' },
  'Retrait / Dépôt banque sécurisé': { ln: 'Komema Mbongo na Banque', en: 'Secure Bank Deposit / Pickup', sw: 'Huduma Salama ya Benki' },
  'Transport marchandises inter-provinces': { ln: 'Komema Biloko na Ba Provinces', en: 'Inter-Province Freight Transport', sw: 'Usafirishaji Mizigo Mikoani' },
  'Vétérinaire & Éleveur': { ln: 'Vétérinaire & Mobokoli Bibwele', en: 'Veterinarian & Livestock Breeder', sw: 'Daktari wa Mifugo & Mfugaji' },
  'Ingénieur agronome & Maraîcher': { ln: 'Agronome & Bilanga ya Ndunda', en: 'Agronomist & Market Gardener', sw: 'Mtaalamu Kilimo & Mbogamboga' },
  'Installation irrigation agricole': { ln: 'Kotia Mayi na Bilanga', en: 'Farm Irrigation Installation', sw: 'Ufungaji wa Umwagiliaji Shambani' },
  'Fourniture intrants & semences': { ln: 'Koteka Mbuma & Bisaleli Bilanga', en: 'Seeds & Farm Inputs Supply', sw: 'Usambazaji Mbegu & Pembejeo' },
  'A. Maintenance et ingénierie': { ln: 'A. Entretien & Ingénierie', en: 'A. Maintenance & Engineering', sw: 'A. Matengenezo & Uhandisi' },
  'B. Soudure, métallurgie et chaudronnerie': { ln: 'B. Soudure & Métallurgie', en: 'B. Welding, Metallurgy & Boilermaking', sw: 'B. Kuchomelea & Chuma' },
  'C. Automatisation et instrumentation': { ln: 'C. Automatisation & Capteurs', en: 'C. Automation & Instrumentation', sw: 'C. Otomatiki & Vipimo' },
  'D. Froid et climatisation industrielle': { ln: 'D. Froid & Clim ya Usine', en: 'D. Industrial Cold & HVAC', sw: 'D. Baridi & Kiyoyozi cha Viwanda' },
  'E. Mines et sous-traitance minière': { ln: 'E. Mines & Misala ya Mabanga', en: 'E. Mining & Mine Subcontracting', sw: 'E. Madini & Ukandarasi wa Madini' },
  'F. Électricité industrielle et énergie': { ln: 'F. Courant ya Usine & Nguya', en: 'F. Industrial Power & Energy', sw: 'F. Umeme wa Viwanda & Nishati' },
  'G. Tuyauterie et installations industrielles': { ln: 'G. Ba Tuyaux ya Usine', en: 'G. Industrial Piping & Systems', sw: 'G. Mabomba ya Viwanda' },
  'H. Qualité, sécurité et inspection industrielle': { ln: 'H. Qualité, Sécurité & HSE', en: 'H. Industrial Quality, HSE & Inspection', sw: 'H. Ubora, Usalama & Ukaguzi' },
  'I. Matériel et fournitures industrielles': { ln: 'I. Bisaleli ya Usine', en: 'I. Industrial Equipment & Parts', sw: 'I. Vifaa & Vipuri vya Viwanda' },
  'J. Services aux usines et unités de production': { ln: 'J. Misala mpo na Ba Usines', en: 'J. Factory & Production Services', sw: 'J. Huduma kwa Viwanda' },
  'Fournisseur & Grossiste B2B': { ln: 'Fournisseur & Grossiste B2B', en: 'B2B Supplier & Wholesaler', sw: 'Msambazaji & Muuzaji wa Jumla B2B' },
  'Agent commercial & Prospection': { ln: 'Agent Commercial & Koteka', en: 'Sales Agent & Lead Gen', sw: 'Wakala wa Mauzo & Masoko' },
  'Import-Export & Dédouanement': { ln: 'Import-Export & Douane', en: 'Import-Export & Customs', sw: 'Uagizaji Nje & Forodha' },
  'Distribution produits alimentaires & négoce': { ln: 'Kokabola Bilei & Mombonge', en: 'Food & Trade Distribution', sw: 'Usambazaji wa Chakula & Biashara' },
  'Comptable & SYSCOHADA': { ln: 'Comptable & SYSCOHADA', en: 'Accountant & SYSCOHADA', sw: 'Mhasibu & SYSCOHADA' },
  'Avocat & Juriste': { ln: 'Avocat & Moto ya Mibeko', en: 'Lawyer & Legal Counsel', sw: 'Mwanasheria & Wakili' },
  'Rédaction contrat': { ln: 'Kokoma Contrat', en: 'Contract Drafting', sw: 'Kuandika Mikataba' },
  'Conseil droit foncier / Parcelle': { ln: 'Toli ya Mibeko ya Lopango', en: 'Land & Property Law Advice', sw: 'Ushauri wa Sheria ya Ardhi' },
  'Recouvrement de créance': { ln: 'Kozongisa Niongo', en: 'Debt Collection', sw: 'Ukusanyaji wa Madeni' },
  'Déclaration fiscale (DGI / IPR)': { ln: 'Mpako & Déclaration DGI', en: 'Tax Filing (DGI / IPR)', sw: 'Kodi & Tamko la DGI' },
  'Gestion de paie & CNSS': { ln: 'Lifuta ya Basali & CNSS', en: 'Payroll & CNSS Management', sw: 'Usimamizi wa Mishahara & CNSS' },
  'Formateur & Coach pro': { ln: 'Molakisi & Coach Pro', en: 'Trainer & Business Coach', sw: 'Mkufunzi & Mshauri' },
  'Cuisinier / Traiteur': { ln: 'Molambi Bilei / Traiteur', en: 'Chef / Event Catering', sw: 'Mpishi / Huduma ya Chakula' },
  'Organisateur mariage & événement': { ln: 'Mobongisi Libala & Fɛti', en: 'Wedding & Event Planner', sw: 'Mwandaaji Harusi & Sherehe' },
  'Décorateur de salle': { ln: 'Décorateur ya Salle', en: 'Event Hall Decorator', sw: 'Mpambaji wa Ukumbi' },
  'DJ & Sonorisation': { ln: 'DJ & Sonorisation', en: 'DJ & Sound System', sw: 'DJ & Mifumo ya Sauti' },
  'Maître de cérémonie (MC)': { ln: 'Maître de Cérémonie (MC)', en: 'Master of Ceremonies (MC)', sw: 'Mwendesha Sherehe (MC)' },
  'Guide touristique & Hôtellerie': { ln: 'Guide Touristique & Hôtel', en: 'Tour Guide & Hospitality', sw: 'Mwongoza Watalii & Hoteli' },
  'Coffreur & Ferrailleur chantier': { ln: 'Coffreur & Ferrailleur ya Chantier', en: 'Formwork & Rebar Specialist', sw: 'Fundi wa Zege & Nondo' },
  'Plâtrier & Faux-plafond': { ln: 'Plâtrier & Faux-plafond', en: 'Plasterer & False Ceiling', sw: 'Fundi wa Plasta & Dari' },
  'Étanchéité & Terrasse': { ln: 'Étanchéité & Terrasse', en: 'Waterproofing & Terrace', sw: 'Kuzuia Maji & Veranda' },
  'Réparateur groupe électrogène': { ln: 'Bobongisi Groupe Électrogène', en: 'Generator Repair Tech', sw: 'Fundi wa Jenereta' },
  'Technicien ascenseur & portail': { ln: 'Technicien Ascenseur & Portail', en: 'Elevator & Gate Technician', sw: 'Fundi wa Lifti & Geti' },
  'Réparateur machines à coudre & outils': { ln: 'Bobongisi Masini ya Kotonga', en: 'Sewing Machine & Tool Repair', sw: 'Fundi wa Cherehani & Zana' },
  'Nettoyage après chantier': { ln: 'Bopeto sima ya Chantier', en: 'Post-Construction Cleaning', sw: 'Usafi Baada ya Ujenzi' },
  'Entretien espaces verts & élagage': { ln: 'Bobateli Jardin & Kokata Banzete', en: 'Landscaping & Tree Trimming', sw: 'Utunzaji wa Bustani & Miti' },
  'Cuisinier à domicile': { ln: 'Molambi Bilei na Ndako', en: 'Private Home Chef', sw: 'Mpishi wa Nyumbani' },
  'Barbier & Soins homme': { ln: 'Kokata Mandefu & Kitoko ya Mobali', en: 'Barber & Men Grooming', sw: 'Kinyozi & Matunzo ya Wanaume' },
  'Tresses, Pose perruque & Extensions': { ln: 'Kotonga Suki & Perruques', en: 'Braids, Wigs & Hair Extensions', sw: 'Kusuka Nywele & Wigi' },
  'Massage & Bien-être': { ln: 'Massage & Kolɔngɔnɔ', en: 'Massage & Wellness', sw: 'Masaji & Ustawi' },
  'Rédaction pub, Voix-off & Spots TV': { ln: 'Kokoma Pub, Voix-off & Spots', en: 'Ad Copywriting, Voice-over & TV Spots', sw: 'Uandishi wa Matangazo & Sauti' },
  'Chauffeur privé à la journée': { ln: 'Chauffeur Privé ya Mokolo', en: 'Daily Private Chauffeur', sw: 'Dereva Binafsi kwa Siku' },
  'Location véhicule utilitaire avec chauffeur': { ln: 'Kofutela Motuka ya Misala na Chauffeur', en: 'Utility Vehicle Rental with Driver', sw: 'Kukodisha Gari la Kazi na Dereva' },
  'Hôtesses & Protocole événementiel': { ln: 'Hôtesses & Protocole ya Fɛti', en: 'Event Hostesses & Protocol', sw: 'Wahudumu & Itifaki ya Sherehe' },
};

const TRANSVERSAL_TRANSLATIONS: Record<string, Lang4> = {
  'Acheter': { ln: 'Kosomba', en: 'Buy', sw: 'Nunua' },
  'Vendre': { ln: 'Koteka', en: 'Sell', sw: 'Uza' },
  'Louer': { ln: 'Kofutela', en: 'Rent', sw: 'Kodi' },
  'Réserver': { ln: 'Kobomba (Réserver)', en: 'Book / Reserve', sw: 'Weka Nafasi' },
  'Trouver un expert': { ln: 'Kozwa Expert', en: 'Find an expert', sw: 'Pata mtaalamu' },
  'Demander un devis': { ln: 'Kosenga Devis', en: 'Request a quote', sw: 'Omba bei (Devis)' },
  'Trouver un fournisseur': { ln: 'Kozwa Fournisseur', en: 'Find a supplier', sw: 'Pata msambazaji' },
  'Trouver un partenaire': { ln: 'Kozwa Moninga ya Mosala', en: 'Find a partner', sw: 'Pata mshirika' },
  'Recruter': { ln: 'Kozwa Basali', en: 'Hire / Recruit', sw: 'Ajiri' },
  'Publier un CV': { ln: 'Kotia CV', en: 'Post a CV', sw: 'Weka CV' },
  'Sous-traiter': { ln: 'Sous-traitance', en: 'Subcontract', sw: 'Kandarasi ndogo' },
  'Opportunités': { ln: 'Ba Opportunités', en: 'Opportunities', sw: 'Fursa' },
};

const TRANSVERSAL_PT: Record<string, string> = {
  'Acheter': 'Comprar',
  'Vendre': 'Vender',
  'Louer': 'Alugar',
  'Réserver': 'Reservar',
  'Trouver un expert': 'Encontrar um especialista',
  'Demander un devis': 'Pedir orçamento',
  'Trouver un fournisseur': 'Encontrar fornecedor',
  'Trouver un partenaire': 'Encontrar parceiro',
  'Recruter': 'Recrutar',
  'Publier un CV': 'Publicar CV',
  'Sous-traiter': 'Subcontratar',
  'Opportunités': 'Oportunidades',
};

const TRANSVERSAL_ES: Record<string, string> = {
  'Acheter': 'Comprar',
  'Vendre': 'Vender',
  'Louer': 'Alquilar',
  'Réserver': 'Reservar',
  'Trouver un expert': 'Encontrar un experto',
  'Demander un devis': 'Solicitar presupuesto',
  'Trouver un fournisseur': 'Encontrar proveedor',
  'Trouver un partenaire': 'Encontrar socio',
  'Recruter': 'Reclutar',
  'Publier un CV': 'Publicar CV',
  'Sous-traiter': 'Subcontratar',
  'Opportunités': 'Oportunidades',
};

export function getLocalizedDeptName(dept: Pick<DepartmentItem, 'id' | 'name'>, lang: AppLanguage): string {
  const safeName = typeof dept?.name === 'string' ? dept.name : '';
  const safeId = typeof dept?.id === 'string' ? dept.id : '';
  if (lang === 'fr') return safeName;
  if (lang === 'ln' || lang === 'en' || lang === 'sw') {
    return DEPT_TRANSLATIONS[safeId]?.name[lang] || (lang === 'en' ? translateDynamicContent(safeName, 'en') : safeName);
  }
  return DEPT_TRANSLATIONS[safeId]?.name.en || translateDynamicContent(safeName, 'en');
}

export function getLocalizedDeptDesc(dept: Pick<DepartmentItem, 'id' | 'description'>, lang: AppLanguage): string {
  const safeDesc = typeof dept?.description === 'string' ? dept.description : '';
  const safeId = typeof dept?.id === 'string' ? dept.id : '';
  if (lang === 'fr') return safeDesc;
  if (lang === 'ln' || lang === 'en' || lang === 'sw') {
    return DEPT_TRANSLATIONS[safeId]?.desc[lang] || (lang === 'en' ? translateDynamicContent(safeDesc, 'en') : safeDesc);
  }
  return DEPT_TRANSLATIONS[safeId]?.desc.en || translateDynamicContent(safeDesc, 'en');
}

export function getLocalizedService(service: string, lang: AppLanguage): string {
  const safeService = typeof service === 'string' ? service : String(service || '');
  if (lang === 'fr') return safeService;
  const fallbackKey: 'ln' | 'en' | 'sw' = lang === 'ln' || lang === 'sw' || lang === 'en' ? lang : 'en';
  const exact =
    SERVICE_TRANSLATIONS[safeService]?.[fallbackKey] ||
    SERVICE_TRANSLATIONS[safeService.trim()]?.[fallbackKey];
  if (exact) return exact;
  return fallbackKey === 'en' ? translateDynamicContent(safeService, 'en') : safeService;
}

export function getLocalizedTransversalAction(action: string, lang: AppLanguage): string {
  const safeAction = typeof action === 'string' ? action : String(action || '');
  if (lang === 'fr') return safeAction;
  if (lang === 'pt') return TRANSVERSAL_PT[safeAction] || TRANSVERSAL_TRANSLATIONS[safeAction]?.en || safeAction;
  if (lang === 'es') return TRANSVERSAL_ES[safeAction] || TRANSVERSAL_TRANSLATIONS[safeAction]?.en || safeAction;
  return TRANSVERSAL_TRANSLATIONS[safeAction]?.[lang] || (lang === 'en' ? translateDynamicContent(safeAction, 'en') : safeAction);
}

export function getLocalizedProblemDeptLabel(id: string, fallbackFr: string, lang: AppLanguage): string {
  if (lang === 'fr') return fallbackFr;
  const map: Record<string, Lang4 & { pt: string; es: string }> = {
    plomberie: { ln: 'Plomberie (Mayi)', en: 'Plumbing', sw: 'Bomba la Maji', pt: 'Canalização', es: 'Fontanería' },
    electricite: { ln: 'Courant / Électricité', en: 'Electricity', sw: 'Umeme', pt: 'Eletricidade', es: 'Electricidad' },
    mecanique: { ln: 'Mécanique', en: 'Mechanics', sw: 'Ufundi Magari', pt: 'Mecânica', es: 'Mecánica' },
    coiffure: { ln: 'Kokata suki / Kitoko', en: 'Hair & Beauty', sw: 'Saluni / Urembo', pt: 'Cabelo & Beleza', es: 'Peluquería & Belleza' },
    construction: { ln: 'Botongi / Maçonnerie', en: 'Construction / Masonry', sw: 'Ujenzi / Uashi', pt: 'Construção / Alvenaria', es: 'Construcción / Albañilería' },
    menage: { ln: 'Bopeto / Ménage', en: 'Cleaning / Housekeeping', sw: 'Usafi wa Nyumba', pt: 'Limpeza / Doméstica', es: 'Limpieza / Hogar' },
    informatique: { ln: 'Téléphone / Informatique', en: 'Phone / IT', sw: 'Simu / Kompyuta', pt: 'Telemóvel / Informática', es: 'Teléfono / Informática' },
    transport: { ln: 'Transport / Komema biloko', en: 'Transport / Delivery', sw: 'Usafiri / Usambazaji', pt: 'Transporte / Entregas', es: 'Transporte / Envíos' },
    autre: { ln: 'Mosusu', en: 'Other', sw: 'Nyingine', pt: 'Outro', es: 'Otro' },
  };
  return map[id]?.[lang] || fallbackFr;
}
