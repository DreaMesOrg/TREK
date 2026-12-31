import { useEffect, useState } from 'react';
import LoginWorld from './LoginWorld';

/** From here up the login screen shows its branding panel beside the form. */
export const PANEL_QUERY = '(min-width: 1024px)';

/**
 * The ambient map, mounted only while the branding panel is on screen. Hiding
 * the panel by CSS alone would leave its canvas drawing routes on every frame.
 */
export default function DesktopWorld() {
  const [visible, setVisible] = useState(() => window.matchMedia(PANEL_QUERY).matches);
  useEffect(() => {
    const panel = window.matchMedia(PANEL_QUERY);
    const update = () => setVisible(panel.matches);
    update();
    panel.addEventListener('change', update);
    return () => panel.removeEventListener('change', update);
  }, []);
  return visible ? <LoginWorld /> : null;
}
