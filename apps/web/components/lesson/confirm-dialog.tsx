'use client';

import type { ReactNode, Ref } from 'react';

import { SECONDARY_BUTTON } from '@/components/common/form';

/**
 * A question with two answers, shaped like the placement quit dialog. A
 * modal <dialog> brings the focus trap and Escape for free, and it opens
 * on the safe choice, its first button.
 */
export function ConfirmDialog({
  ref,
  label,
  children,
  no,
  yes,
  onYes,
}: {
  ref: Ref<HTMLDialogElement>;
  label: string;
  children: ReactNode;
  no: string;
  yes: string;
  onYes: () => void;
}) {
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-window bg-glass-strong p-5 text-ink shadow-float backdrop-blur-[22px] backdrop-saturate-[1.8]"
    >
      <form method="dialog" className="flex flex-col gap-6">
        <p>{children}</p>
        <div className="grid grid-cols-2 gap-3">
          <button className={SECONDARY_BUTTON}>{no}</button>
          <button
            type="button"
            onClick={onYes}
            className="press inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full bg-danger px-[18px] py-2 text-[15px] font-medium text-white shadow-filled"
          >
            {yes}
          </button>
        </div>
      </form>
    </dialog>
  );
}
