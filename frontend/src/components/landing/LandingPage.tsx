import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines, BarChart3, Bell, BookOpen, Building2, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, FileText,
  GraduationCap, HeartPulse, Home, Landmark, Mail, Menu, MessageCircle, Mic, PhoneCall, Play, Plug, Send, ShoppingBag,
  Square, Users, Webhook, Workflow, X,
} from 'lucide-react';
import { apiClient } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { LANDING_SECTIONS, navigate, roleBasePath } from './router';
import { PhoneRender } from './PhoneRender';
import type { CallLine } from './PhoneRender';
import './landing.css';

/* ── Content you may want to edit ─────────────────────────────────────────── */
const RATE_FROM = '₹5'; // DEFAULT_DIRECT_RETAIL_RATE_PER_MIN on the server
const CONTACT_EMAIL = 'hello@qwickcall.ai';

type Lang = 'en-IN' | 'hi-IN' | 'hinglish';
/** Pastel atmosphere stops from DESIGN.elevenlabs.md; used only for orbs, never for text or buttons. */
type Orb = 'mint' | 'peach' | 'lavender' | 'sky' | 'rose';
const LANGS: { id: Lang; label: string; tts: string }[] = [
  { id: 'en-IN', label: 'English', tts: 'en-IN' },
  { id: 'hi-IN', label: 'हिंदी', tts: 'hi-IN' },
  { id: 'hinglish', label: 'Hinglish', tts: 'hi-IN' },
];

type Intent = 'price' | 'time' | 'send' | 'human' | 'other';
const SCENES: { id: string; who: string; role: string; label: string; business: string; counselor: string; orb: Orb; lang0: Lang; greeting: string; outcome: string; lines: Record<Lang, CallLine[]>; replies: Record<Intent, Record<Lang, string>> }[] = [
  {
    id: 'admissions', lang0: 'hinglish', greeting: 'Namaste! Main Aanya, Sunrise Academy se. Aap kis course ke baare mein jaanna chahenge?', who: 'Aanya', role: 'Admissions counselor', label: 'Admissions', business: 'Sunrise Academy', counselor: 'Aanya, admissions counselor', orb: 'mint', outcome: 'Brochure sent on WhatsApp',
    replies: {
      price: { 'en-IN': 'The weekend data science batch is ₹65,000, with EMIs from ₹5,400 a month.', hinglish: 'Weekend batch ki fees ₹65,000 hai, EMI ₹5,400 per month se.', 'hi-IN': 'वीकेंड बैच की फीस ₹65,000 है, EMI ₹5,400 महीने से।' },
      time: { 'en-IN': 'Classes run Saturday and Sunday, 9 am to 1 pm. The next batch starts on the 1st.', hinglish: 'Classes Saturday-Sunday, subah 9 se 1 baje. Next batch 1 tareekh se.', 'hi-IN': 'क्लासेज़ शनिवार-रविवार सुबह 9 से 1 बजे तक। अगला बैच 1 तारीख से।' },
      send: { 'en-IN': 'Done, I’ve sent the brochure to your WhatsApp.', hinglish: 'Ho gaya, brochure aapke WhatsApp par bhej diya.', 'hi-IN': 'हो गया, ब्रोशर आपके WhatsApp पर भेज दिया।' },
      human: { 'en-IN': 'Sure, connecting you to our admissions head now.', hinglish: 'Bilkul, abhi admissions head se connect karti hoon.', 'hi-IN': 'ज़रूर, अभी एडमिशन हेड से जोड़ती हूँ।' },
      other: { 'en-IN': 'Happy to help. Are you looking at the weekend or the weekday batch?', hinglish: 'Zaroor. Aap weekend batch dekh rahe ho ya weekday?', 'hi-IN': 'ज़रूर। आप वीकेंड बैच देख रहे हैं या वीकडे?' },
    },
    lines: {
      'en-IN': [
        { who: 'caller', text: 'Is there a weekend batch for data science?' },
        { who: 'agent', text: 'Yes, Saturday and Sunday mornings. Are you working right now, or studying?' },
        { who: 'caller', text: 'Working. What are the fees?' },
        { who: 'agent', text: '₹65,000 with easy EMIs. Shall I WhatsApp you the brochure?' },
      ],
      'hi-IN': [
        { who: 'caller', text: 'क्या डेटा साइंस का वीकेंड बैच है?' },
        { who: 'agent', text: 'जी हाँ, शनिवार और रविवार सुबह। आप जॉब करते हैं या पढ़ाई?' },
        { who: 'caller', text: 'जॉब। फीस कितनी है?' },
        { who: 'agent', text: '₹65,000, EMI के साथ। ब्रोशर WhatsApp पर भेज दूँ?' },
      ],
      hinglish: [
        { who: 'caller', text: 'Data science ka weekend batch hai kya?' },
        { who: 'agent', text: 'Haan ji, Saturday aur Sunday morning. Aap job karte ho ya study?' },
        { who: 'caller', text: 'Job. Fees kitni hai?' },
        { who: 'agent', text: '₹65,000, EMI option ke saath. Brochure WhatsApp kar doon?' },
      ],
    },
  },
  {
    id: 'realestate', lang0: 'en-IN', greeting: 'Hi, I’m Meera from Skyline Homes. Are you looking for a home to buy, or just exploring?', who: 'Meera', role: 'Property counselor', label: 'Real estate', business: 'Skyline Homes', counselor: 'Meera, property counselor', orb: 'peach', outcome: 'Site visit booked, Sat 11 am',
    replies: {
      price: { 'en-IN': 'The 2BHK starts at ₹82 lakh, and home loans are available from 8.4%.', hinglish: '2BHK ₹82 lakh se start hai, home loan 8.4% se mil jayega.', 'hi-IN': '2BHK ₹82 लाख से शुरू है, होम लोन 8.4% से मिल जाएगा।' },
      time: { 'en-IN': 'Site visits are open every day, 10 am to 6 pm. Shall I book Saturday at 11?', hinglish: 'Site visit roz 10 se 6 baje tak. Saturday 11 baje book kar doon?', 'hi-IN': 'साइट विज़िट रोज़ 10 से 6 बजे तक। शनिवार 11 बजे बुक कर दूँ?' },
      send: { 'en-IN': 'Sent. The floor plan and location pin are on your WhatsApp.', hinglish: 'Bhej diya, floor plan aur location WhatsApp par hai.', 'hi-IN': 'भेज दिया, फ़्लोर प्लान और लोकेशन WhatsApp पर है।' },
      human: { 'en-IN': 'Of course, I’m connecting you to our sales manager.', hinglish: 'Bilkul, sales manager se connect kar rahi hoon.', 'hi-IN': 'बिल्कुल, सेल्स मैनेजर से जोड़ रही हूँ।' },
      other: { 'en-IN': 'Are you looking for a 2BHK or a 3BHK, and in which area?', hinglish: 'Aap 2BHK dekh rahe ho ya 3BHK, aur kaunsa area?', 'hi-IN': 'आप 2BHK देख रहे हैं या 3BHK, और कौन-सा एरिया?' },
    },
    lines: {
      'en-IN': [
        { who: 'agent', text: 'Hi Rahul, Meera from Skyline Homes. You asked about our 2BHK in Baner?' },
        { who: 'caller', text: 'Yes, what’s the price?' },
        { who: 'agent', text: 'From ₹82 lakh. Shall I book a site visit this Saturday?' },
      ],
      'hi-IN': [
        { who: 'agent', text: 'नमस्ते राहुल जी, स्काईलाइन होम्स से मीरा। आपने बानेर 2BHK के बारे में पूछा था?' },
        { who: 'caller', text: 'हाँ, कीमत क्या है?' },
        { who: 'agent', text: '₹82 लाख से। शनिवार को साइट विज़िट रख दूँ?' },
      ],
      hinglish: [
        { who: 'agent', text: 'Hi Rahul ji, Skyline Homes se Meera. Baner 2BHK ke baare mein poocha tha?' },
        { who: 'caller', text: 'Haan, price kya hai?' },
        { who: 'agent', text: '₹82 lakh se start. Saturday site visit rakh doon?' },
      ],
    },
  },
  {
    id: 'clinic', lang0: 'hinglish', greeting: 'Namaste, Smile Dental se Riya bol rahi hoon. Bataiye, main aapki kaise madad karun?', who: 'Riya', role: 'Patient care counselor', label: 'Clinics', business: 'Smile Dental', counselor: 'Riya, patient counselor', orb: 'lavender', outcome: 'Appointment confirmed, 4 pm',
    replies: {
      price: { 'en-IN': 'A check-up with cleaning is ₹800, and the consultation is free this month.', hinglish: 'Check-up cleaning ke saath ₹800, consultation is mahine free hai.', 'hi-IN': 'सफ़ाई के साथ चेक-अप ₹800, कंसल्टेशन इस महीने मुफ़्त है।' },
      time: { 'en-IN': 'Dr. Rao is free tomorrow at 11:30 am or 4 pm. Which suits you?', hinglish: 'Dr. Rao kal 11:30 ya 4 baje free hain. Kaunsa chalega?', 'hi-IN': 'डॉ. राव कल 11:30 या 4 बजे फ्री हैं। कौन-सा ठीक रहेगा?' },
      send: { 'en-IN': 'I’ve sent the clinic address and a map link on WhatsApp.', hinglish: 'Clinic ka address aur map link WhatsApp kar diya.', 'hi-IN': 'क्लिनिक का पता और मैप लिंक WhatsApp कर दिया।' },
      human: { 'en-IN': 'Let me connect you to our front desk right away.', hinglish: 'Main abhi front desk se connect karti hoon.', 'hi-IN': 'मैं अभी फ़्रंट डेस्क से जोड़ती हूँ।' },
      other: { 'en-IN': 'Is this for a check-up, or are you in pain right now?', hinglish: 'Check-up ke liye hai ya abhi dard ho raha hai?', 'hi-IN': 'चेक-अप के लिए है या अभी दर्द हो रहा है?' },
    },
    lines: {
      'en-IN': [
        { who: 'caller', text: 'I’d like a dental check-up tomorrow.' },
        { who: 'agent', text: 'Dr. Rao is free at 11:30 am or 4 pm. Which suits you?' },
        { who: 'caller', text: '4 pm, please.' },
        { who: 'agent', text: 'Booked for 4 pm. I’ll send the address on WhatsApp.' },
      ],
      'hi-IN': [
        { who: 'caller', text: 'कल डेंटल चेक-अप बुक करना है।' },
        { who: 'agent', text: 'डॉ. राव 11:30 या 4 बजे फ्री हैं। कौन-सा ठीक रहेगा?' },
        { who: 'caller', text: '4 बजे।' },
        { who: 'agent', text: '4 बजे बुक हो गया। पता WhatsApp पर भेज रही हूँ।' },
      ],
      hinglish: [
        { who: 'caller', text: 'Kal dental check-up book karna hai.' },
        { who: 'agent', text: 'Dr. Rao 11:30 ya 4 baje free hain. Kaunsa chalega?' },
        { who: 'caller', text: '4 baje.' },
        { who: 'agent', text: '4 baje book ho gaya. Address WhatsApp kar rahi hoon.' },
      ],
    },
  },
  {
    id: 'loans', lang0: 'en-IN', greeting: 'Hello, this is Ishita from Fincare Lending. How can I help you with your loan today?', who: 'Ishita', role: 'Loans counselor', label: 'Lending', business: 'Fincare Lending', counselor: 'Ishita, loans counselor', orb: 'sky', outcome: 'Upload link sent, rate locked',
    replies: {
      price: { 'en-IN': 'Your rate is 10.5% a year. On ₹5 lakh over 3 years, the EMI is about ₹16,250.', hinglish: 'Rate 10.5% hai. ₹5 lakh, 3 saal ke liye EMI lagbhag ₹16,250.', 'hi-IN': 'रेट 10.5% है। ₹5 लाख, 3 साल के लिए EMI लगभग ₹16,250।' },
      time: { 'en-IN': 'Once your salary slip is in, the money reaches your account within 24 hours.', hinglish: 'Salary slip aate hi 24 ghante mein paisa account mein.', 'hi-IN': 'सैलरी स्लिप आते ही 24 घंटे में पैसा खाते में।' },
      send: { 'en-IN': 'I’ve sent the secure upload link to your WhatsApp.', hinglish: 'Secure upload link WhatsApp par bhej diya.', 'hi-IN': 'सुरक्षित अपलोड लिंक WhatsApp पर भेज दिया।' },
      human: { 'en-IN': 'Sure, I’ll connect you to your relationship manager.', hinglish: 'Zaroor, aapke relationship manager se connect karti hoon.', 'hi-IN': 'ज़रूर, आपके रिलेशनशिप मैनेजर से जोड़ती हूँ।' },
      other: { 'en-IN': 'Would you like to know the EMI, or the documents you still need?', hinglish: 'Aap EMI jaanna chahenge ya baaki documents?', 'hi-IN': 'आप EMI जानना चाहेंगे या बाकी दस्तावेज़?' },
    },
    lines: {
      'en-IN': [
        { who: 'agent', text: 'Hi Neha, Ishita from Fincare. Your personal loan is approved in principle.' },
        { who: 'caller', text: 'Great, what’s next?' },
        { who: 'agent', text: 'Just upload your latest salary slip and I’ll lock the 10.5% rate for you today.' },
      ],
      'hi-IN': [
        { who: 'agent', text: 'नमस्ते नेहा जी, फिनकेयर से इशिता। आपका पर्सनल लोन सैद्धांतिक रूप से मंज़ूर है।' },
        { who: 'caller', text: 'बढ़िया, आगे क्या करना है?' },
        { who: 'agent', text: 'बस अपनी सैलरी स्लिप अपलोड कर दीजिए, मैं आज ही 10.5% रेट लॉक कर दूँगी।' },
      ],
      hinglish: [
        { who: 'agent', text: 'Hi Neha ji, Fincare se Ishita. Aapka personal loan in-principle approve ho gaya hai.' },
        { who: 'caller', text: 'Great, ab aage kya?' },
        { who: 'agent', text: 'Bas latest salary slip upload kar dijiye, main aaj hi 10.5% rate lock kar dungi.' },
      ],
    },
  },
  {
    id: 'orders', lang0: 'hinglish', greeting: 'Hi! Bloom Organics se Kavya. Bataiye, aapke order mein main kaise help karun?', who: 'Kavya', role: 'Orders counselor', label: 'D2C', business: 'Bloom Organics', counselor: 'Kavya, orders counselor', orb: 'rose', outcome: 'COD order confirmed, free sample added',
    replies: {
      price: { 'en-IN': 'The serum is ₹649, and delivery is free on orders above ₹499.', hinglish: 'Serum ₹649 ka hai, ₹499 se upar delivery free.', 'hi-IN': 'सीरम ₹649 का है, ₹499 से ऊपर डिलीवरी मुफ़्त।' },
      time: { 'en-IN': 'It ships today and reaches you by Thursday.', hinglish: 'Aaj ship hoga, Thursday tak pahunch jayega.', 'hi-IN': 'आज शिप होगा, गुरुवार तक पहुँच जाएगा।' },
      send: { 'en-IN': 'I’ve sent the tracking link to your WhatsApp.', hinglish: 'Tracking link WhatsApp par bhej diya.', 'hi-IN': 'ट्रैकिंग लिंक WhatsApp पर भेज दिया।' },
      human: { 'en-IN': 'Sure, connecting you to our customer care team.', hinglish: 'Zaroor, customer care team se connect karti hoon.', 'hi-IN': 'ज़रूर, कस्टमर केयर टीम से जोड़ती हूँ।' },
      other: { 'en-IN': 'Would you like to track your order, or change the delivery address?', hinglish: 'Order track karna hai ya delivery address badalna hai?', 'hi-IN': 'ऑर्डर ट्रैक करना है या डिलीवरी पता बदलना है?' },
    },
    lines: {
      'en-IN': [
        { who: 'agent', text: 'Hi Pooja, Kavya from Bloom Organics. Your vitamin C serum is ready to ship.' },
        { who: 'caller', text: 'Can I pay cash on delivery?' },
        { who: 'agent', text: 'Of course. It reaches you by Thursday, and I’ve added a free sample.' },
      ],
      'hi-IN': [
        { who: 'agent', text: 'नमस्ते पूजा जी, ब्लूम ऑर्गेनिक्स से काव्या। आपका विटामिन C सीरम का ऑर्डर तैयार है।' },
        { who: 'caller', text: 'कैश ऑन डिलीवरी हो जाएगा?' },
        { who: 'agent', text: 'बिल्कुल। गुरुवार तक पहुँच जाएगा, और एक फ्री सैंपल भी जोड़ दिया है।' },
      ],
      hinglish: [
        { who: 'agent', text: 'Hi Pooja ji, Bloom Organics se Kavya. Aapka vitamin C serum ka order ready hai.' },
        { who: 'caller', text: 'Cash on delivery ho jayega?' },
        { who: 'agent', text: 'Bilkul. Thursday tak pahunch jayega, aur ek free sample bhi add kar diya hai.' },
      ],
    },
  },
];

