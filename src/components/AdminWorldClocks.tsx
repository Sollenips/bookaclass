import { useEffect, useState } from 'react';

const cities = [
  { el: 'Αθήνα', en: 'Athens', zone: 'Europe/Athens', landmark: 'athens' },
  { el: 'Λονδίνο', en: 'London', zone: 'Europe/London', landmark: 'london' },
  { el: 'Νέα Υόρκη', en: 'New York', zone: 'America/New_York', landmark: 'newyork' },
  { el: 'Ντουμπάι', en: 'Dubai', zone: 'Asia/Dubai', landmark: 'dubai' },
  { el: 'Σαγκάη', en: 'Shanghai', zone: 'Asia/Shanghai', landmark: 'shanghai' },
  { el: 'Σίδνεϊ', en: 'Sydney', zone: 'Australia/Sydney', landmark: 'sydney' },
  { el: 'Ρίο ντε Τζανέιρο', en: 'Rio de Janeiro', zone: 'America/Sao_Paulo', landmark: 'rio' },
] as const;

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function AdminDate({ greek }: { greek: boolean }) {
  const now = useClock();
  return <>{new Intl.DateTimeFormat(greek ? 'el-GR' : 'en-GB', {
    timeZone: 'Europe/Athens', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(now)}</>;
}

function Landmark({ city }: { city: typeof cities[number]['landmark'] }) {
  switch (city) {
    case 'shanghai':
      return <g>
        <path d="M27 71h77M61 70V50m8 0v20M58 70l4-22m10 22-4-22M64 34V22m2 0V12M64 41v-2M36 70V57h11v13m34 0V44l5-8 5 8v26m4 0V53h7v17" />
        <circle cx="65" cy="36" r="3" /><circle cx="65" cy="46" r="5" />
      </g>;
    case 'rio':
      return <g>
        <path d="M27 72q13-4 22-11 5-4 10-3m12 0q8 2 15 9m-3 3q5-7 11-7 5 0 11 7M57 60h16v5H57zM62 59l1-17-15-6v-4l14 3h6l14-3v4l-15 6 1 17" />
        <circle cx="65" cy="31" r="3" />
      </g>;
    case 'sydney':
      return <g><path d="M25 69h82M32 65h70l-5 5H38l-6-5Zm5-2q3-18 17-28-3 17 3 28m-2 0q1-25 16-39-5 22 4 39m-2 0q5-22 20-31-7 18 2 31m-6 0q5-14 17-19-4 12 0 19" /></g>;
    case 'athens':
      return <g><path d="M25 67l7-6 10-1 6-5 35 1 11 8 11 5M34 59h60m-56-4h52m-49-5h46M40 43l25-12 25 12H40Zm3 3h44M45 47v7m6-7v7m7-7v7m7-7v7m7-7v7m7-7v7m6-7v7M32 66l14-4m-3 8 12-6m23 6 13-7" /></g>;
    case 'london':
      return <g><path d="M47 70h40M55 68V42h20v26m-23-26h26l-4-5H56l-4 5Zm5-5V28h16v9m-17-9 9-16 9 16H56Zm9-16V8m-8 38h16m-16 13h16m-12-10v7m5-7v7m5-7v7" /><circle cx="65" cy="33" r="4" /><path d="M65 30v3l3 2M77 64h12l4-7 4 7h6v6" /></g>;
    case 'newyork':
      return <g><path d="M32 71h73m-61-3h29l-4-5H48l-4 5Zm7-5 3-17-4-9 3-3 6 8 9 2 4-5 4 3-6 10 2 11M53 36l-3-10-4-6 3-3 6 7 3 10m-9-17 1-5 4-3 2 5-4 4m5 17 2-5 6 1 3 5-5 4-6-2m0-7-4-5m9 4 1-6m3 9 5-4m8 36V53h7v15m3 0V47h8v21m3 0V56h7v12" /></g>;
    case 'dubai':
      return <g><path d="M28 71h77M49 69V52h8V39h5V26h3V10h2v25h4v11h4v23m-18-9h16m-13-9h10m-8-9h6m-4-9h4M36 69V57h9v12m35 0V55h9v14m4 0V61h8v8" /></g>;
  }
}

export function AdminWorldClocks({ greek }: { greek: boolean }) {
  const now = useClock();
  return <section aria-label={greek ? 'Παγκόσμια ώρα' : 'World clocks'} className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:gap-4">
    {cities.map((city) => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: city.zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }).formatToParts(now);
      const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(p => p.type === type)?.value ?? 0);
      const hour = part('hour'), minute = part('minute'), second = part('second');
      return <div key={city.zone} className="flex items-center gap-3">
        <svg viewBox="0 0 130 130" className="w-[min(45%,120px)] shrink-0" aria-hidden="true">
          <circle cx="65" cy="65" r="63" fill="#d8cbb1" />
          <circle cx="65" cy="65" r="60.5" fill="#f8f2e4" stroke="#95876c" />
          {Array.from({ length: 60 }, (_, i) => <path key={i} d={i % 5 === 0 ? 'M65 6v4' : 'M65 6v2'} transform={`rotate(${i * 6} 65 65)`} stroke="#50483b" strokeWidth={i % 5 === 0 ? 1.4 : 0.7} />)}
          <g stroke="#8b8068" strokeWidth="1.1" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".8"><Landmark city={city.landmark} /></g>
          {Array.from({ length: 12 }, (_, i) => {
            const n = i + 1, angle = n * Math.PI / 6;
            return <text key={n} x={65 + 48 * Math.sin(angle)} y={65 - 48 * Math.cos(angle) + 4} textAnchor="middle" fill="#302b24" fontFamily="Georgia, serif" fontSize="12" fontWeight="bold">{n}</text>;
          })}
          <path d="M65 65V35" transform={`rotate(${(hour % 12) * 30 + minute / 2} 65 65)`} stroke="#292923" strokeWidth="4" strokeLinecap="round" />
          <path d="M65 65V19" transform={`rotate(${minute * 6 + second / 10} 65 65)`} stroke="#292923" strokeWidth="3" strokeLinecap="round" />
          <path d="M65 71V15" transform={`rotate(${second * 6} 65 65)`} stroke="#927553" strokeWidth="1" />
          <circle cx="65" cy="65" r="3.5" fill="#292923" />
        </svg>
        <div className="min-w-0 text-white">
          <p className="text-sm font-bold xl:text-base">{greek ? city.el : city.en}</p>
          <p className="mt-1 inline-block rounded-lg border border-teal-300/50 px-2 py-1 font-mono text-base font-bold tabular-nums">{[hour, minute, second].map(n => String(n).padStart(2, '0')).join(':')}</p>
        </div>
      </div>;
    })}
  </section>;
}
