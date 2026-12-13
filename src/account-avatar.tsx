import { useState } from 'react';
import type { SignedInSession } from './auth';

export function AccountAvatar({ session }: { session: SignedInSession }) {
  const [failedPhoto, setFailedPhoto] = useState('');
  const { email, photoUrl } = session;

  return (
    <span className="avatar" aria-hidden="true">
      {photoUrl && photoUrl !== failedPhoto
        ? <img src={photoUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailedPhoto(photoUrl)} />
        : Array.from(email)[0].toLocaleUpperCase()}
    </span>
  );
}
