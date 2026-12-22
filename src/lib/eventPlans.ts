import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import { isRichTextEmpty } from "@/lib/richText";
import { uploadImageFiles } from "@/lib/uploadImages";

export type EventStatus = "QUOTE" | "CONTRACT" | "FINISHED" | "CANCELLED";

export const EVENT_STATUS: Record<
  EventStatus,
  { label: string; className: string }
> = {
  QUOTE: {
    label: "Cotización",
    className: "border-violet-400 bg-violet-50 text-violet-700",
  },
  CONTRACT: {
    label: "Contrato",
    className: "border-sky-500 bg-sky-50 text-sky-700",
  },
  FINISHED: {
    label: "Finalizado",
    className: "border-green-600 bg-green-50 text-green-700",
  },
  CANCELLED: {
    label: "Cancelado",
    className: "border-destructive bg-destructive/10 text-destructive",
  },
};

export type EventSchedule = {
  start: string;
  end: string;
  setup: string;
  teardown: string;
  setup_date: string;
  teardown_date: string;
};

/** Suma días a una fecha AAAA-MM-DD. */
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export type EventDocumentItem = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  images: string[];
  void_reason?: string | null;
};

/** Copia de lo firmado: el contrato se descarga igual aunque luego haya cambios. */
export type EventContract = {
  issued_at: string;
  title: string;
  category: string | null;
  description: string | null;
  client_name: string;
  client_dni: string;
  client_phone: string | null;
  client_address: string;
  guests: number;
  date: string;
  address: string;
  schedule: EventSchedule;
  items: EventDocumentItem[];
  total: number;
};

export type EventAddendum = {
  number: number;
  issued_at: string;
  added: EventDocumentItem[];
  removed: EventDocumentItem[];
  moved: boolean;
  previous: { date: string; address: string; schedule: EventSchedule };
  date: string;
  address: string;
  schedule: EventSchedule;
  previous_total: number;
  total: number;
  paid: number;
};

export type EventPayment = {
  id: string;
  amount: number;
  date: string;
  note: string | null;
};

export type ProviderFile = { url: string; name: string };

export type ProviderPayment = {
  id: string;
  item_id: string;
  item_title: string;
  provider_id: number | null;
  provider_name: string | null;
  amount: number;
  date: string;
  note: string | null;
  image: string | null;
};

export type EventPlanItem = {
  id?: string;
  /** Fecha en que se agregó como adicional a un contrato. */
  added_at?: string | null;
  /** Un ítem anulado se conserva, pero no suma ni sale en el PDF. */
  voided_at?: string | null;
  void_reason?: string | null;
  title: string;
  description: string | null;
  /** Precio al cliente. */
  price: number;
  images: string[];
  /** Notas personales del planificador (no van en la cotización). */
  notes?: string | null;
  is_third_party?: boolean;
  provider_price?: number | null;
  /** Proveedor registrado; nombre y teléfono se guardan como copia. */
  provider_id?: number | null;
  provider_name?: string | null;
  provider_phone?: string | null;
  provider_notes?: string | null;
  /** Contrato firmado con el proveedor (PDF o fotos). */
  provider_files?: ProviderFile[];
};

export type EventPlan = {
  id: number;
  title: string;
  client_id: number | null;
  client_dni: string | null;
  clientName: string;
  phone: string | null;
  date: string;
  address: string;
  description: string | null;
  category_id: number | null;
  category: { id: number; name: string; description: string | null } | null;
  items: EventPlanItem[];
  total: number;
  created_at: string | null;
  status?: EventStatus;
  payments?: EventPayment[];
  provider_payments?: ProviderPayment[];
  cancel_reason?: string | null;
  schedule?: EventSchedule | null;
  contract?: EventContract | null;
  addendums?: EventAddendum[];
  /** Ítems que ya figuran en el contrato o en una adenda. */
  agreed_ids?: string[];
  /** Hay cambios que todavía no están en una adenda. */
  pending_changes?: boolean;
  penalty?: number | null;
  cancel_date?: string | null;
};

/** Estado de un ítem en el formulario (precio como texto, imágenes nuevas sin subir). */
export type EventPlanItemRow = {
  key: string;
  /** Presente si el ítem ya está guardado. */
  id: string | null;
  addedAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  title: string;
  description: string;
  price: string;
  notes: string;
  isThirdParty: boolean;
  providerPrice: string;
  providerId: number | null;
  providerName: string;
  providerPhone: string;
  providerNotes: string;
  providerFiles: ProviderFile[];
  newProviderFiles: File[];
  existingImages: string[];
  newFiles: File[];
};

export function createEventPlanItemRow(): EventPlanItemRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    id: null,
    addedAt: null,
    voidedAt: null,
    voidReason: null,
    title: "",
    description: "",
    price: "",
    notes: "",
    isThirdParty: false,
    providerPrice: "",
    providerId: null,
    providerName: "",
    providerPhone: "",
    providerNotes: "",
    providerFiles: [],
    newProviderFiles: [],
    existingImages: [],
    newFiles: [],
  };
}

