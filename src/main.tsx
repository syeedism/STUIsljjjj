import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import StartPage from './StartPage.tsx';
import HourDropApp from './hd/HourDropApp.tsx';
import {readToken} from './hd/api.ts';
import './index.css';

const DEMO_KEY = 'hd_studio_demo';

// Casino launches, admin, game deep links and embeds go straight to the games
function skipsStartPage(): boolean {
  const query = new URLSearchParams(window.location.search);
  if (['token', 'admin', 'game', 'autostart'].some((k) => query.has(k))) return true;
  if (window.self !== window.top) return true;
  try {
    return sessionStorage.getItem(DEMO_KEY) === '1';
  } catch {
    return false;
  }
}

function Studio() {
  const [demo, setDemo] = useState(skipsStartPage);
  if (demo) return <App />;
  return (
    <StartPage
      onDemo={() => {
        try {
          sessionStorage.setItem(DEMO_KEY, '1');
        } catch {
          // storage unavailable
        }
        setDemo(true);
      }}
    />
  );
}

// With a HourDrop launch token: real-money mode. Otherwise the start page or the demo.
const hasHourDropToken = Boolean(readToken());
createRoot(document.getElementById('root')!).render(hasHourDropToken ? <HourDropApp /> : <Studio />);
