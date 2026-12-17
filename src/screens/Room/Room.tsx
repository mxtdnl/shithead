import { useParams } from 'react-router';
import { PlaceholderScreen } from '../../ui';

export function Room() {
  const { code = '' } = useParams();

  return (
    <PlaceholderScreen title={`Table ${code.toUpperCase()}`}>
      <p>Live tables are still being set up. Back soon.</p>
    </PlaceholderScreen>
  );
}
