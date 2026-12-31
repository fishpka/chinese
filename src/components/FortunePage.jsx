import IdiomArt from './IdiomArt.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, BriefcaseBusiness, Coins, BookOpen, Leaf, Smartphone, Share2, Download } from 'lucide-react';
import { fortunes } from '../data/fortunes.js';
import { useArchiveLinks } from '../lib/archiveNavigation.js';
import { makeStory } from '../lib/fortuneStory.js';
import { getTaipeiDateKey } from '../lib/dailyWord.js';

const icons = [Heart, BriefcaseBusiness, Coins, BookOpen, Leaf];

function BambooCup() {
  return <svg aria-hidden="true" viewBox="0 0 320 302" className="lot-cup">
    <defs>
      <linearGradient id="lacquer">
        <stop stopColor="#67221e"/><stop offset=".3" stopColor="#bf4d35"/>
        <stop offset=".7" stopColor="#a53626"/><stop offset="1" stopColor="#631d1a"/>
      </linearGradient>
    </defs>
    <circle cx="160" cy="141" r="115" fill="#dfad69" opacity=".2"/>
    <circle cx="160" cy="141" r="126" fill="none" stroke="#c69b60" strokeDasharray="2 5"/>
    <ellipse cx="160" cy="281" rx="98" ry="10" fill="#542315" opacity=".13"/>
    <ellipse cx="160" cy="129" rx="76" ry="16" fill="#53211d"/>
    {[-25, -15, -8, 2, 9, 18, 27, -20, -5, 13].map((angle, i) =>
      <g key={angle} transform={`rotate(${angle} 160 210) translate(${(i % 3 - 1)*8} ${[12,24,6,19,0][i%5]})`}>
        <rect x="151" y="12" width="18" height="180" rx="5" fill={i%2 ? '#f6d294' : '#eaba71'} stroke="#995f35"/>
        <path d="M152 32h16v-15q0-4-5-4h-6q-5 0-5 4Z" fill="#aa3828"/>
        <path d="M160 45v48" stroke="#a77642" strokeDasharray="6 3"/>
      </g>)}
    <path d="M84 129Q160 154 236 129L221 270Q160 295 99 270Z" fill="url(#lacquer)" stroke="#70251a"/>
    <path d="M85 138Q160 163 235 138M98 261Q160 284 222 261" stroke="#efc788" strokeWidth="4" fill="none"/>
    <g fill="none" stroke="#f5d59d"><circle cx="160" cy="207" r="43"/><circle cx="160" cy="207" r="38"/></g>
    <text x="160" y="221" fontSize="38" textAnchor="middle" fill="#fff1ce">籤</text>
  </svg>;
}

function StoryActions({ topic, card, date }) {
  const [file, setFile] = useState(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    makeStory(topic, card, date).then(image => { if (active) setFile(image); })
      .catch(() => { if (active) setNotice('無法製作圖片，請截圖分享。'); });
    return () => { active = false; };
  }, [topic, card, date]);

  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  async function share() {
    try {
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
      } else {
        download();
        setNotice('請在 Instagram 新增限時動態，選取下載的籤卡。');
      }
    } catch (error) {
      if (error.name !== 'AbortError') setNotice('請改用下載籤卡，再到 IG 新增限時動態。');
    }
  }
  return <>
    <div className="lot-buttons">
      <button disabled={!file} onClick={share}><Share2/>分享至 IG 限動</button>
      <button disabled={!file} onClick={download}><Download/>下載籤卡</button>
    </div>
    <p className="lot-note" role="status">{notice || '分享選單若沒有 Instagram，可下載直式圖片後上傳限動。'}</p>
  </>;
}

