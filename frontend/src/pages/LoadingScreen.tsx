/**
 * @fileoverview Initial session hydration splash screen shown while verifying CSRF and auth state.
 */
import { OceanBackdrop } from '../components/OceanBackdrop';

/** Displays a themed underwater spinner during app bootstrap. */
export function LoadingScreen() {
  return (
    <OceanBackdrop overlayClassName="bg-[#041E32]/60">
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-white">
        <div className="w-16 h-16 rounded-full border-4 border-cyan-300/30 border-t-[#F6C453] animate-spin" />
        <p className="mt-5 text-lg font-bold tracking-wide text-cyan-100">
          Preparing Ocean Recall...
        </p>
        <p className="mt-1 text-sm text-cyan-200/75">
          Checking session and loading expedition charts
        </p>
      </div>
    </OceanBackdrop>
  );
}
