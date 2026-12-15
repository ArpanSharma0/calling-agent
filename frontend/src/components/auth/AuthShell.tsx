import React, { useEffect, useState } from 'react';
import { AudioLines, Check } from 'lucide-react';
import { navigate } from '../landing/router';
import './auth.css';

/** The same five sample counselors as the landing page, shown one at a time beside the form. */
const COUNSELORS = [
  { name: 'Aanya', role: 'Admissions counselor', org: 'Sunrise Academy', tone: 'mint', quote: 'Aap job karte ho, toh weekend batch aapke liye best rahega. Brochure WhatsApp kar doon?', lang: 'en' },
  { name: 'Meera', role: 'Property counselor', org: 'Skyline Homes', tone: 'peach', quote: 'The 2BHK in Baner gets lovely morning light. Shall I book you a site visit this Saturday?', lang: 'en' },
  { name: 'Riya', role: 'Patient care counselor', org: 'Smile Dental', tone: 'lavender', quote: 'घबराइए मत, यह बिल्कुल दर्द रहित है। कल शाम 4 बजे डॉ. राव से मिल लीजिए?', lang: 'hi' },
  { name: 'Ishita', role: 'Loans counselor', org: 'Fincare Lending', tone: 'sky', quote: 'You’re just one document away. Upload your salary slip and I’ll keep your rate locked.', lang: 'en' },
  { name: 'Kavya', role: 'Orders counselor', org: 'Bloom Organics', tone: 'rose', quote: 'Aapka serum aaj ship ho raha hai. Thursday tak pahunch jayega, free sample ke saath.', lang: 'en' },
];

interface AuthShellProps {
  /** Top-right link: the other auth page. */
  switchTo: { label: string; path: string };
  /** Headline and optional perks shown in the counselor panel. */
  asideTitle: React.ReactNode;
  perks?: string[];
  children: React.ReactNode;
}

export const AuthShell: React.FC<AuthShellProps> = ({ switchTo, asideTitle, perks, children }) => {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % COUNSELORS.length), 4200);
    return () => clearInterval(t);
  }, []);
  const c = COUNSELORS[i];

  return (
    <div className="au">
      <header className="au-nav">
        <div className="au-nav-inner">
          <a className="au-logo" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
            <span className="au-logo-mark"><AudioLines size={15} strokeWidth={2.4} /></span>QwickCall
          </a>
          <button type="button" className="au-nav-link" onClick={() => navigate(switchTo.path)}>{switchTo.label}</button>
        </div>
      </header>

      <main className="au-main">
        <section className="au-form-col">{children}</section>

        <aside className={`au-aside au-tone-${c.tone}`} aria-hidden="true">
          <div className="au-aside-head">
            <p className="au-aside-eyebrow">QwickCall Counselors</p>
            <h2>{asideTitle}</h2>
          </div>

          <div className="au-stage">
            <span className="au-aura" />
            <div className="au-counselor" key={c.name}>
              <span className="au-orb"><i /><i /></span>
              <div className="au-who">
                <b>{c.name}</b>
                <span className="au-badge">{c.role}</span>
              </div>
              <p className="au-org">{c.org}</p>
              <p className="au-quote" lang={c.lang}>“{c.quote}”</p>
            </div>
          </div>

          <div className="au-aside-foot">
            {perks ? (
              <ul className="au-perks">{perks.map((p) => <li key={p}><Check size={15} strokeWidth={2.4} /> {p}</li>)}</ul>
            ) : (
              <p className="au-aside-note">Answering in English, हिंदी and Hinglish, day and night.</p>
            )}
            <div className="au-dots">
              {COUNSELORS.map((x, k) => <i key={x.name} className={`au-dot-${x.tone} ${k === i ? 'on' : ''}`} />)}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
};
