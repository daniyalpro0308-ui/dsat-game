/* DSAT CITY: street talk in Hindi. People speak on their own (speech bubble + browser voice), the hero answers back,
   and they react to horns, near misses, bumps, guns, rain, police and jail. Every line is original.
   A line is [Roman text for the bubble, Devanagari text for the voice]. */
window.DSAT_BOL = { install(ctx) {
  'use strict';
  const L = {
    general: [['Bhai, bijli ka bill dekha? Lagta hai poora mohalla mere meter par chal raha hai!', 'भाई, बिजली का बिल देखा? लगता है पूरा मोहल्ला मेरे मीटर पर चल रहा है!'], ['Aaj se diet shuru. Bas ye aakhri samosa.', 'आज से डाइट शुरू। बस ये आख़िरी समोसा।'], ['Kal se gym pakka. Ye baat main teen saal se bol raha hoon.', 'कल से जिम पक्का। ये बात मैं तीन साल से बोल रहा हूँ।'], ['Is shehar mein parking dhoondna, matlab khazana dhoondna.', 'इस शहर में पार्किंग ढूँढना, मतलब ख़ज़ाना ढूँढना।'], ['Phone ki battery do percent, aur meri bhi.', 'फ़ोन की बैटरी दो परसेंट, और मेरी भी।'], ['Oye hero! Style to dekho, jaise shehar kharid liya ho.', 'ओए हीरो! स्टाइल तो देखो, जैसे शहर ख़रीद लिया हो।'], ['Ammi ne dhaniya mangwaya tha, main pudina le aaya. Ab ghar kaise jaun?', 'अम्मी ने धनिया मँगवाया था, मैं पुदीना ले आया। अब घर कैसे जाऊँ?'], ['Boss ne chhutti nahi di, to maine boss ko hi chhutti de di.', 'बॉस ने छुट्टी नहीं दी, तो मैंने बॉस को ही छुट्टी दे दी।'], ['Paanch minute mein aa raha hoon. Bas abhi bistar se utha hoon.', 'पाँच मिनट में आ रहा हूँ। बस अभी बिस्तर से उठा हूँ।'], ['Yahan har doosre din heist hoti hai, aur meri cycle abhi tak nahi mili!', 'यहाँ हर दूसरे दिन डकैती होती है, और मेरी साइकिल अभी तक नहीं मिली!'], ['Chai ke bina main insaan nahi, notification hoon. Koi dhyan nahi deta.', 'चाय के बिना मैं इंसान नहीं, नोटिफ़िकेशन हूँ। कोई ध्यान नहीं देता।'], ['Mausam vibhag ne kaha dhoop, matlab chhatri le lo.', 'मौसम विभाग ने कहा धूप, मतलब छतरी ले लो।']],
    night: [['Raat ke is waqt sirf do log jaagte hain: chor, aur exam wale.', 'रात के इस वक़्त सिर्फ़ दो लोग जागते हैं: चोर, और एग्ज़ाम वाले।'], ['Itni raat ko akele? Bhai, bhoot bhi group mein ghoomte hain.', 'इतनी रात को अकेले? भाई, भूत भी ग्रुप में घूमते हैं।'], ['Neend nahi aa rahi, to socha shehar ko bhi na sone doon.', 'नींद नहीं आ रही, तो सोचा शहर को भी न सोने दूँ।']],
    rain: [['Barish aur pakode! Baqi duniya jaye bhaad mein.', 'बारिश और पकौड़े! बाक़ी दुनिया जाए भाड़ में।'], ['Kapde abhi sukhaye the yaar!', 'कपड़े अभी सुखाए थे यार!'], ['Sadak hai ya swimming pool? Lifeguard kahan hai?', 'सड़क है या स्विमिंग पूल? लाइफ़गार्ड कहाँ है?']],
    bump: [['Oye! Aankhen hain ya button?', 'ओए! आँखें हैं या बटन?'], ['Dhakka kyun? Metro ki line hai kya?', 'धक्का क्यों? मेट्रो की लाइन है क्या?'], ['Bhai aaram se, main insaan hoon, darwaza nahi!', 'भाई आराम से, मैं इंसान हूँ, दरवाज़ा नहीं!'], ['Itni jaldi hai to kal kyun nahi nikle?', 'इतनी जल्दी है तो कल क्यों नहीं निकले?']],
    near: [['Abe! Licence kya kheer ke saath mila tha?', 'अबे! लाइसेंस क्या खीर के साथ मिला था?'], ['Brake naam ki cheez bhi hoti hai, bhai sahab!', 'ब्रेक नाम की चीज़ भी होती है, भाई साहब!'], ['Meri poori zindagi aankhon ke saamne se guzar gayi. Kaafi boring thi.', 'मेरी पूरी ज़िंदगी आँखों के सामने से गुज़र गई। काफ़ी बोरिंग थी।'], ['Gaari chala rahe ho ya video game khel rahe ho?', 'गाड़ी चला रहे हो या वीडियो गेम खेल रहे हो?']],
    soak: [['Abe gadhe! Abhi naha kar nikla tha!', 'अबे गधे! अभी नहा कर निकला था!'], ['Ullu ke patthe! Nayi shirt thi meri!', 'उल्लू के पट्ठे! नई शर्ट थी मेरी!'], ['Andha hai kya? Ye sadak hai, water park nahi!', 'अंधा है क्या? ये सड़क है, वॉटर पार्क नहीं!'], ['Kamine! Dhobi ka bill tera baap dega?', 'कमीने! धोबी का बिल तेरा बाप देगा?'], ['Nalayak! Ruk, number note kar raha hoon teri gaari ka!', 'नालायक! रुक, नंबर नोट कर रहा हूँ तेरी गाड़ी का!'], ['Bewakoof! Interview dene ja raha tha main!', 'बेवक़ूफ़! इंटरव्यू देने जा रहा था मैं!'], ['Abe o bhains ki dum! Dekh ke chala!', 'अबे ओ भैंस की दुम! देख के चला!']],
    horn: [['Horn se sadak khali hoti, to main dhol le kar ghoomta!', 'हॉर्न से सड़क ख़ाली होती, तो मैं ढोल ले कर घूमता!'], ['Sun liya, sun liya! Behra nahi hoon.', 'सुन लिया, सुन लिया! बहरा नहीं हूँ।'], ['Pon pon band kar, baraat nahi ja rahi!', 'पों पों बंद कर, बारात नहीं जा रही!']],
    driver: [['Meri nayi gaari! Abhi teen saal ki kist baqi hai!', 'मेरी नई गाड़ी! अभी तीन साल की क़िस्त बाक़ी है!'], ['Insurance wale mera phone uthana band kar denge!', 'इंश्योरेंस वाले मेरा फ़ोन उठाना बंद कर देंगे!'], ['Thok diya na? Ab chai kaun pilayega?', 'ठोक दिया न? अब चाय कौन पिलाएगा?']],
    gun: [['Arre baba, wo asli hai kya? Mujhe ghar par chai yaad aa gayi!', 'अरे बाबा, वो असली है क्या? मुझे घर पर चाय याद आ गई!'], ['Bhai, main to bas sabzi lene nikla tha!', 'भाई, मैं तो बस सब्ज़ी लेने निकला था!'], ['Wallet le lo, bas playlist mat dekhna!', 'वॉलेट ले लो, बस प्लेलिस्ट मत देखना!']],
    scared: [['Bhaago! Chappal baad mein le lena!', 'भागो! चप्पल बाद में ले लेना!'], ['Bachao! Meri to abhi shaadi bhi nahi hui!', 'बचाओ! मेरी तो अभी शादी भी नहीं हुई!'], ['Police! Koi police ko bulao! Aur ek pizza bhi!', 'पुलिस! कोई पुलिस को बुलाओ! और एक पिज़्ज़ा भी!']],
    crouch: [['Kuch gir gaya kya bhai? Izzat to nahi?', 'कुछ गिर गया क्या भाई? इज़्ज़त तो नहीं?'], ['Jasoos banne ka course chal raha hai kya?', 'जासूस बनने का कोर्स चल रहा है क्या?']],
    car: [['Kya gaari hai boss! Ek chakkar hum ko bhi.', 'क्या गाड़ी है बॉस! एक चक्कर हम को भी।'], ['Average kitna deti hai? Aur chori ki to nahi?', 'एवरेज कितना देती है? और चोरी की तो नहीं?']],
    cop: [['Ai mister! Main dekh raha hoon. Dono aankhon se.', 'ए मिस्टर! मैं देख रहा हूँ। दोनों आँखों से।'], ['Duty baarah ghante, chai do minute. Ye insaaf hai?', 'ड्यूटी बारह घंटे, चाय दो मिनट। ये इंसाफ़ है?'], ['Seedhe chalo, warna ulta latka... mera matlab, challan kaat doonga.', 'सीधे चलो, वरना उल्टा लटका... मेरा मतलब, चालान काट दूँगा।'], ['Shareef lagte ho. Isi liye shak ho raha hai.', 'शरीफ़ लगते हो। इसी लिए शक हो रहा है।']],
    chase: [['Ruk ja! Meri salary mein itna bhaagna shamil nahi hai!', 'रुक जा! मेरी सैलरी में इतना भागना शामिल नहीं है!'], ['Gaari side mein lagao! Aur seat belt bhi!', 'गाड़ी साइड में लगाओ! और सीट बेल्ट भी!'], ['Control, wo phir bhaag gaya. Haan, wahi wala. Haan, phir se.', 'कंट्रोल, वो फिर भाग गया। हाँ, वही वाला। हाँ, फिर से।']],
    inmate: [['Main begunah hoon. Yahan sab begunah hain, bas judge ghalat tha.', 'मैं बेगुनाह हूँ। यहाँ सब बेगुनाह हैं, बस जज ग़लत था।'], ['Surang khodi thi. Seedha canteen mein nikli.', 'सुरंग खोदी थी। सीधा कैंटीन में निकली।'], ['Yahan ki daal mein daal dhoondna bhi ek saza hai.', 'यहाँ की दाल में दाल ढूँढना भी एक सज़ा है।'], ['Naya hai? Upar wala bunk mera hai. Neeche wala bhi.', 'नया है? ऊपर वाला बंक मेरा है। नीचे वाला भी।'], ['Orange rang mujh par jachta hai na?', 'ऑरेंज रंग मुझ पर जँचता है न?']],
    guard: [['Line mein raho! Line kahan hai, ye main bataunga.', 'लाइन में रहो! लाइन कहाँ है, ये मैं बताऊँगा।'], ['Is jail se aaj tak koi nahi bhaaga. Subah se.', 'इस जेल से आज तक कोई नहीं भागा। सुबह से।'], ['Chaabi meri jeb mein hai... thi... ek minute.', 'चाबी मेरी जेब में है... थी... एक मिनट।']],
    shop: [['Udhaar band hai. Kal aana, kal bhi band hoga.', 'उधार बंद है। कल आना, कल भी बंद होगा।'], ['Dekh lo, dekhne ke paise nahi. Chhoone ke hain.', 'देख लो, देखने के पैसे नहीं। छूने के हैं।'], ['Fixed price hai. Chalo, tumhare liye thora aur fixed.', 'फ़िक्स्ड प्राइस है। चलो, तुम्हारे लिए थोड़ा और फ़िक्स्ड।']],
  };
  const REPLY = {
    general: [['Sahi pakde ho bhai!', 'सही पकड़े हो भाई!'], ['Bhai, tu podcast shuru kar.', 'भाई, तू पॉडकास्ट शुरू कर।'], ['Theek hai chacha, main chala.', 'ठीक है चाचा, मैं चला।'], ['Gyaan free hai, le leta hoon.', 'ज्ञान फ़्री है, ले लेता हूँ।']],
    bump: [['Sorry boss, steering free tha!', 'सॉरी बॉस, स्टीयरिंग फ़्री था!'], ['Raasta tere naam hai kya?', 'रास्ता तेरे नाम है क्या?']],
    near: [['Bach gaya na? Shukriya bol!', 'बच गया न? शुक्रिया बोल!'], ['Main nahi, gaari jaldi mein hai!', 'मैं नहीं, गाड़ी जल्दी में है!']],
    soak: [['Free ka shower tha chacha, shukriya bolo!', 'फ़्री का शॉवर था चाचा, शुक्रिया बोलो!'], ['Sorry! Sabun agli baar launga!', 'सॉरी! साबुन अगली बार लाऊँगा!'], ['Paani zindagi hai bhai!', 'पानी ज़िंदगी है भाई!']],
    driver: [['Ye dent nahi, design hai!', 'ये डेंट नहीं, डिज़ाइन है!'], ['Chai meri taraf se, dent teri taraf se.', 'चाय मेरी तरफ़ से, डेंट तेरी तरफ़ से।']],
    gun: [['Aaram se chacha, sabzi le kar aana.', 'आराम से चाचा, सब्ज़ी ले कर आना।']], crouch: [['Shhh! Secret mission chal raha hai.', 'श्श्श! सीक्रेट मिशन चल रहा है।']],
    car: [['Bas EMI apni hai, gaari ka pata nahi.', 'बस ई एम आई अपनी है, गाड़ी का पता नहीं।']], cop: [['Sir, main to subah se shareef hoon.', 'सर, मैं तो सुबह से शरीफ़ हूँ।'], ['Salam sir! Bas ghar ja raha tha.', 'सलाम सर! बस घर जा रहा था।']],
    chase: [['Pehle pakad ke to dikhao!', 'पहले पकड़ के तो दिखाओ!']], inmate: [['Main yahan sirf ghoomne aaya hoon.', 'मैं यहाँ सिर्फ़ घूमने आया हूँ।']], guard: [['Room service ka number kya hai?', 'रूम सर्विस का नंबर क्या है?']], shop: [['Itna fixed to mera future bhi nahi.', 'इतना फ़िक्स्ड तो मेरा फ़्यूचर भी नहीं।']],
  };
  // short scenes: n = the person, h = the hero
  const SCENES = [
    [['n', 'Bhai, time kya hua?', 'भाई, टाइम क्या हुआ?'], ['h', 'Tere sudharne ka.', 'तेरे सुधरने का।'], ['n', 'Usme to abhi bohat der hai.', 'उसमें तो अभी बहुत देर है।']],
    [['n', 'Pehchana mujhe?', 'पहचाना मुझे?'], ['h', 'Nahi.', 'नहीं।'], ['n', 'Shukar hai! Tumhare paise dene the.', 'शुक्र है! तुम्हारे पैसे देने थे।']],
    [['n', 'Hero, helicopter chalana aata hai?', 'हीरो, हेलीकॉप्टर चलाना आता है?'], ['h', 'Udana aata hai. Utaarna seekh raha hoon.', 'उड़ाना आता है। उतारना सीख रहा हूँ।'], ['n', 'Main paidal hi theek hoon.', 'मैं पैदल ही ठीक हूँ।']],
    [['n', 'Ek selfie le loon tumhare saath?', 'एक सेल्फ़ी ले लूँ तुम्हारे साथ?'], ['h', 'Kyun, fan ho?', 'क्यों, फ़ैन हो?'], ['n', 'Nahi, police ko bhejni hai.', 'नहीं, पुलिस को भेजनी है।']],
    [['n', 'Kaam kya karte ho bhai?', 'काम क्या करते हो भाई?'], ['h', 'Mission.', 'मिशन।'], ['n', 'Matlab berozgaar. Seedha bolo na.', 'मतलब बेरोज़गार। सीधा बोलो न।']],
    [['n', 'Yahan se beach kitni door hai?', 'यहाँ से बीच कितनी दूर है?'], ['h', 'Gaari se do minute. Meri driving se ek.', 'गाड़ी से दो मिनट। मेरी ड्राइविंग से एक।'], ['n', 'Aur hospital?', 'और हॉस्पिटल?'], ['h', 'Wo raaste mein hi aa jayega.', 'वो रास्ते में ही आ जाएगा।']],
  ];
  const JAIL = {
    in: [['g', 'Welcome! Checkout ka time hum batayenge.', 'वेलकम! चेकआउट का टाइम हम बताएँगे।'], ['h', 'Wifi ka password kya hai?', 'वाई फ़ाई का पासवर्ड क्या है?'], ['g', 'Chup chaap baitho.', 'चुप चाप बैठो।'], ['h', 'Sab chhote letters mein?', 'सब छोटे लेटर्स में?']],
    caught: [['g', 'Tala chhed raha hai? Judge ko bataunga!', 'ताला छेड़ रहा है? जज को बताऊँगा!'], ['h', 'Main to bas saaf kar raha tha!', 'मैं तो बस साफ़ कर रहा था!']],
    bail: [['g', 'Bail aa gayi. Phir milenge, pakka.', 'बेल आ गई। फिर मिलेंगे, पक्का।'], ['h', 'Is hotel ko ek star doonga.', 'इस होटल को एक स्टार दूँगा।']],
    time: [['g', 'Saza poori. Chalo nikalo, bistar kisi aur ko chahiye.', 'सज़ा पूरी। चलो निकलो, बिस्तर किसी और को चाहिए।'], ['h', 'Itni jaldi? Abhi to dosti hui thi.', 'इतनी जल्दी? अभी तो दोस्ती हुई थी।']],
    run: [['h', 'Tala khula, kismat khuli!', 'ताला खुला, क़िस्मत खुली!']],
  };

  /* ---------- voices ---------- */
  const synth = window.speechSynthesis || null; let hv = null; const said = [];
  if (synth && synth.addEventListener) synth.addEventListener('voiceschanged', () => { hv = null; });
  const FEM = /swara|kalpana|female|neerja|lekha|aditi|ananya|aarohi|kavya/i, MAN = /madhur|hemant|\bmale|aarav|rehaan|kunal/i;
  function voices() { if (hv) return hv; if (!synth) return []; const a = synth.getVoices().filter((v) => /^hi/i.test(v.lang)); a.sort((x, y) => /natural|online|google/i.test(y.name) - /natural|online|google/i.test(x.name)); if (a.length) hv = a; return a; }
  function voice(female) { const a = voices(); return a.find((v) => (female ? FEM : MAN).test(v.name)) || a[0] || null; }
  function speak(line, o) { // o: female, pitch, rate, vol, done
    said.push(line[0]); if (said.length > 60) said.shift(); const est = 1.1 + line[0].length * 0.062; let over = false; const done = () => { if (!over) { over = true; if (o.done) o.done(); } };
    const v = voice(o.female); if (synth && ctx.voiceOn()) try { const u = new SpeechSynthesisUtterance(v ? line[1] : line[0]); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'hi-IN'; const match = v && (o.female ? FEM : MAN).test(v.name); u.pitch = Math.max(0.1, Math.min(2, (match ? 1 : o.female ? 1.3 : 0.72) * (o.pitch || 1))); u.rate = o.rate || 1.05; u.volume = o.vol == null ? 1 : o.vol; synth.speak(u); } catch (e) { /* no voice: the bubble is enough */ }
    return { est, done };
  }

  /* ---------- speech bubble over the speaker ---------- */
  const el = document.createElement('div'); el.id = 'bolBubble'; el.style.cssText = 'position:fixed;left:0;top:0;max-width:280px;padding:8px 13px;border-radius:14px;background:rgba(12,15,21,.86);border:1px solid rgba(255,255,255,.22);color:#fff;font:600 14px/1.35 Inter,Arial,sans-serif;pointer-events:none;z-index:14;opacity:0;transition:opacity .18s;text-align:center;will-change:transform'; const who = document.createElement('div'), txt = document.createElement('div'); who.style.cssText = 'font-size:10px;letter-spacing:.12em;opacity:.8;margin-bottom:2px'; el.append(who, txt); document.body.appendChild(el);
  const q = [], v3 = new ctx.T.Vector3(); let now = null, cd = 5, tick = 0, wantedWas = 0, lastSpeaker = null;
  const heroPos = () => { const P = ctx.P(); return P.car ? P.car.pos : P.pos; }, pos = (s) => s === 'h' ? heroPos() : s.pos, pk = (a) => a[Math.floor(Math.random() * a.length)];
  const bag = {}; function pickLine(c) { const b = bag[c] && bag[c].length ? bag[c] : (bag[c] = L[c].slice().sort(() => Math.random() - 0.5)); return b.pop(); } // no repeats until every line was used
  function put(s, line) { q.push([s, line]); }
  function start([s, line]) {
    const h = s === 'h', P = ctx.P(), p = pos(s), d = h ? 0 : Math.hypot(p.x - heroPos().x, p.z - heroPos().z); if (d > 26) { now = null; return; } if (!h && s.vp == null) s.vp = 0.85 + Math.random() * 0.35;
    const r = speak(line, { female: h ? false : !!s.female, pitch: h ? { daniyal: 1.02, jarvis: 0.82, yarwish: 1.14 }[P.key] || 1 : s.vp, rate: h ? 1.08 : 0.98 + ((s.vp || 1) - 0.85) * 0.5, vol: Math.max(0.15, 1 - d / 26) }); now = { s, t: r.est }; who.textContent = h ? P.def.name : (s.isVehicle ? 'DRIVER' : (s.name || 'Rahgeer')).toUpperCase(); who.style.color = h ? '#ffc23a' : s.warden || /guard|officer/i.test(s.name || '') ? '#6fb4ff' : '#8fe3a0'; txt.textContent = line[0]; el.style.borderColor = who.style.color; if (!h && s.h && s.state === 'pause') s.timer = Math.max(s.timer, r.est + 1);
  }
  function say(s, cat, reply = 0.5, force) { if (!L[cat] || (now || q.length) && !force) return false; if (force) stop(); lastSpeaker = s; put(s, pickLine(cat)); if (Math.random() < reply && REPLY[cat]) put('h', pk(REPLY[cat])); cd = 9 + Math.random() * 8; return true; }
  const HERO = { soak: [['Oye andhe! Poora bhigo diya!', 'ओए अंधे! पूरा भिगो दिया!'], ['Abe ruk gadhe! Naya coat tha!', 'अबे रुक गधे! नया कोट था!'], ['Wah! Aaj nahane ki zaroorat hi nahi.', 'वाह! आज नहाने की ज़रूरत ही नहीं।']] };
  function hero(cat) { if (!HERO[cat] || ctx.busy()) return; stop(); put('h', pk(HERO[cat])); cd = 8; }
  function stop() { q.length = 0; now = null; el.style.opacity = 0; if (synth) try { synth.cancel(); } catch (e) { /* ignore */ } }
  const kind = (p) => p.warden || /officer/i.test(p.name || '') ? 'cop' : /guard/i.test(p.name || '') && /prison/i.test(p.name) ? 'guard' : p.name === 'Inmate' ? 'inmate' : p.work === 'counter' ? 'shop' : null;
  function nearest(r, ok) { const c = heroPos(); let b = null, bd = r; for (const p of ctx.peds) { if (p.state === 'down' || !p.h.visible || p.gang && p.gang.hostile > 0) continue; const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z); if (d < bd && Math.abs(p.pos.y - (c.y || 0)) < 3 && ok(p)) { bd = d; b = p; } } return b; }
  function event(name) { if (ctx.busy()) return; if (name === 'horn') { const p = nearest(16, (o) => !kind(o)); if (p) say(p, 'horn', 0.2, true); } }
  function tell(s, lines) { stop(); for (const [w, a, b] of lines) if (w === 'h') put('h', [a, b]); else if (s) put(s, [a, b]); cd = 10; } // a fixed little scene
  function jail(name) { if (!JAIL[name]) return; stop(); const J = ctx.jail(), g = J && J.guard; for (const [s, a, b] of JAIL[name]) if (s === 'h' || g || name === 'in') put(s === 'h' ? 'h' : g || { late: 1 }, [a, b]); cd = 12; }
  function update(dt) {
    const busy = ctx.busy(); if (busy) { if (now || q.length) stop(); return; }
    const J = ctx.jail(), g = J && J.guard;
    if (now && now.s !== 'h' && (now.s.isVehicle ? !now.s.alive : !ctx.peds.includes(now.s)) || now && now.s !== 'h' && Math.hypot(now.s.pos.x - heroPos().x, now.s.pos.z - heroPos().z) > 34) stop(); // the speaker is gone
    if (now) { now.t -= dt; if (now.t <= 0) { now = null; el.style.opacity = 0; } }
    if (!now && q.length) { const n = q.shift(); if (n[0].late) { if (g) n[0] = g; else { q.unshift(n); return; } } if (n[0] !== 'h' && (n[0].state === 'down' || n[0].alive === false)) q.length = 0; else start(n); }
    if (now) { const p = pos(now.s), P = ctx.P(), y = now.s === 'h' ? (P.car ? P.car.pos.y + 2.1 : P.y + 2.15) : now.s.isVehicle ? p.y + 2.2 : p.y + 2.15; v3.set(p.x, y, p.z).project(ctx.camera); const w = innerWidth, h = innerHeight, back = v3.z > 1; const X = back ? w / 2 : (v3.x + 1) / 2 * w, Y = back ? h * 0.3 : (1 - v3.y) / 2 * h; el.style.transform = `translate(${Math.max(150, Math.min(w - 150, X)).toFixed(0)}px,${Math.max(90, Math.min(h - 90, Y)).toFixed(0)}px) translate(-50%,-100%)`; el.style.opacity = 1; }
    cd -= dt; tick -= dt; if (tick > 0) return; tick = 0.2;
    const P = ctx.P(), wanted = ctx.wanted(), c = heroPos();
    if (P.car) { const sp = Math.hypot(P.car.vel.x, P.car.vel.z); if (sp > 8) { const p = nearest(4.2, (o) => !kind(o) && (o.barkT || 0) < performance.now()); if (p) { p.barkT = performance.now() + 20000; say(p, 'near', 0.4, !now); return; } } for (const v of ctx.vehicles) if (v.role === 'traffic' && v.alive && v.stun > 0 && !v.saidT && Math.hypot(v.pos.x - c.x, v.pos.z - c.z) < 9) { v.saidT = 1; say(v, 'driver', 0.6, !now); return; } }
    else { const p = nearest(0.85, (o) => !o.indoor && (o.barkT || 0) < performance.now()); if (p && (ctx.keys.KeyW || ctx.keys.KeyS || ctx.keys.KeyA || ctx.keys.KeyD)) { p.barkT = performance.now() + 15000; say(p, 'bump', 0.6, !now); return; } }
    if (wanted > 0 && cd < 5) { for (const v of ctx.vehicles) if (v.role === 'police' && v.alive && Math.hypot(v.pos.x - c.x, v.pos.z - c.z) < 22) { v.name = 'POLICE'; if (say(v, 'chase', 0.5)) return; } } wantedWas = wanted;
    if (cd > 0 || now || q.length || J && J.on && Math.random() < 0.6) return;
    const p = nearest(P.car ? 8 : 9, (o) => o !== lastSpeaker || Math.random() < 0.1); if (!p) { cd = 1; return; } const k = kind(p);
    if (p.state === 'flee') { say(p, 'scared', 0); cd = 5; return; } if (k) { say(p, k, 0.45); return; }
    if (!P.car && P.weapon !== 'fist' && Math.random() < 0.6) { say(p, 'gun', 0.4); return; } if (P.crouch && Math.random() < 0.7) { say(p, 'crouch', 0.7); return; } if (P.car) { if (Math.hypot(P.car.vel.x, P.car.vel.z) < 5) say(p, 'car', 0.6); else cd = 1; return; }
    if (!p.indoor && Math.random() < 0.4) { const s = pk(SCENES); lastSpeaker = p; if (p.state === 'walk') { p.state = 'pause'; p.timer = 16; } for (const [w, a, b] of s) put(w === 'h' ? 'h' : p, [a, b]); cd = 14 + Math.random() * 8; return; }
    say(p, ctx.rain() > 0.3 && !p.indoor && Math.random() < 0.6 ? 'rain' : ctx.night() > 0.7 && Math.random() < 0.5 ? 'night' : 'general', 0.4);
  }
  // more answers for the talk panel (T): [Urdu, Roman, Devanagari]
  const TALK_MORE = {
    joke: [['', 'Doctor bola roz ek ghanta chalo. Main itni door aa gaya ke ab ghar ka raasta nahi pata!', 'डॉक्टर बोला रोज़ एक घंटा चलो। मैं इतनी दूर आ गया कि अब घर का रास्ता नहीं पता!'], ['', 'Meri kismat aur meri car dono mein reverse gear hi chalta hai.', 'मेरी क़िस्मत और मेरी कार दोनों में रिवर्स गियर ही चलता है।'], ['', 'Dost ne kaha udhaar mat maango, dosti toot jati hai. To maine dost badal liya!', 'दोस्त ने कहा उधार मत माँगो, दोस्ती टूट जाती है। तो मैंने दोस्त बदल लिया!']],
    paise: [['', 'Paise? Bhai, mera wallet kholo to makkhi nikalti hai!', 'पैसे? भाई, मेरा वॉलेट खोलो तो मक्खी निकलती है!']], police: [['', 'Police aur mera rishta purana hai. Wo peeche, main aage!', 'पुलिस और मेरा रिश्ता पुराना है। वो पीछे, मैं आगे!']], gari: [['', 'Gaari to hai, bas teen pahiye aur engine chahiye.', 'गाड़ी तो है, बस तीन पहिए और इंजन चाहिए।']], khana: [['', 'Biryani ka naam mat lo, main ro doonga!', 'बिरयानी का नाम मत लो, मैं रो दूँगा!']], salam: [['', 'Salam boss! Aaj kis ki gaari thokni hai?', 'सलाम बॉस! आज किस की गाड़ी ठोकनी है?'], ['', 'Arre aao hero! Tumhari hi baat ho rahi thi. Buraai wali.', 'अरे आओ हीरो! तुम्हारी ही बात हो रही थी। बुराई वाली।']],
  };
  return { update, event, tell, jail, stop, say, hero, voice, said, TALK_MORE, lines: L, scenes: SCENES, get now() { return now && { who: now.s === 'h' ? 'h' : now.s.name || 'driver', text: txt.textContent }; }, get queue() { return q.length; }, reset() { cd = 0; tick = 0; } };
} };
