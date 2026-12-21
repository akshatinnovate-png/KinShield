/* LabelLens — packaged-food ingredient knowledge base.
   level: red = avoid / harmful in regular use, amber = limit, green = good.
   re: regex source matched on UPPERCASE text.  ins: INS / E-numbers (FSSAI uses INS).
   pts: score impact (out of 100).  sugar:true = a "hidden sugar" name. */
window.LL = window.LL || {};
LL.INGREDIENTS = [
  // ---------- Fats ----------
  { id:'palm', name:'Palm Oil', hi:'पाम ऑयल', level:'red', pts:-14, tag:'fat',
    re:'PALM\\s*(OLEIN|OIL|KERNEL|FAT|STEARIN)|PALMOLEIN|\\(PALM\\)|PALM\\b',
    en:'Very high in saturated fat. Regular use can raise bad cholesterol and harm the heart.',
    hiWhy:'इसमें सैचुरेटेड फ़ैट बहुत होता है। रोज़ खाने से खराब कोलेस्ट्रॉल बढ़ सकता है और दिल को नुकसान हो सकता है।' },
  { id:'trans', name:'Hydrogenated Fat / Vanaspati (Trans fat)', hi:'हाइड्रोजनेटेड फ़ैट / वनस्पति (ट्रांस फ़ैट)', level:'red', pts:-22, tag:'fat',
    re:'HYDROGENATED|VANASPATI|SHORTENING|MARGARINE',
    en:'Contains trans fat — the most harmful fat for the heart. WHO wants it removed from all food.',
    hiWhy:'इसमें ट्रांस फ़ैट होता है — दिल के लिए सबसे हानिकारक फ़ैट। WHO इसे खाने से पूरी तरह हटाना चाहता है।' },
  { id:'interest', name:'Interesterified Fat', hi:'इंटरएस्टरीफ़ाइड फ़ैट', level:'amber', pts:-8, tag:'fat',
    re:'INTER\\s*-?\\s*ESTERIFIED|INTERESTERIFIED',
    en:'A factory-modified fat used to replace trans fat. Still not good for regular eating.',
    hiWhy:'ट्रांस फ़ैट की जगह इस्तेमाल होने वाला फ़ैक्ट्री में बदला गया फ़ैट। रोज़ खाने के लिए अच्छा नहीं।' },

  // ---------- Sugars (many hidden names) ----------
  { id:'hfcs', name:'High Fructose Corn Syrup', hi:'हाई फ़्रुक्टोज़ कॉर्न सिरप', level:'red', pts:-14, sugar:true, tag:'sugar',
    re:'HIGH\\s*FRUCTOSE|HFCS|CORN\\s*SYRUP|FRUCTOSE\\s*SYRUP',
    en:'A cheap liquid sugar linked to obesity, diabetes and fatty liver.',
    hiWhy:'सस्ती तरल चीनी — मोटापा, डायबिटीज़ और फ़ैटी लिवर से जुड़ी है।' },
  { id:'sugar', name:'Sugar', hi:'चीनी', level:'amber', pts:-6, sugar:true, tag:'sugar',
    re:'(?<!NO\\s(ADDED\\s)?)(?<!TOTAL\\s)(?<!ADDED\\s)\\b(CANE\\s*|BROWN\\s*|ICING\\s*|POWDERED\\s*)?SUGARS?\\b(?!\\s*(FREE|\\d))',
    en:'Added sugar. Too much causes weight gain, tooth decay and diabetes.',
    hiWhy:'अतिरिक्त चीनी। ज़्यादा खाने से वज़न बढ़ता है, दाँत खराब होते हैं और डायबिटीज़ का खतरा।' },
  { id:'glucose', name:'Liquid Glucose / Glucose Syrup', hi:'लिक्विड ग्लूकोज़ / ग्लूकोज़ सिरप', level:'amber', pts:-6, sugar:true, tag:'sugar',
    re:'LIQUID\\s*GLUCOSE|GLUCOSE\\s*SYRUP|GLUCOSE(?!\\s*\\d)',
    en:'Another name for sugar — raises blood sugar very fast.', hiWhy:'चीनी का ही दूसरा नाम — ब्लड शुगर बहुत तेज़ी से बढ़ाता है।' },
  { id:'invert', name:'Invert Sugar Syrup', hi:'इनवर्ट शुगर सिरप', level:'amber', pts:-6, sugar:true, tag:'sugar',
    re:'INVERT(ED)?\\s*(SUGAR|SYRUP)?',
    en:'A hidden sugar syrup — same harm as sugar.', hiWhy:'छुपी हुई चीनी का सिरप — नुकसान चीनी जैसा ही।' },
  { id:'maltodextrin', name:'Maltodextrin', hi:'माल्टोडेक्सट्रिन', level:'amber', pts:-5, sugar:true, tag:'sugar',
    re:'MALTO\\s*-?\\s*DEXTRIN',
    en:'A processed starch that spikes blood sugar even faster than table sugar.', hiWhy:'प्रोसेस्ड स्टार्च जो चीनी से भी तेज़ ब्लड शुगर बढ़ाता है।' },
  { id:'dextrose', name:'Dextrose', hi:'डेक्सट्रोज़', level:'amber', pts:-5, sugar:true, tag:'sugar',
    re:'DEXTROSE', en:'Pure glucose sugar under a chemical name.', hiWhy:'रासायनिक नाम में छुपी शुद्ध ग्लूकोज़ चीनी।' },
  { id:'fructose', name:'Fructose', hi:'फ़्रुक्टोज़', level:'amber', pts:-5, sugar:true, tag:'sugar',
    re:'(?<!HIGH\\s)FRUCTOSE(?!\\s*SYRUP)', en:'Added fruit sugar — too much is hard on the liver.', hiWhy:'अतिरिक्त फल-शर्करा — ज़्यादा मात्रा लिवर के लिए हानिकारक।' },
  { id:'maltose', name:'Maltose / Malt Syrup', hi:'माल्टोज़ / माल्ट सिरप', level:'amber', pts:-4, sugar:true, tag:'sugar',
    re:'MALTOSE|MALT\\s*(SYRUP|EXTRACT)|BARLEY\\s*MALT', en:'Malt sugar — another hidden sugar.', hiWhy:'माल्ट शुगर — एक और छुपी चीनी।' },
  { id:'sucrose', name:'Sucrose', hi:'सुक्रोज़', level:'amber', pts:-5, sugar:true, tag:'sugar',
    re:'SUCROSE', en:'The chemical name of table sugar.', hiWhy:'साधारण चीनी का रासायनिक नाम।' },
  { id:'jaggery', name:'Jaggery / Honey', hi:'गुड़ / शहद', level:'amber', pts:-2, sugar:true, tag:'sugar',
    re:'JAGGERY|\\bGUR\\b|HONEY', en:'Natural, but still sugar for your body. Fine in small amounts.', hiWhy:'प्राकृतिक है, पर शरीर के लिए यह भी चीनी है। थोड़ी मात्रा ठीक है।' },

  // ---------- Refined carbs ----------
  { id:'maida', name:'Refined Wheat Flour (Maida)', hi:'मैदा', level:'amber', pts:-7, tag:'carb',
    re:'REFINED\\s*WHEAT\\s*FLOUR|MAIDA|REFINED\\s*FLOUR|WHEAT\\s*FLOUR\\s*\\(?\\s*MAIDA',
    en:'Fibre removed — digests like sugar and keeps you hungry. Not "whole grain".',
    hiWhy:'इसमें फ़ाइबर निकाल दिया जाता है — यह चीनी की तरह पचता है। यह "होल ग्रेन" नहीं है।' },

  // ---------- Flavour enhancers ----------
  { id:'msg', name:'MSG (Monosodium Glutamate)', hi:'MSG (अजीनोमोटो)', level:'amber', pts:-7, tag:'additive', ins:['621'],
    re:'MONO\\s*SODIUM\\s*GLUTAMATE|\\bMSG\\b|AJINOMOTO',
    en:'Flavour enhancer that makes you overeat. Some people get headaches. Adds sodium.',
    hiWhy:'स्वाद बढ़ाने वाला केमिकल — ज़्यादा खाने पर मजबूर करता है। कुछ लोगों को सिरदर्द होता है।' },
  { id:'enhancer', name:'Flavour Enhancers (627 / 631 / 635)', hi:'फ़्लेवर एनहांसर (627/631/635)', level:'amber', pts:-4, tag:'additive', ins:['627','631','635'],
    re:'DISODIUM\\s*(GUANYLATE|INOSINATE)|RIBONUCLEOTIDE',
    en:'Used with MSG to make snacks addictive. Not suitable for babies.', hiWhy:'MSG के साथ स्नैक्स की लत लगाने के लिए डाले जाते हैं।' },

  // ---------- Colours ----------
  { id:'tartrazine', name:'Tartrazine (Yellow 102)', hi:'टार्ट्राज़िन (पीला रंग 102)', level:'red', pts:-8, tag:'colour', ins:['102'],
    re:'TARTRAZINE', en:'Synthetic yellow dye linked to hyperactivity in children and allergies.', hiWhy:'कृत्रिम पीला रंग — बच्चों में अति-सक्रियता और एलर्जी से जुड़ा।' },
  { id:'sunset', name:'Sunset Yellow (110)', hi:'सनसेट येलो (110)', level:'red', pts:-8, tag:'colour', ins:['110'],
    re:'SUNSET\\s*YELLOW', en:'Synthetic orange dye linked to hyperactivity in children.', hiWhy:'कृत्रिम नारंगी रंग — बच्चों में अति-सक्रियता से जुड़ा।' },
  { id:'carmoisine', name:'Carmoisine (122)', hi:'कार्मोइसिन (122)', level:'red', pts:-8, tag:'colour', ins:['122'],
    re:'CARMOISINE|AZORUBINE', en:'Synthetic red dye linked to hyperactivity in children.', hiWhy:'कृत्रिम लाल रंग — बच्चों में अति-सक्रियता से जुड़ा।' },
  { id:'ponceau', name:'Ponceau 4R (124)', hi:'पोंसो 4R (124)', level:'red', pts:-8, tag:'colour', ins:['124'],
    re:'PONCEAU', en:'Synthetic red dye, banned in some countries.', hiWhy:'कृत्रिम लाल रंग — कुछ देशों में प्रतिबंधित।' },
  { id:'allura', name:'Allura Red (129)', hi:'अल्लूरा रेड (129)', level:'red', pts:-8, tag:'colour', ins:['129'],
    re:'ALLURA', en:'Synthetic red dye linked to hyperactivity.', hiWhy:'कृत्रिम लाल रंग — अति-सक्रियता से जुड़ा।' },
  { id:'blue', name:'Brilliant Blue (133)', hi:'ब्रिलियंट ब्लू (133)', level:'amber', pts:-5, tag:'colour', ins:['133'],
    re:'BRILLIANT\\s*BLUE', en:'Synthetic blue dye. Avoid regular use.', hiWhy:'कृत्रिम नीला रंग। रोज़ न खाएँ।' },
  { id:'caramel', name:'Caramel Colour (150c/150d)', hi:'कैरेमल रंग (150c/150d)', level:'amber', pts:-3, tag:'colour', ins:['150C','150D'],
    re:'CARAMEL\\s*(COLOU?R)?\\s*(\\(?\\s*(INS\\s*)?150\\s*[CD])', en:'Factory-made brown colour. Some types form a possible cancer-causing by-product.', hiWhy:'फ़ैक्ट्री में बना भूरा रंग — कुछ प्रकार में हानिकारक तत्व बन सकता है।' },
  { id:'synthcolour', name:'Synthetic / Artificial Colour', hi:'कृत्रिम रंग', level:'red', pts:-6, tag:'colour',
    re:'SYNTHETIC\\s*(FOOD\\s*)?COLOU?RS?|ARTIFICIAL\\s*(FOOD\\s*)?COLOU?RS?|PERMITTED\\s*SYNTHETIC',
    en:'Man-made colours just to make food look attractive. Not needed and not good for kids.', hiWhy:'सिर्फ़ खाना आकर्षक दिखाने के लिए कृत्रिम रंग। बच्चों के लिए अच्छे नहीं।' },

  // ---------- Preservatives & antioxidants ----------
  { id:'benzoate', name:'Sodium Benzoate (211)', hi:'सोडियम बेंज़ोएट (211)', level:'amber', pts:-6, tag:'preservative', ins:['211'],
    re:'SODIUM\\s*BENZOATE|BENZOIC', en:'Preservative. With Vitamin C in drinks it can form benzene, a harmful chemical.', hiWhy:'प्रिज़र्वेटिव। ड्रिंक में विटामिन C के साथ हानिकारक बेंज़ीन बना सकता है।' },
  { id:'sorbate', name:'Potassium Sorbate (202)', hi:'पोटैशियम सॉर्बेट (202)', level:'green', pts:-1, tag:'preservative', ins:['202','200'],
    re:'SORBATE|SORBIC', en:'A mild, generally safe preservative.', hiWhy:'हल्का, आमतौर पर सुरक्षित प्रिज़र्वेटिव।' },
  { id:'sulphite', name:'Sulphites (220–228)', hi:'सल्फ़ाइट (220–228)', level:'amber', pts:-4, tag:'preservative', ins:['220','221','222','223','224','225','226','227','228'],
    re:'SULPH?ITE|METABISULPH?ITE|SULFUR\\s*DIOXIDE|SULPHUR\\s*DIOXIDE', en:'Preservative that can trigger asthma in sensitive people.', hiWhy:'प्रिज़र्वेटिव — संवेदनशील लोगों में अस्थमा भड़का सकता है।' },
  { id:'nitrite', name:'Sodium Nitrite (250)', hi:'सोडियम नाइट्राइट (250)', level:'red', pts:-10, tag:'preservative', ins:['250','251','252'],
    re:'NITRITE|NITRATE', en:'Used in processed meat. Linked to higher cancer risk.', hiWhy:'प्रोसेस्ड मीट में डाला जाता है। कैंसर के बढ़ते खतरे से जुड़ा।' },
  { id:'tbhq', name:'TBHQ / BHA / BHT (319–321)', hi:'TBHQ / BHA / BHT (319–321)', level:'red', pts:-8, tag:'preservative', ins:['319','320','321'],
    re:'TBHQ|TERTIARY\\s*BUTYL|\\bBHA\\b|\\bBHT\\b|BUTYLATED\\s*HYDROXY', en:'Chemical antioxidants to stop oil going stale. BHA is a possible carcinogen.', hiWhy:'तेल को खराब होने से रोकने वाले केमिकल। BHA संभावित कैंसरकारी है।' },
  { id:'phosphoric', name:'Phosphoric Acid (338)', hi:'फ़ॉस्फ़ोरिक एसिड (338)', level:'amber', pts:-5, tag:'additive', ins:['338'],
    re:'PHOSPHORIC\\s*ACID', en:'Found in colas. Too much can weaken teeth and bones.', hiWhy:'कोला में होता है। ज़्यादा मात्रा दाँत और हड्डियाँ कमज़ोर कर सकती है।' },
  { id:'carrageenan', name:'Carrageenan (407)', hi:'कैरेजीनन (407)', level:'amber', pts:-3, tag:'additive', ins:['407'],
    re:'CARRAGEENAN', en:'Thickener that may irritate the gut.', hiWhy:'गाढ़ा करने वाला पदार्थ — पेट में जलन कर सकता है।' },

  // ---------- Sweeteners ----------
  { id:'aspartame', name:'Aspartame (951)', hi:'एस्पार्टेम (951)', level:'red', pts:-8, tag:'sweetener', ins:['951'],
    re:'ASPARTAME', en:'Artificial sweetener. WHO lists it as "possibly cancer-causing". Unsafe for people with PKU.', hiWhy:'कृत्रिम मिठास। WHO इसे "संभवतः कैंसरकारी" मानता है।' },
  { id:'acesulfame', name:'Acesulfame-K (950)', hi:'एसेसल्फ़ेम-K (950)', level:'amber', pts:-5, tag:'sweetener', ins:['950'],
    re:'ACESULFAME', en:'Artificial sweetener. Keeps the sweet craving alive.', hiWhy:'कृत्रिम मिठास। मीठे की चाह बनाए रखती है।' },
  { id:'sucralose', name:'Sucralose (955)', hi:'सुक्रालोज़ (955)', level:'amber', pts:-5, tag:'sweetener', ins:['955'],
    re:'SUCRALOSE', en:'Artificial sweetener. Better than sugar, but not "healthy".', hiWhy:'कृत्रिम मिठास। चीनी से बेहतर, पर "हेल्दी" नहीं।' },
  { id:'saccharin', name:'Saccharin (954)', hi:'सैकरिन (954)', level:'amber', pts:-5, tag:'sweetener', ins:['954'],
    re:'SACCHARIN', en:'An old artificial sweetener.', hiWhy:'एक पुरानी कृत्रिम मिठास।' },

  // ---------- Others ----------
  { id:'caffeine', name:'Caffeine', hi:'कैफ़ीन', level:'amber', pts:-5, tag:'additive',
    re:'CAFFEINE', en:'Stimulant. Not suitable for children, pregnant women and heart patients.', hiWhy:'उत्तेजक पदार्थ। बच्चों, गर्भवती महिलाओं और दिल के मरीज़ों के लिए ठीक नहीं।' },
  { id:'artflavour', name:'Artificial Flavour', hi:'कृत्रिम फ़्लेवर', level:'amber', pts:-3, tag:'additive',
    re:'ARTIFICIAL\\s*(FLAVOU?R|FLAVOU?RING)|NATURE\\s*IDENTICAL|FLAVOU?RING\\s*SUBSTANCES?',
    en:'Lab-made taste so the product tastes like real food it does not contain.', hiWhy:'लैब में बना स्वाद — ताकि असली चीज़ के बिना वैसा स्वाद आए।' },
  { id:'emulsifier', name:'Emulsifiers (322 / 471)', hi:'इमल्सीफ़ायर (322/471)', level:'green', pts:0, tag:'additive', ins:['322','471','472','476','481','322I'],
    re:'LECITHIN|MONO\\s*-?\\s*AND\\s*DI\\s*-?\\s*GLYCERIDES', en:'Helps mix oil and water. Mostly fine in small amounts.', hiWhy:'तेल और पानी को मिलाने में मदद करता है। थोड़ी मात्रा ठीक है।' },
  { id:'raising', name:'Raising Agents (500 / 503)', hi:'रेज़िंग एजेंट (500/503)', level:'green', pts:0, tag:'additive', ins:['500','503','450'],
    re:'RAISING\\s*AGENTS?|BAKING\\s*(SODA|POWDER)|SODIUM\\s*BICARBONATE', en:'Baking soda type ingredients that make food fluffy. Fine.', hiWhy:'खाने को फूला हुआ बनाने वाला सोडा। ठीक है।' },
  { id:'acidreg', name:'Acidity Regulator (330 Citric acid)', hi:'एसिडिटी रेगुलेटर (330)', level:'green', pts:0, tag:'additive', ins:['330','296','331'],
    re:'CITRIC\\s*ACID|ACIDITY\\s*REGULATOR', en:'Gives a sour taste. Generally safe.', hiWhy:'खट्टा स्वाद देता है। आमतौर पर सुरक्षित।' },

  // ---------- Good ingredients ----------
  { id:'wholegrain', name:'Whole Grains', hi:'साबुत अनाज', level:'green', pts:4, tag:'good',
    re:'WHOLE\\s*WHEAT|WHOLEWHEAT|\\bATTA\\b|WHOLE\\s*GRAIN|\\bOATS?\\b|BROWN\\s*RICE|MULTIGRAIN\\s*FLOUR',
    en:'Real whole grains with fibre — good for digestion.', hiWhy:'फ़ाइबर वाले असली साबुत अनाज — पाचन के लिए अच्छे।' },
  { id:'millet', name:'Millets (Ragi / Jowar / Bajra)', hi:'मिलेट (रागी / ज्वार / बाजरा)', level:'green', pts:5, tag:'good',
    re:'MILLET|RAGI|JOWAR|BAJRA|FOXTAIL|NACHNI|KODO|QUINOA',
    en:'Super grains full of fibre, iron and calcium.', hiWhy:'फ़ाइबर, आयरन और कैल्शियम से भरपूर श्री-अन्न।' },
  { id:'pulses', name:'Pulses / Nuts / Seeds', hi:'दालें / मेवे / बीज', level:'green', pts:4, tag:'good',
    re:'CHANA|CHICKPEA|BENGAL\\s*GRAM|LENTIL|\\bDAL\\b|PEANUT|GROUNDNUT|ALMOND|CASHEW|WALNUT|MAKHANA|FOX\\s*NUT|FLAX|CHIA|SESAME|PUMPKIN\\s*SEED',
    en:'Protein and healthy fats.', hiWhy:'प्रोटीन और अच्छे फ़ैट।' },
  { id:'veg', name:'Fruits / Vegetables', hi:'फल / सब्ज़ियाँ', level:'green', pts:3, tag:'good',
    re:'DEHYDRATED\\s*(FRUIT|VEG)|SPINACH|CARROT|BEETROOT|TOMATO|ONION|BANANA|MANGO\\s*PULP|FRUIT\\s*PULP',
    en:'Real fruits and vegetables.', hiWhy:'असली फल और सब्ज़ियाँ।' }
];