const COUNSELORS: { name: string; role: string; org: string; langs: string; lang: Lang; orb: Orb; line: string }[] = [
  { name: 'Aanya', role: 'Admissions', org: 'Sunrise Academy', langs: 'Hinglish, English', lang: 'hinglish', orb: 'mint',
    line: 'Aap job karte ho, toh weekend batch aapke liye best rahega. Brochure WhatsApp kar doon?' },
  { name: 'Meera', role: 'Property', org: 'Skyline Homes', langs: 'English, Hindi', lang: 'en-IN', orb: 'peach',
    line: 'The 2BHK in Baner gets lovely morning light. Shall I book you a site visit this Saturday?' },
  { name: 'Riya', role: 'Patient care', org: 'Smile Dental', langs: 'हिंदी, English', lang: 'hi-IN', orb: 'lavender',
    line: 'घबराइए मत, यह बिल्कुल दर्द रहित है। कल शाम 4 बजे डॉ. राव से मिल लीजिए?' },
  { name: 'Ishita', role: 'Loans', org: 'Fincare Lending', langs: 'English, Hinglish', lang: 'en-IN', orb: 'sky',
    line: 'You are just one document away. Upload your salary slip and I will keep your rate locked.' },
  { name: 'Kavya', role: 'Orders', org: 'Bloom Organics', langs: 'Hinglish, English', lang: 'hinglish', orb: 'rose',
    line: 'Aapka serum aaj ship ho raha hai. Thursday tak pahunch jayega, free sample ke saath.' },
];

const STATEMENT = 'Your customers call at 11 pm. On Sundays. In Hinglish. Your QwickCall counselor answers every one of them. Listens. Recommends the right course. Sends the brochure on WhatsApp, and tells your team exactly who is ready to join.';

const STATS = [
  { value: 1, prefix: '< ', suffix: ' s', label: 'to reply. Conversations that feel like a real counselor, not a menu.' },
  { value: 3, suffix: '', label: 'languages. English, Hindi and Hinglish, switching mid-call.' },
  { value: 24, suffix: ' × 7', label: 'availability. Nights, Sundays and festival days.' },
  { value: 100, suffix: '%', label: 'of conversations summarised and handed to your team.' },
];

const STEPS: { title: string; body: string; screen: React.ReactNode }[] = [
  {
    title: 'Hire your counselor.',
    body: 'Give them a name, a role and a manner. Describe how they should guide callers, in plain language. No scripts, no code.',
    screen: (
      <div className="ph-app">
        <div className="ph-app-title">New counselor</div>
        <div className="ph-row"><span>Name</span><b>Aanya</b></div>
        <div className="ph-row"><span>Role</span><b>Admissions</b></div>
        <div className="ph-note">Warm and helpful. Ask about the caller’s background before recommending a course.</div>
        <div className="ph-chips"><span className="on">English</span><span className="on">हिंदी</span><span className="on">Hinglish</span></div>
      </div>
    ),
  },
  {
    title: 'Brief them on your business.',
    body: 'Share your brochure, fee structure and website. Your counselor answers only from what you give them, and never makes things up.',
    screen: (
      <div className="ph-app">
        <div className="ph-app-title">Knowledge</div>
        {[['Course brochure.pdf', '42 sections'], ['Fee structure.pdf', '9 sections'], ['sunrise.in', 'Website']].map(([n, m]) => (
          <div className="ph-file" key={n}><FileText size={14} /><span><b>{n}</b><span>{m}</span></span><Check size={14} className="ok" /></div>
        ))}
      </div>
    ),
  },
  {
    title: 'Have a conversation.',
    body: 'Talk to them in your browser or have them call your phone. Adjust anything, then talk again in seconds.',
    screen: (
      <div className="ph-app ph-app-center">
        <div className="ph-mic"><Mic size={22} /></div>
        <div className="ph-q">“Do you have evening batches?”</div>
        <div className="ph-a">“Yes, Monday to Friday, 7 to 9 pm. Shall I send the schedule?”</div>
        <div className="ph-latency">Replied in 0.6 s</div>
      </div>
    ),
  },
  {
    title: 'Put them on your number.',
    body: 'Get a phone number and your counselor starts taking every call. Interested callers land in your CRM before the call even ends.',
    screen: (
      <div className="ph-app">
        <div className="ph-app-title">Your line</div>
        <div className="ph-number">+91 73146 24575<span>Live</span></div>
        <div className="ph-row"><span>Answered by</span><b>Aanya</b></div>
        <div className="ph-row"><span>Transfers to</span><b>Front desk</b></div>
        <div className="ph-row"><span>Hours</span><b>24 × 7</b></div>
      </div>
    ),
  },
];

