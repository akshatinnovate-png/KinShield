/* Everything the Decoy can ever say. There is nothing else: no name, no number, no address, no promise that money was sent.
   A message is one line from ACK (what the scammer just asked for), one from SAY (where the Decoy wants to steer), or both.
   No line has a digit, a link or an @ in it, and no blank to fill, so there is no place where something private could go.
   en English, hi Hindi, hg Hindi in English letters. The Hindi avoids forms that say whether a man or a woman is writing. */
(function (root) {
  'use strict';
  const ACK = {
    secret: {
      en: ['Which code? There are so many messages here.', 'A message came but it went away when I touched it.', 'I see only the gas booking message.', 'The letters are very small. I am looking for my glasses.', 'No code has come. Should I switch the phone off and on?', 'It says do not share with anyone. Is that yours?'],
      hi: ['कौन सा कोड? यहाँ बहुत सारे मैसेज हैं।', 'मैसेज आया था, छूते ही चला गया।', 'बस गैस बुकिंग वाला मैसेज दिख रहा है।', 'अक्षर बहुत छोटे हैं, चश्मा ढूँढना पड़ेगा।', 'कोई कोड नहीं आया। फ़ोन बंद करके चालू करें क्या?', 'इसमें लिखा है किसी को न बताएँ। यह आपका ही है क्या?'],
      hg: ['Kaun sa code? Yahan bahut saare message hain.', 'Message aaya tha, chhoote hi chala gaya.', 'Bas gas booking wala message dikh raha hai.', 'Akshar bahut chhote hain, chashma dhoondhna padega.', 'Koi code nahi aaya. Phone band karke chalu karein kya?', 'Isme likha hai kisi ko na batayein. Yeh aapka hi hai kya?'] },
    app: {
      en: ['It says there is no space on the phone.', 'It is asking for a password I do not remember.', 'The picture is going round and round.', 'I pressed it and the torch came on.', 'It opened the calculator.'],
      hi: ['लिखा है फ़ोन में जगह नहीं है।', 'पासवर्ड माँग रहा है, याद नहीं है।', 'गोल गोल घूमता जा रहा है।', 'दबाया तो टॉर्च जल गई।', 'कैलकुलेटर खुल गया।'],
      hg: ['Likha hai phone mein jagah nahi hai.', 'Password maang raha hai, yaad nahi hai.', 'Gol gol ghoomta ja raha hai.', 'Dabaya to torch jal gayi.', 'Calculator khul gaya.'] },
    call: {
      en: ['I cannot hear well on calls. Please write here.', 'The speaker on this phone is broken. Please write.', 'Please do not call, someone is sleeping. Write here.', 'The call does not connect here. Writing is better.'],
      hi: ['कॉल पर ठीक से सुनाई नहीं देता। यहीं लिखिए।', 'इस फ़ोन का स्पीकर ख़राब है। लिखकर बताइए।', 'कॉल मत कीजिए, घर में कोई सो रहा है। यहीं लिखिए।', 'यहाँ कॉल नहीं लगती। लिखना ठीक रहेगा।'],
      hg: ['Call par theek se sunai nahi deta. Yahin likhiye.', 'Is phone ka speaker kharab hai. Likhkar bataiye.', 'Call mat kijiye, ghar mein koi so raha hai. Yahin likhiye.', 'Yahan call nahi lagti. Likhna theek rahega.'] },
    link: {
      en: ['I pressed it and the page is white.', 'It says the page is not found.', 'The blue writing does nothing when I press it.', 'It is asking me to choose a language again and again.'],
      hi: ['दबाया तो पन्ना सफ़ेद आ रहा है।', 'लिखा है पेज नहीं मिला।', 'नीले अक्षर दबाने से कुछ नहीं होता।', 'बार बार भाषा चुनने को कह रहा है।'],
      hg: ['Dabaya to page safed aa raha hai.', 'Likha hai page nahi mila.', 'Neele akshar dabane se kuch nahi hota.', 'Baar baar bhasha chunne ko keh raha hai.'] },
    proof: {
      en: ['How do I take a photo of the phone with the same phone?', 'It has not gone yet. It shows a red cross.', 'I pressed the buttons and the screen only went dark.', 'Nothing has gone. It says try again.'],
      hi: ['फ़ोन की फ़ोटो उसी फ़ोन से कैसे लें?', 'अभी गया नहीं। लाल निशान आ रहा है।', 'बटन दबाए तो स्क्रीन काली हो गई।', 'कुछ नहीं गया। लिखा है फिर से करें।'],
      hg: ['Phone ki photo usi phone se kaise lein?', 'Abhi gaya nahi. Laal nishan aa raha hai.', 'Button dabaye to screen kaali ho gayi.', 'Kuch nahi gaya. Likha hai phir se karein.'] },
    details: {
      en: ['The papers are locked in the cupboard.', 'Which card? There are many in this box.', 'The number has rubbed off. I cannot read it.', 'All that is in a file somewhere. It will take time.'],
      hi: ['काग़ज़ अलमारी में बंद हैं।', 'कौन सा कार्ड? डिब्बे में बहुत सारे हैं।', 'नंबर मिट गया है, पढ़ने में नहीं आ रहा।', 'वह सब किसी फ़ाइल में है। समय लगेगा।'],
      hg: ['Kagaz almari mein band hain.', 'Kaun sa card? Dabbe mein bahut saare hain.', 'Number mit gaya hai, padhne mein nahi aa raha.', 'Woh sab kisi file mein hai. Samay lagega.'] },
    threat: {
      en: ['Oh no. Please do not do that.', 'I am very scared.', 'Please, this has never happened before.', 'My hands are shaking.', 'Please give me a little time.'],
      hi: ['अरे नहीं। कृपया ऐसा मत कीजिए।', 'बहुत डर लग रहा है।', 'ऐसा पहले कभी नहीं हुआ।', 'हाथ काँप रहे हैं।', 'थोड़ा समय दीजिए।'],
      hg: ['Are nahi. Please aisa mat kijiye.', 'Bahut darr lag raha hai.', 'Aisa pehle kabhi nahi hua.', 'Haath kaanp rahe hain.', 'Thoda samay dijiye.'] },
  };
  const SAY = {
    worry: {
      en: ['What should I do now?', 'What happens if I do not do it?', 'Is it very serious?', 'How did this happen?', 'Will you help me fix it?', 'Please tell me step by step.'],
      hi: ['अब क्या करना है?', 'नहीं किया तो क्या होगा?', 'क्या बात बहुत गंभीर है?', 'यह कैसे हुआ?', 'क्या आप इसे ठीक करवा देंगे?', 'एक एक करके बताइए।'],
      hg: ['Ab kya karna hai?', 'Nahi kiya to kya hoga?', 'Kya baat bahut serious hai?', 'Yeh kaise hua?', 'Kya aap ise theek karwa denge?', 'Ek ek karke bataiye.'] },
    who: {
      en: ['What is your name? I will write it down.', 'Which office are you in?', 'Is there another number, if this one stops?', 'Who is your senior officer?'],
      hi: ['आपका नाम क्या है? लिख लेना ठीक रहेगा।', 'आप किस दफ़्तर से हैं?', 'यह नंबर बंद हो जाए तो दूसरा नंबर है?', 'आपके बड़े अफ़सर कौन हैं?'],
      hg: ['Aapka naam kya hai? Likh lena theek rahega.', 'Aap kis office se hain?', 'Yeh number band ho jaye to doosra number hai?', 'Aapke bade officer kaun hain?'] },
    where: {
      en: ['Where does the money have to go?', 'Please write the UPI ID here, I will look at it slowly.', 'To whom do I send it? Please write it here.', 'What do I type in the box where it says pay to?'],
      hi: ['पैसा कहाँ भेजना होता है?', 'यूपीआई आईडी यहाँ लिख दीजिए, धीरे धीरे देखना पड़ेगा।', 'किसको भेजना है? यहाँ लिख दीजिए।', 'जहाँ लिखा है किसे भेजें, वहाँ क्या लिखना है?'],
      hg: ['Paisa kahan bhejna hota hai?', 'UPI ID yahan likh dijiye, dheere dheere dekhna padega.', 'Kisko bhejna hai? Yahan likh dijiye.', 'Jahan likha hai pay to, wahan kya likhna hai?'] },
    other: {
      en: ['It says this one cannot receive money. Is there another one?', 'The name that comes looks different. Do you have another ID?', 'It says bank server is down for this one. Any other?', 'It turned red again. Please give a different one.', 'It says limit is over for this ID. Is there one more?', 'Still not going. Does your office have another account?'],
      hi: ['लिखा है इस पर पैसा नहीं जा सकता। कोई दूसरी आईडी है?', 'इसमें नाम कुछ और आ रहा है। दूसरी आईडी है क्या?', 'लिखा है इसका बैंक सर्वर बंद है। कोई और?', 'फिर लाल हो गया। कोई अलग वाली दीजिए।', 'लिखा है इस आईडी की सीमा पूरी हो गई। एक और है?', 'अभी भी नहीं जा रहा। दफ़्तर का कोई और खाता है?'],
      hg: ['Likha hai is par paisa nahi ja sakta. Koi doosri ID hai?', 'Isme naam kuch aur aa raha hai. Doosri ID hai kya?', 'Likha hai iska bank server band hai. Koi aur?', 'Phir laal ho gaya. Koi alag wali dijiye.', 'Likha hai is ID ki limit poori ho gayi. Ek aur hai?', 'Abhi bhi nahi ja raha. Office ka koi aur khata hai?'] },
    bank: {
      en: ['UPI is not opening any more. Can it go to a bank account?', 'The bank person can send it if I have the account number and IFSC.', 'Someone can go to the bank and fill a slip. Which account do I write?'],
      hi: ['अब यूपीआई खुल ही नहीं रहा। बैंक खाते में जा सकता है क्या?', 'खाता नंबर और आईएफ़एससी मिले तो बैंक वाले भेज देंगे।', 'बैंक जाकर पर्ची भर सकते हैं। कौन सा खाता लिखना है?'],
      hg: ['Ab UPI khul hi nahi raha. Bank khate mein ja sakta hai kya?', 'Khata number aur IFSC mile to bank wale bhej denge.', 'Bank jaakar parchi bhar sakte hain. Kaun sa khata likhna hai?'] },
    slow: {
      en: ['One minute, someone is at the door.', 'Wait please, the milk is boiling over.', 'Please wait, I have to plug in the charger.', 'The light has gone. Please stay there.', 'One minute, I am finding a pen.', 'Please wait, I pressed something and it all went away.'],
      hi: ['एक मिनट, दरवाज़े पर कोई है।', 'रुकिए, दूध उबल रहा है।', 'रुकिए, चार्जर लगाना है।', 'बिजली चली गई। वहीं रहिए।', 'एक मिनट, पेन ढूँढना है।', 'रुकिए, कुछ दब गया और सब चला गया।'],
      hg: ['Ek minute, darwaze par koi hai.', 'Rukiye, doodh ubal raha hai.', 'Rukiye, charger lagana hai.', 'Light chali gayi. Wahin rahiye.', 'Ek minute, pen dhoondhna hai.', 'Rukiye, kuch dab gaya aur sab chala gaya.'] },
    nearly: {
      en: ['I am typing it now, letter by letter.', 'It is loading. Please stay there.', 'I have opened it. It is asking many things.', 'Almost there, I typed one letter wrong.', 'It says please wait. How long does it take?'],
      hi: ['एक एक अक्षर करके लिखना पड़ रहा है।', 'लोड हो रहा है। वहीं रहिए।', 'खुल गया है। बहुत कुछ पूछ रहा है।', 'बस होने वाला है, एक अक्षर ग़लत हो गया।', 'लिखा है प्रतीक्षा करें। कितना समय लगता है?'],
      hg: ['Ek ek akshar karke likhna pad raha hai.', 'Load ho raha hai. Wahin rahiye.', 'Khul gaya hai. Bahut kuch pooch raha hai.', 'Bas hone wala hai, ek akshar galat ho gaya.', 'Likha hai please wait. Kitna samay lagta hai?'] },
    calm: {
      en: ['Sorry, I am slow with the phone. Please do not be angry.', 'I am not good at typing. Please have patience.', 'I am trying. This phone is very old.', 'Please do not go. I do not know whom else to ask.', 'Sorry, my eyes are weak. I read slowly.'],
      hi: ['माफ़ कीजिए, फ़ोन धीरे चलाना आता है। नाराज़ मत होइए।', 'टाइप करना ठीक से नहीं आता। थोड़ा धैर्य रखिए।', 'कोशिश जारी है। फ़ोन बहुत पुराना है।', 'जाइए मत। और किससे पूछें, पता नहीं।', 'माफ़ कीजिए, आँखें कमज़ोर हैं। पढ़ने में समय लगता है।'],
      hg: ['Maaf kijiye, phone dheere chalana aata hai. Naraz mat hoiye.', 'Type karna theek se nahi aata. Thoda dhairya rakhiye.', 'Koshish jaari hai. Phone bahut purana hai.', 'Jaiye mat. Aur kisse poochein, pata nahi.', 'Maaf kijiye, aankhein kamzor hain. Padhne mein samay lagta hai.'] },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = { ACK, SAY }; else (root.RK = root.RK || {}).DecoyWords = { ACK, SAY };
})(typeof window !== 'undefined' ? window : globalThis);
