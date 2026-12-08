import { useState } from "react";
import { FilePlus, PackageCheck, Truck } from "lucide-react";
import { RadniNalogZatvoreni } from "./RadniNalogZatvoreni";
import { RadniNalogPrenos } from "./RadniNalogPrenos";
import { RadniNalogUnos } from "./RadniNalogUnos";
import type { UvozNaloga } from "./radniNalogTipovi";

type Sekvenca = "unos" | "prenos" | "zatvoreni";

const SEKVENCE: {
  key: Sekvenca;
  label: string;
  icon: React.ReactNode;
  boja: string;
}[] = [
  { key: "unos", label: "Unos u Magacin 1", icon: <FilePlus size={14} />, boja: "#0d9488" },
  { key: "prenos", label: "Prenos M1 na M2", icon: <Truck size={14} />, boja: "#d97706" },
  { key: "zatvoreni", label: "Zatvoreni radni nalozi", icon: <PackageCheck size={14} />, boja: "#2563eb" },
];

export function RadniNalog() {
  const [aktivna, setAktivna] = useState<Sekvenca>("zatvoreni");
  // Nalog prebačen iz "Zatvoreni" u "Unos u Magacin 1"
  const [uvoz, setUvoz] = useState<UvozNaloga | null>(null);

  return (
    <div className="space-y-4">
      {/* Sekvence */}
      <div className="flex flex-wrap justify-center gap-2">
        {SEKVENCE.map(({ key, label, icon, boja }) => {
          const isActive = aktivna === key;
          return (
            <button
              key={key}
              onClick={() => setAktivna(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border-2 transition-all ${
                isActive
                  ? "text-white shadow-md"
                  : "text-gray-600 dark:text-[#c5bfd8] bg-white dark:bg-[#261f38] border-gray-200 dark:border-[#3a3158] hover:bg-gray-50 dark:hover:bg-[#2d2648]"
              }`}
              style={isActive ? { background: boja, borderColor: boja } : {}}
            >
              {icon}
              {label}
            </button>
          );
        })}
      </div>

      {aktivna === "zatvoreni" && (
        <RadniNalogZatvoreni
          onPrebaciUM1={(u) => {
            setUvoz(u);
            setAktivna("unos");
          }}
        />
      )}

      {aktivna === "prenos" && <RadniNalogPrenos />}

      {/* Unos ostaje montiran da se lista stavki ne izgubi pri promjeni taba */}
      <div className={aktivna === "unos" ? "" : "hidden"}>
        <RadniNalogUnos uvoz={uvoz} onUvozObradjen={() => setUvoz(null)} />
      </div>
    </div>
  );
}
