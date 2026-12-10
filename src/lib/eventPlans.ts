export type EventPlanItem = {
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
};

/** Estado de un ítem en el formulario (precio como texto, imágenes nuevas sin subir). */
export type EventPlanItemRow = {
  key: string;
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
  existingImages: string[];
  newFiles: File[];
};

export function createEventPlanItemRow(): EventPlanItemRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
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
    existingImages: [],
    newFiles: [],
  };
}

export function eventPlanItemsToRows(items: EventPlanItem[]): EventPlanItemRow[] {
  return items.map((item) => ({
    ...createEventPlanItemRow(),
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
