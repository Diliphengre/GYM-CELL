// Language: English / हिंदी (Dilip, 2026-12-30).
// Sabse neeche chhota globe icon; tap par English/हिंदी menu khulta hai.
// App ke apne shabd badalte hain — member ke naam, notice ki asal
// likhai aur chat message nahi badalte (exact shabd hi badalte hain,
// chat bubble aur notice card ke andar ka text chhoda jata hai).
let gymLang = 'en';
try { gymLang = localStorage.getItem('gymcell-lang') || 'en'; } catch (e) {}
if (!['en', 'hi'].includes(gymLang)) gymLang = 'en';

const HI = {
  // Tabs / header / stats
  'Profile': 'प्रोफ़ाइल', 'Attendance': 'उपस्थिति', 'Members': 'सदस्य', 'Leaderboard': 'लीडरबोर्ड',
  'Records': 'रिकॉर्ड', 'Workout': 'वर्कआउट', 'Maintenance': 'रखरखाव', 'Equipment': 'उपकरण',
  'Notices': 'सूचनाएँ', 'Feedback': 'प्रतिक्रिया', 'Gallery': 'गैलरी', 'Chat': 'चैट',
  'Dashboard': 'डैशबोर्ड', 'Menu': 'मेनू', 'MY STREAK': 'मेरी स्ट्रीक',
  "TODAY'S WORKOUT": 'आज का वर्कआउट', 'Login to see your streak': 'अपनी स्ट्रीक देखने के लिए लॉगिन करें',
  'Streak safe 🔥 Today\'s attendance is marked!': 'स्ट्रीक सुरक्षित है 🔥 आज की उपस्थिति लग गई है!',
  'Come today and save your streak!': 'आज आएँ और अपनी स्ट्रीक बचाएँ!',
  'Mark your attendance today and start a new streak 🔥': 'आज उपस्थिति लगाएँ और नई स्ट्रीक शुरू करें 🔥',
  'Total members': 'कुल सदस्य', 'Inside now': 'अभी अंदर', 'Entries today': 'आज की एंट्री',
  'Exits today': 'आज के एग्ज़िट', '✅ MARK ATTENDANCE': '✅ उपस्थिति लगाएँ',
  '✅ MARK IN': '✅ इन लगाएँ', '🚪 EXIT / MARK OUT': '🚪 बाहर / आउट लगाएँ',
  'Login first, then mark IN at the gym (within 50 m). EXIT can be marked from anywhere.':
    'पहले लॉगिन करें, फिर जिम में इन लगाएँ (50 मीटर के अंदर)। आउट कहीं से भी लगाया जा सकता है।',
  'Members only — join and login first, then mark IN at the gym (within 50 m).':
    'सिर्फ़ सदस्यों के लिए — पहले जुड़ें और लॉगिन करें, फिर जिम में इन लगाएँ (50 मीटर के अंदर)।',
  'TAP TO SKIP': 'छोड़ने के लिए टैप करें', 'TODAY': 'आज',
  'GOVERNMENT MEDICAL COLLEGE, BARMER': 'राजकीय चिकित्सा महाविद्यालय, बाड़मेर',
  'GYM CELL • Government Medical College, Barmer': 'GYM CELL • राजकीय चिकित्सा महाविद्यालय, बाड़मेर',
  'Contact Us': 'संपर्क करें', 'Developed and Maintained by': 'विकसित और संचालित',
  '🔒 Admin Login': '🔒 एडमिन लॉगिन',
  // Trainer
  'MY TRAINER': 'मेरा ट्रेनर', 'My Trainer': 'मेरा ट्रेनर', 'Open': 'खोलें', 'Live Trainer': 'लाइव ट्रेनर',
  "6-day plan • Sunday holiday • 3D exercise videos • Sets • Water • Progress":
    '6 दिन का प्लान • रविवार छुट्टी • 3D एक्सरसाइज़ वीडियो • सेट • पानी • प्रगति',
  "Your personal training corner. Follow today's plan, write your sets, and watch your own progress. Only you can see your record.":
    'आपका अपना ट्रेनिंग कोना। आज का प्लान देखें, अपने सेट लिखें,  अपनी प्रगति देखें। आपका रिकॉर्ड सिर्फ़ आप देख सकते हैं।',
  "Today's workout": 'आज का वर्कआउट', 'Muscle:': 'मांसपेशी:', 'How to do it:': 'कैसे करें:',
  'Save set': 'सेट सेव करें',
  'Water today': 'आज का पानी',
  'Aim for about 8 glasses a day. Tap + after every glass.':
    'रोज़ करीब 8 गिलास पानी पिएँ। हर गिलास के बाद + दबाएँ।',
  'Save': 'सेव करें',
  'My progress': 'मेरी प्रगति',
  'No sets written yet. Open an exercise above and save your first set.':
    'अभी कोई सेट नहीं लिखा है। ऊपर कोई एक्सरसाइज़ खोलकर अपना पहला सेट सेव करें।',
  'Login from the Profile tab to write your sets and see your progress.':
    'अपने सेट लिखने और प्रगति देखने के लिए प्रोफ़ाइल टैब से लॉगिन करें।',
  'Login from the Profile tab to write sets, count water and see your progress. The exercise guide above is open for everyone.':
    'सेट लिखने, पानी गिनने और प्रगति देखने के लिए प्रोफ़ाइल टैब से लॉगिन करें। ऊपर की एक्सरसाइज़ गाइड सबके लिए खुली है।',
  'Chest, shoulders, triceps': 'छाती, कंधे, ट्राइसेप्स',
  'Upper chest, shoulders': 'ऊपरी छाती, कंधे', 'Chest': 'छाती', 'Triceps': 'ट्राइसेप्स',
  'Back (lats), biceps': 'पीठ, बाइसेप्स', 'Back, biceps': 'पीठ, बाइसेप्स', 'Biceps': 'बाइसेप्स',
  'Legs, glutes': 'टाँगें, ग्लूट्स', 'Legs, glutes, balance': 'टाँगें, ग्लूट्स, संतुलन',
  'Front thigh (quads)': 'जाँघ का आगे का हिस्सा', 'Back thigh (hamstrings)': 'जाँघ का पीछे का हिस्सा',
  'Calves': 'पिंडली', 'Shoulders, triceps': 'कंधे, ट्राइसेप्स', 'Shoulders': 'कंधे',
  'Core, shoulders': 'पेट, कंधे', 'Abs': 'पेट की मांसपेशियाँ',
  'Back, glutes, legs': 'पीठ, ग्लूट्स, टाँगें', 'Heart, legs, stamina': 'दिल, टाँगें, स्टैमिना',
  'Recovery, flexibility': 'आराम, लचीलापन', 'Full body': 'पूरी बॉडी',
  // Profile / join / login
  '👤 Profile': '👤 प्रोफ़ाइल', 'Welcome to GYM CELL': 'GYM CELL में स्वागत है',
  'Already a member? Login below. New here? Send a join request below — after approval your profile, streak and attendance will show here.':
    'पहले से सदस्य हैं? नीचे लॉगिन करें। नए हैं? नीचे जुड़ने का अनुरोध भेजें — मंज़ूरी के बाद आपकी प्रोफ़ाइल, स्ट्रीक और उपस्थिति यहाँ दिखेगी।',
  'Join GYM CELL': 'GYM CELL से जुड़ें',
  'Fill this form to send a join request. The IC Gym Cell or the Principal will approve it. After approval you can mark attendance.':
    'जुड़ने का अनुरोध भेजने के लिए यह फ़ॉर्म भरें। IC Gym Cell या प्राचार्य इसे मंज़ूर करेंगे। मंज़ूरी के बाद आप उपस्थिति लगा सकेंगे।',
  'Full name': 'पूरा नाम', 'Batch': 'बैच', 'Shift': 'शिफ़्ट', 'Designation': 'पद',
  'Mobile number': 'मोबाइल नंबर', 'Create a 4-digit PIN': '4 अंकों का PIN बनाएँ',
  'Remember this PIN. After approval you will login with your mobile number and this PIN.':
    'यह PIN याद रखें। मंज़ूरी के बाद आप अपने मोबाइल नंबर और इस PIN से लॉगिन करेंगे।',
  'Send Join Request': 'जुड़ने का अनुरोध भेजें',
  'Join window is closed': 'जुड़ने की विंडो बंद है',
  'New join requests are not being accepted right now. Please wait until the IC Gym Cell opens the join window. Already a member? Login below.':
    'अभी नए जुड़ने के अनुरोध नहीं लिए जा रहे हैं। कृपया IC Gym Cell के जुड़ने की विंडो खोलने का इंतज़ार करें। पहले से सदस्य हैं? नीचे लॉगिन करें।',
  'Already a member? Login below. The join window is closed right now.':
    'पहले से सदस्य हैं? नीचे लॉगिन करें। जुड़ने की विंडो अभी बंद है।',
  'Join window is closed. New join requests are not being accepted right now.':
    'जुड़ने की विंडो बंद है। अभी नए जुड़ने के अनुरोध नहीं लिए जा रहे हैं।',
  'Join Window': 'जुड़ने की विंडो',
  'Join window is ON': 'जुड़ने की विंडो चालू है',
  'Join window is OFF': 'जुड़ने की विंडो बंद है',
  'New members can send a join request right now.': 'नए सदस्य अभी जुड़ने का अनुरोध भेज सकते हैं।',
  'Join window is closed — new members cannot send a join request. Login for existing members keeps working.':
    'जुड़ने की विंडो बंद है — नए सदस्य जुड़ने का अनुरोध नहीं भेज सकते। पुराने सदस्यों का लॉगिन चलता रहेगा।',
  'Turn ON Join Window': 'जुड़ने की विंडो चालू करें',
  'Turn OFF Join Window': 'जुड़ने की विंडो बंद करें', 'Already a member? Login': 'पहले से सदस्य हैं? लॉगिन करें',
  '4-digit PIN': '4 अंकों का PIN', 'Login': 'लॉगिन', 'Logout': 'लॉगआउट',
  '🔑 Forgot PIN? Contact Admin': '🔑 PIN भूल गए? एडमिन से संपर्क करें',
  'Morning': 'सुबह', 'Evening': 'शाम', 'Morning shift': 'सुबह की शिफ़्ट', 'Evening shift': 'शाम की शिफ़्ट',
  'No batch': 'कोई बैच नहीं', 'Joined': 'जुड़े', 'Streak': 'स्ट्रीक',
  '✏️ Update profile': '✏️ प्रोफ़ाइल बदलें', 'Update profile': 'प्रोफ़ाइल बदलें',
  'Change photo': 'फ़ोटो बदलें', 'Choose from Gallery': 'गैलरी से चुनें', 'Delete photo': 'फ़ोटो हटाएँ',
  'Add photo': 'फ़ोटो लगाएँ', 'Remove photo': 'फ़ोटो हटाएँ', 'Save photo': 'फ़ोटो सेव करें',
  'Crop profile photo': 'प्रोफ़ाइल फ़ोटो काटें', 'Zoom': 'ज़ूम', 'Cancel': 'रद्द करें',
  'Chat notifications': 'चैट नोटिफ़िकेशन', 'Turn on chat notifications': 'चैट नोटिफ़िकेशन चालू करें',
  'Turn off': 'बंद करें', '⏳ Profile update request pending': '⏳ प्रोफ़ाइल बदलाव का अनुरोध बाकी है',
  'Cancel request': 'अनुरोध रद्द करें',
  // Attendance / members / records
  'Mark Attendance (In / Out)': 'उपस्थिति लगाएँ (इन / आउट)',
  'Inside the gym now': 'अभी जिम के अंदर', "Today's history": 'आज का इतिहास',
  'You are IN': 'आप अंदर हैं', 'You are not IN yet': 'आप अभी अंदर नहीं हैं',
  'Nobody is inside right now.': 'अभी कोई अंदर नहीं है।',
  'Nobody is inside the gym right now.': 'अभी जिम में कोई नहीं है।',
  'No entries today yet.': 'आज अभी कोई एंट्री नहीं है।',
  'Members Only': 'सिर्फ़ सदस्यों के लिए', 'Join / Login': 'जुड़ें / लॉगिन',
  'Please join and login to mark attendance.': 'उपस्थिति लगाने के लिए जुड़ें और लॉगिन करें।',
  'Morning shift attendance is open from 5:00 AM to 10:00 AM.':
    'सुबह की शिफ़्ट की उपस्थिति सुबह 5:00 बजे से सुबह 10:00 बजे तक लगाई जा सकती है।',
  'Evening shift attendance is open from 4:00 PM to 10:00 PM.':
    'शाम की शिफ़्ट की उपस्थिति शाम 4:00 बजे से रात 10:00 बजे तक लगाई जा सकती है।',
  'Admin attendance can be marked at any time. Location must be within 50 m of the gym.':
    'एडमिन की उपस्थिति किसी भी समय लगाई जा सकती है। लोकेशन जिम के 50 मीटर के अंदर होनी चाहिए।',
  'IN works only within 50 m of the gym. EXIT can be marked from anywhere.':
    'इन सिर्फ़ जिम के 50 मीटर के अंदर लगेगा। आउट कहीं से भी लगाया जा सकता है।',
  'Please join and login to see the members list.': 'सदस्यों की सूची देखने के लिए जुड़ें और लॉगिन करें।',
  'Please join and login to see member records, leaderboard and streaks.':
    'सदस्य रिकॉर्ड, लीडरबोर्ड और स्ट्रीक देखने के लिए जुड़ें और लॉगिन करें।',
  'Please join and login to see the leaderboard and streak champions.':
    'लीडरबोर्ड और स्ट्रीक चैंपियन देखने के लिए जुड़ें और लॉगिन करें।',
  'Please join and login to see and post gym pics.': 'जिम की फ़ोटो देखने और लगाने के लिए जुड़ें और लॉगिन करें।',
  'Members only. Please join and login to chat.': 'सिर्फ़ सदस्यों के लिए। चैट के लिए जुड़ें और लॉगिन करें।',
  'All batches': 'सभी बैच', 'All shifts': 'सभी शिफ़्ट',
  'No members yet.': 'अभी कोई सदस्य नहीं है।', 'No members match this filter.': 'इस फ़िल्टर में कोई सदस्य नहीं है।',
  'Member Records': 'सदस्य रिकॉर्ड', '🔥 My Streak': '🔥 मेरी स्ट्रीक',
  '🔥 Streak Champions': '🔥 स्ट्रीक चैंपियन',
  'Longest current streak — come every day and keep the flame burning!':
    'सबसे लंबी चल रही स्ट्रीक — रोज़ आएँ और लौ जलाए रखें!',
  'Batch-wise summary and each member\'s gym history.': 'बैच के हिसाब से सार और हर सदस्य का जिम इतिहास।',
  'Batch-wise report': 'बैच के हिसाब से रिपोर्ट', 'Search member': 'सदस्य खोजें',
  'Total visit days': 'कुल आने के दिन', 'Day': 'दिन', 'Date': 'तारीख़', 'Name': 'नाम',
  'Best streak:': 'सबसे अच्छी स्ट्रीक:',
  'This week — ✓ means you came to the gym that day': 'इस हफ़्ते — ✓ मतलब उस दिन आप जिम आए थे',
  'Mark your attendance today and start a new streak 🔥': 'आज उपस्थिति लगाएँ और नई स्ट्रीक शुरू करें 🔥',
  'No streaks yet. Mark your attendance today and become the first Streak Champion! 🔥':
    'अभी कोई स्ट्रीक नहीं है। आज उपस्थिति लगाएँ और पहले स्ट्रीक चैंपियन बनें! 🔥',
  'Regular Members — This Month': 'नियमित सदस्य — इस महीने',
  'No visits yet this month. Be the first regular member!': 'इस महीने अभी कोई नहीं आया। पहले नियमित सदस्य बनें!',
  'My Certificate': 'मेरा प्रमाणपत्र', 'Check My Certificate': 'मेरा प्रमाणपत्र देखें',
  '⬇ Download My Certificate (PDF)': '⬇ मेरा प्रमाणपत्र डाउनलोड करें (PDF)',
  'Month': 'महीना',
  // Workout
  "💪 Today's Workout": '💪 आज का वर्कआउट',
  '🔥 Warm up first: 5 minutes of light walking/cycling + stretching, then start.':
    '🔥 पहले वार्म अप करें: 5 मिनट हल्की चाल/साइकिल + स्ट्रेचिंग, फिर शुरू करें।',
  "Tap a day above to see the full week plan. Today's workout opens automatically.":
    'पूरे हफ़्ते का प्लान देखने के लिए ऊपर दिन चुनें। आज का वर्कआउट अपने आप खुलता है।',
  'Monday': 'सोमवार', 'Tuesday': 'मंगलवार', 'Wednesday': 'बुधवार', 'Thursday': 'गुरुवार',
  'Friday': 'शुक्रवार', 'Saturday': 'शनिवार', 'Sunday': 'रविवार',
  'Chest + Triceps': 'छाती + ट्राइसेप्स', 'Back + Biceps': 'पीठ + बाइसेप्स', 'Legs': 'टाँगें',
  'Shoulders + Abs': 'कंधे + पेट', 'Arms + Chest (Light)': 'बाँहें + छाती (हल्का)',
  'Full Body + Cardio': 'पूरी बॉडी + कार्डियो', 'Rest / Recovery': 'आराम / रिकवरी',
  // Gallery / chat
  '📸 Gallery': '📸 गैलरी', 'Gym pics': 'जिम की फ़ोटो', 'Post your gym pic': 'अपनी जिम फ़ोटो लगाएँ',
  'Add a photo': 'फ़ोटो जोड़ें', '📷 Take Photo': '📷 फ़ोटो खींचें',
  '🖼️ Choose from Gallery': '🖼️ गैलरी से चुनें', 'Caption (optional)': 'कैप्शन (चाहें तो)',
  'Post Photo': 'फ़ोटो लगाएँ',
  'Only approved GYM CELL members can post a pic.': 'सिर्फ़ मंज़ूर GYM CELL सदस्य फ़ोटो लगा सकते हैं।',
  'Your pic appears in the Gallery right away — no approval needed. It is removed from the Gallery after 24 hours.':
    'आपकी फ़ोटो तुरंत गैलरी में दिखेगी — मंज़ूरी की ज़रूरत नहीं। 24 घंटे बाद गैलरी से हट जाएगी।',
  '⏳ Pics are removed from the Gallery after 24 hours. Your pic appears right away; after 24 hours it no longer shows in the Gallery. Copies in server backups may remain for a limited time, and other members could save or screenshot a pic while it is live — please post only what you are comfortable sharing.':
    '⏳ फ़ोटो 24 घंटे बाद गैलरी से हट जाती है। आपकी फ़ोटो तुरंत दिखेगी; 24 घंटे बाद गैलरी में नहीं दिखेगी। सर्वर बैकअप में कुछ समय तक कॉपी रह सकती है, और दूसरे सदस्य लाइव रहते हुए फ़ोटो सेव या स्क्रीनशॉट कर सकते हैं — सिर्फ़ वही लगाएँ जो साझा करने में आपको ठीक लगे।',
  'No pics yet. Be the first to post your gym pic! 📸': 'अभी कोई फ़ोटो नहीं है। अपनी जिम फ़ोटो सबसे पहले लगाएँ! 📸',
  '💬 Chat': '💬 चैट',
  'Pick a member and chat with them directly (1-to-1). Share workout ideas ❤️':
    'किसी सदस्य को चुनकर सीधे चैट करें (1-से-1)। वर्कआउट के विचार साझा करें ❤️',
  'Encrypted chat': 'एन्क्रिप्टेड चैट',
  'Messages and photos are encrypted on your phone — only you two can read them. If the other member has not opened the app yet, the first message is sealed to a temporary key held by the server until they claim it; that key is then deleted from the server. If you change your phone, old messages will not open on the new phone.':
    'संदेश और फ़ोटो आपके फ़ोन पर एन्क्रिप्ट होते हैं — सिर्फ़ आप दोनों पढ़ सकते हैं। अगर दूसरे सदस्य ने अभी ऐप नहीं खोला है, तो पहला संदेश सर्वर पर रखी अस्थायी कुंजी से बंद होता है, जब तक वे उसे ले न लें; फिर वह कुंजी सर्वर से हट जाती है। फ़ोन बदलने पर पुराने संदेश नए फ़ोन पर नहीं खुलेंगे।',
  'Encrypted chat — messages and photos are encrypted on your phone and only you two can read them. If the other member has not opened the app yet, the first message is sealed to a temporary key held by the server until they claim it; that key is then deleted from the server. If you change your phone, old messages will not open on the new phone.':
    'एन्क्रिप्टेड चैट — संदेश और फ़ोटो आपके फ़ोन पर एन्क्रिप्ट होते हैं और सिर्फ़ आप दोनों पढ़ सकते हैं। अगर दूसरे सदस्य ने अभी ऐप नहीं खोला है, तो पहला संदेश सर्वर पर रखी अस्थायी कुंजी से बंद होता है, जब तक वे उसे ले न लें; फिर वह कुंजी सर्वर से हट जाती है। फ़ोन बदलने पर पुराने संदेश नए फ़ोन पर नहीं खुलेंगे।',
  'New messages': 'नए संदेश', 'Request sent': 'अनुरोध भेजा गया',
  'Accept': 'स्वीकार करें', 'Block': 'ब्लॉक करें', 'Unblock': 'अनब्लॉक करें', 'Delete': 'हटाएँ',
  'Loading messages…': 'संदेश आ रहे हैं…', 'Loading…': 'आ रहा है…',
  'No messages yet. Say hello and share your workout idea ❤️':
    'अभी कोई संदेश नहीं है। नमस्ते कहें और अपना वर्कआउट विचार साझा करें ❤️',
  'Your chat is blocked. Please contact IC Gym Cell.': 'आपकी चैट बंद है। IC Gym Cell से संपर्क करें।',
  '✓ Sent': '✓ भेजा गया', '✓✓ Delivered': '✓✓ पहुँच गया', '✓✓ Seen': '✓✓ देखा गया',
  'Send photo': 'फ़ोटो भेजें',
  // Maintenance / equipment / notices / feedback
  'Complaint & Demand': 'शिकायत और माँग', 'Complaint': 'शिकायत', 'Demand': 'माँग',
  'Type': 'प्रकार', 'Your name': 'आपका नाम',
  'Machine / equipment / demand item': 'मशीन / उपकरण / माँग की चीज़',
  'Detail': 'विवरण', 'Mobile number (optional)': 'मोबाइल नंबर (चाहें तो)',
  'Photo (optional)': 'फ़ोटो (चाहें तो)', 'Send Complaint / Demand': 'शिकायत / माँग भेजें',
  'Maintenance list': 'रखरखाव सूची', 'Pending': 'बाकी है', 'Done': 'हो गया',
  'No maintenance entries yet.': 'अभी रखरखाव की कोई एंट्री नहीं है।',
  'Equipment List': 'उपकरण सूची', 'Quantity': 'मात्रा', 'Condition': 'हालत',
  'Good': 'ठीक है', 'Needs Repair': 'मरम्मत चाहिए', 'Out of Order': 'खराब है',
  'No equipment added yet.': 'अभी कोई उपकरण नहीं जोड़ा गया है।',
  'Important Notices': 'ज़रूरी सूचनाएँ', 'No notices yet.': 'अभी कोई सूचना नहीं है।',
  '📌 Pinned': '📌 ऊपर लगी है', 'Posted by': 'भेजा गया:',
  'How is your gym experience? Give stars and write your feedback — it goes straight to the IC Gym Cell.':
    'आपका जिम का अनुभव कैसा है? स्टार दें और अपनी प्रतिक्रिया लिखें — यह सीधे IC Gym Cell को जाएगी।',
  'Your rating': 'आपकी रेटिंग', 'Tap the stars': 'स्टार दबाएँ',
  'Your feedback': 'आपकी प्रतिक्रिया', 'Send Feedback': 'प्रतिक्रिया भेजें',
  'Report a Bug': 'बग रिपोर्ट करें',
  'Something not working in the app? Tell us what went wrong and add a screenshot if you can. It goes only to the Admin Panel.':
    'ऐप में कुछ काम नहीं कर रहा है? बताएँ क्या गड़बड़ हुई और हो सके तो स्क्रीनशॉट लगाएँ। यह सिर्फ़ एडमिन पैनल में जाएगा।',
  'Your name (optional)': 'आपका नाम (चाहें तो)',
  'What went wrong?': 'क्या गड़बड़ हुई?',
  'Example: Attendance button is not working. What did you tap, and what happened?':
    'जैसे: उपस्थिति बटन काम नहीं कर रहा है। आपने क्या दबाया और क्या हुआ?',
  '📷 Add screenshot': '📷 स्क्रीनशॉट लगाएँ',
  'Screenshot is optional, but it helps us fix the problem faster.':
    'स्क्रीनशॉट चाहें तो लगाएँ, इससे समस्या जल्दी ठीक करने में मदद मिलेगी।',
  'Send Bug Report': 'बग रिपोर्ट भेजें',
  'My bug reports': 'मेरी बग रिपोर्ट',
  'Screenshot sent': 'स्क्रीनशॉट भेजा गया',
  'Sent — waiting': 'भेज दी — इंतज़ार में',
  'Read by Admin': 'एडमिन ने पढ़ लिया',
  'Resolved': 'ठीक हो गया',
  'Change screenshot': 'स्क्रीनशॉट बदलें',
  'Remove screenshot': 'स्क्रीनशॉट हटाएँ',
  '📷 Screenshot added': '📷 स्क्रीनशॉट लग गया',
  'Compressing screenshot…': 'स्क्रीनशॉट छोटा कर रहे हैं…',
  'Please describe what went wrong.': 'कृपया बताएँ क्या गड़बड़ हुई।',
  '🐞 Thank you! Your bug report has been sent to the Admin Panel.':
    '🐞 धन्यवाद! आपकी बग रिपोर्ट एडमिन पैनल में भेज दी गई है।',
  'No bug reports yet. Members can report a bug from the Feedback tab.':
    'अभी कोई बग रिपोर्ट नहीं है। सदस्य प्रतिक्रिया टैब से बग रिपोर्ट भेज सकते हैं।',
  '✅ Mark resolved': '✅ ठीक हुआ मानें',
  'Reopen': 'फिर खोलें',
  '🗑️ Delete bug report': '🗑️ बग रिपोर्ट हटाएँ',
  'Screenshot': 'स्क्रीनशॉट',
  'WhatsApp Group': 'WhatsApp समूह', 'Join WhatsApp Group': 'WhatsApp समूह से जुड़ें',
  'WhatsApp group link coming soon.': 'WhatsApp समूह का लिंक जल्द आएगा।',
  'App QR Code': 'ऐप QR कोड', 'Print or share this QR. Scanning it opens this app.':
    'इस QR को छापें या साझा करें। स्कैन करने पर यह ऐप खुलेगा।',
  '↗ Share QR': '↗ QR साझा करें', '⬇ Download QR': '⬇ QR डाउनलोड करें',
  'Download App': 'ऐप डाउनलोड करें',
  'For Android phones. You may need to allow installation from your browser.':
    'Android फोन के लिए। ब्राउज़र से इंस्टॉल करने की अनुमति देनी पड़ सकती है।',
  // Admin
  '🔐 Admin Panel': '🔐 एडमिन पैनल', 'Admin Panel': 'एडमिन पैनल',
  'IC Gym Cell / Principal only': 'सिर्फ़ IC Gym Cell / प्राचार्य के लिए',
  'Biometrics': 'बायोमेट्रिक्स', 'Forgot PIN?': 'PIN भूल गए?',
  '🔑 Reset Admin PIN': '🔑 एडमिन PIN बदलें',
  '📧 Send code to my email': '📧 मेरे ईमेल पर कोड भेजें',
  'Email code (6 digits)': 'ईमेल कोड (6 अंक)', 'New Admin PIN (6 digits)': 'नया एडमिन PIN (6 अंक)',
  'Confirm new PIN': 'नया PIN फिर से लिखें', 'Set new Admin PIN': 'नया एडमिन PIN लगाएँ',
  '🔒 Lock': '🔒 बंद करें', '🔓 Admin Panel is open': '🔓 एडमिन पैनल खुला है',
  'It will lock automatically after 5 minutes of inactivity': '5 मिनट कुछ न करने पर अपने आप बंद हो जाएगा',
  '👋 Who is in the Admin Panel?': '👋 एडमिन पैनल में कौन है?',
  'Please choose your name. Every approval and action will show':
    'अपना नाम चुनें। हर मंज़ूरी और काम पर दिखेगा',
  'Notifications': 'नोटिफ़िकेशन', 'Mark all read': 'सभी पढ़ा हुआ करें',
  'No notifications yet. New updates will appear here.': 'अभी कोई नोटिफ़िकेशन नहीं है। नए अपडेट यहाँ दिखेंगे।',
  'Enable notifications': 'नोटिफ़िकेशन चालू करें', 'Send test': 'टेस्ट भेजें',
  'Attendance Records': 'उपस्थिति रिकॉर्ड', 'Download Record': 'रिकॉर्ड डाउनलोड करें',
  '⬇ Download PDF': '⬇ PDF डाउनलोड करें', '⬇ Download Excel (CSV)': '⬇ Excel डाउनलोड करें (CSV)',
  'Monthly Certificate': 'महीने का प्रमाणपत्र',
  '⬇ Download Certificate (PDF)': '⬇ प्रमाणपत्र डाउनलोड करें (PDF)',
  '⬇ Download Application (PDF)': '⬇ आवेदन डाउनलोड करें (PDF)',
  'Approve': 'मंज़ूर करें', 'Reject': 'अस्वीकार करें', 'Approve update': 'बदलाव मंज़ूर करें',
  'Approved by': 'मंज़ूर किया:', 'Edit': 'बदलें', 'Edit mobile': 'मोबाइल बदलें',
  'Reset PIN': 'PIN बदलें', 'Remove member': 'सदस्य हटाएँ', 'Add Member': 'सदस्य जोड़ें',
  'Add member directly': 'सीधे सदस्य जोड़ें', 'Member PIN (optional, 4 digits)': 'सदस्य PIN (चाहें तो, 4 अंक)',
  'Post a notice': 'सूचना लगाएँ', 'Post Notice': 'सूचना लगाएँ', 'Manage notices': 'सूचनाएँ संभालें',
  'Title': 'शीर्षक', 'Message': 'संदेश', 'Notice image (optional)': 'सूचना फ़ोटो (चाहें तो)',
  'Remove image': 'फ़ोटो हटाएँ', 'Remove PDF': 'PDF हटाएँ',
  '📌 Pin this notice on top': '📌 इस सूचना को सबसे ऊपर रखें',
  'Add Maintenance Entry': 'रखरखाव एंट्री जोड़ें', 'Add Equipment': 'उपकरण जोड़ें',
  'Equipment name': 'उपकरण का नाम', 'Note (optional)': 'नोट (चाहें तो)',
  'Cost (₹)': 'खर्च (₹)', 'Status': 'स्थिति', 'Details': 'विवरण',
  'Workout plan (Today\'s Workout)': 'वर्कआउट प्लान (आज का वर्कआउट)',
  'Workout title': 'वर्कआउट शीर्षक', 'Exercises (one per line)': 'एक्सरसाइज़ (एक लाइन में एक)',
  'Save Workout': 'वर्कआउट सेव करें', 'Reset to Default': 'पहले जैसा करें',
  'Change Admin PIN': 'एडमिन PIN बदलें', 'Old Admin PIN': 'पुराना एडमिन PIN',
  'Send code to my email': 'मेरे ईमेल पर कोड भेजें', 'Send test email': 'टेस्ट ईमेल भेजें',
  'Recent admin actions': 'हाल के एडमिन काम',
  'Who approved or changed what, with the time.': 'किसने क्या मंज़ूर किया या बदला, समय के साथ।',
  'Danger zone': 'ख़तरा क्षेत्र', '👁️ View': '👁️ देखें', 'View': 'देखें',
  'Close — back to Danger Zone': 'बंद करें — ख़तरा क्षेत्र पर वापस', 'Close': 'बंद करें',
  'Nothing is deleted from here.': 'यहाँ से कुछ नहीं हटता।',
  'Nothing here — this list is empty, so there is nothing to delete.':
    'यहाँ कुछ नहीं है — यह सूची खाली है, हटाने को कुछ नहीं है।',
  'No pending requests.': 'कोई बाकी अनुरोध नहीं है।',
  'No pending profile update requests.': 'प्रोफ़ाइल बदलाव का कोई बाकी अनुरोध नहीं है।',
  'No complaints or demands yet.': 'अभी कोई शिकायत या माँग नहीं है।',
  'No feedback yet. Members can send feedback from the Feedback tab.':
    'अभी कोई प्रतिक्रिया नहीं है। सदस्य प्रतिक्रिया टैब से भेज सकते हैं।',
  '🗑️ Delete': '🗑️ हटाएँ', '🗑️ Delete feedback': '🗑️ प्रतिक्रिया हटाएँ',
  'Mark as read': 'पढ़ा हुआ मानें', 'Read': 'पढ़ा हुआ', 'New': 'नया',
  'My feedback & replies': 'मेरी प्रतिक्रिया और जवाब', 'No reply yet.': 'अभी जवाब नहीं आया।',
  'New reply': 'नया जवाब', 'Your reply': 'आपका जवाब', '↩ Reply': '↩ जवाब भेजें',
  'Sent without login — a reply cannot be sent to this person.': 'बिना लॉगिन भेजी गई है — इस व्यक्ति को जवाब नहीं भेजा जा सकता।',
  'Unblock chat': 'चैट खोलें', 'Chat blocked': 'चैट बंद है',
  'No chat warnings or blocks.': 'चैट की कोई चेतावनी या बंदिश नहीं है।',
  'WhatsApp group link': 'WhatsApp समूह लिंक', 'Save WhatsApp Link': 'WhatsApp लिंक सेव करें',
  'Link': 'लिंक', 'Device name': 'डिवाइस का नाम', 'Remove this device': 'यह डिवाइस हटाएँ',
  '● Active': '● चालू है', '● Not set up yet': '● अभी सेट नहीं है',
  'No device set up yet.': 'अभी कोई डिवाइस सेट नहीं है।',
  '✅ Email code is set up — the code will come to your email.':
    '✅ ईमेल कोड सेट है — कोड आपके ईमेल पर आएगा।',
  'Checking this device…': 'यह डिवाइस जाँच रहे हैं…',
  'Compressing image…': 'फ़ोटो छोटी कर रहे हैं…', 'Compressing photo…': 'फ़ोटो छोटी कर रहे हैं…',
  'Select shift': 'शिफ़्ट चुनें', 'Mobile': 'मोबाइल',
  'No attendance records for this date.': 'इस तारीख़ का कोई उपस्थिति रिकॉर्ड नहीं है।',
  'No member record found.': 'सदस्य रिकॉर्ड नहीं मिला।',
  'No notices.': 'कोई सूचना नहीं है।', 'No photos in gallery.': 'गैलरी में कोई फ़ोटो नहीं है।',
  'No equipment added.': 'कोई उपकरण नहीं जोड़ा गया है।',
  'No maintenance entries.': 'रखरखाव की कोई एंट्री नहीं है।',
  'Equipment list': 'उपकरण सूची', 'Maintenance record': 'रखरखाव रिकॉर्ड',
  'Batch-wise report': 'बैच के हिसाब से रिपोर्ट',
  'Total:': 'कुल:', 'Joined': 'जुड़े',
  // Placeholders / labels
  'e.g. 2024': 'जैसे 2024', 'e.g. MBBS / Faculty / Staff': 'जैसे MBBS / फ़ैकल्टी / स्टाफ़',
  '10-digit mobile number': '10 अंकों का मोबाइल नंबर',
  'e.g. Leg day done 💪': 'जैसे लेग डे हो गया 💪',
  'e.g. Treadmill': 'जैसे ट्रेडमिल',
  'What is wrong, or what do you need?': 'क्या खराब है, या आपको क्या चाहिए?',
  'Type a name…': 'नाम लिखें…', 'Search member name': 'सदस्य का नाम खोजें',
  'What do you like? What should improve?': 'आपको क्या अच्छा लगता है? क्या बेहतर होना चाहिए?',
  '6-digit code': '6 अंकों का कोड', 'New 6-digit PIN': 'नया 6 अंकों का PIN',
  'Type the new PIN again': 'नया PIN फिर से लिखें',
  'Weight (kg)': 'वज़न (किलो)', 'Reps': 'रेप्स', 'Height (cm)': 'ऊँचाई (सेमी)',
  'Message...': 'संदेश...', '🔍 Search member name…': '🔍 सदस्य का नाम खोजें…',
};

