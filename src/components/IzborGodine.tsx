import { CalendarDays } from "lucide-react";
import { GODINE, TEKUCA_GODINA } from "../utils/godina";

interface IzborGodineProps {
  godina: number;
  onChange: (godina: number) => void;
}

// Prekidač godine za izvještaje. Arhivska godina se vidno označava, da se
// izvještaj iz arhive ne zamijeni sa tekućim.
export function IzborGodine({ godina, onChange }: IzborGodineProps) {
  return (
    <div className="flex items-center gap-2">
      {godina !== TEKUCA_GODINA && (
        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800">
          Arhiva {godina}
        </span>
      )}
      <CalendarDays size={15} className="text-gray-400" />
      <span className="text-sm font-semibold text-gray-600 dark:text-[#b8b0cc]">
        Godina:
      </span>
      <div className="flex rounded-xl border border-gray-200 dark:border-[#3a3158] overflow-hidden">
        {GODINE.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={g === godina}
            onClick={() => onChange(g)}
            className={`px-4 py-2 text-sm font-semibold transition-colors ${
              g === godina
                ? "bg-[#785E9E] text-white"
                : "bg-white text-gray-600 hover:bg-purple-50 dark:bg-[#1e1a2d] dark:text-[#ede9f6] dark:hover:bg-[#2d2648]"
            }`}
          >
            {g}
          </button>
        ))}
      </div>
    </div>
  );
}
