/**
 * Geography: Flags mode (Dec 23 2026, Nurlan approved). Flag artwork is
 * the flag-icons library (lipis/flag-icons, MIT) vendored by ISO code
 * into public/flags/<iso>.svg — never hand-drawn, so every flag is
 * atlas-accurate. Tier 1 = famous (light punch), tier 2 = medium,
 * tier 3 = rare (heavy). Grade widens the pool; SUPER block asks the
 * capital of the shown flag.
 */
import type { Grade } from "./grades";

export interface Country { iso: string; name: string; capital: string; tier: 1 | 2 | 3 }

const c = (iso: string, name: string, capital: string, tier: 1 | 2 | 3): Country => ({ iso, name, capital, tier });

export const COUNTRIES: Country[] = [
  // Tier 1 — famous flags every kid meets first
  c("us","United States","Washington, D.C.",1), c("kz","Kazakhstan","Astana",1),
  c("ca","Canada","Ottawa",1), c("mx","Mexico","Mexico City",1),
  c("br","Brazil","Brasília",1), c("gb","United Kingdom","London",1),
  c("fr","France","Paris",1), c("de","Germany","Berlin",1),
  c("it","Italy","Rome",1), c("es","Spain","Madrid",1),
  c("jp","Japan","Tokyo",1), c("cn","China","Beijing",1),
  c("kr","South Korea","Seoul",1), c("in","India","New Delhi",1),
  c("au","Australia","Canberra",1), c("ru","Russia","Moscow",1),
  c("tr","Turkey","Ankara",1), c("eg","Egypt","Cairo",1),
  c("za","South Africa","Pretoria",1), c("ar","Argentina","Buenos Aires",1),
  // Tier 2 — well known, a bit trickier
  c("ua","Ukraine","Kyiv",2), c("pl","Poland","Warsaw",2),
  c("nl","Netherlands","Amsterdam",2), c("se","Sweden","Stockholm",2),
  c("no","Norway","Oslo",2), c("dk","Denmark","Copenhagen",2),
  c("fi","Finland","Helsinki",2), c("gr","Greece","Athens",2),
  c("pt","Portugal","Lisbon",2), c("ie","Ireland","Dublin",2),
  c("ch","Switzerland","Bern",2), c("at","Austria","Vienna",2),
  c("be","Belgium","Brussels",2), c("cz","Czechia","Prague",2),
  c("hu","Hungary","Budapest",2), c("ro","Romania","Bucharest",2),
  c("id","Indonesia","Jakarta",2), c("th","Thailand","Bangkok",2),
  c("vn","Vietnam","Hanoi",2), c("ph","Philippines","Manila",2),
  c("my","Malaysia","Kuala Lumpur",2), c("sg","Singapore","Singapore",2),
  c("nz","New Zealand","Wellington",2), c("cl","Chile","Santiago",2),
  c("pe","Peru","Lima",2), c("co","Colombia","Bogotá",2),
  c("ke","Kenya","Nairobi",2), c("ng","Nigeria","Abuja",2),
  c("ma","Morocco","Rabat",2), c("sa","Saudi Arabia","Riyadh",2),
  c("ae","UAE","Abu Dhabi",2), c("il","Israel","Jerusalem",2),
  c("pk","Pakistan","Islamabad",2), c("bd","Bangladesh","Dhaka",2),
  c("uz","Uzbekistan","Tashkent",2), c("kg","Kyrgyzstan","Bishkek",2),
  // Tier 3 — rare flags for heavy punches and high grades
  c("mn","Mongolia","Ulaanbaatar",3), c("np","Nepal","Kathmandu",3),
  c("lk","Sri Lanka","Sri Jayawardenepura Kotte",3), c("bt","Bhutan","Thimphu",3),
  c("fj","Fiji","Suva",3), c("pg","Papua New Guinea","Port Moresby",3),
  c("is","Iceland","Reykjavik",3), c("ee","Estonia","Tallinn",3),
  c("lv","Latvia","Riga",3), c("lt","Lithuania","Vilnius",3),
  c("hr","Croatia","Zagreb",3), c("rs","Serbia","Belgrade",3),
  c("bg","Bulgaria","Sofia",3), c("sk","Slovakia","Bratislava",3),
  c("si","Slovenia","Ljubljana",3), c("al","Albania","Tirana",3),
  c("ge","Georgia","Tbilisi",3), c("am","Armenia","Yerevan",3),
  c("az","Azerbaijan","Baku",3), c("tj","Tajikistan","Dushanbe",3),
  c("tm","Turkmenistan","Ashgabat",3), c("af","Afghanistan","Kabul",3),
  c("iq","Iraq","Baghdad",3), c("ir","Iran","Tehran",3),
  c("qa","Qatar","Doha",3), c("kw","Kuwait","Kuwait City",3),
  c("jo","Jordan","Amman",3), c("lb","Lebanon","Beirut",3),
  c("et","Ethiopia","Addis Ababa",3), c("gh","Ghana","Accra",3),
  c("tz","Tanzania","Dodoma",3), c("ao","Angola","Luanda",3),
  c("mz","Mozambique","Maputo",3), c("mg","Madagascar","Antananarivo",3),
  c("uy","Uruguay","Montevideo",3), c("py","Paraguay","Asunción",3),
  c("bo","Bolivia","Sucre",3), c("ec","Ecuador","Quito",3),
  c("cu","Cuba","Havana",3), c("jm","Jamaica","Kingston",3),
  c("pa","Panama","Panama City",3), c("cr","Costa Rica","San José",3),
  c("kh","Cambodia","Phnom Penh",3), c("la","Laos","Vientiane",3),
  c("mm","Myanmar","Naypyidaw",3), c("tw","Taiwan","Taipei",3),
];

export const flagSrc = (iso: string) => `/flags/${iso}.svg`;

/** Pool by grade: G1-2 famous only, G3-4 +medium, G5+ everything. */
export function flagPool(grade: Grade): Country[] {
  const maxTier = grade <= 2 ? 1 : grade <= 4 ? 2 : 3;
  return COUNTRIES.filter((x) => x.tier <= maxTier);
}

export interface FlagQuestion {
  prompt: string;
  flagIso: string;
  optionsText: string[];
  correctText: string;
}

const shuffle = <T,>(arr: T[], rand: () => number): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * shift: light −1 (famous tier), medium 0 (grade pool), heavy +1
 * (rarest tier in pool). capital=true → SUPER block: name the capital.
 */
export function generateFlagQuestion(
  grade: Grade,
  shift = 0,
  capital = false,
  rand: () => number = Math.random,
): FlagQuestion {
  const pool = flagPool(grade);
  const tiers = [...new Set(pool.map((x) => x.tier))].sort();
  const wantTier = shift < 0 ? tiers[0] : shift > 0 ? tiers[tiers.length - 1] : null;
  const candidates = wantTier == null ? pool : pool.filter((x) => x.tier === wantTier);
  const target = candidates[Math.floor(rand() * candidates.length)];
  const distractors = shuffle(pool.filter((x) => x.iso !== target.iso), rand).slice(0, 3);
  const correctText = capital ? target.capital : target.name;
  const optionsText = shuffle([correctText, ...distractors.map((d) => (capital ? d.capital : d.name))], rand);
  return {
    prompt: capital ? `Capital of ${target.name}?` : "Whose flag is this?",
    flagIso: target.iso,
    optionsText,
    correctText,
  };
}