const HI_PATTERNS = [
  [/^Members \((\d+)\)$/, 'सदस्य ($1)'],
  [/^Showing (\d+) of (\d+) members$/, '$2 में से $1 सदस्य दिख रहे हैं'],
  [/^Batch (\d+)$/, 'बैच $1'],
  [/^(\d+) days?$/, '$1 दिन'], [/^(\d+) entr(?:y|ies)$/, '$1 एंट्री'],
  [/^(\d+) sets? done today$/, 'आज $1 सेट हो गए'],
  [/^Last time: ([\d.]+) kg × (\d+) reps \((.*)\)$/, 'पिछली बार: $1 किलो × $2 रेप्स ($3)'],
  [/^(\d+) glasses? today$/, 'आज $1 गिलास'],
  [/^In at (.*)$/, 'इन समय: $1'], [/^In: (.*)$/, 'इन: $1'],
  [/^Posted by (.*) • (.*)$/, 'भेजा गया: $1 • $2'],
  [/^Approved by (.*)$/, 'मंज़ूर किया: $1'],
  [/^(\d+) new$/, '$1 नए'], [/^(\d+) pending$/, '$1 बाकी'],
  [/^(\d+) inside now$/, 'अभी $1 अंदर'],
];

const HI_TRAINER = Object.create(null);
const HI_TRAINER_PATTERNS = [];
function hiTranslate(text, trainerOnly = false) {
  const t = text.trim();
  if (!t) return text;
  if (trainerOnly && HI_TRAINER[t]) return text.replace(t, HI_TRAINER[t]);
  if (trainerOnly) for (const [re, rep] of HI_TRAINER_PATTERNS)
    if (re.test(t)) return text.replace(t, t.replace(re, rep));
  if (HI[t]) return text.replace(t, HI[t]);
  for (const [re, rep] of HI_PATTERNS)
    if (re.test(t)) return text.replace(t, t.replace(re, rep));
  return text;
}
function langSkip(node) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  if (!el) return true;
  if (el.closest('.chat-msg, .chat-row-main, #noticeList .card, #dashNotice .card, #langMenu, script, style')) return true;
  return false;
}
const langOriginalText=new WeakMap(),langOriginalAttrs=new WeakMap();
function restoreEnglishTree(root){if(!root)return;const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);for(const n of nodes){if(langOriginalText.has(n))n.nodeValue=langOriginalText.get(n)}root.querySelectorAll&&root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el=>{const saved=langOriginalAttrs.get(el);if(saved)for(const [attr,v] of Object.entries(saved))el.setAttribute(attr,v)})}
function translateTree(root) {
  if (gymLang !== 'hi' || !root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    if (langSkip(n)) continue;
    const out = hiTranslate(n.nodeValue, !!n.parentElement?.closest('#trainer'));
    if (out !== n.nodeValue) { if(!langOriginalText.has(n))langOriginalText.set(n,n.nodeValue); n.nodeValue = out; }
  }
  root.querySelectorAll && root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el => {
    if (langSkip(el)) return;
    for (const attr of ['placeholder', 'title', 'aria-label']) {
      const v = el.getAttribute(attr);
      if (v) { const out = hiTranslate(v, !!el.closest('#trainer')); if (out !== v) { const saved=langOriginalAttrs.get(el)||{}; if(!(attr in saved))saved[attr]=v; langOriginalAttrs.set(el,saved); el.setAttribute(attr, out); } }
    }
  });
}
function setGymLang(lang) {
  gymLang = lang === 'hi' ? 'hi' : 'en';
  try { localStorage.setItem('gymcell-lang', gymLang); } catch (e) {}
  document.documentElement.lang = gymLang;
  const btn = document.getElementById('langBtn');
  if (btn) btn.querySelector('.lang-code').textContent = gymLang === 'hi' ? 'हिं' : 'EN';
  closeLangMenu();
  // Instant switch, no reload/splash (Dilip browser test).
  if (window.render) render();
  if (gymLang === 'hi') translateTree(document.body);
  else restoreEnglishTree(document.body);
}
function toggleLangMenu() {
  const m = document.getElementById('langMenu');
  if (!m) return;
  m.hidden = !m.hidden;
  m.querySelectorAll('button').forEach(b =>
    b.classList.toggle('on', b.dataset.lang === gymLang));
}
function closeLangMenu() {
  const m = document.getElementById('langMenu');
  if (m) m.hidden = true;
}
document.addEventListener('click', e => {
  const wrap = document.getElementById('langWrap');
  if (wrap && !wrap.contains(e.target)) closeLangMenu();
});
// Naya content (render/refresh/toast) aate hi Hindi lag jaye.
let langQueue=[],langScheduled=false;
const langObserver = new MutationObserver(muts => {
  if (gymLang !== 'hi') return;
  langQueue.push(...muts);
  if(langScheduled)return;langScheduled=true;
  requestAnimationFrame(()=>{langScheduled=false;const queued=langQueue;langQueue=[];
  for (const m of queued) {
    if (m.type === 'childList')
      m.addedNodes.forEach(n => { if (n.nodeType === 1) translateTree(n); });
    else if (m.type === 'characterData' && !langSkip(m.target)) {
      const out = hiTranslate(m.target.nodeValue, !!m.target.parentElement?.closest('#trainer'));
      if (out !== m.target.nodeValue) m.target.nodeValue = out;
    }
  }});
});
document.addEventListener('DOMContentLoaded', () => {
  document.documentElement.lang = gymLang;
  const btn = document.getElementById('langBtn');
  if (btn) btn.querySelector('.lang-code').textContent = gymLang === 'hi' ? 'हिं' : 'EN';
  if (gymLang === 'hi') { if (window.render) render(); translateTree(document.body); }
  langObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
});

