import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState } from 'react-native';
import NativeProtection from '../native/NativeProtection';
import { ChildModeNavigator } from './ChildModeNavigator';

/**
 * "on": a child has this phone, and only Child mode's own screens exist.
 * "stopped": the parent just stopped it and sees the summary.
 */
type Phase = 'off' | 'on' | 'stopped';

type ChildModeGateValue = {
  /** Asks the phone again whether Child mode is on. */
  check: () => void;
  /** The phone has said that Child mode is not running. */
  confirmOff: () => void;
  /** The parent has seen the summary. */
  finish: () => void;
};

const ChildModeGateContext = createContext<ChildModeGateValue | null>(null);

/** If the phone cannot tell, the parent's screens stay closed. */
function isChildModeOn(): boolean {
  try {
    return NativeProtection?.isChildModeOn() ?? false;
  } catch {
    return true;
  }
}

type Props = {
  /**
   * The rest of the app. It is not even created while a child has the phone,
   * so nothing of the parent is loaded or shown.
   */
  children: (app: { justStopped: boolean }) => React.ReactNode;
};

/**
 * Stands above everything else in the app, also above the login. Whether
 * Child mode is on is asked before the first frame, and only the phone's own
 * protection service can end it.
 */
export function ChildModeGate({ children }: Props) {
  const [phase, setPhase] = useState<Phase>(() =>
    isChildModeOn() ? 'on' : 'off',
  );
  const [justStopped, setJustStopped] = useState(false);

  const confirmOff = useCallback(
    () => setPhase(current => (current === 'on' ? 'stopped' : current)),
    [],
  );
  const check = useCallback(() => {
    if (isChildModeOn()) {
      setPhase('on');
    } else {
      confirmOff();
    }
  }, [confirmOff]);
  const finish = useCallback(() => {
    setJustStopped(true);
    setPhase(current => (current === 'stopped' ? 'off' : current));
  }, []);

  useEffect(() => {
    const changes = NativeProtection?.onChildModeChanged(check);
    const appState = AppState.addEventListener('change', check);
    // It may have changed since the first answer.
    check();
    return () => {
      changes?.remove();
      appState.remove();
    };
  }, [check]);

  const value = useMemo(
    () => ({ check, confirmOff, finish }),
    [check, confirmOff, finish],
  );

  return (
    <ChildModeGateContext.Provider value={value}>
      {phase === 'off' ? (
        children({ justStopped })
      ) : (
        <ChildModeNavigator stopped={phase === 'stopped'} />
      )}
    </ChildModeGateContext.Provider>
  );
}

export function useChildModeGate(): ChildModeGateValue {
  const context = useContext(ChildModeGateContext);
  if (!context) {
    throw new Error('useChildModeGate must be used inside <ChildModeGate>.');
  }
  return context;
}
