// Android only: keeps the home-screen widget current.
// The app does not read SMS (Play Protect blocks sideloaded apps that ask to); bank SMS are pasted or shared in.
import { useEffect } from 'react';
import { isNative, MoneySms } from '../lib/native';
import { widgetData } from '../lib/widget';
import { useData } from './data';

export function useNativeBridge() {
  const { pr, now } = useData();

  const st = pr.status;
  useEffect(() => {
    if (!isNative) return;
    MoneySms.setWidget(widgetData(pr, now)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, st.locked, st.leftToday, st.free, st.daysLeft, pr.projectedLeft]);
}