export function eventPlanItemsToRows(items: EventPlanItem[]): EventPlanItemRow[] {
  return items.map((item) => ({
    ...createEventPlanItemRow(),
    id: item.id ?? null,
    addedAt: item.added_at ?? null,
    voidedAt: item.voided_at ?? null,
    voidReason: item.void_reason ?? null,
    title: item.title,
    description: item.description ?? "",
    price: String(item.price),
    notes: item.notes ?? "",
    isThirdParty: !!item.is_third_party,
    providerPrice: item.provider_price != null ? String(item.provider_price) : "",
    providerId: item.provider_id ?? null,
    providerName: item.provider_name ?? "",
    providerPhone: item.provider_phone ?? "",
    providerNotes: item.provider_notes ?? "",
    providerFiles: item.provider_files ?? [],
    existingImages: Array.isArray(item.images) ? item.images : [],
  }));
}

/** Ganancia de un ítem de terceros (precio cliente - precio proveedor); 0 si no aplica. */
export function itemProfit(clientPrice: number, providerPrice: number): number {
  return clientPrice - providerPrice;
}

/** % de ganancia sobre el precio del proveedor (null si no se puede calcular). */
export function profitPercent(clientPrice: number, providerPrice: number): number | null {
  return providerPrice > 0 ? ((clientPrice - providerPrice) / providerPrice) * 100 : null;
}

export const paidAmount = (plan: EventPlan) =>
  (plan.payments ?? []).reduce((sum, p) => sum + p.amount, 0);

/** Nunca negativo: los adelantos no se devuelven. */
export const balanceOf = (plan: EventPlan) =>
  Math.max(0, Math.round((plan.total - paidAmount(plan)) * 100) / 100);

export const activeItems = (plan: EventPlan) =>
  plan.items.filter((item) => !item.voided_at);

export const providerCost = (plan: EventPlan) =>
  activeItems(plan).reduce(
    (sum, item) =>
      sum + (item.is_third_party ? (item.provider_price ?? 0) : 0),
    0,
  );

export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Acción sobre un evento (pagos, estado, etc.). Devuelve el evento actualizado. */
export async function eventPlanAction(
  id: number,
  path: string,
  body?: unknown,
  method: "POST" | "DELETE" = "POST",
): Promise<EventPlan> {
  const res = await fetch(`${API_BASE_URL}/event-plans/${id}/${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    credentials: "omit",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.detail || "No se pudo completar la acción");
  return data;
}

/** Tabla de la sección 4 del contrato. */
export const PENALTY_TIERS = [
  { minDays: 30, label: "30 días o más", percent: 25, upTo: false },
  { minDays: 15, label: "Entre 15 y 29 días", percent: 40, upTo: false },
  { minDays: 7, label: "Entre 7 y 14 días", percent: 75, upTo: false },
  { minDays: -Infinity, label: "Menos de 7 días", percent: 100, upTo: true },
];

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export const penaltyAmount = (total: number, percent: number) =>
  Math.round(total * percent) / 100;

export function suggestedPenalty(
  total: number,
  eventDate: string,
  noticeDate: string,
): number {
  const days = daysBetween(noticeDate, eventDate);
  const tier = PENALTY_TIERS.find((t) => days >= t.minDays) ?? PENALTY_TIERS[3];
  return penaltyAmount(total, tier.percent);
}

/** Número de documento. La numeración parte de 100: el evento 1 es el 101. */
export const documentNumber = (
  prefix: "COT" | "CON",
  year: string | number,
  id: number,
) => `${prefix}-${year}-${100 + id}`;

/** Mueve montaje y desmontaje cuando cambia la fecha del evento. */
export const shiftSchedule = (
  schedule: EventSchedule,
  from: string,
  to: string,
): EventSchedule => {
  if (!from || !to) return schedule;
  const days = daysBetween(from, to);
  const move = (date: string) => (date ? addDays(date, days) : date);
  return {
    ...schedule,
    setup_date: move(schedule.setup_date),
    teardown_date: move(schedule.teardown_date),
  };
};

/** Sube los archivos nuevos del ítem y lo deja como lo espera la API. */
export async function itemRowToPayload(row: EventPlanItemRow) {
  const images = await uploadImageFiles(row.newFiles);
  const contracts = row.isThirdParty ? row.newProviderFiles : [];
  const contractUrls = await uploadImageFiles(contracts);
  const text = (value: string) =>
    row.isThirdParty ? value.trim() || null : null;

  return {
    id: row.id ?? undefined,
    title: row.title.trim(),
    description: isRichTextEmpty(row.description)
      ? null
      : row.description.trim(),
    price: parseFloat(row.price) || 0,
    notes: row.notes.trim() || null,
    is_third_party: row.isThirdParty,
    provider_price: row.isThirdParty
      ? parseFloat(row.providerPrice) || 0
      : null,
    provider_id: row.isThirdParty ? row.providerId : null,
    provider_name: text(row.providerName),
    provider_phone: text(row.providerPhone),
    provider_notes: text(row.providerNotes),
    provider_files: row.isThirdParty
      ? [
          ...row.providerFiles,
          ...contractUrls.map((url, i) => ({ url, name: contracts[i].name })),
        ]
      : [],
    images: [...row.existingImages, ...images],
  };
}
