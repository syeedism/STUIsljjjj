import { connectUrl } from './hd/api';

/** Same layout as poker.hourdrop.online. The password is typed on hourdrop.online, never here. */
export default function ConnectScreen() {
  const login = 'rounded-lg bg-[#e6a93c] font-bold text-[#1a1206] cursor-pointer';
  return (
    <div className="min-h-screen bg-[#0f0e11] text-white">
      <header className="flex items-center justify-between border-b border-[#e6a93c]/20 bg-[#141216] px-3 py-2">
        <a href="/" className="text-sm font-extrabold">HOURDROP STUDIO</a>
        <a href={connectUrl} className={`${login} px-4 py-1.5 text-xs`}>Log in</a>
      </header>
      <main className="rise-in px-6 pt-24 text-center">
        <h1 className="text-2xl font-extrabold">HourDrop Studio</h1>
        <p className="mt-3 text-sm text-[#8a7a66]">Log in with your HourDrop account.</p>
        <a href={connectUrl} className={`${login} mt-6 inline-block px-7 py-2.5 text-sm`}>Log in</a>
        <p className="mt-6 text-xs text-slate-500">You sign in on hourdrop.online and come straight back.</p>
      </main>
    </div>
  );
}