// Toast message bhi Hindi mein (aam wale).
Object.assign(HI, {
  'Set saved. Rest well, then next set.': 'सेट सेव हो गया। आराम करें, फिर अगला सेट।',
  'Enter the weight in kg (0 for bodyweight).': 'वज़न किलो में लिखें (बॉडीवेट के लिए 0)।',
  'Enter how many reps you did.': 'बताएँ कितने रेप्स किए।',
  'Members only. Please join and login first.': 'सिर्फ़ सदस्यों के लिए। पहले जुड़ें और लॉगिन करें।',
  'Something went wrong. Please try again.': 'कुछ गड़बड़ हुई। फिर से कोशिश करें।',
  '✅ Photo posted — live in the Gallery! It will be removed from the Gallery after 24 hours.':
    '✅ फ़ोटो लग गई — गैलरी में लाइव है! 24 घंटे बाद गैलरी से हट जाएगी।',
  '✅ App link copied. Paste it anywhere to share.': '✅ ऐप लिंक कॉपी हो गया। कहीं भी चिपकाकर साझा करें।',
  '✅ Poster downloading — full HD, A4 print ready.': '✅ पोस्टर डाउनलोड हो रहा है — पूरा HD, A4 प्रिंट के लिए तैयार।',
});
if (typeof toastMsg === 'function') {
  const _toastMsg = toastMsg;
  toastMsg = function (t, ok = true) { _toastMsg(gymLang === 'hi' ? hiTranslate(String(t)) : t, ok); };
}
Object.assign(HI, {
  'Wednesday • Today\'s workout': 'बुधवार • आज का वर्कआउट',
  'Monday • Today\'s workout': 'सोमवार • आज का वर्कआउट',
  'Tuesday • Today\'s workout': 'मंगलवार • आज का वर्कआउट',
  'Thursday • Today\'s workout': 'गुरुवार • आज का वर्कआउट',
  'Friday • Today\'s workout': 'शुक्रवार • आज का वर्कआउट',
  'Saturday • Today\'s workout': 'शनिवार • आज का वर्कआउट',
  'Sunday • Today\'s workout': 'रविवार • आज का वर्कआउट',
});
HI_PATTERNS.push(
  [/^Legs, glutes • (.*)$/, 'टाँगें, ग्लूट्स • $1'],
  [/^Calves • (.*)$/, 'पिंडली • $1'],
  [/^Chest, shoulders, triceps • (.*)$/, 'छाती, कंधे, ट्राइसेप्स • $1'],
  [/^Back \(lats\), biceps • (.*)$/, 'पीठ, बाइसेप्स • $1'],
  [/^Shoulders, triceps • (.*)$/, 'कंधे, ट्राइसेप्स • $1'],
  [/^Core, shoulders • (.*)$/, 'पेट, कंधे • $1'],
  [/^(.*) • Today$/, '$1 • आज'],
);

