"use client";

import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Loader2, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EMPTY_SCHEDULE, ScheduleFields } from "@/components/ScheduleFields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { SimpleRichTextEditor } from "@/components/ui/simple-rich-text-editor";
import { Textarea } from "@/components/ui/textarea";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import {
  createEventPlanItemRow,
  daysBetween,
  todayIso,
  eventPlanAction,
  eventPlanItemsToRows,
  itemProfit,
  profitPercent,
  shiftSchedule,
  type EventPlan,
  type EventPlanItemRow,
} from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";
import type { Provider } from "@/lib/providers";
import { isRichTextEmpty } from "@/lib/richText";
import { uploadImageFiles } from "@/lib/uploadImages";

type Category = { id: number; name: string; description: string | null };

type EventPlanFormProps = {
  eventPlan?: EventPlan;
  onDirtyChange?: (dirty: boolean) => void;
  /** Una acción del formulario (anular ítem) cambió el evento en el servidor. */
  onPlanChange?: (plan: EventPlan) => void;
  /** Corrección de un contrato sin firmar: todo vuelve a ser editable. */
  editingContract?: boolean;
  onContractSaved?: (plan: EventPlan) => void;
  onCancelEdit?: () => void;
};

const IMAGE_ACCEPT = "image/jpeg,image/png,image/gif,image/webp";

