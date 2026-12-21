import { useLocation } from 'react-router';

// any other page just shows its address, so a test can check where the user was sent
export function OtherPage() {
  return <p>moved to {useLocation().pathname}</p>;
}