const TILES = [
  { id: 'knowledge', dark: false, icon: BookOpen, title: 'Knowledge.', tag: 'Answers from your documents. Never made up.', body: 'If something isn’t written down, your counselor says so and offers a callback instead of guessing.' },
  { id: 'workflows', dark: true, icon: Workflow, title: 'Workflows.', tag: 'Every new lead, called in minutes.', body: 'A form is filled, your counselor calls back, and the result lands in your CRM, sheet, Slack or WhatsApp.' },
  { id: 'leads', dark: true, icon: Users, title: 'Leads.', tag: 'Every conversation becomes a qualified lead.', body: 'A summary, the caller’s main question, their mood and the next step. Sorted hot, warm and cold.' },
  { id: 'analytics', dark: false, icon: BarChart3, title: 'Analytics.', tag: 'See what callers ask, and what converts.', body: 'Calls, talk time, how many your counselor resolved on their own, and how many leads they captured.' },
];

const CASES: { icon: typeof Home; t: string; b: string; who: string; role: string; orb: Orb; q: string; a: string; out: string; lang?: string }[] = [
  { icon: GraduationCap, t: 'Admissions', b: 'Answers course, fee and batch questions, then sends the brochure on WhatsApp.',
    who: 'Aanya', role: 'Admissions', orb: 'mint', q: 'Weekend batch hai kya?', a: 'Haan ji, Saturday aur Sunday morning. Brochure bhej doon?', out: 'Brochure sent on WhatsApp' },
  { icon: Home, t: 'Real estate', b: 'Calls every portal lead within minutes and books site visits.',
    who: 'Meera', role: 'Property', orb: 'peach', q: 'What’s the price of the 2BHK?', a: 'From ₹82 lakh. Shall I book you a site visit on Saturday?', out: 'Site visit booked, Sat 11 am' },
  { icon: HeartPulse, t: 'Clinics', b: 'Books, moves and confirms appointments without a busy front desk.',
    who: 'Riya', role: 'Patient care', orb: 'lavender', q: 'कल चेक-अप हो सकता है?', a: 'जी, डॉ. राव शाम 4 बजे फ्री हैं। बुक कर दूँ?', out: 'Appointment confirmed', lang: 'hi' },
  { icon: Landmark, t: 'Lending & insurance', b: 'Qualifies leads and reminds customers about pending documents.',
    who: 'Ishita', role: 'Loans', orb: 'sky', q: 'Which documents do I still need?', a: 'Just your latest salary slip. I’ll send the upload link now.', out: 'Upload link sent' },
  { icon: ShoppingBag, t: 'D2C & e-commerce', b: 'Confirms orders, recovers carts and answers delivery questions.',
    who: 'Kavya', role: 'Orders', orb: 'rose', q: 'Where is my order?', a: 'It’s out for delivery and will reach you by 6 pm today.', out: 'Order status shared' },
  { icon: PhoneCall, t: 'Customer support', b: 'Resolves common questions and hands the rest to your team, with context.',
    who: 'Neha', role: 'Support', orb: 'mint', q: 'Can I talk to someone?', a: 'Of course. Connecting you to Rohan, he can see our chat.', out: 'Transferred with full context' },
];

const INTEGRATIONS = [
  { name: 'HubSpot', icon: Building2 }, { name: 'LeadSquared', icon: Users }, { name: 'Google Sheets', icon: FileText },
  { name: 'Google Calendar', icon: CalendarDays }, { name: 'Cal.com', icon: CalendarDays }, { name: 'Notion', icon: BookOpen },
  { name: 'Slack', icon: Bell }, { name: 'WhatsApp', icon: MessageCircle }, { name: 'Email', icon: Mail },
  { name: 'Any CRM, by webhook', icon: Webhook }, { name: 'Exotel', icon: PhoneCall }, { name: 'SIP / Asterisk', icon: Plug },
];

const PLANS = [
  { name: 'Trial', tagline: 'Try it on your own phone.', price: 'Free', unit: 'to start', cta: 'Start free', highlight: false,
    items: ['1 counselor', '1 phone number', 'Inbound and test calls', 'Brochure by email', 'Transfer to your team'] },
  { name: 'Growth', tagline: 'For teams following up leads.', price: `From ${RATE_FROM}`, unit: 'per minute', cta: 'Start free', highlight: true,
    items: ['3 counselors, 2 numbers', 'Outbound lead calling', 'Workflows and CRM webhook', 'WhatsApp brochure', 'Website chat widget'] },
  { name: 'Business', tagline: 'For high call volumes.', price: 'Custom', unit: 'volume pricing', cta: 'Talk to us', highlight: false,
    items: ['10+ counselors and numbers', 'WhatsApp assistant', 'API access', 'Bring your own carrier', 'Priority onboarding'] },
];

const FAQS = [
  { q: 'Which languages do counselors speak?', a: 'English, Hindi and natural Hinglish. Callers can switch language mid-call and the counselor follows them.' },
  { q: 'Is the counselor a real person?', a: 'No. QwickCall counselors are AI, trained on your business to sound warm and natural. If a caller sincerely asks, the counselor says so and offers to connect them to your team. They never claim to be human.' },
  { q: 'What if it doesn’t know an answer?', a: 'It answers only from the documents you upload. If something isn’t covered, it says so and offers a callback, so it never invents prices or promises.' },
  { q: 'Can it transfer calls to my staff?', a: 'Yes. When a caller asks for a person, the counselor hands the call to your team. If nobody picks up, it takes their details for a callback.' },
  { q: 'Do I need my own phone line?', a: 'No. We assign you a number. If you already use Exotel or a SIP trunk, you can connect your own carrier on the Business plan.' },
  { q: 'How am I billed?', a: `Talk time is prepaid and charged per minute, from ${RATE_FROM} a minute. Test conversations in the browser are free.` },
];

/* ── Scroll machinery ─────────────────────────────────────────────────────── */
const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Calls `fn` once per animation frame while the page scrolls or resizes. */
function useScrollFrame(fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let raf = 0;
    const tick = () => { raf = 0; ref.current(); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
}

/** Fades and lifts [data-reveal] elements into place the first time they scroll into view. */
function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!('IntersectionObserver' in window) || reduceMotion()) {
      els.forEach((el) => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          (e.target as HTMLElement).classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.1 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

/**
 * Apple-style scroll scrubbing. Every [data-scrub] element gets a CSS variable --s (0 to 1) tied to
 * its scroll position, so motion follows the user's scroll in both directions. Values are eased
 * toward the target each frame (a soft lerp), which gives the fluid "catch-up" feel without
 * hijacking native scrolling.
 *   data-scrub="enter"   0 as the element's top enters the viewport, 1 once it is data-span of the way up (default)
 *   data-scrub="page"    0 at the top of the page, 1 after scrolling data-span viewports
 *   data-scrub="through" 0 entering at the bottom, 1 leaving at the top
 *   data-scrub="pin"     progress through a tall section with a sticky child
 */
function useScrub() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-scrub]'));
    if (reduceMotion()) {
      els.forEach((el) => el.style.setProperty('--s', el.dataset.scrub === 'page' ? '0' : '1'));
      return;
    }
    const cur = new Map<HTMLElement, number>();
    const target = (el: HTMLElement) => {
      const vh = window.innerHeight;
      const span = parseFloat(el.dataset.span || '') || 0.8;
      const mode = el.dataset.scrub || 'enter';
      if (mode === 'page') return clamp01(window.scrollY / (vh * span));
      const r = el.getBoundingClientRect();
      if (mode === 'through') return clamp01((vh - r.top) / (vh + r.height));
      if (mode === 'pin') return clamp01((-r.top + vh * 0.15) / Math.max(1, r.height - vh));
      return clamp01((vh - r.top) / (vh * span));
    };
    let raf = 0;
    const targets = new Array<number>(els.length);
    const tick = () => {
      raf = 0;
      let moving = false;
      // Read every position first, then write every style, so the browser lays out once per frame
      for (let i = 0; i < els.length; i++) targets[i] = target(els[i]);
      for (let i = 0; i < els.length; i++) {
        const el = els[i];
        const t = targets[i];
        const c = cur.get(el);
        let n = c === undefined ? t : c + (t - c) * 0.11;
        if (Math.abs(t - n) < 0.0008) n = t;
        else moving = true;
        if (n !== c) {
          cur.set(el, n);
          el.style.setProperty('--s', n.toFixed(4));
        }
      }
      if (moving) raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
    kick();
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    return () => {
      window.removeEventListener('scroll', kick);
      window.removeEventListener('resize', kick);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
}

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ── Hero: a live call with one of the counselors ────────────────────────────
   The counselors sit around the phone as a horizontal carousel; the active one is "inside" the phone,
   whose screen takes their colour. Tapping a card slides the row so that counselor glides into the
   phone. The phone's buttons work: the mic listens (or opens a text box where speech recognition is
   unavailable), the speaker plays the counselor's voice, and the red button ends the call.
   Answers come from the server's in-character counselor (/api/v1/demo/persona-chat) in the caller's language
   (English, Hindi or Hinglish, detected from what they say); short written replies are used only if it is unreachable. */
const INTENTS: [Intent, RegExp][] = [
  ['human', /human|person|someone|real|team|manager|transfer|insaan|kisi se|इंसान|किसी से|मैनेजर/i],
  ['send', /send|whatsapp|brochure|address|pdf|link|location|track|bhej|भेज|ब्रोशर|पता|लिंक/i],
  ['price', /price|cost|fee|fees|emi|rate|interest|kitna|kitni|kitne|paisa|charges?|cod|cash|कीमत|फीस|कितन|रेट|ब्याज|खर्च|कैश/i],
  ['time', /when|time|slot|tomorrow|today|kab|kal|batch|visit|timing|schedule|appointment|deliver|कब|समय|कल|स्लॉट|टाइम|डिलीवरी/i],
];
/** Split text into sentences for speech, so the first one can start playing while the rest are synthesised. */
function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of text.matchAll(/(?<!\d)[.!?।]+(?=\s)/g)) {
    const end = (m.index ?? 0) + m[0].length;
    if (/(?:^|\s)(?:Dr|Mr|Mrs|Ms|Sr|Jr|St|No|डॉ)\.$/i.test(text.slice(0, end))) continue; // 'Dr. Rao' stays one phrase
    const piece = text.slice(start, end).trim();
    if (piece.length >= 12) { out.push(piece); start = end; }
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

const FALLBACK_AGAIN: Record<Lang, string> = {
  'en-IN': 'Sorry, could you tell me a little more about what you need?',
  hinglish: 'Sorry, thoda aur bataiye, aapko kis cheez mein madad chahiye?',
  'hi-IN': 'माफ़ कीजिए, थोड़ा और बताइए, आपको किस चीज़ में मदद चाहिए?',
};
const intentOf = (q: string): Intent => INTENTS.find(([, re]) => re.test(q))?.[0] || 'other';

/** Devanagari means Hindi; common Hindi words written in Latin letters mean Hinglish; otherwise English. */
const HINGLISH_WORDS = /\b(hai|hain|kya|kyaa|kitna|kitni|kitne|mujhe|muje|chahiye|nahi|nahin|haan|aap|aapka|aapki|kab|kal|karna|karni|karo|hoga|hogi|mera|meri|batao|bataiye|bhej|bhejo|kaise|theek|thik|accha|acha|ji|mein|aur|bhi|yeh|ye|woh|kaun|kaunsa|kahan|kitne|wala|wali|dijiye|chalega|ho jayega|tak)\b/i;
const detectLang = (t: string): Lang => (/[ऀ-ॿ]/.test(t) ? 'hi-IN' : HINGLISH_WORDS.test(t) ? 'hinglish' : 'en-IN');

const TINTS: Record<Orb, [string, string]> = {
  mint: ['#2f8f7f', '#0d3b35'],
  peach: ['#c4664a', '#4a1d14'],
  lavender: ['#7f66c2', '#251a45'],
  sky: ['#4f80c4', '#132849'],
  rose: ['#c4587a', '#43142a'],
};
/** Carousel slot for a card, relative to the active counselor: 0 is inside the phone, ±1 beside it, ±2 outside. */
const slotOf = (i: number, active: number, n: number) => {
  const d = (((i - active) % n) + n) % n;
  return d <= n / 2 ? d : d - n;
};
const SLOT_CLASS: Record<number, string> = { [-2]: 'slot-m2', [-1]: 'slot-m1', 0: 'slot-0', 1: 'slot-p1', 2: 'slot-p2' };

type Recognition = {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null; onend: (() => void) | null;
  start: () => void; stop: () => void;
};
const getRecognition = (): (new () => Recognition) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
};

