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
        'inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center rounded-[2px] border px-3 py-1.5 text-[13px] leading-5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade-ink disabled:cursor-not-allowed disabled:opacity-50 max-[899px]:min-h-[44px]',
        active
          ? 'border-indoor bg-indoor/10 text-indoor-ink'
          : 'border-hairline bg-alabaster text-ink hover:bg-ground',
      ].join(' ')}
    >
      {COPY.hubButton}
    </button>
  );
}
