import { useNavigate, useParams } from 'react-router-dom';
import { Header, Segmented } from '../components/ui';
import Goals from './plan/Goals';
import Autopay from './plan/Autopay';
import Splits from './plan/Splits';
import Emergency from './plan/Emergency';

const TABS = [
  { value: 'goals', label: 'Goals' },
  { value: 'autopay', label: 'Autopay' },
  { value: 'splits', label: 'Splits' },
  { value: 'emergency', label: 'Emergency' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export default function Plan() {
  const { tab = 'goals' } = useParams<{ tab: Tab }>();
  const nav = useNavigate();
  return (
    <div className="screen">
      <Header title="Plan" />
      <div className="mb-5">
        <Segmented label="Plan sections" value={tab} options={[...TABS]} onChange={(v) => nav(`/plan/${v}`, { replace: true })} />
      </div>
      {tab === 'goals' && <Goals />}
      {tab === 'autopay' && <Autopay />}
      {tab === 'splits' && <Splits />}
      {tab === 'emergency' && <Emergency />}
    </div>
  );
}
