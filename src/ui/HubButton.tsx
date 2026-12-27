import { COPY } from './copy';

export interface HubButtonProps {
  readonly disabled: boolean;
  readonly active: boolean;
  readonly onPress: () => void;
}

export function HubButton({ disabled, active, onPress }: HubButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onPress}
      className={[
        'inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[6px] border px-3 py-2 text-sm leading-5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis disabled:cursor-not-allowed disabled:opacity-50',
        active
          ? 'border-indoor bg-indoor/10 text-indoor-ink'
          : 'border-line bg-[#FFFDF9] text-ink hover:bg-ground',
      ].join(' ')}
    >
      {COPY.hubButton}
    </button>
  );
}