function ItemImages({
  row,
  readOnly,
  onChange,
}: {
  row: EventPlanItemRow;
  readOnly: boolean;
  onChange: (patch: Partial<EventPlanItemRow>) => void;
}) {
  const newPreviews = useMemo(
    () => row.newFiles.map((f) => URL.createObjectURL(f)),
    [row.newFiles],
  );

  useEffect(
    () => () => newPreviews.forEach((u) => URL.revokeObjectURL(u)),
    [newPreviews],
  );

  const previews = [
    ...row.existingImages.map((src, i) => ({ src, existing: true, index: i })),
    ...newPreviews.map((src, i) => ({ src, existing: false, index: i })),
  ];

  return (
    <div className="space-y-2">
      <Label>Imágenes referenciales</Label>
      {!readOnly && (
      <Button type="button" variant="outline" className="w-full" asChild>
        <label className="cursor-pointer">
          <Plus className="size-4" />
          Agregar imágenes
          <input
            type="file"
            className="hidden"
            multiple
            accept={IMAGE_ACCEPT}
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              if (picked.length) {
                onChange({ newFiles: [...row.newFiles, ...picked] });
              }
              e.target.value = "";
            }}
          />
        </label>
      </Button>
      )}
      {previews.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {previews.map((p) => (
            <div
              key={`${p.existing ? "e" : "n"}-${p.index}-${p.src}`}
              className="relative overflow-hidden rounded-md border"
            >
              <img
                src={p.src}
                alt="Referencia"
                className="block aspect-square w-full object-cover"
              />
              {!readOnly && (
              <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                aria-label="Quitar imagen"
                className="absolute top-1 right-1"
                onClick={() =>
                  p.existing
                    ? onChange({
                        existingImages: row.existingImages.filter(
                          (_, i) => i !== p.index,
                        ),
                      })
                    : onChange({
                        newFiles: row.newFiles.filter((_, i) => i !== p.index),
                      })
                }
              >
                <Trash2 className="size-4" />
              </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfitText({
  clientPrice,
  providerPrice,
}: {
  clientPrice: number;
  providerPrice: number;
}) {
  const profit = itemProfit(clientPrice, providerPrice);
  const pct = profitPercent(clientPrice, providerPrice);
  return (
    <p
      className={`text-xs ${profit < 0 ? "text-destructive" : "text-muted-foreground"}`}
    >
      Ganancia: S/. {formatMoney(profit)}
      {pct != null && ` (${pct.toFixed(1)}%)`}
    </p>
  );
}

export function EventPlanForm({
  eventPlan,
  onDirtyChange,
  onPlanChange,
  editingContract = false,
  onContractSaved,
  onCancelEdit,
}: EventPlanFormProps) {
  const router = useRouter();
  const isEdit = eventPlan != null;
  // Al corregir el contrato, el formulario se comporta como en cotización.
  const status = editingContract ? "QUOTE" : (eventPlan?.status ?? "QUOTE");
  const contract = eventPlan?.contract;
  const [clientAddress, setClientAddress] = useState(
    contract?.client_address ?? "",
  );
  const [guests, setGuests] = useState(String(contract?.guests ?? ""));
  const [schedule, setSchedule] = useState(
    eventPlan?.schedule ?? EMPTY_SCHEDULE,
  );
  // Fuera de cotización, lo pactado con el cliente no se edita.
  const locked = status !== "QUOTE";
  const cancelled = status === "CANCELLED";
  const [voidRow, setVoidRow] = useState<EventPlanItemRow | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);

  const [title, setTitle] = useState(eventPlan?.title ?? "");
  const [dni, setDni] = useState(eventPlan?.client_dni ?? "");
  const [clientName, setClientName] = useState(eventPlan?.clientName ?? "");
  const [phone, setPhone] = useState(eventPlan?.phone ?? "");
  const [clientFoundByDni, setClientFoundByDni] = useState(false);
  const [clientLookupLoading, setClientLookupLoading] = useState(false);
  const [date, setDate] = useState(eventPlan?.date ?? "");
  const [address, setAddress] = useState(eventPlan?.address ?? "");
  const [description, setDescription] = useState(eventPlan?.description ?? "");
  const [categoryId, setCategoryId] = useState(
    eventPlan?.category_id != null ? String(eventPlan.category_id) : "",
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryNombre, setCategoryNombre] = useState("");
  const [categoryDescripcion, setCategoryDescripcion] = useState("");
  const [categorySaving, setCategorySaving] = useState(false);
  const [items, setItems] = useState<EventPlanItemRow[]>(() =>
    eventPlan && eventPlan.items.length > 0
      ? eventPlanItemsToRows(eventPlan.items)
          // El contrato corregido no arrastra anulados ni marcas de adicional.
          .filter((row) => !editingContract || !row.voidedAt)
          .map((row) => (editingContract ? { ...row, addedAt: null } : row))
      : [createEventPlanItemRow()],
  );
  // Ítems colapsados (por key). Al editar, los ítems existentes arrancan colapsados.
  const [collapsed, setCollapsed] = useState<Set<string>>(
    () => new Set(isEdit ? items.map((row) => row.key) : []),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchCategories = useCallback(async () => {
    const res = await fetch(`${API_BASE_URL}/categories`, {
      headers: getAuthHeaders(),
      credentials: "omit",
    });
    const data = res.ok ? await res.json() : [];
    setCategories(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handleDniChange = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 8);
    setDni(digits);
    if (clientFoundByDni) {
      setClientFoundByDni(false);
      setClientName("");
      setPhone("");
    }
  };

  useEffect(() => {
    if (locked || dni.length !== 8) return;
    const abortController = new AbortController();
    setClientLookupLoading(true);
    fetch(`${API_BASE_URL}/clients/by-dni/${dni}`, {
      headers: getAuthHeaders(),
      credentials: "omit",
      signal: abortController.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.id != null) {
          setClientName(data.full_name ?? "");
          setPhone(data.phone ?? "");
          setClientFoundByDni(true);
        } else {
          setClientFoundByDni(false);
        }
      })
      .catch(() => setClientFoundByDni(false))
      .finally(() => setClientLookupLoading(false));
    return () => abortController.abort();
  }, [dni, locked]);

  const snapshot = JSON.stringify([
    title,
    dni,
    clientName,
    phone,
    date,
    address,
    description,
    categoryId,
    items.map(({ key: _key, newFiles, ...row }) => [row, newFiles.length]),
  ]);
  const [savedSnapshot] = useState(snapshot);
  const dirty = snapshot !== savedSnapshot;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const handleVoid = async () => {
    if (!eventPlan || !voidRow?.id) return;
    setVoiding(true);
    try {
      const updated = await eventPlanAction(
        eventPlan.id,
        `items/${voidRow.id}/void`,
        { reason: voidReason },
      );
      setVoidRow(null);
      toast.success("Ítem anulado.");
      onPlanChange?.(updated);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo anular el ítem.");
    } finally {
      setVoiding(false);
    }
  };

  const handleRestore = async (row: EventPlanItemRow) => {
    if (!eventPlan || !row.id) return;
    try {
      onPlanChange?.(
        await eventPlanAction(eventPlan.id, `items/${row.id}/restore`),
      );
      toast.success("Ítem restaurado.");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "No se pudo restaurar el ítem.",
      );
    }
  };

  // Sección 4 del contrato: cambios hasta 7 días antes del evento (se avisa, no se impide).
  const lateForChanges =
    status === "CONTRACT" && daysBetween(todayIso(), eventPlan!.date) < 7;

  const total = useMemo(
    () =>
      items.reduce((sum, row) => {
        if (row.voidedAt) return sum;
        const v = parseFloat(row.price);
        return sum + (Number.isFinite(v) && v > 0 ? v : 0);
      }, 0),
    [items],
  );

  const totalProfit = useMemo(
    () =>
      items.reduce((sum, row) => {
        if (!row.isThirdParty || row.voidedAt) return sum;
        return (
          sum +
          itemProfit(
            parseFloat(row.price) || 0,
            parseFloat(row.providerPrice) || 0,
          )
        );
      }, 0),
    [items],
  );

  const hasThirdParty = items.some(
    (row) => row.isThirdParty && !row.voidedAt,
  );

  const [providers, setProviders] = useState<Provider[]>([]);

  useEffect(() => {
    // Si falla, los datos del proveedor se pueden seguir escribiendo a mano.
    fetch(`${API_BASE_URL}/providers`, {
      headers: getAuthHeaders(),
      credentials: "omit",
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setProviders(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const selectProvider = (key: string, value: string) => {
    const provider = providers.find((p) => String(p.id) === value);
    updateItem(
      key,
      provider
        ? {
            providerId: provider.id,
            providerName: provider.name,
            providerPhone: provider.phone ?? "",
          }
        : { providerId: null, providerName: "", providerPhone: "" },
    );
  };

  const updateItem = (key: string, patch: Partial<EventPlanItemRow>) => {
    setItems((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const toggleCollapsed = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const removeItem = (key: string) => {
    setItems((rows) => {
      const next = rows.filter((row) => row.key !== key);
      return next.length > 0 ? next : [createEventPlanItemRow()];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (
      !locked &&
      (!title.trim() ||
      !clientName ||
      !phone ||
      !date ||
      !address ||
      !categoryId)
    ) {
      setError(
        "Completa todos los campos obligatorios: título, nombre, teléfono, fecha, dirección y temática.",
      );
      return;
    }

    const filledItems = items.filter(
      (row) =>
        row.id != null ||
        row.title.trim() !== "" ||
        row.price.trim() !== "" ||
        row.notes.trim() !== "" ||
        !isRichTextEmpty(row.description) ||
        row.existingImages.length > 0 ||
        row.newFiles.length > 0,
    );
    if (filledItems.length === 0) {
      setError("Agrega al menos un ítem al evento.");
      return;
    }
    const invalid = filledItems.find((row) => !row.title.trim());
    if (invalid) {
      // El número es el que se ve en pantalla, contando los ítems vacíos.
      setError(`El ítem ${items.indexOf(invalid) + 1} necesita un título.`);
      // Se abre el ítem y se lleva el cursor al campo que falta.
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(invalid.key);
        return next;
      });
      setTimeout(
        () => document.getElementById(`item-title-${invalid.key}`)?.focus(),
        50,
      );
      return;
    }

    setLoading(true);
    try {
      const itemsPayload = [];
      for (const row of filledItems) {
        const uploaded = row.newFiles.length
          ? await uploadImageFiles(row.newFiles)
          : [];
        itemsPayload.push({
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
          provider_name: row.isThirdParty
            ? row.providerName.trim() || null
            : null,
          provider_phone: row.isThirdParty
            ? row.providerPhone.trim() || null
            : null,
          provider_notes: row.isThirdParty
            ? row.providerNotes.trim() || null
            : null,
          images: [...row.existingImages, ...uploaded],
        });
      }

      const response = await fetch(
        isEdit
          ? `${API_BASE_URL}/event-plans/${eventPlan.id}${editingContract ? "/contract" : ""}`
          : `${API_BASE_URL}/event-plans`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "omit",
          body: JSON.stringify({
            title: title.trim(),
            dni: dni.length === 8 ? dni : undefined,
            clientName,
            phone: phone || null,
            date,
            address,
            description: isRichTextEmpty(description)
              ? null
              : description.trim(),
            category_id: categoryId ? Number(categoryId) : null,
            items: itemsPayload,
            ...(editingContract && {
              client_address: clientAddress,
              guests: Number(guests),
              schedule,
            }),
          }),
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.detail || "No se pudo guardar el evento.");
        return;
      }
      if (editingContract) {
        toast.success("Contrato actualizado.");
        onContractSaved?.(await response.json());
        return;
      }
      toast.success(isEdit ? "Evento actualizado." : "Evento creado.");
      router.push("/event-planner");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error de conexión con el backend.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {clientLookupLoading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/50 text-white">
          <Loader2 className="size-8 animate-spin" />
          <p className="text-base">Buscando cliente...</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Datos generales</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <fieldset disabled={locked} className="contents">
            <div className="col-span-full space-y-2">
              <Label htmlFor="title">Título del evento</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Baby shower de Valentina"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dni">
                DNI (8 dígitos{!editingContract && ", opcional"})
              </Label>
              <Input
                id="dni"
                value={dni}
                onChange={(e) => handleDniChange(e.target.value)}
                maxLength={8}
                inputMode="numeric"
                required={editingContract}
                pattern={editingContract ? "[0-9]{8}" : undefined}
              />
              <p className="text-xs text-muted-foreground">
                Al ingresar 8 dígitos se busca el cliente automáticamente
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="clientName">Nombre del cliente</Label>
              <Input
                id="clientName"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                required
                readOnly={clientFoundByDni}
              />
              {clientFoundByDni && (
                <p className="text-xs text-muted-foreground">
                  Cliente encontrado por DNI
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono</Label>
              <Input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="date">Fecha</Label>
              <Input
                id="date"
                type="date"
                value={date}
                onChange={(e) => {
                  setSchedule(shiftSchedule(schedule, date, e.target.value));
                  setDate(e.target.value);
                }}
                required
              />
            </div>

            <div className="col-span-full space-y-2">
              <Label htmlFor="address">Dirección</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
              />
            </div>

            <div className="col-span-full space-y-2">
              <Label htmlFor="description">Descripción</Label>
              <SimpleRichTextEditor
                id="description"
                value={description}
                onChange={setDescription}
                readOnly={locked}
                placeholder="Detalle del evento..."
              />
            </div>

            <div className="col-span-full flex items-end gap-2">
              <div className="flex-1 space-y-2">
                <Label htmlFor="category">Temática</Label>
                <Select
                  value={categoryId || undefined}
                  onValueChange={setCategoryId}
                  required
                >
                  <SelectTrigger id="category" className="w-full">
                    <SelectValue placeholder="Seleccionar temática" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="Agregar temática"
                onClick={() => {
                  setCategoryNombre("");
                  setCategoryDescripcion("");
                  setCategoryModalOpen(true);
                }}
              >
                <Plus className="size-4" />
              </Button>
            </div>
            </fieldset>
          </CardContent>
        </Card>

        {editingContract && (
          <Card>
            <CardHeader>
              <CardTitle>Datos del contrato</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
                <div className="space-y-2">
                  <Label htmlFor="client-address">Domicilio del cliente</Label>
                  <Input
                    id="client-address"
                    required
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="guests">Invitados</Label>
                  <Input
                    id="guests"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                  />
                </div>
              </div>
              <ScheduleFields
                schedule={schedule}
                eventDate={date}
                onChange={setSchedule}
              />
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Ítems del evento</h2>
            {items.length > 1 && (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCollapsed(new Set())}
                >
                  <ChevronsUpDown className="size-4" />
                  Expandir todo
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCollapsed(new Set(items.map((row) => row.key)))
                  }
                >
                  <ChevronsDownUp className="size-4" />
                  Colapsar todo
                </Button>
              </div>
            )}
          </div>
          {lateForChanges && (
            <Alert>
              <AlertDescription>
                Faltan menos de 7 días para el evento: según el contrato, ya
                venció el plazo para pedir cambios.
              </AlertDescription>
            </Alert>
          )}
          {items.map((row, index) => {
            const isCollapsed = collapsed.has(row.key);
            const voided = row.voidedAt != null;
            const agreed =
              row.id != null && !!eventPlan?.agreed_ids?.includes(row.id);
            // Un adicional sin adenda todavía se puede corregir o quitar.
            const rowLocked =
              locked &&
              row.id != null &&
              (status !== "CONTRACT" || agreed || voided);
            const isExtra =
              row.addedAt != null || (status === "CONTRACT" && !row.id);
            return (
            <Card key={row.key} className={voided ? "opacity-60" : undefined}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleCollapsed(row.key)}
                >
                  {isCollapsed ? (
                    <ChevronRight className="size-4 shrink-0" />
                  ) : (
                    <ChevronDown className="size-4 shrink-0" />
                  )}
                  <CardTitle
                    className={`truncate text-base ${voided ? "line-through" : ""}`}
                  >
                    Ítem {index + 1}
                    {row.title.trim() && `: ${row.title.trim()}`}
                  </CardTitle>
                  {voided ? (
                    <Badge variant="outline">Anulado</Badge>
                  ) : (
                    isExtra && <Badge variant="secondary">Adicional</Badge>
                  )}
                  {isCollapsed && (
                    <span className="ml-auto flex shrink-0 items-center gap-2 text-sm text-muted-foreground">
                      {row.isThirdParty && (
                        <>
                          <Badge variant="outline">Tercero</Badge>
                          <span className="hidden sm:inline">
                            Ganancia: S/.{" "}
                            {formatMoney(
                              itemProfit(
                                parseFloat(row.price) || 0,
                                parseFloat(row.providerPrice) || 0,
                              ),
                            )}
                          </span>
                        </>
                      )}
                      <span className="font-medium text-foreground">
                        S/. {formatMoney(parseFloat(row.price) || 0)}
                      </span>
                    </span>
                  )}
                </button>
                {!rowLocked && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Quitar ítem"
                    onClick={() => removeItem(row.key)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
                {rowLocked && status === "CONTRACT" && !voided && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    disabled={dirty}
                    title={dirty ? "Guarda los cambios primero" : undefined}
                    onClick={() => {
                      setVoidReason("");
                      setVoidRow(row);
                    }}
                  >
                    Anular
                  </Button>
                )}
                {status === "CONTRACT" && voided && agreed && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={dirty}
                    onClick={() => handleRestore(row)}
                  >
                    Restaurar
                  </Button>
                )}
              </CardHeader>
              {!isCollapsed && (
              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_180px]">
                <fieldset disabled={voided || cancelled} className="contents">
                {voided && (
                  <p className="col-span-full text-sm text-destructive">
                    Anulado: {row.voidReason}
                  </p>
                )}
                <div className="space-y-2">
                  <Label htmlFor={`item-title-${row.key}`}>Título</Label>
                  <Input
                    id={`item-title-${row.key}`}
                    disabled={rowLocked}
                    value={row.title}
                    onChange={(e) =>
                      updateItem(row.key, { title: e.target.value })
                    }
                    placeholder="Ej. Arco de globos"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`item-price-${row.key}`}>
                    {row.isThirdParty ? "Precio cliente" : "Precio"}
                  </Label>
                  <div className="relative">
                    <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                      S/.
                    </span>
                    <Input
                      id={`item-price-${row.key}`}
                      disabled={rowLocked}
                      type="number"
                      className="pl-10"
                      min={0}
                      step={0.01}
                      placeholder="0.00"
                      value={row.price}
                      onChange={(e) =>
                        updateItem(row.key, { price: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className="col-span-full flex items-center gap-2">
                  <Checkbox
                    id={`item-third-${row.key}`}
                    checked={row.isThirdParty}
                    onCheckedChange={(checked) =>
                      updateItem(row.key, { isThirdParty: checked === true })
                    }
                  />
                  <Label htmlFor={`item-third-${row.key}`}>
                    ¿Es un tercero?
                  </Label>
                </div>
                {row.isThirdParty && (
                  <div className="col-span-full grid grid-cols-1 gap-4 rounded-xl border border-[#f2d7de] bg-[#fdf1f4] p-4 sm:grid-cols-2 [&_[data-slot=select-trigger]]:bg-white [&_input]:bg-white [&_textarea]:bg-white">
                    <div className="space-y-2">
                      <Label htmlFor={`item-provider-price-${row.key}`}>
                        Precio proveedor
                      </Label>
                      <div className="relative">
                        <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                          S/.
                        </span>
                        <Input
                          id={`item-provider-price-${row.key}`}
                          type="number"
                          className="pl-10"
                          min={0}
                          step={0.01}
                          placeholder="0.00"
                          value={row.providerPrice}
                          onChange={(e) =>
                            updateItem(row.key, {
                              providerPrice: e.target.value,
                            })
                          }
                        />
                      </div>
                      <ProfitText
                        clientPrice={parseFloat(row.price) || 0}
                        providerPrice={parseFloat(row.providerPrice) || 0}
                      />
                    </div>
                    {providers.length > 0 && (
                      <div className="space-y-2 sm:col-span-2">
                        <Label htmlFor={`item-provider-${row.key}`}>
                          Proveedor registrado
                        </Label>
                        <Select
                          value={
                            providers.some((p) => p.id === row.providerId)
                              ? String(row.providerId)
                              : "manual"
                          }
                          onValueChange={(v) => selectProvider(row.key, v)}
                        >
                          <SelectTrigger id={`item-provider-${row.key}`} className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="manual">Sin vincular (escribir datos)</SelectItem>
                            {providers.map((p) => (
                              <SelectItem key={p.id} value={String(p.id)}>
                                {p.name}
                                {p.rating ? ` · ${p.rating}★` : ""}
                                {p.services.length > 0 ? ` · ${p.services.join(", ")}` : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label htmlFor={`item-provider-name-${row.key}`}>
                        Nombre proveedor (opcional)
                      </Label>
                      <Input
                        id={`item-provider-name-${row.key}`}
                        readOnly={providers.some((p) => p.id === row.providerId)}
                        className="read-only:bg-muted read-only:text-muted-foreground"
                        value={row.providerName}
                        onChange={(e) =>
                          updateItem(row.key, { providerName: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`item-provider-phone-${row.key}`}>
                        Teléfono proveedor (opcional)
                      </Label>
                      <Input
                        id={`item-provider-phone-${row.key}`}
                        readOnly={providers.some((p) => p.id === row.providerId)}
                        className="read-only:bg-muted read-only:text-muted-foreground"
                        type="tel"
                        value={row.providerPhone}
                        onChange={(e) =>
                          updateItem(row.key, { providerPhone: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`item-provider-notes-${row.key}`}>
                        Notas proveedor (opcional)
                      </Label>
                      <Textarea
                        id={`item-provider-notes-${row.key}`}
                        rows={2}
                        value={row.providerNotes}
                        onChange={(e) =>
                          updateItem(row.key, { providerNotes: e.target.value })
                        }
                      />
                    </div>
                  </div>
                )}
                <div className="col-span-full space-y-2">
                  <Label>Descripción</Label>
                  <SimpleRichTextEditor
                    value={row.description}
                    readOnly={rowLocked}
                    onChange={(html) =>
                      updateItem(row.key, { description: html })
                    }
                    placeholder="Detalle del ítem..."
                  />
                </div>
                <div className="col-span-full space-y-2">
                  <Label htmlFor={`item-notes-${row.key}`}>Notas</Label>
                  <Textarea
                    id={`item-notes-${row.key}`}
                    rows={2}
                    value={row.notes}
                    onChange={(e) => updateItem(row.key, { notes: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Notas personales para ti como planificador. No aparecen en la
                    cotización.
                  </p>
                </div>
                <div className="col-span-full">
                  <ItemImages
                    row={row}
                    readOnly={rowLocked}
                    onChange={(patch) => updateItem(row.key, patch)}
                  />
                </div>
                </fieldset>
              </CardContent>
              )}
            </Card>
            );
          })}
          {(status === "QUOTE" || status === "CONTRACT") && (
          <Button
            type="button"
            onClick={() => {
              setCollapsed(new Set(items.map((row) => row.key)));
              setItems((rows) => [...rows, createEventPlanItemRow()]);
            }}
          >
            <Plus className="size-4" />
            {status === "CONTRACT" ? "Agregar adicional" : "Agregar ítem"}
          </Button>
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Resumen</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {items.map((row, index) => (
              <div
                key={row.key}
                className={`flex justify-between gap-4 ${row.voidedAt ? "line-through opacity-60" : ""}`}
              >
                <span className="text-muted-foreground">
                  {row.title.trim() || `Ítem ${index + 1}`}
                </span>
                <span>S/. {formatMoney(parseFloat(row.price) || 0)}</span>
              </div>
            ))}
            <Separator className="my-2" />
            <div className="flex justify-between gap-4 text-base font-bold">
              <span>Total</span>
              <span>S/. {formatMoney(total)}</span>
            </div>
            {hasThirdParty && (
              <div className="flex justify-between gap-4 font-medium">
                <span>Ganancia</span>
                <span className={totalProfit < 0 ? "text-destructive" : ""}>
                  S/. {formatMoney(totalProfit)}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex gap-4">
          {!cancelled && (
          <Button type="submit" disabled={loading}>
            <Save className="size-4" />
            {loading
              ? "Guardando..."
              : editingContract
                ? "Guardar contrato"
                : isEdit
                ? "Actualizar evento"
                : "Guardar evento"}
          </Button>
          )}
          {editingContract ? (
            <Button type="button" variant="outline" onClick={onCancelEdit}>
              Cancelar edición
            </Button>
          ) : (
            <Button variant="outline" asChild>
              <Link href="/event-planner">Volver</Link>
            </Button>
          )}
        </div>
      </form>

      <Dialog
        open={voidRow != null}
        onOpenChange={(open) => {
          if (!open && !voiding) setVoidRow(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Anular «{voidRow?.title}»</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="void-reason">Motivo</Label>
            <Input
              id="void-reason"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              El ítem queda en el historial y deja de sumar al total.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setVoidRow(null)}
              disabled={voiding}
            >
              Volver
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleVoid}
              disabled={voiding || !voidReason.trim()}
            >
              {voiding ? "Anulando..." : "Anular ítem"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={categoryModalOpen}
        onOpenChange={(open) => {
          if (!open && !categorySaving) setCategoryModalOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Agregar temática</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="space-y-2">
              <Label htmlFor="categoryNombre">Nombre</Label>
              <Input
                id="categoryNombre"
                value={categoryNombre}
                onChange={(e) => setCategoryNombre(e.target.value)}
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="categoryDescripcion">Descripción</Label>
              <Textarea
                id="categoryDescripcion"
                value={categoryDescripcion}
                onChange={(e) => setCategoryDescripcion(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCategoryModalOpen(false)}
              disabled={categorySaving}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={categorySaving || !categoryNombre.trim()}
              onClick={async () => {
                setCategorySaving(true);
                try {
                  const res = await fetch(`${API_BASE_URL}/categories`, {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      ...getAuthHeaders(),
                    },
                    credentials: "omit",
                    body: JSON.stringify({
                      name: categoryNombre.trim(),
                      description: categoryDescripcion.trim() || null,
                    }),
                  });
                  if (!res.ok) throw new Error();
                  const newCat = await res.json();
                  await fetchCategories();
                  setCategoryId(String(newCat.id));
                  setCategoryModalOpen(false);
                } catch {
                  setError("No se pudo crear la temática");
                } finally {
                  setCategorySaving(false);
                }
              }}
            >
              {categorySaving ? "Guardando..." : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
