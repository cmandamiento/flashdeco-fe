export type EventPlanItem = {
  title: string;
  description: string | null;
  price: number;
  images: string[];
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
  existingImages: string[];
  newFiles: File[];
};

export function createEventPlanItemRow(): EventPlanItemRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    title: "",
    description: "",
    price: "",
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
    existingImages: Array.isArray(item.images) ? item.images : [],
  }));
}
