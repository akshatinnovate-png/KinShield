/* Rakshak — demo messages, demo calls and quiz cards.
   Every name, number and link here is made up for demonstration. */
(function () {
  const RK = window.RK = window.RK || {};

  RK.MESSAGES = {
    arrest: { tag: { en: 'Digital arrest', hi: 'डिजिटल अरेस्ट' }, from: '+91 7XXXX XXX12',
      text: "This is Inspector Rajesh from Mumbai Police Cyber Crime Branch. A FedEx parcel in your name with illegal drugs was seized by customs. Your Aadhaar is linked to money laundering. You are under digital arrest. Do not disconnect the call and do not tell your family. Transfer ₹2,50,000 to the RBI safe account for verification within 2 hours." },
    kyc: { tag: { en: 'Fake KYC link', hi: 'नकली KYC लिंक' }, from: 'VK-SBlNFO',
      text: "Dear customer, your SBI account will be blocked today because your KYC is expired. Update immediately: http://sbi-kyc-update.xyz/login" },
    upi: { tag: { en: 'UPI receive trap', hi: 'UPI पैसे पाने का जाल' }, from: 'Buyer (OLX)',
      text: "Hi, I want to buy your sofa for ₹15,000. I am in the army so I can't come. I have sent you a QR code — scan it and enter your UPI PIN to receive the money." },
    kbc: { tag: { en: 'KBC lottery (Hinglish)', hi: 'KBC लॉटरी (हिंग्लिश)' }, from: '+92 3XX XXXXXXX',
      text: "Congratulations! Aapne KBC lottery mein ₹25,00,000 jeete hain. Prize claim karne ke liye ₹12,500 processing fee jama karein. Kisi ko mat batana." },
    beta: { tag: { en: 'Fake emergency (Hindi)', hi: 'नकली इमरजेंसी (हिंदी)' }, from: '+91 8XXXX XXX40',
      text: "आपका बेटा पुलिस स्टेशन में गिरफ्तार है। उसे छुड़ाने के लिए तुरंत 50,000 रुपये ट्रांसफर करें। किसी को मत बताना।" },
    job: { tag: { en: 'Task / job scam', hi: 'टास्क / नौकरी ठगी' }, from: 'HR Priya',
      text: "Hi! We are hiring for part time work from home. Earn ₹3,000 to ₹8,000 daily by simply liking YouTube videos. Join our Telegram group now, limited seats!" },
    loan: { tag: { en: 'Loan-app threat', hi: 'लोन ऐप की धमकी' }, from: '+91 9XXXX XXX27',
      text: "Your loan is overdue. Pay ₹4,200 to quickcash.recover@ybl in 1 hour, otherwise we call your whole contact list and send your photos to your relatives." },
    amazon: { tag: { en: 'Look-alike website', hi: 'नकली वेबसाइट' }, from: 'AX-DELIVR',
      text: "Your Amazon order could not be delivered due to an incomplete address. Update your address within 24 hours: amaz0n-delivery.top/track" },
    otp: { tag: { en: 'Real OTP message', hi: 'असली OTP मैसेज' }, from: 'AD-HDFCBK', safe: true,
      text: "482913 is your OTP for login to your bank account. Valid for 5 minutes. Do not share it with anyone. Bank staff will never ask for your OTP." },
    papa: { tag: { en: 'Normal family message', hi: 'सामान्य पारिवारिक मैसेज' }, from: 'Riya', safe: true,
      text: "Hi Papa, reached Pune safely. Will call you after the meeting. Have dinner on time!" },
    order: { tag: { en: 'Real delivery update', hi: 'असली डिलीवरी अपडेट' }, from: 'AM-AMAZON', safe: true,
      text: "Your order of 2 items has been shipped and will be delivered tomorrow. Track it in the app or at https://www.amazon.in/gp/your-account/order-history" }
  };

  /* Scripted calls for the live Call Shield demo. who: 'c' = caller, 'u' = you */
  RK.CALLS = {
    arrest: { title: { en: "'Digital arrest' call", hi: "'डिजिटल अरेस्ट' कॉल" }, caller: { en: 'Unknown · +91 7XXXX XXX12', hi: 'अनजान · +91 7XXXX XXX12' }, lines: [
      ['c', "Hello, am I speaking with the account holder? This is Inspector Vikram Singh calling from Mumbai Police Cyber Crime Branch."],
      ['u', "Yes, what happened?"],
      ['c', "A FedEx parcel booked with your Aadhaar was seized by customs. We found illegal drugs and fake passports inside."],
      ['c', "Your Aadhaar is also linked to a money laundering case. An arrest warrant has been issued in your name."],
      ['u', "But I didn't send any parcel!"],
      ['c', "Then you must cooperate. From now you are under digital arrest. Do not disconnect the call and do not tell anyone, not even your family."],
      ['c', "To prove you are innocent, transfer your savings to the RBI safe account for verification. It will be refunded within 24 hours."]
    ] },
    kyc: { title: { en: 'Bank KYC call', hi: 'बैंक KYC कॉल' }, caller: { en: "'Bank helpdesk' · 1800-XXX", hi: "'बैंक हेल्पडेस्क' · 1800-XXX" }, lines: [
      ['c', "Good morning sir, I am calling from your bank's KYC department."],
      ['c', "Your KYC is expired and your account will be blocked today at 6 PM."],
      ['u', "Oh, what should I do?"],
      ['c', "Don't worry, I will update it right now. Please download the AnyDesk app so I can help you."],
      ['c', "You will get an OTP on your phone. Please tell me the OTP to complete the verification."]
    ] },
    hindi: { title: { en: 'Hindi family-emergency call', hi: 'हिंदी इमरजेंसी कॉल' }, caller: { en: "'Police station' · +91 8XXXX", hi: "'पुलिस स्टेशन' · +91 8XXXX" }, lines: [
      ['c', "नमस्ते, मैं पुलिस स्टेशन से इंस्पेक्टर शर्मा बोल रहा हूँ।"],
      ['c', "आपका बेटा एक एक्सीडेंट केस में गिरफ्तार हुआ है।"],
      ['u', "क्या? वो ठीक तो है?"],
      ['c', "अगर आप उसे बचाना चाहते हैं तो तुरंत पचास हज़ार रुपये ट्रांसफर करें।"],
      ['c', "और ये बात किसी को मत बताना, वरना केस और बिगड़ जाएगा।"]
    ] },
    safe: { title: { en: 'Clinic appointment (safe)', hi: 'क्लिनिक अपॉइंटमेंट (सुरक्षित)' }, caller: { en: 'City Clinic', hi: 'सिटी क्लिनिक' }, safe: true, lines: [
      ['c', "Hello, this is Sunita from City Clinic."],
      ['c', "I'm calling to confirm your appointment with Doctor Mehta tomorrow at eleven in the morning."],
      ['u', "Yes, I'll be there."],
      ['c', "Great. Please bring your old reports and come ten minutes early. Have a nice day!"]
    ] }
  };

  /* "Scam or Safe?" quiz. Built from short real-world-style messages. */
  RK.QUIZ = [
    { text: "Your electricity connection will be disconnected tonight at 9:30 PM as your last bill was not updated. Call our officer immediately.", scam: true },
    { text: "Hi Papa, reached Pune safely. Will call you after the meeting. Have dinner on time!", scam: false },
    { text: "Congratulations! You have won ₹25,00,000 in the KBC lucky draw. Pay ₹12,500 processing fee to claim your prize.", scam: true },
    { text: "482913 is your OTP for login. Valid for 5 minutes. Do not share it with anyone.", scam: false },
    { text: "Hi, I sent you ₹5,000 by mistake on GPay. Please accept the collect request to return it, it's urgent.", scam: true },
    { text: "Your order of 2 items has been shipped and will be delivered tomorrow. Track it in the Amazon app.", scam: false },
    { text: "Earn ₹5,000 daily from home by rating hotels online. Simple tasks, guaranteed income. Join our Telegram group!", scam: true },
    { text: "Rs.1,250 debited from A/c XX1234 at Big Bazaar. Not you? Call the number on the back of your card.", scam: false },
    { text: "Mumbai Police: an arrest warrant has been issued against your Aadhaar. Stay on the video call and do not tell anyone.", scam: true },
    { text: "Dear customer, your PAN is not linked. Update now or your account will be blocked: http://pan-link-update.online/kyc", scam: true },
    { text: "Reminder: your appointment with Dr. Mehta is tomorrow at 11:00 AM. Reply C to cancel.", scam: false },
    { text: "Mummy, my phone is broken, this is my new number. I need ₹8,000 urgently, please send to this UPI.", scam: true }
  ];
})();
