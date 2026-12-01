import { useEffect, useState } from 'react';
import { Smartphone, Share, SquarePlus } from 'lucide-react';
import { useData } from '../hooks/useData';
import { Card } from './ui';

/** "Use Orbit on your iPhone": a QR code for the Wi-Fi address and the Add to Home Screen steps. */
export default function PhoneSetup() {
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  // On a private Wi-Fi address (192.168.x, 10.x…) Orbit runs on this computer; anywhere else it's hosted online.
  const lan = local || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
  const { data } = useData(local ? '/network' : null);
  const [qr, setQr] = useState('');
  const url = local && data?.ips?.[0] ? `${location.protocol}//${data.ips[0]}:${location.port || 80}` : location.origin;

  useEffect(() => {
    let alive = true;
    import('qrcode').then((QR) => QR.toDataURL(url, { margin: 1, width: 360, color: { dark: '#0f0f1c', light: '#ffffff' } })).then((d) => alive && setQr(d)).catch(() => {});
    return () => { alive = false; };
  }, [url]);

  return (
    <Card className="liquid-border lg:col-span-2">
      <div className="flex items-center gap-2"><Smartphone size={18} className="text-brand-500" /><h3 className="font-display font-semibold">Orbit on your iPhone</h3></div>
      <div className="mt-4 flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="mx-auto shrink-0 rounded-2xl bg-white p-2 shadow-lg sm:mx-0">{qr ? <img src={qr} alt="QR code to open Orbit on your phone" width={160} height={160} /> : <div className="h-40 w-40" />}</div>
        <ol className="space-y-3 text-sm">
          {lan && <li><span className="font-semibold">1.</span> Connect your iPhone to the same Wi-Fi as this computer, and keep Orbit running here.</li>}
          <li><span className="font-semibold">{lan ? 2 : 1}.</span> Scan the code with the Camera app, or open <span className="break-all rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs dark:bg-white/10">{url}</span> in <b>Safari</b>.</li>
          <li className="flex flex-wrap items-center gap-1"><span className="font-semibold">{lan ? 3 : 2}.</span> Tap <Share size={15} className="inline text-sky-500" /> Share, then <SquarePlus size={15} className="inline" /> <b>Add to Home Screen</b>. Orbit opens full screen like a normal app.</li>
          {lan ? <li className="muted text-xs">The first time, Windows may ask whether Node.js can use the network. Choose <b>Allow</b> on private networks. Your data stays on this computer; the phone just views it.</li>
            : <li className="muted text-xs">Works from anywhere with internet. If Orbit hasn't been used for a while, the first open can take up to a minute while the server wakes up.</li>}
        </ol>
      </div>
    </Card>
  );
}
