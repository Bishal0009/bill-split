/** A destructive button that asks for a second tap instead of a pop-up dialog. */
import { useEffect, useState } from 'react';

import { Button } from './kit';

export function ConfirmButton({ title, confirmTitle, onConfirm, disabled }: { title: string; confirmTitle: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      kind="danger"
      title={armed ? confirmTitle : title}
      disabled={disabled}
      onPress={() => (armed ? onConfirm() : setArmed(true))}
    />
  );
}
