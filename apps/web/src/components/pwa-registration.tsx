'use client';

import { useEffect } from 'react';

export function PwaRegistration() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    const refreshOnControllerChange = () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', refreshOnControllerChange);
    void navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((registration) => registration.update())
      .catch((error) => {
        console.error('Não foi possível preparar o modo instalado:', error);
      });

    return () => navigator.serviceWorker.removeEventListener('controllerchange', refreshOnControllerChange);
  }, []);

  return null;
}
