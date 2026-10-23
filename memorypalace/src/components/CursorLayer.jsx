import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function CursorLayer({ children }) {
  const [host] = useState(() => {
    const element = document.createElement('div');
    element.setAttribute('aria-hidden', 'true');
    element.style.display = 'contents';
    element.style.pointerEvents = 'none';
    return element;
  });

  useLayoutEffect(() => {
    const syncLayer = () => {
      const dialogs = document.querySelectorAll('dialog:modal');
      const target = dialogs[dialogs.length - 1] || document.body;
      // Keep the same portal host so the trail and its WebGL context survive.
      if (host.parentNode !== target) target.appendChild(host);
    };
    syncLayer();
    const observer = new MutationObserver(syncLayer);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
    });
    return () => {
      observer.disconnect();
      host.remove();
    };
  }, [host]);

  return createPortal(children, host);
}
