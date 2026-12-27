import { COPY } from './copy';

export interface MethodLinkProps {
  readonly onPress: () => void;
}

export function MethodLink({ onPress }: MethodLinkProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="inline-flex min-h-[32px] w-fit cursor-pointer items-center rounded-[4px] text-left text-xs leading-4 font-medium text-muted underline decoration-line underline-offset-2 transition-colors hover:text-ink hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-oasis max-[899px]:min-h-[44px]"
    >
      {COPY.methodLink}
    </button>
  );
}