// MY TRAINER level tasks + animated guide (2026-12-30)
Object.assign(HI, {
  'Beginner': 'शुरुआती', 'Intermediate': 'बीच का स्तर', 'Expert': 'एक्सपर्ट',
  'Done': 'हो गया', 'Undo': 'वापस लें', 'Start workout': 'वर्कआउट शुरू करें',
  'Animated guide': 'एनिमेटेड गाइड', 'Play': 'चलाएँ', 'Pause': 'रोकें',
  'Login from the Profile tab to mark tasks Done with timing.':
    'समय के साथ टास्क पूरा करने के लिए प्रोफ़ाइल टैब से लॉगिन करें।',
  'Workout started. All the best!': 'वर्कआउट शुरू हो गया। शुभकामनाएँ!',
  'Workout complete. Well done!': 'वर्कआउट पूरा। बहुत बढ़िया!',
  'Task done. Keep going!': 'टास्क हो गया। लगे रहिए!',
  'Full Body A': 'पूरी बॉडी A', 'Full Body B': 'पूरी बॉडी B', 'Full Body C': 'पूरी बॉडी C',
  'Walk + Core': 'वॉक + कोर', 'Light Recovery': 'हल्का आराम',
  'Cardio + Legs': 'कार्डियो + टाँगें', 'Rest / Recovery': 'आराम',
  'Chest + Triceps': 'छाती + ट्राइसेप्स', 'Back + Biceps': 'पीठ + बाइसेप्स',
  'Legs': 'टाँगें', 'Shoulders + Abs': 'कंधे + पेट',
  'Arms + Chest Light': 'बाँहें + हल्की छाती', 'Full Body + Cardio': 'पूरी बॉडी + कार्डियो',
  'Chest + Triceps Heavy': 'छाती + ट्राइसेप्स भारी', 'Back + Biceps Heavy': 'पीठ + बाइसेप्स भारी',
  'Legs Heavy': 'टाँगें भारी', 'Arms + Chest': 'बाँहें + छाती',
  'Full Body Power': 'पूरी बॉडी पावर',
});
HI_PATTERNS.push(
  [/^(\d+)\/(\d+) tasks done$/, '$1/$2 टास्क पूरे'],
  [/^✓ Done at (.+)$/, '✓ पूरा हुआ $1 पर'],
  [/^Started at (.+) — tap Done as you finish each task\.$/, '$1 पर शुरू हुआ — हर टास्क पूरा होने पर Done दबाएँ।'],
  [/^Workout complete at (.+) • Total time (.+)$/, 'वर्कआउट $1 पर पूरा • कुल समय $2'],
  [/^Workout complete at (.+)$/, 'वर्कआउट $1 पर पूरा'],
  [/^(.+) • Today's tasks$/, '$1 • आज के टास्क'],
);
Object.assign(HI, { 'Turn on': 'चालू करें', 'Turn on from the Home Screen app': 'होम स्क्रीन ऐप से चालू होगा',
  'Not available in this browser': 'इस ब्राउज़र में उपलब्ध नहीं है', 'Turned off in phone settings': 'फ़ोन सेटिंग में बंद है' });

// Join Window ON/OFF (Dilip, 2026-12-30)
Object.assign(HI, {
  '✅ Join window is ON — new members can send a join request.':
    '✅ जुड़ने की विंडो चालू है — नए सदस्य जुड़ने का अनुरोध भेज सकते हैं।',
  'Join window is OFF — join window is closed for new members.':
    'जुड़ने की विंडो बंद है — नए सदस्यों के लिए जुड़ने की विंडो बंद है।',
  'Join window opened': 'जुड़ने की विंडो खोली',
  'Join window closed': 'जुड़ने की विंडो बंद की',
});
HI_PATTERNS.push(
  [/^Changed by (.*)$/, 'बदला: $1'],
);

// Monthly Championship Points / certificates (Dilip, 2026-12-31)
Object.assign(HI, {
  'Monthly Championship Points': 'मासिक चैंपियनशिप पॉइंट्स',
  'Points Rules': 'पॉइंट्स के नियम',
  'Regular Member Appreciation': 'नियमित सदस्य प्रशंसा',
  'Choose a month — Monthly Championship Points decide the ranking. Ranks 1–3 receive place certificates and ranks 4–10 receive Regular Member Appreciation certificates; everyone tied at rank 3 or rank 10 is included.':
    'महीना चुनें — मासिक चैंपियनशिप पॉइंट्स से रैंक तय होगी। रैंक 1–3 को स्थान प्रमाणपत्र और रैंक 4–10 को नियमित सदस्य प्रशंसा प्रमाणपत्र मिलेगा; रैंक 3 या 10 पर बराबरी वाले सभी सदस्य शामिल होंगे।',
  'Certificates are for ranks 1 to 10 in the Monthly Championship.':
    'प्रमाणपत्र मासिक चैंपियनशिप की रैंक 1 से 10 के लिए हैं।',
});
HI_PATTERNS.push(
  [/^(\d+) points$/, '$1 पॉइंट्स'],
  [/^Regular Member Appreciation Certificate — (.+) \(Rank (\d+)\)\.$/, 'नियमित सदस्य प्रशंसा प्रमाणपत्र — $1 (रैंक $2)।'],
  [/^Achieved: attended on (\d+) days?, (\d+) entr(?:y|ies), longest streak (\d+) days?, (\d+) Championship Points \(Attendance (\d+) \+ Streak bonus (\d+) \+ Consistency bonus (\d+)\)\.$/,
   'उपलब्धि: $1 दिन उपस्थिति, $2 एंट्री, सबसे लंबी स्ट्रीक $3 दिन, $4 चैंपियनशिप पॉइंट्स (उपस्थिति $5 + स्ट्रीक बोनस $6 + नियमितता बोनस $7)।'],
);

// My Trainer 3D refresh. Native video controls remain in the device language.
Object.assign(HI_TRAINER, {
  'Train with confidence': 'आत्मविश्वास के साथ ट्रेनिंग करें',
  'Weekly training · 3D exercise guides': 'साप्ताहिक ट्रेनिंग · 3D एक्सरसाइज़ गाइड',
  '6-day training · Sunday holiday · 3D exercise guides': '6 दिन ट्रेनिंग · रविवार छुट्टी · 3D एक्सरसाइज़ गाइड',
  'Holiday / Rest': 'छुट्टी / आराम', 'Holiday': 'छुट्टी', 'No workout tasks': 'कोई वर्कआउट टास्क नहीं',
  'Sunday is a holiday. Rest and recover — no workout tasks today.': 'रविवार को छुट्टी है। आराम करें — आज कोई वर्कआउट टास्क नहीं है।',
  'Mon':'सोम','Tue':'मंगल','Wed':'बुध','Thu':'गुरु','Fri':'शुक्र','Sat':'शनि','Sun':'रवि',
  'Preview':'झलक','3D exercise guide':'3D एक्सरसाइज़ गाइड',
  'Illustrated guide':'चित्रात्मक गाइड','Speed':'गति','↻ Replay':'↻ फिर चलाएँ',
  'Retry video':'वीडियो फिर खोलें',
  'Video unavailable. Follow the instructions below or try again.':'वीडियो उपलब्ध नहीं है। नीचे के निर्देश देखें या फिर कोशिश करें।',
  'Preview only. Workout logging is available on the current day.':'यह केवल झलक है। वर्कआउट का रिकॉर्ड वर्तमान दिन में दर्ज करें।',
  'Red areas indicate the approximate working region.':'लाल भाग उस सामान्य हिस्से को दिखाते हैं जिस पर व्यायाम का प्रभाव पड़ता है।',
  'Practice slowly with light resistance. Stop if you feel sharp pain; ask the gym trainer to check your form.':'हल्के भार के साथ धीरे अभ्यास करें। तेज दर्द होने पर रुकें और जिम ट्रेनर से अपनी मुद्रा की जाँच कराएँ।',
  'Adjust the seat so the handles are at mid-chest height. Keep your back supported. Press forward smoothly, then return without letting the weight slam.':'सीट ऐसी रखें कि हैंडल छाती के मध्य की ऊँचाई पर हों। पीठ को सहारा दें। हैंडल धीरे आगे धकेलें और नियंत्रित तरीके से वापस लाएँ।',
  'Sit tall with feet supported. Pull the handle towards your lower ribs without leaning back, then straighten your arms slowly.':'पैरों को सहारा देकर सीधे बैठें। पीछे झुके बिना हैंडल निचली पसलियों की ओर खींचें, फिर बाहें धीरे सीधी करें।',
  'Set the saddle so your knee stays slightly bent at the bottom of the pedal stroke. Pedal at an easy, steady pace.':'सीट की ऊँचाई ऐसी रखें कि पैडल नीचे होने पर घुटना थोड़ा मुड़ा रहे। सहज और स्थिर गति से पैडल चलाएँ।',
});
HI_TRAINER_PATTERNS.push([/^(\d+) exercises$/, '$1 एक्सरसाइज़']);
Object.assign(HI_TRAINER, {
  'Hands under your shoulders, body in one straight line. Bend the elbows to lower your chest towards the floor, then push the floor away. Keep your stomach tight and do not let your hips drop.':'हाथ कंधों के नीचे रखें और शरीर सीधा रखें। कोहनियाँ मोड़कर छाती फर्श की ओर लाएँ, फिर ऊपर उठें। पेट कसा रखें और कमर नीचे न गिरने दें।',
  'Sit tall, hold the bar wide. Pull it down to your upper chest while squeezing your shoulder blades together, then let it rise slowly.':'सीधे बैठकर बार को चौड़ी पकड़ से थामें। कंधे की हड्डियों को पास लाते हुए बार ऊपरी छाती की ओर खींचें, फिर धीरे ऊपर जाने दें।',
  'Elbows stay beside your body. Curl the weight up without swinging your back, then lower it slowly all the way down.':'कोहनियाँ शरीर के पास रखें। पीठ को झटकाए बिना भार ऊपर उठाएँ, फिर धीरे नीचे लाएँ।',
  'Feet shoulder-width apart. Sit your hips back and down like sitting on a chair, knees following your toes, then stand up pushing through your heels.':'पैर कंधों की चौड़ाई पर रखें। कुर्सी पर बैठने जैसे कूल्हे पीछे और नीचे ले जाएँ। घुटनों की दिशा पंजों की ओर रखें, फिर पैरों के सहारे खड़े हों।',
  'Feet flat on the plate. Lower the plate until your knees bend comfortably, then push it away without locking your knees.':'पैर प्लेट पर सपाट रखें। घुटने आराम से मुड़ने तक प्लेट नीचे लाएँ, फिर घुटनों को पूरी तरह लॉक किए बिना प्लेट धकेलें।',
  'Sit with the pad on your lower legs. Straighten your knees slowly, pause at the top, then lower with control.':'बैठकर पैड निचले पैरों पर रखें। घुटने धीरे सीधे करें, थोड़ा रुकें और नियंत्रित तरीके से नीचे लाएँ।',
  'Curl your heels towards your hips slowly, squeeze at the top, then return the weight with control.':'एड़ियों को धीरे कूल्हों की ओर मोड़ें और नियंत्रित तरीके से वापस लाएँ।',
  'Stand tall and rise up on your toes as high as you can, pause, then lower your heels slowly below the starting point.':'सीधे खड़े होकर पंजों पर आराम से उठें, थोड़ा रुकें और एड़ियाँ धीरे शुरुआती स्थिति तक लाएँ।',
  'Press the weights overhead until your arms are almost straight. Lower them to ear level slowly. Keep your stomach tight, do not arch your back.':'भार सिर के ऊपर उठाएँ, बाहें लगभग सीधी रखें। धीरे कानों की ऊँचाई तक वापस लाएँ। पेट कसा रखें और पीठ को ज्यादा न मोड़ें।',
  'Forearms on the floor, body in one straight line from head to heels. Breathe normally and stop when your hips start to drop.':'अग्रबाहें फर्श पर रखें। सिर से एड़ी तक शरीर सीधा और स्थिर रखें। सामान्य साँस लें और कमर गिरने लगे तो रुकें।',
  'Lie on your back, knees bent. Curl your shoulders off the floor using your stomach, not your neck, then lower slowly.':'पीठ के बल लेटें और घुटने मोड़ें। गर्दन खींचे बिना पेट की मदद से कंधे फर्श से थोड़ा उठाएँ और धीरे नीचे लाएँ।',
  'Keep a pace where you can still speak in short sentences. Stand tall, swing your arms naturally, and slow down for the last minute.':'ऐसी आरामदायक गति रखें जिसमें छोटे वाक्य बोल सकें। सीधे खड़े रहें, हाथ प्राकृतिक ढंग से हिलाएँ और अंतिम मिनट में गति कम करें।',
  'Move gently until you feel a mild stretch, never pain. Hold each position and breathe slowly through your nose.':'हल्का खिंचाव महसूस होने तक धीरे बढ़ें, दर्द नहीं होना चाहिए। स्थिति रोककर नाक से धीरे साँस लें।',
  'Breathe normally; exhale during the effort and inhale on the return.':'सामान्य साँस लेते रहें; जोर लगाते समय साँस छोड़ें और वापस आते समय साँस लें।',
});

Object.assign(HI, {
  '☕ Buy Me a Coffee': '☕ कॉफ़ी पिलाएँ',
  'Scan QR to pay': 'भुगतान के लिए QR स्कैन करें',
  'Close': 'बंद करें',
  'Save QR': 'QR सेव करें',
  'Scan this QR from PhonePe, Paytm or any UPI app on another phone. On this phone, save the QR and scan it from your payment app gallery, or copy the UPI ID and pay inside the app.':
    'दूसरे फ़ोन से PhonePe, Paytm या किसी UPI ऐप से यह QR स्कैन करें। इसी फ़ोन पर QR सेव करके भुगतान ऐप की गैलरी से स्कैन करें, या UPI ID कॉपी करके ऐप के अंदर भुगतान करें।',
  '✅ QR saved. Open your payment app and scan it from the gallery.': '✅ QR सेव हो गया। अपना भुगतान ऐप खोलकर गैलरी से स्कैन करें।',
  'Long-press the QR to save it, then scan it from your payment app gallery.': 'QR को देर तक दबाकर सेव करें, फिर भुगतान ऐप की गैलरी से स्कैन करें।',
  'Voluntary support for the GYM CELL project. Gym and attendance are free, and donating gives no extra benefit.':
    'GYM CELL प्रोजेक्ट के लिए स्वैच्छिक सहयोग। जिम और उपस्थिति मुफ़्त हैं, और दान देने से कोई अतिरिक्त लाभ नहीं मिलेगा।',
  'Show QR': 'QR दिखाएँ',
  'Hide QR': 'QR छिपाएँ',
  'Tap QR to enlarge': 'बड़ा देखने के लिए QR पर टैप करें',
  'Copy UPI ID': 'UPI ID कॉपी करें',
  '✅ UPI ID copied: paytm.s27wx4z@pty': '✅ UPI ID कॉपी हो गई: paytm.s27wx4z@pty',
  'Copy this UPI ID: paytm.s27wx4z@pty': 'यह UPI ID कॉपी करें: paytm.s27wx4z@pty'
});


// 3D Exercise Library (2027-01-01). Exercise names stay in English.
Object.assign(HI, {
  'NEW':'नया', '3D Exercise Library':'3D एक्सरसाइज़ लाइब्रेरी',
  '684 exercises • Male / Female • Learn correct form':'684 एक्सरसाइज़ • पुरुष / महिला • सही फ़ॉर्म सीखें',
  'Open 3D Library':'3D लाइब्रेरी खोलें',
  'The 3D player loads only when you open it, so My Trainer stays fast.':'3D प्लेयर तभी लोड होगा जब आप इसे खोलेंगे, ताकि मेरा ट्रेनर तेज़ रहे।',
  'All':'सभी', 'Back':'पीठ', 'Arms':'बाँहें', '♂ Male':'♂ पुरुष', '♀ Female':'♀ महिला',
  'Drag to rotate':'घुमाने के लिए खींचें', 'Loading 3D library…':'3D लाइब्रेरी लोड हो रही है…',
  '✓ Correct form':'✓ सही फ़ॉर्म', '✕ Common mistake':'✕ आम गलती',
  'No exercise found. Try another name or muscle.':'कोई एक्सरसाइज़ नहीं मिली। दूसरा नाम या मांसपेशी आज़माएँ।',
  'Start light and stop if you feel sharp pain. Muscle colours are a guide, not a measurement.':'हल्के भार से शुरू करें और तेज दर्द हो तो रुकें। मांसपेशियों के रंग सिर्फ़ मार्गदर्शन हैं, माप नहीं।',
  '3D library licenses':'3D लाइब्रेरी लाइसेंस', 'Try again':'फिर कोशिश करें',
  '3D library could not be loaded. Check your internet and try again.':'3D लाइब्रेरी लोड नहीं हो सकी। इंटरनेट जाँचकर फिर कोशिश करें।',
  'This exercise could not be loaded. Check your internet and try again.':'यह एक्सरसाइज़ लोड नहीं हो सकी। इंटरनेट जाँचकर फिर कोशिश करें।',
  'No common-mistake view is available for this exercise.':'इस एक्सरसाइज़ के लिए आम गलती वाला दृश्य उपलब्ध नहीं है।'
});
HI_PATTERNS.push(
  [/^(\d+) exercises$/, '$1 एक्सरसाइज़'],
  [/^Show more exercises \((\d+) left\)$/, 'और एक्सरसाइज़ दिखाएँ ($1 बाकी)'],
  [/^Loading (.+)…$/, '$1 लोड हो रहा है…']
);
