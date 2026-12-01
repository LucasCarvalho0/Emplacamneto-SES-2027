'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

export function PwaInstallButton() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone);
    const onPrompt = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); setNotice('Emplacamento SESÉ instalado. O aplicativo já pode ser aberto pela tela inicial do aparelho.'); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || (!prompt && !ios)) return null;
  const install = async () => {
    if (prompt) {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      setPrompt(null);
      setNotice(choice.outcome === 'accepted'
        ? 'Instalação confirmada. Aguarde o Emplacamento SESÉ aparecer na tela inicial.'
        : 'Instalação cancelada. Toque em Instalar quando quiser tentar novamente.');
    } else {
      setNotice('No iPhone, toque em Compartilhar e depois em “Adicionar à Tela de Início” para instalar.');
    }
  };

  if (installed && !notice) return null;
  if (!installed && !prompt && !ios && !notice) return null;

  return <div className="flex flex-col items-center gap-2">
    {!installed && <Button type="button" variant="outline" size="sm" className="h-9 shrink-0 px-2 sm:px-3" onClick={install} aria-label="Instalar Emplacamento SESÉ no dispositivo"><Download className="h-4 w-4" /><span>Instalar aplicativo</span></Button>}
    {notice && <p role="status" className="max-w-sm text-center text-xs font-medium text-brand">{notice}</p>}
  </div>;
}