const HeroDemo: React.FC<{ ctaLabel: string; onCta: () => void; onTry: () => void }> = ({ ctaLabel, onCta, onTry }) => {
  const n = SCENES.length;
  const [sceneIdx, setSceneIdx] = useState(0);
  const scene = SCENES[sceneIdx];
  const [convLang, setConvLang] = useState<Lang>(SCENES[0].lang0);
  const [shown, setShown] = useState(1);              // attract mode: lines of the sample script shown so far
  const [live, setLive] = useState(false);            // the visitor picked a counselor: a real back-and-forth
  const [talk, setTalk] = useState<CallLine[]>([]);   // live conversation
  const [ended, setEnded] = useState(false);
  const [callKey, setCallKey] = useState(0);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [listening, setListening] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<Recognition | null>(null);
  const callRef = useRef(0);                          // id of the current call, so stale audio/recognition callbacks are ignored
  const micAuto = useRef(true);                       // reopen the mic after each reply unless the visitor turned it off
  const speakerRef = useRef(false);
  const convLangRef = useRef<Lang>(SCENES[0].lang0);
  const callStart = useRef(Date.now());
  const [endedAfter, setEndedAfter] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const script = scene.lines[scene.lang0];
  const lines = live ? talk : script.slice(0, shown);
  const lastAgent = [...lines].reverse().find((l) => l.who === 'agent' && l.text !== '•••')?.text || '';
  useEffect(() => { speakerRef.current = speakerOn; }, [speakerOn]);
  const talkRef = useRef<CallLine[]>([]);
  useEffect(() => { talkRef.current = talk; }, [talk]);
  useEffect(() => { convLangRef.current = convLang; }, [convLang]);

  // Cards that wrap round the end of the carousel remount, so they fade in at their new side instead of sweeping across
  const prevSlots = useRef<Record<string, number>>({});
  const wraps = useRef<Record<string, number>>({});
  const slots = SCENES.map((c, i) => {
    const sl = slotOf(i, sceneIdx, n);
    const prev = prevSlots.current[c.id];
    if (prev !== undefined && Math.abs(sl - prev) > 2) wraps.current[c.id] = (wraps.current[c.id] || 0) + 1;
    return sl;
  });
  useEffect(() => { SCENES.forEach((c, i) => { prevSlots.current[c.id] = slots[i]; }); });

  // Attract mode: until the visitor picks a counselor, sample calls play and the carousel rotates
  useEffect(() => {
    if (live || ended) return;
    if (shown >= script.length) {
      const t = setTimeout(() => { setSceneIdx((i) => (i + 1) % n); setShown(1); setCallKey((k) => k + 1); }, 4500);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setShown((x) => x + 1), 1800);
    return () => clearTimeout(t);
  }, [shown, script.length, live, ended, n]);

  // Speech queue: sentences are queued as the reply streams in, each starts downloading at once, and they play in order
  const queueRef = useRef<{ call: number; lang: Lang; items: HTMLAudioElement[]; closed: boolean; then?: () => void } | null>(null);
  const kill = (a: HTMLAudioElement) => { a.onended = null; a.onerror = null; a.pause(); a.removeAttribute('src'); a.load(); };
  const stopAudio = () => {
    const q = queueRef.current;
    queueRef.current = null;
    q?.items.forEach(kill);
    if (audioRef.current) kill(audioRef.current);
    audioRef.current = null;
    setPlaying(false);
  };
  const playNext = () => {
    const q = queueRef.current;
    if (!q || q.call !== callRef.current) return;
    const a = q.items.shift();
    if (!a) {
      audioRef.current = null;
      if (q.closed) { queueRef.current = null; setPlaying(false); q.then?.(); }
      return; // more text is still streaming in; queueSentence() resumes playback
    }
    audioRef.current = a;
    a.onended = playNext;
    a.onerror = playNext;
    a.play().catch(playNext);
  };
  /** Start speaking a reply; `then` runs once every queued sentence has played and endSpeech() was called. */
  const beginSpeech = (lang: Lang, then?: () => void) => { stopAudio(); queueRef.current = { call: callRef.current, lang, items: [], closed: false, then }; setPlaying(true); };
  const queueSentence = (text: string) => {
    const q = queueRef.current;
    if (!q || q.call !== callRef.current || !text.trim()) return;
    const a = new Audio(apiClient.counselorVoiceUrl(text, q.lang));
    a.preload = 'auto';
    q.items.push(a);
    if (!audioRef.current) playNext();
  };
  /** No more sentences are coming. Returns false if the speech was already stopped (speaker off or a new call). */
  const endSpeech = () => {
    const q = queueRef.current;
    if (!q || q.call !== callRef.current) return false;
    q.closed = true;
    if (!audioRef.current && !q.items.length) playNext();
    return true;
  };
  const stopListening = () => {
    const r = recRef.current;
    recRef.current = null;
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; try { r.stop(); } catch { /* already stopped */ } }
    setListening(false);
  };
  useEffect(() => () => { audioRef.current?.pause(); try { recRef.current?.stop(); } catch { /* noop */ } }, []);

  /** Speak a line in the counselor's voice; `then` runs when it finishes (or right away if the voice is unavailable). */
  const speak = useCallback((text: string, lang: Lang, then?: () => void) => {
    if (!text) { then?.(); return; }
    beginSpeech(lang, then);
    // The first sentence alone so it starts quickly, then the rest as one clip so it sounds like one natural reply
    const [first, ...rest] = splitSentences(text);
    queueSentence(first);
    if (rest.length) queueSentence(rest.join(' '));
    endSpeech();
  }, []);

  const askRef = useRef<(q: string) => void>(() => {});
  /** Open the microphone; speech goes to ask(). Falls back to a text box where speech recognition is unavailable or blocked. */
  const listen = useCallback(() => {
    if (recRef.current) return;
    const SR = getRecognition();
    if (!SR) { setTyping(true); return; }
    const call = callRef.current;
    const rec = new SR();
    // Indian English also transcribes Hinglish; switch to Hindi once the caller has spoken Hindi
    rec.lang = convLangRef.current === 'hi-IN' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => { const t = e.results[0]?.[0]?.transcript; if (t && call === callRef.current) askRef.current(t); };
    rec.onerror = (e) => {
      recRef.current = null; setListening(false);
      const err = e?.error;
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') { micAuto.current = false; setTyping(true); }
    };
    rec.onend = () => { if (recRef.current === rec) recRef.current = null; setListening(false); };
    recRef.current = rec;
    try { rec.start(); setListening(true); } catch { recRef.current = null; setTyping(true); }
  }, []);

  // A short pause before the mic opens, so it never catches the tail of the counselor's own voice
  const afterAgentSpoke = useCallback(() => {
    const call = callRef.current;
    setTimeout(() => { if (call === callRef.current && micAuto.current) listen(); }, 350);
  }, [listen]);

  /** Start a live call: greeting out loud, then the mic opens. */
  const startCall = (i: number) => {
    stopAudio(); stopListening();
    callRef.current += 1;
    const c = SCENES[i];
    setSceneIdx(i); setLive(true); setEnded(false); setTyping(false); setDraft(''); setBusy(false);
    setConvLang(c.lang0); convLangRef.current = c.lang0;
    setTalk([{ who: 'agent', text: c.greeting }]);
    setCallKey((k) => k + 1); callStart.current = Date.now();
    micAuto.current = true;
    setSpeakerOn(true); speakerRef.current = true;
    speak(c.greeting, c.lang0, afterAgentSpoke);
  };

  const ask = useCallback(async (q: string) => {
    const text = q.trim();
    if (!text) return;
    stopListening();
    const call = callRef.current;
    const l = detectLang(text);
    setConvLang(l); convLangRef.current = l;
    const history = talkRef.current.filter((x) => x.text !== '•••');
    setTalk((m) => [...m, { who: 'caller', text }, { who: 'agent', text: '•••' }]);
    setBusy(true);
    const c = SCENES[sceneIdxRef.current];
    const msgs = [...history, { who: 'caller' as const, text }].map((x) => ({ role: x.who === 'agent' ? 'assistant' as const : 'user' as const, content: x.text }));
    const showReply = (t: string) => setTalk((m) => [...m.slice(0, -1), { who: 'agent', text: t }]);
    const voiced = speakerRef.current;
    if (voiced) beginSpeech(l, afterAgentSpoke);

    // A real in-character answer, streamed: the first finished sentence is spoken straight away and the rest follows
    // as one clip. The short written replies are only a fallback when the server is unreachable.
    let shownText = '';
    const ok = await apiClient.personaChatStream(c.id, msgs, l, (ev) => {
      if (call !== callRef.current) return;
      if (ev.d) shownText += ev.d;
      if (ev.s && speakerRef.current) { setBusy(false); queueSentence(ev.s); }
    });
    if (call !== callRef.current) return;
    if (!ok && !shownText) {
      let reply = await apiClient.personaChat(c.id, msgs, l);
      if (call !== callRef.current) return;
      if (!reply) {
        const canned = c.replies[intentOf(text)][l];
        const lastSaid = [...history].reverse().find((x) => x.who === 'agent')?.text;
        reply = canned === lastSaid ? FALLBACK_AGAIN[l] : canned;
      }
      shownText = reply;
      if (voiced && speakerRef.current) {
        const [first, ...rest] = splitSentences(reply);
        queueSentence(first);
        if (rest.length) queueSentence(rest.join(' '));
      }
    }
    showReply(shownText); // kept for the conversation history; the live call shows no text
    setBusy(false);
    // If the speaker was turned off meanwhile there is nothing left to wait for: hand the turn back to the caller
    if (!(voiced && endSpeech())) afterAgentSpoke();
  }, [afterAgentSpoke]);
  const sceneIdxRef = useRef(0);
  useEffect(() => { sceneIdxRef.current = sceneIdx; }, [sceneIdx]);
  useEffect(() => { askRef.current = ask; }, [ask]);

  const onMic = () => {
    if (ended) return;
    if (!live) { startCall(sceneIdx); return; }
    if (listening) { micAuto.current = false; stopListening(); return; }
    if (!getRecognition()) { setTyping((t) => !t); return; }
    micAuto.current = true;
    stopAudio();
    listen();
  };

  const onSpeaker = () => {
    if (ended) return;
    if (!live) { startCall(sceneIdx); return; }
    if (speakerOn) {
      setSpeakerOn(false); speakerRef.current = false;
      const wasPlaying = playing;
      stopAudio();
      if (wasPlaying) afterAgentSpoke();
      return;
    }
    setSpeakerOn(true); speakerRef.current = true;
    stopListening();
    speak(lastAgent, convLang, afterAgentSpoke);
  };

  const onEnd = () => {
    callRef.current += 1;
    stopAudio(); stopListening();
    setEndedAfter(Math.round((Date.now() - callStart.current) / 1000));
    setEnded(true); setLive(true); setTyping(false); setBusy(false);
  };

  // Fan out after the first paint; the slow first entrance then gives way to quicker carousel slides
  const [ready, setReady] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setReady(true)); });
    const t = setTimeout(() => setSettled(true), 2800);
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); clearTimeout(t); };
  }, []);

  const speaking = !ended && (playing || listening || (!live && shown < script.length && script[shown]?.who === 'agent'));
  const duration = `${String(Math.floor(endedAfter / 60)).padStart(2, '0')}:${String(endedAfter % 60).padStart(2, '0')}`;
  const who = scene.who;

  const inputSlot = ended ? null : typing ? (
    <form className="ph-input" onSubmit={(e) => { e.preventDefault(); if (!busy) { ask(draft); setDraft(''); } }}>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`Ask ${who} in any language…`} maxLength={160} aria-label={`Message ${who}`} autoFocus />
      <button type="submit" disabled={!draft.trim() || busy} aria-label="Send"><Send size={13} /></button>
    </form>
  ) : listening ? (
    <p className="ph-hint ph-hint-live">Listening… speak in English, Hindi or Hinglish</p>
  ) : live && busy ? (
    <p className="ph-hint">{who} is thinking…</p>
  ) : live && playing ? (
    <p className="ph-hint">{who} is speaking…</p>
  ) : live && !busy ? (
    <p className="ph-hint">Tap the mic to talk to {who}</p>
  ) : !live ? (
    <p className="ph-hint">Tap a counselor or the mic to start a call</p>
  ) : null;

  return (
    <div className={`lp-hero-stage ${ready ? 'go' : ''} ${settled ? 'settled' : ''}`} ref={stageRef} data-scrub="page" data-span="0.9">
      <div className="lp-lockup" role="group" aria-label="Counselors. Pick one to call.">
        {SCENES.map((c, i) => {
          const sl = slots[i];
          const on = sl === 0;
          return (
            <button
              key={`${c.id}-${wraps.current[c.id] || 0}`}
              type="button"
              className={`lp-hc ${SLOT_CLASS[sl]} ${(wraps.current[c.id] || 0) > 0 ? 'wrapped' : ''}`}
              onClick={() => startCall(i)}
              tabIndex={on ? -1 : 0}
              aria-hidden={on ? true : undefined}
              aria-label={`Call ${c.who}, ${c.role.toLowerCase()} at ${c.business}`}
            >
              <span className={`lp-pc lp-pc-${c.orb}`}>
                <span className="lp-pc-live"><PhoneCall size={10} /> Tap to call</span>
                <span className="lp-pc-orb"><i /><i /></span>
                <span className="lp-pc-caption">
                  <b>{c.who}</b>
                  <span>{c.role} · {c.business}</span>
                  <em>“{c.lines[c.lang0].find((l) => l.who === 'agent')?.text.split('. ').pop()}”</em>
                </span>
              </span>
            </button>
          );
        })}
        <div className="lp-hero-phone">
          <PhoneRender
            title={scene.business}
            subtitle={scene.counselor}
            orb={scene.orb}
            tint={TINTS[scene.orb]}
            lines={[]}
            speaking={speaking}
            lang={convLang === 'hi-IN' ? 'hi' : 'en'}
            resetKey={callKey}
            inputSlot={inputSlot}
            controls={{
              micOn: typing || listening, listening, speakerOn, onMic, onSpeaker, onEnd,
              micLabel: getRecognition() ? undefined : (typing ? 'Hide the keyboard' : `Type to ${who}`),
            }}
          >
            {ended && (
              <div className="ph-ended">
                <span className={`ph-avatar lp-avatar orb-${scene.orb}`} aria-hidden="true" />
                <div className="ph-call-title">{scene.business}</div>
                <div className="ph-call-sub">Call ended · {duration}</div>
                <div className="ph-ended-sum"><Check size={14} strokeWidth={2.6} /> {scene.outcome}</div>
                <button type="button" className="ph-again" onClick={() => startCall(sceneIdx)}>Call {who} again</button>
                <p className="ph-ended-hint">or tap another counselor</p>
              </div>
            )}
          </PhoneRender>
        </div>
      </div>
      <div className="lp-configurator">
        <p className="lp-hero-sub">A counselor for every line in your business. Trained on your courses, fees and policies, they guide every caller like your best team member would, and hand your team the leads.</p>
        <div className="lp-cta-row">
          <button type="button" className="lp-pill" onClick={onCta}>{ctaLabel}</button>
          <button type="button" className="lp-pill lp-pill-ghost" onClick={onTry}>Try it now</button>
        </div>
        <div className="lp-hero-controls">
          <button type="button" className="lp-link" onClick={onSpeaker}>
            {speakerOn ? <><Square size={11} fill="currentColor" /> Mute {who}</> : <><Play size={11} fill="currentColor" /> Hear {who}</>}
          </button>
        </div>
        <p className="lp-fine">Sample conversations. Counselors reply in the caller’s language. QwickCall counselors are AI, and the voice is generated live.</p>
      </div>
    </div>
  );
};