/* Front-of-pack claims to cross-check */
LL.CLAIMS = [
  { id:'healthy', re:/\bHEALTHY\b|\bHEALTH\b|\bNUTRITIOUS\b|GOODNESS/, en:'"Healthy / Goodness"', hi:'"हेल्दी / पौष्टिक"' },
  { id:'grain', re:/MULTI\s*-?\s*GRAIN|WHOLE\s*WHEAT|DIGESTIVE|\bOATS\b|\bATTA\b|HIGH\s*FIB(RE|ER)/, en:'"Multigrain / Whole wheat / Digestive"', hi:'"मल्टीग्रेन / होल व्हीट / डाइजेस्टिव"' },
  { id:'nosugar', re:/NO\s*ADDED\s*SUGAR|SUGAR\s*-?\s*FREE|SUGARLESS|ZERO\s*SUGAR|LESS\s*SUGAR/, en:'"No added sugar / Sugar free"', hi:'"नो एडेड शुगर / शुगर फ़्री"' },
  { id:'natural', re:/\bNATURAL\b|REAL\s*FRUIT|\bPURE\b/, en:'"Natural / Real fruit"', hi:'"नेचुरल / असली फल"' },
  { id:'baked', re:/\bBAKED\b|NOT\s*FRIED|NON\s*-?\s*FRIED/, en:'"Baked, not fried"', hi:'"बेक्ड, तला हुआ नहीं"' },
  { id:'notrans', re:/(ZERO|NO|0\s*G?)\s*TRANS\s*FAT/, en:'"Zero trans fat"', hi:'"ज़ीरो ट्रांस फ़ैट"' },
  { id:'protein', re:/HIGH\s*PROTEIN|PROTEIN\s*RICH|RICH\s*IN\s*PROTEIN|PROTEIN\s*(BAR|POWER|PACKED)/, en:'"High protein"', hi:'"हाई प्रोटीन"' }
];
