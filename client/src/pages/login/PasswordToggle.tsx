import { Eye, EyeOff } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslation } from '../../i18n';

const ICON: CSSProperties = {
  position: 'absolute',
  inset: 8,
  transition: 'opacity 180ms cubic-bezier(0.23,1,0.32,1), transform 180ms cubic-bezier(0.23,1,0.32,1)',
};

interface PasswordToggleProps {
  shown: boolean;
  onToggle: () => void;
  style?: CSSProperties;
}

/** The eye at the end of the password field: pressed while the password is readable. */
export default function PasswordToggle({ shown, onToggle, style }: PasswordToggleProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t('login.showPassword')}
      aria-pressed={shown}
      onClick={onToggle}
      style={{
        position: 'absolute',
        insetInlineEnd: 12,
        top: '50%',
        transform: 'translateY(-50%)',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        padding: 2,
        width: 32,
        height: 32,
        ...style,
      }}
    >
      <Eye
        size={16}
        style={{
          ...ICON,
          opacity: shown ? 0 : 1,
          transform: shown ? 'scale(0.7) rotate(-20deg)' : 'scale(1) rotate(0)',
        }}
      />
      <EyeOff
        size={16}
        style={{
          ...ICON,
          opacity: shown ? 1 : 0,
          transform: shown ? 'scale(1) rotate(0)' : 'scale(0.7) rotate(20deg)',
        }}
      />
    </button>
  );
}
