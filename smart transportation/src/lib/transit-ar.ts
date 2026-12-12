/**
 * Official Egyptian Arabic localization helpers for Cairo Metro stations,
 * Ring Road BRT stops, lines, traffic corridors, and seeded NAT rules.
 * Keeps backend APIs untouched while rendering 100% native Arabic when lang === 'ar'.
 */

const EXACT_AR: Record<string, string> = {
  // ---- Metro Lines (exact DB strings) ----
  'Line 1': 'الخط الأول',
  'Line 2': 'الخط الثاني',
  'Line 3': 'الخط الثالث',
  'Metro Line 1': 'مترو الخط الأول',
  'Metro Line 2': 'مترو الخط الثاني',
  'Metro Line 3': 'مترو الخط الثالث',
  'Line 1 (Helwan - New El-Marg)': 'الخط الأول (حلوان – المرج الجديدة)',
  'Line 2 (Shubra El-Kheima - El-Mounib)': 'الخط الثاني (شبرا الخيمة – المنيب)',
  'Line 3 (Adly Mansour - Rod El-Farag Corridor / Cairo University)':
    'الخط الثالث (عدلي منصور – محور روض الفرج / جامعة القاهرة)',
  'Line 1 (Helwan – New El-Marg)': 'الخط الأول (حلوان – المرج الجديدة)',
  'Line 2 (Shubra El-Kheima – El-Moneib)': 'الخط الثاني (شبرا الخيمة – المنيب)',
  'Line 3 (Adly Mansour – Kit Kat / Rod El-Farag / Cairo Univ.)':
    'الخط الثالث (عدلي منصور – الكيت كات / روض الفرج / جامعة القاهرة)',

  // ---- Ring Road BRT Routes (exact DB strings) ----
  'Ring Road BRT Phase 1': 'الأتوبيس الترددي — المرحلة الأولى',
  'Ring Road BRT Phase 2': 'الأتوبيس الترددي — المرحلة الثانية',
  'Ring Road BRT Phase 1 (Alexandria Agric. Rd - Police Academy)':
    'الأتوبيس الترددي م1 (إسكندرية الزراعي – أكاديمية الشرطة)',
  'Ring Road BRT Phase 2 (Police Academy - Maadi - GEM)':
    'الأتوبيس الترددي م2 (أكاديمية الشرطة – المعادي – المتحف الكبير)',
  'BRT-1': 'ترددي 1',
  'BRT-2': 'ترددي 2',
  M1: 'مترو 1',
  M2: 'مترو 2',
  M3: 'مترو 3',

  // ---- Traffic Periods (Egyptian Arabic) ----
  'Morning Rush': 'زحمة الصبح',
  'Afternoon Rush': 'زحمة بعد الضهر',
  'Weekend Traffic': 'مرور الويك إند',
  'Thursday Evening': 'خروجات الخميس بالليل',
  'Night Traffic': 'مرور بالليل',
  'Evening Traffic': 'مرور بالليل بدري',
  'Midday Traffic': 'مرور نص اليوم',

  // ---- Days of Week ----
  Sunday: 'الأحد',
  Monday: 'الإثنين',
  Tuesday: 'الثلاثاء',
  Wednesday: 'الأربعاء',
  Thursday: 'الخميس',
  Friday: 'الجمعة',
  Saturday: 'السبت',

  // ---- Cairo Metro Stations (Lines 1, 2 & 3) ----
  Helwan: 'حلوان',
  'Ain Helwan': 'عين حلوان',
  'Helwan University': 'جامعة حلوان',
  'Wadi Hof': 'وادي حوف',
  'Hadayek Helwan': 'حدائق حلوان',
  'El-Maasara': 'المعصرة',
  'Tora El-Asmant': 'طرة الأسمنت',
  Kozzika: 'كوتسيكا',
  'Tora El-Balad': 'طرة البلد',
  'Sakanat El-Maadi': 'ثكنات المعادي',
  Maadi: 'المعادي',
  'Hadayek El-Maadi': 'حدائق المعادي',
  'Dar El-Salam': 'دار السلام',
  'El-Zahraa': 'الزهراء',
  'Mar Girgis': 'مار جرجس',
  'El-Malek El-Saleh': 'الملك الصالح',
  'Al-Sayeda Zeinab': 'السيدة زينب',
  'Saad Zaghloul': 'سعد زغلول',
  Sadat: 'السادات',
  Nasser: 'جمال عبد الناصر',
  'Gamal Abdel Nasser': 'جمال عبد الناصر',
  Orabi: 'عرابي',
  'Al-Shohadaa': 'الشهداء',
  Ghamra: 'غمرة',
  'El-Demerdash': 'الدمرداش',
  Demerdash: 'الدمرداش',
  'Manshiet El-Sadr': 'منشية الصدر',
  'Kobri El-Qobba': 'كوبري القبة',
  'Hammamat El-Qobba': 'حمامات القبة',
  'Saray El-Qobba': 'سراي القبة',
  'Hadayek El-Zaitoun': 'حدائق الزيتون',
  'Helmeyet El-Zaitoun': 'حلمية الزيتون',
  'El-Matareya': 'المطرية',
  'Ain Shams': 'عين شمس',
  'Ezbet El-Nakhl': 'عزبة النخل',
  'El-Marg': 'المرج',
  'New El-Marg': 'المرج الجديدة',

  // Line 2
  'Shubra El-Kheima': 'شبرا الخيمة',
  'Kolleyyet El-Zeraa': 'كلية الزراعة',
  Mezallat: 'المظلات',
  Khalafawy: 'الخلفاوي',
  'St. Teresa': 'سانت تريزا',
  'Rod El-Farag': 'روض الفرج',
  Masarra: 'مسرة',
  Attaba: 'العتبة',
  'Mohamed Naguib': 'محمد نجيب',
  Opera: 'الأوبرا',
  Dokki: 'الدقي',
  'El-Bohoth': 'البحوث',
  'Cairo University': 'جامعة القاهرة',
  Faisal: 'فيصل',
  Giza: 'الجيزة',
  'Omm El-Masryeen': 'أم المصريين',
  'Sakiat Mekky': 'ساقية مكي',
  'El-Moneib': 'المنيب',

  // Line 3
  'Adly Mansour': 'عدلي منصور',
  'El-Haykestep': 'الهايكستب',
  'Omar Ibn El-Khattab': 'عمر بن الخطاب',
  Qobaa: 'قباء',
  'Hesham Barakat': 'هشام بركات',
  'El-Nozha': 'النزهة',
  'Nadi El-Shams': 'نادي الشمس',
  'Alf Maskan': 'ألف مسكن',
  Heliopolis: 'هليوبوليس',
  Haroun: 'هارون',
  'Al-Ahram': 'الأهرام',
  'Koleyet El-Banat': 'كلية البنات',
  Stadium: 'الاستاد',
  'Fair Zone': 'أرض المعارض',
  Abbassia: 'العباسية',
  'Abdou Pasha': 'عبده باشا',
  'El-Geish': 'الجيش',
  'Bab El-Shaaria': 'باب الشعرية',
  Maspero: 'ماسبيرو',
  'Safaa Hegazy': 'صفاء حجازي',
  'Kit Kat': 'الكيت كات',
  Sudan: 'السودان',
  Imbaba: 'إمبابة',
  'El-Bohy': 'البوهي',
  'El-Qawmia': 'القومية',
  'Ring Road': 'الطريق الدائري',
  'Rod El-Farag Corridor': 'محور روض الفرج',
  Tawfikia: 'التوفيقية',
  'Wadi El-Nile': 'وادي النيل',
  'Gamat El-Dowal': 'جامعة الدول العربية',
  'Boulak El-Dakrour': 'بولاق الدكرور',
  Mohandessin: 'المهندسين',
  Ramses: 'رمسيس',

  // Exact DB spelling variants for Metro stations
  Abbassiya: 'العباسية',
  'Bab El-Shaariya': 'باب الشعرية',
  'El-Bohi': 'البوهي',
  'El-Khalafawy': 'الخلفاوي',
  'El-Mazallat': 'المظلات',
  'El-Mounib': 'المنيب',
  'El-Shams Club': 'نادي الشمس',
  'Gamaat El-Dowal': 'جامعة الدول العربية',
  'Helmeyat El-Zaitoun': 'حلمية الزيتون',
  Massara: 'مسرة',
  Matareya: 'المطرية',
  'Sakiat Mekki': 'ساقية مكي',

  // Additional Cairo Bus Routes & Stops (exact DB strings)
  'Cairo University Gate': 'بوابة جامعة القاهرة',
  'Lebanon Square Terminal': 'موقف ميدان لبنان',
  'Dokki Square Stop': 'محطة ميدان الدقي',
  'Cairo Opera Stop': 'محطة دار الأوبرا',
  'Ramses Station North': 'محطة رمسيس (الشمالي)',
  'Roxy Heliopolis': 'روكسي – مصر الجديدة',
  'El-Korba Heritage Stop': 'محطة الكوربة',
  'Triumph Square Terminal': 'موقف ميدان تريومف',
  'Degla Maadi Hub': 'دجلة المعادي',
  'Maadi Grand Mall Terminal': 'موقف جراند مول المعادي',
  'Zahraa El-Maadi Stop': 'محطة زهراء المعادي',
  'Dar El-Salam Bridge': 'كوبري دار السلام',
  'Al-Sayeda Zeinab Mosque': 'مسجد السيدة زينب',
  'Lazoghly Square': 'ميدان لاظوغلي',
  'Tahrir Mugamma Stop': 'محطة مجمع التحرير',
  'Ramses Interchange Stop': 'محطة تقاطع رمسيس',
  'Shubra El-Kheima Terminal': 'موقف شبرا الخيمة',
  'Rod El-Farag Central': 'وسط روض الفرج',
  'Kit Kat Square Bus Stop': 'محطة ميدان الكيت كات',
  'Zamalek 26th July': 'الزمالك – 26 يوليو',
  'Sphinx Square Mohandessin': 'ميدان سفنكس – المهندسين',
  'Mustafa Mahmoud Square': 'ميدان مصطفى محمود',
  'Helwan Metro Bus Terminal': 'موقف أتوبيس مترو حلوان',
  'Wadi Hof Bridge Stop': 'محطة كوبري وادي حوف',
  'Autostrad Maadi Stop': 'محطة أوتوستراد المعادي',
  'Carrefour Maadi Interchange': 'تقاطع كارفور المعادي',
  'Ring Road New Maadi': 'الدائري – المعادي الجديدة',
  'Police Academy Junction': 'تقاطع أكاديمية الشرطة',
  'Downtown Katameya Mall': 'داون تاون القطامية',
  '90th Street North Terminal': 'موقف التسعين الشمالي',
  'Abdel Moneim Riad Terminal': 'موقف عبد المنعم رياض',
  'Tahrir Square Stop': 'محطة ميدان التحرير',
  'Ramses Railway Stop': 'محطة سكك حديد رمسيس',
  'Abbassiya Square Stop': 'محطة ميدان العباسية',
  'Cairo Stadium West': 'غرب ستاد القاهرة',
  'Abbas El-Akkad': 'عباس العقاد',
  'Makram Ebeid Intersection': 'تقاطع مكرم عبيد',
  'New Cairo AUC Terminal': 'موقف الجامعة الأمريكية – التجمع',
  'Giza Square Bus Stand': 'موقف ميدان الجيزة',
  'Tahrir - Nasr City - New Cairo': 'التحرير – مدينة نصر – القاهرة الجديدة',
  'Maadi Grand Mall - Sayeda Zeinab - Ramses': 'جراند مول المعادي – السيدة زينب – رمسيس',
  'Shubra - Zamalek - Mohandessin': 'شبرا – الزمالك – المهندسين',
  'Ring Road Express (Helwan - Maadi - 5th Settlement)':
    'الدائري السريع (حلوان – المعادي – التجمع الخامس)',

  // Exact DB spelling variants for Ring Road BRT stops
  'Alexandria Agricultural Road': 'طريق إسكندرية الزراعي',
  'Adly Mansour (Metro L3 & LRT)': 'عدلي منصور (مترو 3 والقطار الكهربائي)',
  'Autostrad Maadi': 'أوتوستراد المعادي',
  Bahtim: 'بهتيم',
  'Dar El-Salam (Ring Road)': 'دار السلام (الدائري)',
  'El-Marg (Metro L1)': 'المرج (مترو الخط 1)',
  'El-Moneib (Metro L2)': 'المنيب (مترو الخط 2)',
  'El-Qalag': 'القلج',
  'El-Remaya Square': 'ميدان الرماية',
  'El-Sharqawya (Col. Ahmed Abdel Rahim)': 'الشرقاوية (العميد أحمد عبد الرحيم)',
  'General Ibrahim El-Oraby': 'اللواء إبراهيم العرابي',
  'Grand Egyptian Museum (GEM)': 'المتحف المصري الكبير',
  'New Cairo (90th Street)': 'القاهرة الجديدة (شارع التسعين)',
  'Shubra - Banha': 'شبرا – بنها',
  'Zakat Foundation': 'مؤسسة الزكاة',

  // ---- Ring Road BRT Stops ----
  'Alexandria Agric. Rd': 'طريق إسكندرية الزراعي',
  'Alexandria Agricultural Rd': 'طريق إسكندرية الزراعي',
  Shubra: 'شبرا',
  Mostorod: 'مسطرد',
  'El-Khosous': 'الخصوص',
  'El-Salam': 'السلام',
  'Suez Road': 'طريق السويس',
  'Police Academy': 'أكاديمية الشرطة',
  '90th Street': 'شارع التسعين',
  Katameya: 'القطامية',
  'Carrefour Maadi': 'كارفور المعادي',
  Autostrad: 'الأوتوستراد',
  'El-Mariouteya': 'المريوطية',
  'El-Haram': 'الهرم',
  'Grand Egyptian Museum': 'المتحف المصري الكبير',

  // ---- Seeded Traffic Corridors ----
  'Attaba — Al-Shohadaa — Ramses': 'العتبة — الشهداء — رمسيس',
  'Attaba — Gamal Abdel Nasser — Kit Kat': 'العتبة — جمال عبد الناصر — الكيت كات',
  'Sadat — Nasser — Orabi Central': 'السادات — ناصر — عرابي (وسط البلد)',
  'Giza — Cairo University — Dokki — El-Moneib': 'الجيزة — جامعة القاهرة — الدقي — المنيب',
  'New El-Marg — El-Marg — Ain Shams — El-Matareya': 'المرج الجديدة — المرج — عين شمس — المطرية',
  'Saray El-Qobba — Demerdash — Ghamra': 'سراي القبة — الدمرداش — غمرة',
  'Maadi — Dar El-Salam — Mar Girgis': 'المعادي — دار السلام — مار جرجس',
  'Helwan — Tora El-Balad — Maadi': 'حلوان — طرة البلد — المعادي',
  'Shubra El-Kheima — Mezallat — Rod El-Farag': 'شبرا الخيمة — المظلات — روض الفرج',
  'Abbassia — Heliopolis — Adly Mansour': 'العباسية — هليوبوليس — عدلي منصور',
  'Kit Kat — Imbaba — Rod El-Farag Corridor': 'الكيت كات — إمبابة — محور روض الفرج',
  'Kit Kat — Mohandessin — Cairo University': 'الكيت كات — المهندسين — جامعة القاهرة',
  'Alexandria Agric. Rd — Shubra — Mostorod': 'إسكندرية الزراعي — شبرا — مسطرد',
  'El-Khosous — El-Marg — El-Salam': 'الخصوص — المرج — السلام',
  'Adly Mansour — Suez Road — Police Academy': 'عدلي منصور — طريق السويس — أكاديمية الشرطة',
  'Police Academy — 90th Street — Katameya': 'أكاديمية الشرطة — شارع التسعين — القطامية',
  'Carrefour Maadi — Autostrad — El-Moneib': 'كارفور المعادي — الأوتوستراد — المنيب',
  'El-Mariouteya — El-Haram — Grand Egyptian Museum': 'المريوطية — الهرم — المتحف المصري الكبير',

  // ---- Official Seeded Egyptian NAT Rules & Fines ----
  'Strictly Non-Refundable Tickets': 'التذاكر غير قابلة للاسترداد نهائياً',
  'Single-journey Cairo Metro tickets are non-refundable and cannot be returned or exchanged for cash once issued, per National Authority for Tunnels (NAT) regulations.':
    'تذاكر مترو القاهرة للرحلة الواحدة غير قابلة للاسترداد أو الاستبدال نقداً بعد إصدارها وفقاً للوائح الهيئة القومية للأنفاق.',
  'Single Continuous Journey (2-Hour Gate Limit)': 'رحلة واحدة متصلة (حد أقصى ساعتان داخل البوابات)',
  'Each QR pass is valid for one passenger (Check-In at entry, Check-Out at exit). Staying inside the paid metro gate area for more than 2 hours without exiting incurs a fine.':
    'تذكرة QR صالحة لراكب واحد فقط (دخول عند البوابة وخروج عند الوصول). البقاء داخل منطقة البوابات أكثر من ساعتين دون خروج يعرّضك لغرامة.',
  'Free Interchanges Across Lines 1, 2 & 3': 'تبديل مجاني بين الخطوط 1 و 2 و 3',
  'Transfer freely at Al-Shohadaa, Sadat, Attaba, Nasser, and Cairo University without exiting turnstiles, provided total stations remain within your purchased ticket tier.':
    'يمكنك التبديل مجاناً في محطات الشهداء والسادات والعتبة وناصر وجامعة القاهرة دون الخروج من البوابات ضمن عدد محطات تذكرتك.',
  '4-Zone Station-Tier Pricing': 'التسعير بأربع فئات حسب عدد المحطات',
  'Cairo Metro uses 4 station tiers: 1–9 stations, 10–16 stations, 17–23 stations, and 24+ stations. Unused QR passes expire 24 hours after purchase and are non-transferable.':
    'يعتمد مترو القاهرة على 4 فئات: 1–9 محطات، 10–16 محطة، 17–23 محطة، و24+ محطة. تنتهي صلاحية التذكرة غير المستخدمة بعد 24 ساعة وهي شخصية غير قابلة للتحويل.',
  'Official Ring Road Station Boarding Only': 'الركوب من محطات الطريق الدائري الرسمية فقط',
  'Egyptian Ring Road BRT buses operate in dedicated lanes and stop exclusively at official elevated stations. Boarding or alighting outside stations is strictly prohibited.':
    'تعمل حافلات الأتوبيس الترددي في حارات مخصصة وتتوقف فقط في المحطات الرسمية المرتفعة. يُمنع تماماً الصعود أو النزول خارج المحطات.',
  'Pre-Boarding Gate Validation & Non-Refundable': 'فحص التذكرة قبل الركوب وعدم الاسترداد',
  'Validate your QR pass at the BRT station gate before boarding and upon exit. BRT tickets are single-use, non-refundable, and valid for 24 hours from issue.':
    'يجب مسح تذكرة QR عند بوابة محطة الأتوبيس الترددي قبل الركوب وعند الخروج. التذاكر للاستخدام مرة واحدة وغير قابلة للاسترداد وصالحة لمدة 24 ساعة.',
  'Official BRT Station-Tier Fares': 'أسعار فئات الأتوبيس الترددي الرسمية',
  'Ring Road BRT Phase 1 & Phase 2 use 3 official station tiers: 1–4 stops (5 EGP), 5–9 stops (10 EGP), and 10+ stops (15 EGP).':
    'تعتمد المرحلتان الأولى والثانية على 3 فئات رسمية: 1–4 محطات (5 ج.م)، 5–9 محطات (10 ج.م)، و10+ محطات (15 ج.م).',
  'Onboard Safety & Priority Seating': 'السلامة داخل الحافلة ومقاعد الأولوية',
  'Keep automatic doors clear at all times, observe priority seating for seniors and people with disabilities, and refrain from smoking or eating inside BRT vehicles.':
    'حافظ على خلو الأبواب الأوتوماتيكية، التزم بمقاعد الأولوية لكبار السن وذوي الهمم، ويُمنع التدخين أو الأكل داخل الحافلات.',
  'Riding Without a Valid Ticket': 'الركوب بدون تذكرة صالحة',
  'Issued by station inspectors for fare evasion, expired QR passes, or failing to present a valid ticket during inspection.':
    'تُفرض بواسطة مفتشي المحطات عند التهرب من الأجرة أو استخدام تذكرة منتهية أو عدم تقديم تذكرة صالحة.',
  'Exceeding Purchased Station Zone': 'تجاوز عدد المحطات المسموح بها',
  'Applied when exiting at a station beyond the stop-tier limit covered by your ticket.':
    'تُطبق عند الخروج من محطة تتجاوز الفئة التي تغطيها تذكرتك.',
  'Exceeding 2-Hour Gate Stay Window': 'تجاوز مدة البقاء المسموحة (ساعتان)',
  'Applied when remaining inside the paid metro gate area beyond the permitted 2-hour journey window without exiting.':
    'تُطبق عند البقاء داخل منطقة البوابات أكثر من ساعتين دون تسجيل الخروج.',
  'Smoking, Peddling or Safety Violations': 'التدخين أو البيع العشوائي أو مخالفات السلامة',
  'Smoking in stations or trains, unauthorized selling, obstructing train doors, crossing tracks, or tampering with safety equipment.':
    'التدخين داخل المحطات أو القطارات، البيع بدون تصريح، إعاقة الأبواب، عبور القضبان، أو العبث بمعدات الأمان.',
  'Causing Train Schedule Delays': 'التسبب في تأخير حركة القطارات',
  'Punitive fine charged per minute of service disruption caused by passenger misconduct.':
    'غرامة تُفرض عن كل دقيقة تعطيل لحركة القطارات ناتجة عن مخالفة الراكب.',
  '100 EGP': '100 ج.م',
  '50 EGP': '50 ج.م',
  '250 EGP': '250 ج.م',
  '300 EGP / min': '300 ج.م / دقيقة',

  // ---- Official Subscription Plan Names ----
  'Metro Monthly · 1 Zone': 'اشتراك مترو شهري · منطقة واحدة',
  'Metro Monthly · 2 Zones': 'اشتراك مترو شهري · منطقتين',
  'Metro Monthly · 3–4 Zones': 'اشتراك مترو شهري · 3 أو 4 مناطق',
  'Metro Monthly · All Lines (5–6 Zones)': 'اشتراك مترو شهري · كل الخطوط',
  'Metro Quarterly · 1 Zone': 'اشتراك مترو ربع سنوي · منطقة واحدة',
  'Metro Quarterly · 2 Zones': 'اشتراك مترو ربع سنوي · منطقتين',
  'Metro Quarterly · 3–4 Zones': 'اشتراك مترو ربع سنوي · 3 أو 4 مناطق',
  'Metro Quarterly · All Lines': 'اشتراك مترو ربع سنوي · كل الخطوط',
  'Student Quarterly · 1 Stage': 'اشتراك طلبة ربع سنوي · مرحلة واحدة',
  'Student Quarterly · 2 Stages': 'اشتراك طلبة ربع سنوي · مرحلتين',
  'Student Quarterly · 3–4 Stages': 'اشتراك طلبة ربع سنوي · 3 أو 4 مراحل',
  'Student Quarterly · All Lines': 'اشتراك طلبة ربع سنوي · كل الخطوط',
  'Seniors (60+) Monthly · 1 Zone': 'اشتراك كبار السن (+60) شهري · منطقة واحدة',
  'Seniors (60+) Monthly · 2 Zones': 'اشتراك كبار السن (+60) شهري · منطقتين',
  'Seniors (60+) Monthly · All Lines': 'اشتراك كبار السن (+60) شهري · كل الخطوط',
  'Ring Road BRT Monthly · Standard': 'اشتراك الأتوبيس الترددي الشهري · عادي',
  'Ring Road BRT Monthly · Full Ring': 'اشتراك الأتوبيس الترددي الشهري · الدائري كامل',
};

/**
 * Translates a Cairo transit station, route, corridor, or official rule text
 * to Arabic when `isArabic` is true; otherwise returns the original English text.
 */
export function localizeTransitText(
  text: string | null | undefined,
  isArabic: boolean
): string {
  if (!text) return '';
  if (!isArabic) return text;
  const exact = EXACT_AR[text.trim()];
  if (exact) return exact;

  // Fallback: translate dash-separated corridor names piece-by-piece
  if (text.includes(' — ')) {
    return text
      .split(' — ')
      .map((part) => EXACT_AR[part.trim()] ?? part.trim())
      .join(' — ');
  }
  return text;
}
