import { COST_CENTERS, allocate, getWorkforce, noteCompetence, type Workforce } from "./data";
import type { NFe } from "./nfe";

export const competenceWorkforce = (key: string, overrides: Partial<Record<string, Workforce>>): Workforce => {
  if (overrides[key]) return overrides[key]!;
  if (key.startsWith("2026.")) {
    return getWorkforce(Number(key.slice(5)) - 1, overrides, 2026);
  }
  return { heads: COST_CENTERS.map(() => 0), diasUteis: 0, informado: false };
};

export function snapshotNote(note: NFe, workforce: Workforce): NFe {
  const competence = noteCompetence(note);
  const values = allocate(note.valorTotal, workforce.heads.map((colaboradores) => ({ colaboradores })));
  return {
    ...note,
    ...(competence ? { competencia: competence } : {}),
    rateio: workforce.heads.some((n) => n > 0) ? COST_CENTERS.map((c, i) => ({ ...c, colaboradores: workforce.heads[i] ?? 0, valor: values[i] ?? 0 })) : [],
    rateioGravadoEm: new Date().toISOString(),
  };
}

export function saveWorkforceNotes(notes: NFe[], key: string, workforce: Workforce, recalculate: boolean): NFe[] {
  return recalculate ? notes.map((n) => (noteCompetence(n) === key ? snapshotNote(n, workforce) : n)) : notes;
}

export function previousCompetence(key: string): string {
  const date = new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 2, 1);
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}`;
}