/* ── Statement backdrop (after the Siri sphere on apple.com/apple-intelligence).
   1. A clear glass sphere grows out of the centre, a soft streak of light inside it.
   2. The sphere swells past the edges of the screen and fades; the streak widens into a ribbon.
   3. Only the ribbon of light remains, flowing like a voice.
   Every phase follows the scroll progress (--s) that lights up the words; the ribbon keeps flowing on its own. ── */
const TAU = Math.PI * 2;
const smoothstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const StatementBackdrop: React.FC<{ hostRef: React.RefObject<HTMLElement | null> }> = ({ hostRef }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !host || !ctx) return;
    const still = reduceMotion();
    const hasConic = 'createConicGradient' in ctx;
    let w = 0, h = 0, raf = 0, visible = false, k = 1; // k: large-screen scale (--k in landing.css)

    // The glow is soft by nature, so it is drawn at a modest resolution: bands go into a
    // half-size buffer, get blurred once there, and are scaled up onto the main canvas.
    const bandA = document.createElement('canvas');
    const bandB = document.createElement('canvas');
    const actx = bandA.getContext('2d')!;
    const bctx = bandB.getContext('2d')!;
    const BAND = 0.5;
    const resize = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      w = canvas.clientWidth; h = canvas.clientHeight;
      k = parseFloat(getComputedStyle(host).getPropertyValue('--k')) || 1;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const c of [bandA, bandB]) { c.width = Math.max(1, Math.ceil(w * BAND)); c.height = Math.max(1, Math.ceil(h * BAND)); }
    };

    // Clear glass drop: no body, a faint inner sheen, and a rim that is warm on the left and cool on
    // the right. rx/ry let it flatten into the ribbon; `wobble` ripples the rim like liquid.
    const drop = (x: number, y: number, rx: number, ry: number, a: number, wobble: number, time: number) => {
      if (a <= 0.003 || rx < 1) return;
      const outline = () => {
        ctx.beginPath();
        for (let i = 0; i <= 96; i++) {
          const th = (i / 96) * TAU;
          const r = 1 + wobble * (0.04 * Math.sin(3 * th + time * 1.3) + 0.025 * Math.sin(5 * th - time * 1.8) + 0.015 * Math.sin(7 * th + time * 2.4));
          const px = x + rx * r * Math.cos(th);
          const py = y + ry * r * Math.sin(th);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const R = Math.max(rx, ry);
      ctx.save();
      ctx.translate(x, y); ctx.scale(rx / R, ry / R); ctx.translate(-x, -y);
      const sheen = ctx.createRadialGradient(x, y, R * 0.55, x, y, R);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.85, `rgba(255,255,255,${0.035 * a})`);
      sheen.addColorStop(1, `rgba(255,255,255,${0.09 * a})`);
      ctx.restore();
      ctx.fillStyle = sheen;
      outline(); ctx.fill();

      let rim: CanvasGradient | string = `rgba(255,255,255,${0.5 * a})`;
      if (hasConic) {
        const g = ctx.createConicGradient(0, x, y);
        g.addColorStop(0, `rgba(170,205,255,${0.95 * a})`);
        g.addColorStop(0.1, `rgba(200,220,255,${0.3 * a})`);
        g.addColorStop(0.25, `rgba(255,255,255,${0.05 * a})`);
        g.addColorStop(0.38, `rgba(255,214,170,${0.55 * a})`);
        g.addColorStop(0.5, `rgba(255,236,210,${0.9 * a})`);
        g.addColorStop(0.62, `rgba(255,255,255,${0.15 * a})`);
        g.addColorStop(0.75, `rgba(255,255,255,${0.04 * a})`);
        g.addColorStop(0.9, `rgba(200,220,255,${0.15 * a})`);
        g.addColorStop(1, `rgba(170,205,255,${0.95 * a})`);
        rim = g;
      }
      ctx.save();
      outline(); ctx.clip();
      ctx.strokeStyle = rim;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = Math.min(rx, ry) * 0.28 + 2;
      outline(); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = rim;
      ctx.lineWidth = Math.max(1, Math.min(rx, ry) * 0.012);
      outline(); ctx.stroke();
      ctx.restore();
    };

    // A ribbon of light: soft additive bands across its thickness (white core, blue upper and amber
    // lower fringes) drawn into the half-size buffer, blurred once, then a crisp white core on top.
    const hasFilter = 'filter' in ctx;
    const ribbon = (cx: number, cy: number, width: number, thick: number, amp: number, time: number, a: number) => {
      if (a <= 0.003 || width < 2) return;
      const N = 22;
      const steps = 72;
      const left = cx - width / 2;
      const path = (c2: CanvasRenderingContext2D, t: number, spread: number) => {
        c2.beginPath();
        for (let k = 0; k <= steps; k++) {
          const u = (k / steps) * 2 - 1;
          const env = Math.pow(Math.max(0, 1 - u * u), 1.25);
          const x = cx + u * width / 2;
          const mid = cy + amp * Math.sin(u * Math.PI * 1.05 + time * 0.8) * (0.55 + 0.45 * env);
          const y = mid + t * spread * env * (0.85 + 0.15 * Math.sin(u * 2.2 - time * 1.2));
          if (k === 0) c2.moveTo(x, y); else c2.lineTo(x, y);
        }
      };
      const tipFade = (c2: CanvasRenderingContext2D, col: string, alpha: number) => {
        const g = c2.createLinearGradient(left, 0, left + width, 0);
        g.addColorStop(0, `rgba(${col},0)`);
        g.addColorStop(0.22, `rgba(${col},${alpha * 0.7})`);
        g.addColorStop(0.5, `rgba(${col},${alpha})`);
        g.addColorStop(0.78, `rgba(${col},${alpha * 0.7})`);
        g.addColorStop(1, `rgba(${col},0)`);
        return g;
      };
      // Bands into the half-size buffer
      actx.setTransform(1, 0, 0, 1, 0, 0);
      actx.clearRect(0, 0, bandA.width, bandA.height);
      actx.setTransform(BAND, 0, 0, BAND, 0, 0);
      actx.globalCompositeOperation = 'lighter';
      for (let j = 0; j < N; j++) {
        const t = (j / (N - 1)) * 2 - 1;
        const fall = Math.exp(-t * t * 2.2);
        const col = t < -0.45 ? '150,192,255' : t > 0.45 ? '255,176,112' : '255,250,244';
        actx.strokeStyle = tipFade(actx, col, a * fall * (Math.abs(t) > 0.45 ? 0.22 : 0.18));
        actx.lineWidth = Math.max(2, (thick / N) * 4.4);
        path(actx, t, thick);
        actx.stroke();
      }
      // One blur pass at low resolution
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.clearRect(0, 0, bandB.width, bandB.height);
      if (hasFilter) bctx.filter = `blur(${Math.max(1, thick * 0.07 * BAND).toFixed(1)}px)`;
      bctx.drawImage(bandA, 0, 0);
      if (hasFilter) bctx.filter = 'none';
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(bandB, 0, 0, bandB.width / BAND, bandB.height / BAND);
      // Hot white core, slightly below centre like the Siri streak
      ctx.strokeStyle = tipFade(ctx, '255,255,255', 0.6 * a);
      ctx.shadowColor = `rgba(255,255,255,${0.9 * a})`;
      ctx.shadowBlur = Math.max(8, thick * 0.35);
      ctx.lineWidth = Math.max(1.5, thick * 0.07);
      path(ctx, 0.25, thick);
      ctx.stroke();
      ctx.restore();
    };

    // The canvas follows the (already eased) scroll progress with its own gentle inertia,
    // so the shapes keep gliding a moment after the user stops scrolling.
    let ps = still ? 1 : -1;
    const frame = (now: number) => {
      raf = 0;
      const target = still ? 1 : parseFloat(host.style.getPropertyValue('--s')) || 0;
      ps = ps < 0 ? target : ps + (target - ps) * 0.07;
      const p = ps;
      const time = now / 1000;
      ctx.clearRect(0, 0, w, h);
      const mobile = w < 640;
      const cx = w / 2;
      const cy = h * 0.52;
      const R0 = Math.min(w * (mobile ? 0.32 : 0.14), h * 0.2);
      const W = Math.min(w * (mobile ? 1.15 : 0.88), 1240 * k);
      const T = h * (mobile ? 0.13 : 0.17);

      const appear = smoothstep(0.0, 0.22, p);  // the drop grows out of the centre
      const swell = smoothstep(0.18, 0.4, p);   // a slight swell as the first words land
      const melt = smoothstep(0.36, 0.82, p);   // the drop spreads and flattens into the ribbon
      const rimGone = smoothstep(0.62, 0.9, p); // its glass edge dissolves into the light

      const Rb = R0 * (0.06 + 0.94 * appear) * (1 + 0.08 * swell);
      const rx = mix(Rb, W / 2, melt);
      const ry = mix(Rb, T * 0.55, melt);
      const wobble = 0.25 + 1.1 * Math.sin(Math.PI * melt);
      drop(cx, cy, rx, ry, appear * (1 - rimGone), wobble, time);

      const width = mix(Rb * 1.5, W, melt);
      const thick = mix(Rb * 0.2, T, melt);
      const amp = mix(Rb * 0.02, h * (mobile ? 0.035 : 0.05), melt) * (0.75 + 0.25 * Math.sin(time * 0.9));
      ribbon(cx, mix(cy - Rb * 0.04, cy, melt), width, thick, amp, time * mix(0.5, 1, melt), appear * mix(0.85, 1, melt));

      if (visible && !still) raf = requestAnimationFrame(frame);
    };

    const ro = new ResizeObserver(() => { resize(); if (!raf) raf = requestAnimationFrame(frame); });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(frame);
    });
    io.observe(host);
    resize();
    raf = requestAnimationFrame(frame);
    return () => { ro.disconnect(); io.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [hostRef]);
  return <canvas className="lp-statement-canvas" ref={canvasRef} aria-hidden="true" />;
};

