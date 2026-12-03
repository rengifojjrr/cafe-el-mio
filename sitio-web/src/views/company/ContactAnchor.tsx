'use client';
// #contacto (contactHref) apunta a la sección de contacto del escritorio. El móvil y el escritorio se
// dibujan juntos y uno está oculto: si el que lleva el id no se ve, se desplaza a la sección visible.
import { useEffect } from 'react';
import { CONTACT_ANCHOR } from '@/lib/paths';

export function ContactAnchor() {
  useEffect(() => {
    const go = () => {
      if (window.location.hash !== `#${CONTACT_ANCHOR}`) return;
      const target = document.getElementById(CONTACT_ANCHOR);
      if (target && target.offsetParent !== null) return; // el navegador ya lo hace
      const visible = [...document.querySelectorAll<HTMLElement>('[data-contact-section]')].find((el) => el.offsetParent !== null);
      visible?.scrollIntoView();
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  return null;
}
