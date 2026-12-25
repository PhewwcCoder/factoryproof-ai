import { useSyncExternalStore } from 'react';

const never = () => () => {};
/** False in the server's HTML and true once React handles events. Until then a click is lost and a form submits natively. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);
