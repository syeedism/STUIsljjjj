import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import HourDropApp from './hd/HourDropApp.tsx';
import {connectUrl, readToken} from './hd/api.ts';
import './index.css';

// With a HourDrop launch token: real-money mode. Without one: the free demo, plus a way to connect.
createRoot(document.getElementById('root')!).render(
  readToken() ? (
    <HourDropApp />
  ) : (
    <>
      <App />
      <a
        href={connectUrl}
        className="fixed bottom-3 right-3 z-[60] rounded-full bg-[#f2b824] px-4 py-2 text-sm font-bold text-black shadow-lg"
      >
        Play with HourDrop wallet
      </a>
    </>
  ),
);
