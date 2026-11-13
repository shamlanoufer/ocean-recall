/**
 * @fileoverview Full-viewport underwater background wrapper with graceful CSS gradient fallback
 * if a backdrop image fails to load.
 */
import { useState, type ReactNode } from 'react';
import { MAIN_BACKGROUND_IMAGE } from '../constants/assets';

interface OceanBackdropProps {
  imageUrl?: string;
  overlayClassName?: string;
  children: ReactNode;
}

/** Renders a fixed full-bleed ocean illustration behind a contrast overlay and flex-1 content column. */
export function OceanBackdrop({
  imageUrl = MAIN_BACKGROUND_IMAGE,
  overlayClassName = 'bg-[#041E32]/45',
  children,
}: OceanBackdropProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="relative flex-1 w-full overflow-x-hidden bg-gradient-to-b from-[#178AB4] via-[#0B4F78] to-[#041E32] flex flex-col">
      {!imgFailed && (
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="fixed inset-0 w-full h-full object-cover select-none pointer-events-none"
        />
      )}
      <div className={`fixed inset-0 pointer-events-none ${overlayClassName}`} />
      <div className="relative z-10 flex-1 flex flex-col">{children}</div>
    </div>
  );
}