/* ── Statement: words light up one by one as you scroll ───────────────────── */
const WordReveal: React.FC = () => {
  const ref = useRef<HTMLElement>(null);
  const words = STATEMENT.split(' ');
  return (
    <section className="lp-statement" ref={ref} data-scrub="pin" style={{ ['--n' as string]: words.length } as React.CSSProperties}>
      <div className="lp-statement-sticky">
        <StatementBackdrop hostRef={ref} />
        <p className="lp-statement-text">
          {words.map((w, i) => <span key={i} style={{ ['--i' as string]: i } as React.CSSProperties}>{w} </span>)}
        </p>
      </div>
    </section>
  );
};

/* ── Count-up numbers ─────────────────────────────────────────────────────── */
const CountUp: React.FC<{ to: number; prefix?: string; suffix?: string }> = ({ to, prefix = '', suffix = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [val, setVal] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduceMotion() || !('IntersectionObserver' in window)) { setVal(to); return; }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const dur = 1400;
      const step = (now: number) => {
        const t = clamp01((now - start) / dur);
        setVal(Math.round(to * (1 - Math.pow(1 - t, 3))));
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{prefix}{val}{suffix}</span>;
};

/* ── Meet the counselors: a voice library, one row per counselor ──────────── */
const Counselors: React.FC = () => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  // The cards stack as you scroll; --c (0 to 1) is how far the next card has covered this one
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  useScrollFrame(() => {
    const els = cardRefs.current;
    const rects = els.map((el) => el?.getBoundingClientRect());
    els.forEach((el, i) => {
      const a = rects[i];
      const b = rects[i + 1];
      if (!el || !a) return;
      const c = b ? clamp01(1 - (b.top - a.top) / Math.max(1, a.height)) : 0;
      el.style.setProperty('--c', c.toFixed(3));
    });
  });
  useEffect(() => () => { audioRef.current?.pause(); }, []);

  const play = async (c: typeof COUNSELORS[number]) => {
    audioRef.current?.pause();
    if (playing === c.name) { setPlaying(null); return; }
    setPlaying(null);
    setLoading(c.name);
    const url = await apiClient.previewAgentVoice(c.line, undefined, undefined, LANGS.find((l) => l.id === c.lang)?.tts);
    setLoading(null);
    if (!url) return;
    const a = new Audio(url);
    audioRef.current = a;
    a.onended = () => setPlaying(null);
    a.onerror = () => setPlaying(null);
    a.play().then(() => setPlaying(c.name)).catch(() => setPlaying(null));
  };

  return (
    <section className="lp-tile lp-parchment lp-counselors" id="counselors" data-scrub="through">
      <div className="lp-atmos lp-atmos-wide" aria-hidden="true"><i className="orb-peach" /><i className="orb-sky" /><i className="orb-rose" /></div>
      <div className="lp-wrap lp-counselors-grid">
        <div className="lp-counselors-copy sc-rise" data-scrub>
          <p className="lp-eyebrow">Meet your counselors</p>
          <h2>They listen first.<br />Then they guide.</h2>
          <p className="lp-counselors-lead">
            Each counselor learns one business, speaks the caller’s language and keeps the warmth of a good conversation.
            Press play to hear them.
          </p>
        </div>
        <div className="lp-voices" data-reveal style={{ transitionDelay: '120ms' }}>
          {COUNSELORS.map((c, i) => {
            const on = playing === c.name;
            return (
              <div className={`lp-voice ${on ? 'on' : ''}`} key={c.name} ref={(el) => { cardRefs.current[i] = el; }} style={{ ['--d' as string]: `${i * 90}ms`, ['--i' as string]: i } as React.CSSProperties}>
                <span className={`lp-avatar orb-${c.orb}`} aria-hidden="true" />
                <div className="lp-voice-body">
                  <div className="lp-voice-head">
                    <b>{c.name}</b>
                    <span className="lp-badge">{c.role} counselor</span>
                  </div>
                  <div className="lp-voice-meta">{c.org} · {c.langs}</div>
                  <p className="lp-voice-line" lang={c.lang === 'hi-IN' ? 'hi' : 'en'}>“{c.line}”</p>
                </div>
                <div className="lp-voice-play">
                  {on && <span className="lp-voice-wave" aria-hidden="true">{Array.from({ length: 5 }).map((_, k) => <i key={k} />)}</span>}
                  <button type="button" className="lp-voice-btn" onClick={() => play(c)} aria-label={on ? `Stop ${c.name}` : `Hear ${c.name}`} disabled={loading === c.name}>
                    {loading === c.name ? <span className="lp-spin" /> : on ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

/* ── How it works: the phone stays pinned while the steps scroll past ─────── */
const StickySteps: React.FC = () => {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  useScrollFrame(() => {
    const mid = window.innerHeight * 0.5;
    let best = 0;
    let bestDist = Infinity;
    stepRefs.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    setActive((a) => (a === best ? a : best));
  });
  return (
    <div className="lp-steps">
      <div className="lp-steps-text">
        {STEPS.map((s, i) => (
          <div key={s.title} className={`lp-step ${i === active ? 'on' : ''}`} ref={(el) => { stepRefs.current[i] = el; }}>
            <span className="lp-step-num">{String(i + 1).padStart(2, '0')}</span>
            <h3>{s.title}</h3>
            <p>{s.body}</p>
            <div className="lp-step-phone-inline">
              <PhoneRender compact title="" subtitle="" lines={[]}>{s.screen}</PhoneRender>
            </div>
          </div>
        ))}
      </div>
      <div className="lp-steps-sticky">
        <div className="lp-steps-phone">
          <PhoneRender title="" subtitle="" lines={[]}>
            <div className="ph-step-screen" key={active}>{STEPS[active].screen}</div>
          </PhoneRender>
          {/* Mobile only: the pinned phone carries the current step's text with it */}
          <div className="lp-steps-caption" key={`c${active}`} aria-hidden="true">
            <span className="lp-step-num">{String(active + 1).padStart(2, '0')}</span>
            <h3>{STEPS[active].title}</h3>
            <p>{STEPS[active].body}</p>
          </div>
          <div className="lp-steps-dots">{STEPS.map((_, i) => <i key={i} className={i === active ? 'on' : ''} />)}</div>
        </div>
      </div>
    </div>
  );
};

/* ── Feature tile visuals (flat, no gradients) ────────────────────────────── */
const TileVisual: React.FC<{ id: string }> = ({ id }) => {
  if (id === 'knowledge') return (
    <div className="lp-tv">
      <div className="lp-tv-bubble caller">Is there a placement guarantee?</div>
      <div className="lp-tv-bubble agent">We offer placement support with mock interviews and referrals, but not a guarantee. Shall I WhatsApp you last year’s placement results?</div>
      <div className="lp-tv-source"><FileText size={13} /> From “Course brochure”, page 14</div>
    </div>
  );
  if (id === 'workflows') return (
    <div className="lp-tv lp-flow">
      {['New lead from your form', 'Counselor calls the lead', 'Update HubSpot', 'Alert sales on Slack'].map((t, i) => (
        <React.Fragment key={t}>
          <div className="lp-flow-node"><span>{i + 1}</span>{t}</div>
          {i < 3 && <div className="lp-flow-line" />}
        </React.Fragment>
      ))}
    </div>
  );
  if (id === 'leads') return (
    <div className="lp-tv lp-leadcard">
      <div className="lp-leadcard-head"><b>Priya Sharma</b><span className="lp-hot">Hot</span></div>
      {[['Wanted', 'Weekend MBA, EMI options'], ['Mood', 'Highly interested'], ['Next step', 'Callback today, 6 pm'], ['Sent', 'Brochure on WhatsApp']].map(([k, v]) => (
        <div className="lp-leadcard-row" key={k}><span>{k}</span><b>{v}</b></div>
      ))}
    </div>
  );
  return (
    <div className="lp-tv lp-chart">
      <div className="lp-chart-head"><span>Calls this week</span><b>1,284</b></div>
      <div className="lp-chart-bars">{[42, 58, 51, 74, 66, 88, 79].map((h, i) => <i key={i} style={{ height: `${h}%`, ['--i' as string]: i } as React.CSSProperties} />)}</div>
      <div className="lp-chart-kpis"><span><b>92%</b>resolved first time</span><span><b>412</b>leads</span><span><b>2m 22s</b>avg call</span></div>
    </div>
  );
};

/* ── Playground (works without an account) ───────────────────────────────── */
const SCRIPTED_REPLIES: [RegExp, string][] = [
  [/fee|price|cost|kitna|kitni/i, 'Fees depend on the course. Your own counselor answers with your exact fee structure from the documents you upload.'],
  [/hindi|hinglish/i, 'Haan bilkul! Main Hindi aur Hinglish dono mein baat kar sakti hoon. Aap kya jaanna chahte hain?'],
  [/human|person|transfer|team/i, 'Of course. On a real call I’d connect you to the team right away, or take your number for a callback if they’re busy.'],
  [/whatsapp|brochure|pdf/i, 'I can send your brochure on WhatsApp or email during the call. Callers just say “send it on WhatsApp”.'],
];

const Playground: React.FC = () => {
  const [text, setText] = useState('Namaste! Main aapki kaise madad kar sakti hoon? Hamare weekend batches abhi open hain.');
  const [lang, setLang] = useState<Lang>('hinglish');
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [msgs, setMsgs] = useState<CallLine[]>([{ who: 'agent', text: 'Hi, I’m Aanya, a demo admissions counselor. Ask me “do you speak Hindi?” or “can you send a brochure?”' }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const sessionRef = useRef<string | null>(null);
  const liveRef = useRef<boolean | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => { audioRef.current?.pause(); }, []);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);

  const speak = async () => {
    if (state === 'playing') { audioRef.current?.pause(); setState('idle'); return; }
    if (!text.trim()) return;
    setState('loading');
    const url = await apiClient.previewAgentVoice(text.trim().slice(0, 300), undefined, undefined, LANGS.find((l) => l.id === lang)?.tts);
    if (!url) { setState('error'); return; }
    const a = new Audio(url);
    audioRef.current = a;
    a.onended = () => setState('idle');
    a.onerror = () => setState('error');
    a.play().then(() => setState('playing')).catch(() => setState('error'));
  };

  const send = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput('');
    setMsgs((m) => [...m, { who: 'caller', text: q }]);
    setBusy(true);
    let reply: string | null = null;
    if (liveRef.current !== false) {
      if (!sessionRef.current) {
        const started = await apiClient.startDemoChat('en-IN');
        sessionRef.current = started?.session_id || null;
        liveRef.current = !!started;
      }
      if (sessionRef.current) reply = await apiClient.sendDemoChat(sessionRef.current, q);
    }
    if (!reply) {
      liveRef.current = false;
      reply = SCRIPTED_REPLIES.find(([re]) => re.test(q))?.[1]
        || 'Good question. Your own counselor answers from your documents, in English, Hindi or Hinglish. Start free to build one in minutes.';
      await new Promise((r) => setTimeout(r, 650));
    }
    setMsgs((m) => [...m, { who: 'agent', text: reply! }]);
    setBusy(false);
  }, [input, busy]);

  return (
    <div className="lp-play-grid">
      <div className="lp-card" data-reveal>
        <div className="lp-card-head"><AudioLines size={20} /><div><h3>Voice studio</h3><p>Type a line. Hear it in your counselor’s voice.</p></div></div>
        <textarea value={text} maxLength={300} onChange={(e) => setText(e.target.value)} aria-label="Text to speak" rows={5} />
        <div className="lp-card-foot">
          <div className="lp-chips lp-chips-sm">
            {LANGS.map((l) => <button key={l.id} type="button" className={lang === l.id ? 'on' : ''} onClick={() => setLang(l.id)}>{l.label}</button>)}
          </div>
          <span className="lp-count">{text.length}/300</span>
          <button type="button" className="lp-pill" onClick={speak} disabled={state === 'loading' || !text.trim()}>
            {state === 'loading' ? 'Generating…' : state === 'playing' ? 'Stop' : 'Play'}
          </button>
        </div>
        {state === 'playing' && <div className="lp-wave-line" aria-hidden="true">{Array.from({ length: 48 }).map((_, i) => <i key={i} style={{ animationDelay: `${(i % 8) * 0.07}s` }} />)}</div>}
        {state === 'error' && <p className="lp-note">The voice demo is busy right now. Please try again in a minute.</p>}
      </div>

      <div className="lp-card" data-reveal style={{ transitionDelay: '120ms' }}>
        <div className="lp-card-head"><MessageCircle size={20} /><div><h3>Chat with a counselor</h3><p>The same counselor who answers your calls.</p></div></div>
        <div className="lp-chat-list" ref={listRef}>
          {msgs.map((m, i) => <div key={i} className={`lp-bubble ${m.who}`}>{m.text}</div>)}
          {busy && <div className="lp-bubble agent lp-typing"><i /><i /><i /></div>}
        </div>
        <form className="lp-chat-input" onSubmit={send}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask in English, Hindi or Hinglish" maxLength={300} aria-label="Message" />
          <button type="submit" className="lp-round" disabled={!input.trim() || busy} aria-label="Send"><Send size={16} /></button>
        </form>
      </div>
    </div>
  );
};

/* ── Use-case carousel: each card is a moment from a real conversation ───── */
const CaseCarousel: React.FC = () => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState<'start' | 'mid' | 'end'>('start');
  const onScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    setEdge(el.scrollLeft < 8 ? 'start' : el.scrollLeft + el.clientWidth > el.scrollWidth - 8 ? 'end' : 'mid');
  };
  const scrollBy = (dir: number) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.8, 400), behavior: 'smooth' });
  };
  return (
    <>
      <div className="lp-wrap lp-cases-head">
        <div className="sc-rise" data-scrub>
          <h2>Made for the phone lines<br />that never stop ringing.</h2>
          <p className="lp-cases-lead">One counselor per business. Here’s a moment from each.</p>
        </div>
        <div className="lp-carousel-nav" data-reveal>
          <button type="button" className="lp-round lp-round-grey" onClick={() => scrollBy(-1)} disabled={edge === 'start'} aria-label="Previous"><ChevronLeft size={18} /></button>
          <button type="button" className="lp-round lp-round-grey" onClick={() => scrollBy(1)} disabled={edge === 'end'} aria-label="Next"><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="lp-carousel" data-scrub data-span="0.95">
        <div className="lp-carousel-track" ref={trackRef} onScroll={onScroll}>
          {CASES.map(({ icon: Icon, t, b, who, role, orb, q, a, out, lang }, i) => (
            <article className={`lp-case orb-${orb}`} key={t} style={{ ['--i' as string]: i } as React.CSSProperties}>
              <div className="lp-case-top">
                <span className="lp-case-icon"><Icon size={18} strokeWidth={1.8} /></span>
                <h3>{t}</h3>
                <p>{b}</p>
              </div>
              <div className="lp-case-stage">
                <div className="lp-case-convo" lang={lang}>
                  <div className="lp-case-who"><span className={`lp-avatar orb-${orb}`} /><b>{who}</b><span>{role} counselor</span></div>
                  <div className="lp-case-q">{q}</div>
                  <div className="lp-case-a">{a}</div>
                  <div className="lp-case-out"><Check size={14} strokeWidth={2.4} /> {out}</div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
};

/* ── Page ─────────────────────────────────────────────────────────────────── */
export const LandingPage: React.FC = () => {
  const { isAuthenticated, session } = useApp();
  const dashboard = roleBasePath(session?.role || 'tenant');
  const [menu, setMenu] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  useReveal();
  useScrub();

  const go = (id: string) => {
    setMenu(false);
    navigate(`/#${id}`, { keepScroll: true });
    // The open mobile menu pushes the page down: let it close first, or the scroll lands that much too far
    setTimeout(() => scrollToId(id), menu ? 60 : 0);
  };
  // Opened with a section in the URL (/#pricing): the page isn't rendered yet when the browser looks for it
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!LANDING_SECTIONS.includes(id)) return;
    const t = setTimeout(() => scrollToId(id), 60);
    return () => clearTimeout(t);
  }, []);

  const nav = [
    { id: 'counselors', label: 'Counselors' }, { id: 'how-it-works', label: 'How it works' }, { id: 'product', label: 'Product' }, { id: 'try', label: 'Try it' },
    { id: 'pricing', label: 'Pricing' }, { id: 'faq', label: 'FAQ' },
  ];
  const primaryCta = () => navigate(isAuthenticated ? dashboard : '/signup');

  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-inner">
          <a className="lp-logo" href="/" onClick={(e) => { e.preventDefault(); navigate('/', { keepScroll: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span className="lp-logo-mark"><AudioLines size={15} strokeWidth={2.4} /></span>QwickCall
          </a>
          <nav className="lp-nav-links" aria-label="Sections">
            {nav.map((n) => <button key={n.id} type="button" onClick={() => go(n.id)}>{n.label}</button>)}
          </nav>
          <div className="lp-nav-cta">
            {!isAuthenticated && <button type="button" className="lp-nav-signin" onClick={() => navigate('/login')}>Sign in</button>}
            <button type="button" className="lp-pill lp-pill-sm" onClick={primaryCta}>{isAuthenticated ? 'Open dashboard' : 'Start free'}</button>
            <button type="button" className="lp-burger" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu}>{menu ? <X size={18} /> : <Menu size={18} />}</button>
          </div>
        </div>
        {menu && (
          <div className="lp-mobile-menu">
            {nav.map((n) => <button key={n.id} type="button" onClick={() => go(n.id)}>{n.label}</button>)}
            {!isAuthenticated && <button type="button" onClick={() => navigate('/login')}>Sign in</button>}
          </div>
        )}
      </header>

      {/* Hero (light tile) */}
      <section className="lp-tile lp-hero">
        <div className="lp-wrap lp-center lp-hero-copy" data-scrub="page" data-span="0.6">
          <p className="lp-eyebrow" data-reveal>QwickCall Counselors</p>
          <h1 data-reveal style={{ transitionDelay: '80ms' }}>Every call answered.<br />Every caller counselled.</h1>
          <p className="lp-hero-note" data-reveal style={{ transitionDelay: '160ms' }}>Speaks English, हिंदी and Hinglish.</p>
        </div>
        <HeroDemo ctaLabel={isAuthenticated ? 'Open dashboard' : 'Start free'} onCta={primaryCta} onTry={() => go('try')} />
      </section>

      {/* Statement (dark, scroll-scrubbed) */}
      <WordReveal />

      {/* Numbers (parchment) */}
      <section className="lp-tile lp-parchment">
        <div className="lp-wrap lp-stats" data-scrub data-span="0.75">
          {STATS.map((s, i) => (
            <div className="lp-stat" key={s.label} style={{ ['--i' as string]: i } as React.CSSProperties}>
              <b><CountUp to={s.value} prefix={s.prefix} suffix={s.suffix} /></b>
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* How it works (light, pinned phone) */}
      <section className="lp-tile" id="how-it-works">
        {/* Not zoomed on large screens: it holds the pinned phone, which uses viewport units */}
        <div className="lp-wrap lp-wrap-free">
          <div className="lp-center lp-head sc-rise" data-scrub>
            <p className="lp-eyebrow">How it works</p>
            <h2>Live in minutes.<br />Not months.</h2>
          </div>
          <StickySteps />
        </div>
      </section>

      {/* Counselors (parchment, voice library with pastel atmosphere) */}
      <Counselors />

      {/* Product tiles */}
      <section className="lp-tiles" id="product">
        {TILES.map((t, i) => {
          const Icon = t.icon;
          return (
            <div key={t.id} className={`lp-ptile sc-grow ${t.dark ? 'dark' : ''}`} data-scrub data-span="0.85" style={{ ['--i' as string]: i % 2 } as React.CSSProperties}>
              <Icon size={30} strokeWidth={1.6} />
              <h2>{t.title}</h2>
              <p className="lp-tag">{t.tag}</p>
              <p className="lp-ptile-body">{t.body}</p>
              <button type="button" className="lp-link" onClick={primaryCta}>Get started <ChevronRight size={15} /></button>
              <TileVisual id={t.id} />
            </div>
          );
        })}
      </section>

      {/* Playground (parchment) */}
      <section className="lp-tile lp-parchment" id="try">
        <div className="lp-wrap">
          <div className="lp-center lp-head sc-rise" data-scrub>
            <p className="lp-eyebrow">Try it</p>
            <h2>Hear it. Talk to it.<br />No sign-up needed.</h2>
          </div>
          <Playground />
        </div>
      </section>

      {/* Use cases (light) */}
      <section className="lp-tile lp-tile-flush">
        <CaseCarousel />
      </section>

      {/* Integrations (dark) */}
      <section className="lp-tile lp-dark sc-expand" data-scrub data-span="0.9">
        <div className="lp-wrap lp-center">
          <div className="sc-rise" data-scrub>
            <p className="lp-eyebrow">Integrations</p>
            <h2>Works with the tools<br />you already use.</h2>
          </div>
          <div className="lp-int-grid">
            {INTEGRATIONS.map(({ name, icon: Icon }, i) => (
              <div className="lp-int" key={name} data-reveal style={{ transitionDelay: `${(i % 6) * 60}ms` }}><Icon size={18} strokeWidth={1.7} /> {name}</div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing (parchment) */}
      <section className="lp-tile lp-parchment" id="pricing">
        <div className="lp-wrap">
          <div className="lp-center lp-head sc-rise" data-scrub>
            <p className="lp-eyebrow">Pricing</p>
            <h2>Start free.<br />Pay only for talk time.</h2>
          </div>
          <div className="lp-plans" data-scrub data-span="0.65">
            {PLANS.map((p, i) => (
              <div className={`lp-plan ${p.highlight ? 'hl' : ''}`} key={p.name} style={{ ['--i' as string]: i } as React.CSSProperties}>
                {p.highlight && <span className="lp-plan-flag">Most popular</span>}
                <h3>{p.name}</h3>
                <p className="lp-plan-tagline">{p.tagline}</p>
                <div className="lp-plan-price"><b>{p.price}</b><span>{p.unit}</span></div>
                <button
                  type="button"
                  className={`lp-pill ${p.highlight ? '' : 'lp-pill-ghost'} lp-pill-block`}
                  onClick={() => (p.cta === 'Talk to us' ? (window.location.href = `mailto:${CONTACT_EMAIL}?subject=QwickCall%20Business%20plan`) : navigate('/signup'))}
                >
                  {p.cta}
                </button>
                <ul>{p.items.map((it) => <li key={it}><Check size={15} /> {it}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ (light) */}
      <section className="lp-tile" id="faq">
        <div className="lp-wrap lp-faq-wrap">
          <h2 className="sc-rise" data-scrub>Questions.</h2>
          <div className="lp-faq" data-reveal>
            {FAQS.map((f, i) => (
              <div className={`lp-faq-item ${openFaq === i ? 'open' : ''}`} key={f.q}>
                <button type="button" onClick={() => setOpenFaq(openFaq === i ? null : i)} aria-expanded={openFaq === i}>
                  {f.q}<ChevronDown size={18} />
                </button>
                <div className="lp-faq-a"><p>{f.a}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA (dark) */}
      <section className="lp-tile lp-dark lp-final sc-expand" data-scrub data-span="0.9">
        <div className="lp-wrap lp-center">
          <h2 className="sc-rise sc-zoom" data-scrub data-span="0.7">Your next customer is calling.</h2>
          <p className="lp-lead" data-reveal style={{ transitionDelay: '100ms' }}>Let your counselor answer. Set up in minutes, free to start.</p>
          <div className="lp-cta-row" data-reveal style={{ transitionDelay: '200ms' }}>
            <button type="button" className="lp-pill" onClick={primaryCta}>{isAuthenticated ? 'Open dashboard' : 'Start free'}</button>
            {!isAuthenticated && <button type="button" className="lp-link lp-link-dark" onClick={() => navigate('/login')}>Sign in <ChevronRight size={15} /></button>}
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <div className="lp-footer-cols">
            <div><b>Product</b><button type="button" onClick={() => go('product')}>Features</button><button type="button" onClick={() => go('how-it-works')}>How it works</button><button type="button" onClick={() => go('pricing')}>Pricing</button></div>
            <div><b>Get started</b><button type="button" onClick={() => navigate('/signup')}>Create account</button><button type="button" onClick={() => navigate('/login')}>Sign in</button><button type="button" onClick={() => go('try')}>Try the demo</button></div>
            <div><b>Use cases</b>{CASES.slice(0, 4).map((c) => <span key={c.t}>{c.t}</span>)}</div>
            <div><b>Contact</b><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a><button type="button" onClick={() => go('faq')}>FAQ</button></div>
          </div>
          <div className="lp-footer-legal">Copyright © {new Date().getFullYear()} QwickCall. Made in India.</div>
        </div>
      </footer>
    </div>
  );
};
