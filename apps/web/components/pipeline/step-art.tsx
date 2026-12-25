import type { Kind } from './pipelines';

const ink = '#193e3d', mint = '#91e3bd', pale = '#dbf5e9', gold = '#f6c36c';

function Sheet() {
  return (
    <>
      <path fill="white" d="M14 7H39L50 18V53Q50 57 46 57H14Q10 57 10 53V11Q10 7 14 7Z" />
      <path fill={pale} d="M39 7V18H50Z" />
      <path d="M18 26H41M18 33H36M18 40H29" />
    </>
  );
}

function Lens() {
  return (
    <>
      <path d="M50 49L59 58" strokeWidth="6" />
      <circle cx="41" cy="40" r="13" fill={mint} />
      <path d="M35 39Q36 34 41 34" stroke="white" strokeWidth="3" />
    </>
  );
}

function Artwork({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'intake':
      return (
        <>
          <path fill={mint} d="M5 50V16Q5 12 9 12H24L30 19H53Q57 19 57 23V50Z" />
          <rect x="14" y="9" width="34" height="37" rx="3" fill={pale} transform="rotate(-9 31 27)" />
          <g transform="rotate(9 34 31)">
            <rect x="20" y="11" width="32" height="37" rx="3" fill="white" />
            <path d="M26 18H44M26 24H39" />
          </g>
          <path fill={mint} d="M8 54L4 31Q4 28 7 28H57Q60 28 60 31L56 54Q56 56 52 56H12Q8 56 8 54Z" />
          <path d="M25 36H39" strokeWidth="3" />
        </>
      );
    case 'scan':
      return (
        <>
          <path d="M6 20V7H19M45 7H58V20M58 44V57H45M19 57H6V44" strokeWidth="3" />
          <rect x="15" y="14" width="34" height="36" rx="3" fill="white" />
          <path d="M22 22H42M22 28H34M22 42H39" />
          <path d="M6 35H58" stroke="#248361" strokeWidth="4" />
        </>
      );
    case 'model':
      return (
        <>
          <path d="M19 4V60M32 4V60M45 4V60M4 19H60M4 32H60M4 45H60" strokeWidth="3" />
          <rect x="10" y="10" width="44" height="44" rx="8" fill={ink} />
          <path fill={mint} stroke="none" d="M19 19H45V25H25V31H34V37H25V45H19Z" />
          <path d="M31 41L36 45L46 32" stroke={mint} strokeWidth="4" />
        </>
      );
    case 'check':
      return (
        <>
          <Sheet />
          <circle cx="46" cy="44" r="15" fill={mint} />
          <path d="M39 44L44 49L53 39" strokeWidth="3.5" />
        </>
      );
    case 'rules':
      return (
        <>
          <rect x="7" y="9" width="50" height="46" rx="7" fill="white" />
          <path d="M15 21H49M15 32H49M15 43H49" />
          <circle cx="24" cy="21" r="5" fill={mint} />
          <circle cx="40" cy="32" r="5" fill={gold} />
          <circle cx="29" cy="43" r="5" fill={mint} />
        </>
      );
    case 'merge':
      return (
        <>
          <path d="M32 48V33M15 18V25Q15 33 23 33H41Q49 33 49 25V18" strokeWidth="3" />
          <rect x="6" y="6" width="18" height="16" rx="4" fill="white" />
          <rect x="40" y="6" width="18" height="16" rx="4" fill={gold} />
          <rect x="17" y="42" width="30" height="16" rx="4" fill={mint} />
          <path d="M26 50H38" />
        </>
      );
    case 'person':
      return (
        <>
          <circle cx="27" cy="19" r="12" fill="white" />
          <path d="M5 54Q6 35 27 35T49 54Z" fill={pale} />
          <circle cx="47" cy="43" r="14" fill={mint} />
          <path d="M40 43L45 48L54 38" strokeWidth="3" />
        </>
      );
    case 'screen':
      return (
        <>
          <rect x="5" y="9" width="54" height="40" rx="5" fill="white" />
          <path d="M32 49V56M20 56H44" strokeWidth="3" />
          <path d="M14 40V31H21V40ZM28 40V24H35V40Z" fill={mint} />
          <path d="M42 40V17H49V40Z" fill={gold} />
        </>
      );
    case 'lock':
    case 'privacy':
      return (
        <>
          <path d="M18 27V20A14 14 0 0 1 46 20V27" strokeWidth="4" />
          <rect x="10" y="24" width="44" height="33" rx="7" fill={mint} />
          {kind === 'lock' ? <path strokeWidth="5" d="M32 37V45" /> : <path strokeWidth="5" d="M22 41h.1M32 41h.1M42 41h.1" />}
        </>
      );
    case 'question':
      return (
        <>
          <path d="M16 47H14Q6 47 6 39V17Q6 9 14 9H50Q58 9 58 17V39Q58 47 50 47H31L16 57Z" fill={mint} />
          <path d="M25 23C25 14 40 15 39 23Q39 26 35 28Q32 29 32 32M32 38V38.5" strokeWidth="3.5" />
        </>
      );
    case 'index':
      return <><Sheet /><Lens /></>;
    case 'vectors':
      return (
        <>
          <path d="M12 16L20 51L52 22L12 16L41 42" />
          <circle cx="12" cy="16" r="7" fill={mint} />
          <circle cx="52" cy="22" r="7" fill={gold} />
          <circle cx="20" cy="51" r="7" fill="white" />
          <Lens />
        </>
      );
    case 'store':
      return (
        <>
          <path d="M9 16V47C9 61 55 61 55 47V16Z" fill="white" />
          <path d="M9 31C9 45 55 45 55 31" />
          <ellipse cx="32" cy="16" rx="23" ry="10" fill={mint} />
          <path d="M18 31H19M18 47H19" strokeWidth="3" />
        </>
      );
    case 'guide':
      return (
        <>
          <rect x="11" y="9" width="42" height="49" rx="5" fill="white" />
          <rect x="22" y="5" width="20" height="10" rx="3" fill={mint} />
          <path d="M20 26L23 29L28 23M20 38L23 41L28 35" stroke="#208267" strokeWidth="3" />
          <path d="M34 26H45M34 38H45M20 49H40" />
        </>
      );
    case 'budget':
      return (
        <>
          <circle cx="27" cy="28" r="21" fill={gold} />
          <path d="M33 20H25C17 20 17 28 25 28H29C37 28 37 36 29 36H21M27 16V40" strokeWidth="2.6" />
          <circle cx="47" cy="45" r="14" fill="white" />
          <path d="M41 45H53" strokeWidth="3" />
        </>
      );
  }
}

export function StepArt({ kind }: { kind: Kind }) {
  return (
    <svg className="step-art" viewBox="0 0 64 64" fill="none" stroke={ink} strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <Artwork kind={kind} />
    </svg>
  );
}
