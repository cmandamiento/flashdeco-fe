"use client";

import { ChevronRight, Paperclip, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { getAuthHeaders } from "@/lib/auth";
import { API_BASE_URL } from "@/lib/config";
import {
  itemProfit,
  profitPercent,
  type EventPlanItemRow,
} from "@/lib/eventPlans";
import { formatMoney } from "@/lib/orderExpenses";
import type { Provider } from "@/lib/providers";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/gif,image/webp";

export function ItemImages({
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

/** Contrato firmado con el proveedor del ítem. */
export function ProviderContract({
  row,
  onChange,
}: {
  row: EventPlanItemRow;
  onChange: (patch: Partial<EventPlanItemRow>) => void;
}) {
  const fileRow = (key: string, label: React.ReactNode, remove: () => void) => (
    <li key={key} className="flex items-center gap-2 rounded-md border bg-white px-3 py-1 text-sm">
      <Paperclip className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label="Quitar adjunto"
        onClick={remove}
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );

  return (
    <div className="space-y-2 sm:col-span-2">
      <Label>Contrato con el proveedor (opcional)</Label>
      <Button type="button" variant="outline" className="w-full" asChild>
        <label className="cursor-pointer">
          <Plus className="size-4" />
          Adjuntar PDF o foto
          <input
            type="file"
            className="hidden"
            multiple
            accept={`application/pdf,${IMAGE_ACCEPT}`}
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              if (picked.length) {
                onChange({
                  newProviderFiles: [...row.newProviderFiles, ...picked],
                });
              }
              e.target.value = "";
            }}
          />
        </label>
      </Button>
      <ul className="space-y-1">
        {row.providerFiles.map((file, i) =>
          fileRow(
            file.url,
            <a href={file.url} target="_blank" rel="noreferrer" className="underline">
              {file.name}
            </a>,
            () =>
              onChange({
                providerFiles: row.providerFiles.filter((_, j) => j !== i),
              }),
          ),
        )}
        {row.newProviderFiles.map((file, i) =>
          fileRow(`new-${i}`, `${file.name} (se sube al guardar)`, () =>
            onChange({
              newProviderFiles: row.newProviderFiles.filter((_, j) => j !== i),
            }),
          ),
        )}
      </ul>
    </div>
  );
}

/** Datos del proveedor, plegados para no recargar el ítem. */
export function ProviderDetails({
  row,
  children,
}: {
  row: EventPlanItemRow;
  children: React.ReactNode;
}) {
  // Sin datos todavía (recién marcado como tercero) se muestra abierto.
  const [open] = useState(() => !row.providerName && !row.providerPrice);
  const files = row.providerFiles.length + row.newProviderFiles.length;

  // <details> nativo: se puede abrir aunque el fieldset esté deshabilitado.
  return (
    <details
      open={open}
      className="group col-span-full rounded-xl border border-[#f2d7de] bg-[#fdf1f4]"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 group-open:rotate-90" />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium">Proveedor</span>
          {row.providerName.trim() && ` · ${row.providerName.trim()}`}
          {row.providerPrice &&
            ` · S/. ${formatMoney(parseFloat(row.providerPrice) || 0)}`}
        </span>
        {files > 0 && (
          <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
            <Paperclip className="size-4" />
            {files}
          </span>
        )}
      </summary>
      <div className="grid grid-cols-1 gap-4 px-4 pb-4 sm:grid-cols-2 [&_[data-slot=select-trigger]]:bg-white [&_input]:bg-white [&_textarea]:bg-white">
        {children}
      </div>
    </details>
  );
}

export function ProfitText({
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

export function ProviderFields({
  row,
  providers,
  onChange,
}: {
  row: EventPlanItemRow;
  providers: Provider[];
  onChange: (patch: Partial<EventPlanItemRow>) => void;
}) {
  const selectProvider = (value: string) => {
    const provider = providers.find((p) => String(p.id) === value);
    onChange(
      provider
        ? {
            providerId: provider.id,
            providerName: provider.name,
            providerPhone: provider.phone ?? "",
          }
        : { providerId: null, providerName: "", providerPhone: "" },
    );
  };

  return (
    <>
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
                          onChange={(e) => onChange({ providerPrice: e.target.value })}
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
                          onValueChange={selectProvider}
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
                          onChange({ providerName: e.target.value })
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
                          onChange({ providerPhone: e.target.value })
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
                          onChange({ providerNotes: e.target.value })
                        }
                      />
                    </div>
                    <ProviderContract
                      row={row}
                      onChange={onChange}
                    />
    </>
  );
}

export function useProviders() {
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

  return providers;
}
