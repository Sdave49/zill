import { COPY } from './copy';

export interface MethodLinkProps {
  readonly onPress: () => void;
}

export function MethodLink({ onPress }: MethodLinkProps) {
  return (
    <button
      type="button"
      onClick={onPress}
      className="inline-flex min-h-[32px] w-fit cursor-pointer items-center rounded-[2px] text-left text-[12px] leading-4 font-normal text-muted underline decoration-hairline underline-offset-2 transition-colors hover:text-ink hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade-ink max-[899px]:min-h-[44px]"
    >
      {COPY.methodLink}
    </button>
  );
}
