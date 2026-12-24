import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import StartPage from './StartPage.tsx';
import DemoSidebar from './DemoSidebar.tsx';
import ConnectScreen from './ConnectScreen.tsx';
import HoloBackground from './HoloBackground.tsx';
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

// Casino players, embeds and the admin screen get no studio menu
function hasSidebar(): boolean {
  const query = new URLSearchParams(window.location.search);
  return window.self === window.top && !query.has('token') && !query.has('admin');
}

function rememberDemo(on: boolean) {
  try {
    if (on) sessionStorage.setItem(DEMO_KEY, '1');
    else sessionStorage.removeItem(DEMO_KEY);
  } catch {
    // storage unavailable
  }
}

function Studio() {
  const [demo, setDemo] = useState(skipsStartPage);
  const [askAccess, setAskAccess] = useState(false);

  const showStartPage = (withForm: boolean) => {
    rememberDemo(false);
    // Drop game deep-link parameters so a reload stays on the start page
    window.history.replaceState(null, '', window.location.pathname);
    setAskAccess(withForm);
    setDemo(false);
  };

  if (demo) {
    return (
      <>
        <App />
        {hasSidebar() && (
          <DemoSidebar onStartPage={() => showStartPage(false)} onRequestAccess={() => showStartPage(true)} />
        )}
      </>
    );
  }
  return (
    <StartPage
      initialForm={askAccess}
      onDemo={() => {
        rememberDemo(true);
        setDemo(true);
      }}
    />
  );
}

// With a HourDrop launch token: real-money mode. Otherwise the start page or the demo.
const hasHourDropToken = Boolean(readToken());
const wantsConnect = new URLSearchParams(window.location.search).has('connect');
createRoot(document.getElementById('root')!).render(
  <>
    {hasHourDropToken ? <HourDropApp /> : wantsConnect ? <ConnectScreen /> : <Studio />}
    <HoloBackground />
  </>,
);