export default function FortunePage({ entries, locale, messages, flashcards, onSave }) {
  const { wordLink, reviewLink } = useArchiveLinks();
  const [topic, setTopic] = useState('');
  const [draw, setDraw] = useState(null);
  const [open, setOpen] = useState(false);
  const [motion, setMotion] = useState(false);
  const [hint, setHint] = useState('');
  const stage = useRef(null);
  const previous = useRef('');
  const card = draw?.card;
  const entry = card && entries.find(item => item.term === card[0]);
  const saved = entry && flashcards.getSavedStatus(entry);

  function reset(next) {
    setTopic(next);
    setMotion(false);
    setHint('');
    setDraw(null);
    setOpen(false);
  }

  const pick = useCallback(() => {
    const choices = fortunes[topic].filter(([term]) => term !== previous.current);
    const choice = choices[Math.floor(Math.random() * choices.length)];
    previous.current = choice[0];
    setDraw({ card: choice, date: getTaipeiDateKey(new Date()) });
    setMotion(false);
    setHint('');
  }, [topic]);

  useEffect(() => {
    if (!draw) return;
    stage.current?.focus({ preventScroll: true });
    stage.current?.scrollIntoView({ block: open ? 'start' : 'nearest' });
  }, [draw, open]);

  async function enableMotion() {
    try {
      const api = window.DeviceMotionEvent;
      if (!api || (api.requestPermission && await api.requestPermission() !== 'granted')) throw Error();
      setHint('輕搖手機兩下，或直接點擊抽籤。');
      setMotion(true);
    } catch {
      setHint('無法使用動作感測，請點擊籤筒抽籤。');
    }
  }

  useEffect(() => {
    if (!motion || draw || !topic) return;
    let last, peak;
    function shake(event) {
      const a = event.accelerationIncludingGravity || event.acceleration;
      if (!a || a.x == null) return;
      const delta = last && Math.hypot(a.x-last.x, a.y-last.y, a.z-last.z);
      last = a;
      if (!(delta > 12)) return;
      const now = performance.now();
      if (peak != null && now - peak < 100) return;
      if (peak != null && now - peak < 950) {
        window.removeEventListener('devicemotion', shake);
        pick();
      }
      peak = now;
    }
    window.addEventListener('devicemotion', shake);
    const timer = setTimeout(() => {
      setMotion(false);
      setHint('未偵測到搖動，請再開啟一次或點擊抽籤。');
    }, 15000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('devicemotion', shake);
    };
  }, [motion, draw, topic, pick]);

  if (card && !entry) return <p className="lot" role="alert">{messages.archiveError}</p>;

  return <section className="lot" lang="zh-Hant">
    <p className="lot-kicker">語 境 ／ 每日一籤</p>
    <h1>成語籤詩</h1>
    <p id="lot-question">今天想問哪一件事？</p>
    <div className="lot-topics" role="group" aria-labelledby="lot-question">
      {Object.keys(fortunes).map((name, i) => {
        const Icon = icons[i];
        return <button key={name} aria-pressed={topic === name} onClick={() => { if (name !== topic) reset(name); }}><Icon/>{name}</button>;
      })}
    </div>
    {!card ? <div className="lot-stage">
      <button className="lot-draw" disabled={!topic} onClick={pick}>
        <BambooCup/><span>{topic ? '抽一支' + topic + '籤' : '請先選擇主題'}</span>
      </button>
      {topic && <button className="lot-motion" aria-pressed={motion} onClick={() => motion ? (setMotion(false), setHint('')) : enableMotion()}>
        <Smartphone/>{motion ? '關閉搖籤' : '開啟手機搖籤'}
      </button>}
      <p className="lot-note" role="status">{hint || (topic ? '在心裡默念你的問題，再點一下籤筒。' : '五個主題，二十支籤。')}</p>
    </div> : !open ? <button ref={stage} className="lot-back" onClick={() => setOpen(true)}>
      <span>{topic} · 今日籤</span><span>緣</span><span>點擊翻開</span>
    </button> : <article ref={stage} tabIndex="-1" className="lot-result">
      <p className="lot-kicker">{draw.date} · {topic}</p>
      <h2 lang="zh-Hans">{entry.term}</h2>
      <IdiomArt term={entry.term} className="mx-auto mb-5 w-full max-w-56" />
      <p className="lot-verse">{card[1]}</p>
      <dl>
        <dt>今日運勢</dt><dd>{card[2]}</dd>
        <dt><a href={wordLink(entry.term)}>成語解釋 ↗</a></dt><dd lang={locale}>{entry.content[locale].description}</dd>
        <dt>生活建議</dt><dd>{card[3]}</dd>
      </dl>
      <div className="lot-buttons">
        <button aria-pressed={saved} onClick={() => onSave(entry)}><Heart fill={saved ? 'currentColor' : 'none'}/>{saved ? '已收藏' : '收藏成語'}</button>
        <a href={reviewLink()}>{messages.navDailyReview} ↗</a>
      </div>
      {flashcards.storageWarning && <p role="alert">{messages.storageUnavailable}</p>}
      <StoryActions topic={topic} card={card} date={draw.date}/>
      <button className="lot-again" onClick={() => reset(topic)}>再抽一籤</button>
    </article>}
    <p className="lot-note">籤詩供娛樂與自我反思，財運籤不作為投資建議。</p>
  </section>;
}
