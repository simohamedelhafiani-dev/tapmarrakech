import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

/** The scanner token of a pasted scanner link, or '' when the text is not one. */
export function scannerTokenFrom(value: string): string {
  try {
    return new URL(value.trim()).searchParams.get('scanner') ?? '';
  } catch {
    return '';
  }
}

/**
 * Shown on the sign-in page of the installed app only: an employee whose icon opened here reaches
 * the scanner without an account. An iPhone does not share the link opened in Safari with the icon.
 */
export default function EmployeeScannerAccess() {
  const navigate = useNavigate();
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const installed =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!installed) return null;

  const saved = window.localStorage.getItem('tapmarrakech:scanner-token');
  const open = (token: string) => navigate(`/employee?scanner=${encodeURIComponent(token)}`, { replace: true });

  return (
    <div className="mb-5 rounded-[28px] border-2 border-[#4A2C1D]/30 bg-[#FBF7F0] p-5">
      <p className="text-sm font-bold text-[#2B1A12]">Employé ? Ouvrez le scanner sans compte</p>
      {saved ? (
        <button type="button" onClick={() => open(saved)} className="mt-3 w-full rounded-full bg-[#4A2C1D] py-3.5 text-sm font-bold text-[#FBF7F0]">
          Ouvrir le scanner
        </button>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const token = scannerTokenFrom(link);
            if (token) open(token);
            else setError('Ce n’est pas un lien de scanner.');
          }}
        >
          <p className="mt-1 text-xs text-[#4A2C1D]/70">Collez ici le lien du scanner reçu. Une seule fois.</p>
          <input value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://app.kelyani.com/employee?scanner=…" aria-label="Lien du scanner" className="mt-3 w-full rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] px-4 py-3.5 text-base text-[#2B1A12] outline-none" />
          {error && <p className="mt-2 text-xs text-[#4A2C1D]">{error}</p>}
          <button type="submit" className="mt-3 w-full rounded-full bg-[#4A2C1D] py-3.5 text-sm font-bold text-[#FBF7F0]">
            Ouvrir le scanner
          </button>
        </form>
      )}
    </div>
  );
}
